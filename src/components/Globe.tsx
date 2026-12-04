import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedMesh,
  Mesh,
  Object3D,
  PerspectiveCamera,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Quake } from '../lib/types';
import { GLOBE_RADIUS, latLonToVec3 } from '../lib/geo';
import { buildEarthTexture } from '../lib/earthTexture';
import { depthColor, magRadius, recencyBrightness } from '../lib/scales';
import { buildLinePositions } from '../lib/tectonics';

export interface FocusTarget {
  lat: number;
  lon: number;
  distance: number;
  /** cambia en cada solicitud para reactivar la animación */
  token: number;
}

export interface GlobeLayers {
  borders: boolean;
  graticule: boolean;
  atmosphere: boolean;
  autoRotate: boolean;
  plates: boolean;
  ring: boolean;
  /** exageración vertical de la profundidad; 0 = marcadores en superficie */
  depthScale: number;
}

export interface ClusterMark {
  id: number;
  lat: number;
  lon: number;
  radiusKm: number;
  selected: boolean;
}

interface GlobeProps {
  clusterMarks: ClusterMark[];
  quakes: Quake[];
  /** capacidad del conjunto instanciado (>= quakes.length) */
  capacity: number;
  /** instante de referencia para el brillo por recencia */
  refTime: number;
  windowMs: number;
  selected: Quake | null;
  focus: FocusTarget;
  layers: GlobeLayers;
  onSelect: (q: Quake | null) => void;
}

const SURFACE = 1.002;
const EARTH_RADIUS_KM = 6371;

/** Radio orbital del marcador: en superficie, o a su profundidad (exagerada) cuando depthScale > 0. */
function markerRadius(depthKm: number, depthScale: number): number {
  if (depthScale <= 0) return SURFACE;
  return Math.max(0.5, SURFACE - (Math.max(depthKm, 0) / EARTH_RADIUS_KM) * depthScale);
}

function zoomFactor(camDist: number): number {
  return Math.min(1, Math.max(0.2, (camDist - 1) / 3.4));
}

function Earth({
  borders,
  graticule,
  volumetric,
  quakes,
  depthScale,
  onSelect,
}: {
  borders: boolean;
  graticule: boolean;
  volumetric: boolean;
  quakes: Quake[];
  depthScale: number;
  onSelect: (q: Quake | null) => void;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const texture = useMemo(() => buildEarthTexture({ borders, graticule }), [borders, graticule]);
  useEffect(() => () => texture.dispose(), [texture]);

  /**
   * Selección en espacio de pantalla: se compara el clic con la proyección de cada
   * marcador (a su profundidad real si la vista volumétrica está activa).
   */
  const pick = (ndcX: number, ndcY: number) => {
    const camDist = camera.position.length();
    const pxPerUnit = size.height / (2 * Math.tan((camera.fov * Math.PI) / 360) * camDist);
    const zs = zoomFactor(camDist);
    const v = new Vector3();
    let best: Quake | null = null;
    let bestScore = Infinity;
    for (const q of quakes) {
      latLonToVec3(q.lat, q.lon, markerRadius(q.depth, depthScale), v);
      if (!volumetric && v.dot(camera.position) / v.length() <= 1) continue; // cara oculta del globo
      v.project(camera);
      const dx = ((v.x - ndcX) * size.width) / 2;
      const dy = ((v.y - ndcY) * size.height) / 2;
      const dist = Math.hypot(dx, dy);
      const radiusPx = Math.max(11, magRadius(q.mag) * zs * pxPerUnit * 1.5);
      if (dist > radiusPx) continue;
      const score = dist / radiusPx;
      if (score < bestScore) {
        bestScore = score;
        best = q;
      }
    }
    onSelect(best);
  };

  return (
    <mesh
      onClick={(e) => {
        if (e.delta > 4) return; // fue un arrastre, no un clic
        e.stopPropagation();
        pick(e.pointer.x, e.pointer.y);
      }}
    >
      <sphereGeometry args={[GLOBE_RADIUS, 128, 64]} />
      <meshBasicMaterial
        key={volumetric ? 'volumetric' : 'solid'} /* cambiar `transparent` exige recompilar el material */
        map={texture}
        toneMapped={false}
        transparent={volumetric}
        opacity={volumetric ? 0.42 : 1}
        depthWrite={!volumetric}
      />
    </mesh>
  );
}

const atmosphereMaterial = new ShaderMaterial({
  vertexShader: /* glsl */ `
    varying vec3 vNormal;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 vNormal;
    void main() {
      float intensity = pow(max(0.0, 0.68 - dot(vNormal, vec3(0.0, 0.0, 1.0))), 3.0);
      gl_FragColor = vec4(0.28, 0.55, 0.85, 1.0) * intensity * 1.1;
    }
  `,
  blending: AdditiveBlending,
  side: BackSide,
  transparent: true,
  depthWrite: false,
});

function Atmosphere({ volumetric }: { volumetric: boolean }) {
  return (
    <group>
      {volumetric && (
        // En vista volumétrica la Tierra no escribe profundidad; este oclusor invisible
        // (pasada transparente, tras los marcadores) evita que la atmósfera se vea a través del globo.
        <mesh renderOrder={1} raycast={() => null}>
          <sphereGeometry args={[GLOBE_RADIUS * 0.9995, 64, 48]} />
          <meshBasicMaterial transparent colorWrite={false} depthWrite />
        </mesh>
      )}
      <mesh scale={1.14} material={atmosphereMaterial} renderOrder={2} raycast={() => null}>
        <sphereGeometry args={[GLOBE_RADIUS, 64, 48]} />
      </mesh>
    </group>
  );
}

function PlateLines({ ring, plates }: { ring: boolean; plates: boolean }) {
  const plateGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(buildLinePositions(() => true, 1.0012), 3));
    return g;
  }, []);
  const ringGeo = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(buildLinePositions((b) => b.r === 1, 1.0016), 3));
    return g;
  }, []);
  useEffect(
    () => () => {
      plateGeo.dispose();
      ringGeo.dispose();
    },
    [plateGeo, ringGeo],
  );
  return (
    <group>
      {plates && (
        <lineSegments geometry={plateGeo} raycast={() => null}>
          <lineBasicMaterial color="#4f86b5" transparent opacity={0.75} depthWrite={false} toneMapped={false} />
        </lineSegments>
      )}
      {ring && (
        <lineSegments geometry={ringGeo} raycast={() => null}>
          <lineBasicMaterial color="#ff7a2f" transparent opacity={0.95} depthWrite={false} toneMapped={false} />
        </lineSegments>
      )}
    </group>
  );
}

function Quakes({
  quakes,
  capacity,
  refTime,
  windowMs,
  depthScale,
}: {
  quakes: Quake[];
  capacity: number;
  refTime: number;
  windowMs: number;
  depthScale: number;
}) {
  const core = useRef<InstancedMesh>(null);
  const halo = useRef<InstancedMesh>(null);
  const zoomScale = useRef(1);

  const layoutMatrices = useCallback(
    (zs: number) => {
      const c = core.current;
      const h = halo.current;
      if (!c || !h) return;
      const dummy = new Object3D();
      quakes.forEach((q, i) => {
        const r = magRadius(q.mag) * zs;
        latLonToVec3(q.lat, q.lon, markerRadius(q.depth, depthScale), dummy.position);
        dummy.scale.setScalar(r);
        dummy.updateMatrix();
        c.setMatrixAt(i, dummy.matrix);
        // halo solo para eventos M ≥ 5 (refuerza lectura de los mayores sin saturar)
        dummy.scale.setScalar(q.mag >= 5 ? r * 2.2 : 0);
        dummy.updateMatrix();
        h.setMatrixAt(i, dummy.matrix);
      });
      c.count = quakes.length;
      h.count = quakes.length;
      c.instanceMatrix.needsUpdate = true;
      h.instanceMatrix.needsUpdate = true;
    },
    [quakes, depthScale],
  );

  useLayoutEffect(() => {
    const c = core.current;
    const h = halo.current;
    if (!c || !h) return;
    const color = new Color();
    quakes.forEach((q, i) => {
      const b = recencyBrightness(q.time, refTime, windowMs);
      depthColor(q.depth, color).multiplyScalar(b);
      c.setColorAt(i, color);
      h.setColorAt(i, color);
    });
    if (c.instanceColor) c.instanceColor.needsUpdate = true;
    if (h.instanceColor) h.instanceColor.needsUpdate = true;
    layoutMatrices(zoomScale.current);
  }, [quakes, refTime, windowMs, layoutMatrices]);

  // Los marcadores se reducen al acercar la cámara para que las secuencias densas sigan legibles.
  useFrame(({ camera }) => {
    const f = Math.round(zoomFactor(camera.position.length()) * 25) / 25;
    if (f !== zoomScale.current) {
      zoomScale.current = f;
      layoutMatrices(f);
    }
  });

  const noRaycast = () => null;
  const cap = Math.max(capacity, quakes.length, 1);

  return (
    <group>
      <instancedMesh key={`h${cap}`} ref={halo} args={[undefined, undefined, cap]} raycast={noRaycast} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial transparent opacity={0.1} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh key={`c${cap}`} ref={core} args={[undefined, undefined, cap]} raycast={noRaycast} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function ClusterRings({ marks }: { marks: ClusterMark[] }) {
  return (
    <group>
      {marks.map((m) => {
        const pos = latLonToVec3(m.lat, m.lon, 1.003);
        const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), pos.clone().normalize());
        const r = Math.max(0.018, (m.radiusKm + 30) / EARTH_RADIUS_KM);
        return (
          <mesh key={m.id} position={pos} quaternion={quat} scale={r} raycast={() => null} renderOrder={5}>
            <ringGeometry args={[0.94, 1, 64]} />
            <meshBasicMaterial color={m.selected ? '#ffffff' : '#46d6c8'} side={2} transparent opacity={m.selected ? 0.95 : 0.65} depthWrite={false} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
}

function SelectionRing({ quake, depthScale }: { quake: Quake; depthScale: number }) {
  const ref = useRef<Mesh>(null);
  const pos = useMemo(
    () => latLonToVec3(quake.lat, quake.lon, markerRadius(quake.depth, depthScale) + 0.001),
    [quake, depthScale],
  );
  const normal = useMemo(() => latLonToVec3(quake.lat, quake.lon, 1), [quake]);
  const quat = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal), [normal]);
  const base = Math.max(magRadius(quake.mag) * 2.2, 0.02);

  useFrame(({ clock, camera }) => {
    const m = ref.current;
    if (!m) return;
    const zs = Math.max(0.35, zoomFactor(camera.position.length()));
    const s = base * zs * (1 + 0.18 * Math.sin(clock.elapsedTime * 3));
    m.scale.set(s, s, s);
    // visible solo si el epicentro mira hacia la cámara (o si la vista volumétrica deja ver el interior)
    m.visible = depthScale > 0 || normal.dot(camera.position) > 1;
    // el anillo mira siempre a la cámara en vista volumétrica
    if (depthScale > 0) m.quaternion.copy(camera.quaternion);
    else m.quaternion.copy(quat);
  });

  return (
    <mesh ref={ref} position={pos} quaternion={quat} renderOrder={10}>
      <ringGeometry args={[0.86, 1, 48]} />
      <meshBasicMaterial color="#ffffff" side={2} transparent opacity={0.95} toneMapped={false} depthTest={false} depthWrite={false} />
    </mesh>
  );
}

function CameraRig({ focus, autoRotate }: { focus: FocusTarget; autoRotate: boolean }) {
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null;
  const camera = useThree((s) => s.camera);
  const dest = useRef<Vector3 | null>(null);

  useEffect(() => {
    dest.current = latLonToVec3(focus.lat, focus.lon, focus.distance);
    if (controls) controls.target.set(0, 0, 0);
  }, [focus, controls]);

  useEffect(() => {
    if (!controls) return;
    const cancel = () => {
      dest.current = null;
    };
    controls.addEventListener('start', cancel);
    return () => controls.removeEventListener('start', cancel);
  }, [controls]);

  useFrame((_, delta) => {
    const d = dest.current;
    if (!d || !controls) return;
    const k = 1 - Math.exp(-delta * 4.5);
    camera.position.lerp(d, k);
    controls.update();
    if (camera.position.distanceTo(d) < 0.01) dest.current = null;
  });

  useEffect(() => {
    if (controls) {
      controls.autoRotate = autoRotate;
      controls.autoRotateSpeed = 0.35;
    }
  }, [controls, autoRotate]);

  return null;
}

export function Globe({ clusterMarks, quakes, capacity, refTime, windowMs, selected, focus, layers, onSelect }: GlobeProps) {
  const initial = useMemo(() => latLonToVec3(focus.lat, focus.lon, focus.distance).toArray(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const volumetric = layers.depthScale > 0;
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ fov: 38, near: 0.05, far: 100, position: initial as [number, number, number] }}
      gl={{ antialias: true, alpha: false }}
      onPointerMissed={() => onSelect(null)}
      style={{ background: '#03060a' }}
    >
      <Stars radius={60} depth={30} count={2500} factor={2.2} saturation={0} fade speed={0} />
      <Earth
        borders={layers.borders}
        graticule={layers.graticule}
        volumetric={volumetric}
        quakes={quakes}
        depthScale={layers.depthScale}
        onSelect={onSelect}
      />
      {layers.atmosphere && <Atmosphere volumetric={volumetric} />}
      <PlateLines ring={layers.ring} plates={layers.plates} />
      <Quakes quakes={quakes} capacity={capacity} refTime={refTime} windowMs={windowMs} depthScale={layers.depthScale} />
      <ClusterRings marks={clusterMarks} />
      {selected && <SelectionRing quake={selected} depthScale={layers.depthScale} />}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={1.12}
        maxDistance={9}
        rotateSpeed={0.55}
        zoomSpeed={0.7}
        enablePan
        screenSpacePanning
      />
      <CameraRig focus={focus} autoRotate={layers.autoRotate && !selected} />
    </Canvas>
  );
}
