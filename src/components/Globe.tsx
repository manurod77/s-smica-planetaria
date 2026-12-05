import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls, Stars } from '@react-three/drei';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  InstancedMesh,
  Mesh,
  Object3D,
  PerspectiveCamera,
  CanvasTexture,
  DoubleSide,
  MeshBasicMaterial,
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
import { buildSstTexture, loadSst } from '../lib/sst';
import type { LiveCamera } from '../data/cameras';
import { KIND_COLOR, type Mystery } from '../data/mysteries';
import { NUCLEAR_COLOR, OUTBREAK_COLOR, type NuclearPlant, type Outbreak } from '../lib/crisis';
import { ALERT_COLOR, HAZARD_GLYPH, HAZARD_LABEL, type Hazard } from '../lib/hazards';
import { PHASE_COLOR, PHASE_LABEL, phaseOfValue } from '../lib/enso';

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
  enso: boolean;
  nino12: boolean;
  /** mapa de calor de la anomalía de temperatura del mar */
  sst: boolean;
  cameras: boolean;
  /** avisos de brotes de la OMS */
  outbreaks: boolean;
  /** centrales nucleares (instalaciones) */
  nuclear: boolean;
  /** misterios y folclore, un interruptor por tipo */
  cryptid: boolean;
  oopart: boolean;
  place: boolean;
  energy: boolean;
  cult: boolean;
  /** actividad sísmica (sismos, ondas, etiquetas, anillos de clúster) */
  seismic: boolean;
  tc: boolean;
  fl: boolean;
  dr: boolean;
  vo: boolean;
  wf: boolean;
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
  /** solicitud de acercar/alejar desde los botones; `token` cambia en cada pulsación */
  zoom: { dir: 1 | -1; token: number };
  layers: GlobeLayers;
  /** valor del índice ENSO en el instante mostrado; null = sin dato */
  enso: number | null;
  /** índice del mes en la grilla de temperatura del mar */
  sstMonth: number;
  outbreaks: Outbreak[];
  nuclear: NuclearPlant[];
  mysteries: Mystery[];
  pointKey: string | null;
  onPoint: (key: string) => void;
  hazards: Hazard[];
  hazardId: string | null;
  onHazard: (id: string) => void;
  cams: LiveCamera[];
  camId: string | null;
  onCamera: (id: string) => void;
  indexLabel: string;
  onSelect: (q: Quake | null) => void;
}

const SURFACE = 1.002;
const EARTH_RADIUS_KM = 6371;

/** Radio orbital del marcador: en superficie, o a su profundidad (exagerada) cuando depthScale > 0. */
function markerRadius(depthKm: number, depthScale: number): number {
  if (depthScale <= 0) return SURFACE;
  return Math.max(0.5, SURFACE - (Math.max(depthKm, 0) / EARTH_RADIUS_KM) * depthScale);
}

/** Radio visible del marcador (unidades del globo): más grande que la escala base para que se lea en pantallas pequeñas. */
function markSize(mag: number): number {
  return Math.max(0.0085, magRadius(mag) * 1.7);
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
  meshRef,
}: {
  borders: boolean;
  graticule: boolean;
  volumetric: boolean;
  quakes: Quake[];
  depthScale: number;
  onSelect: (q: Quake | null) => void;
  meshRef: React.RefObject<Mesh | null>;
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
      const radiusPx = Math.max(16, markSize(q.mag) * zs * pxPerUnit * 1.5);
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
      ref={meshRef}
      onClick={(e) => {
        if (e.delta > 4) return; // fue un arrastre, no un clic
        e.stopPropagation();
        pick(e.pointer.x, e.pointer.y);
      }}
    >
      <sphereGeometry args={[GLOBE_RADIUS, 128, 64]} />
      <meshLambertMaterial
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
      gl_FragColor = vec4(0.30, 0.62, 0.92, 1.0) * intensity * 0.85;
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
      <mesh scale={1.12} material={atmosphereMaterial} renderOrder={2} raycast={() => null}>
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
        const r = markSize(q.mag) * zs;
        latLonToVec3(q.lat, q.lon, markerRadius(q.depth, depthScale), dummy.position);
        dummy.scale.setScalar(r);
        dummy.updateMatrix();
        c.setMatrixAt(i, dummy.matrix);
        // resplandor: M ≥ 3.5 (más amplio en los mayores); los menores no lo llevan para no saturar secuencias densas
        dummy.scale.setScalar(q.mag >= 5 ? r * 3.1 : q.mag >= 3.5 ? r * 2.3 : 0);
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
        <meshBasicMaterial transparent opacity={0.16} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <instancedMesh key={`c${cap}`} ref={core} args={[undefined, undefined, cap]} raycast={noRaycast} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 10]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** Luz frontal: sigue a la cámara y da volumen a la esfera (borde más oscuro que el centro). */
function Headlight() {
  const light = useRef<DirectionalLight>(null);
  useFrame(({ camera }) => {
    const l = light.current;
    if (!l) return;
    l.position.copy(camera.position).add(new Vector3(-0.6, 0.8, 0).applyQuaternion(camera.quaternion));
  });
  return (
    <>
      <ambientLight intensity={0.55} />
      <directionalLight ref={light} intensity={0.75} />
    </>
  );
}

/** Ondas expansivas sobre los sismos M ≥ 5 (los 10 mayores del periodo visible). */
function Pulses({ quakes, depthScale }: { quakes: Quake[]; depthScale: number }) {
  const top = useMemo(() => [...quakes].filter((q) => q.mag >= 5).sort((a, b) => b.mag - a.mag).slice(0, 10), [quakes]);
  const refs = useRef<Array<Mesh | null>>([]);
  const items = useMemo(
    () =>
      top.flatMap((q) => {
        const pos = latLonToVec3(q.lat, q.lon, markerRadius(q.depth, depthScale) + 0.0008);
        const quat = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), latLonToVec3(q.lat, q.lon, 1).normalize());
        const color = depthColor(q.depth, new Color());
        return [0, 0.5].map((phase) => ({ q, pos, quat, color, phase }));
      }),
    [top, depthScale],
  );

  useFrame(({ clock, camera }) => {
    const zs = Math.max(0.4, zoomFactor(camera.position.length()));
    items.forEach((it, i) => {
      const m = refs.current[i];
      if (!m) return;
      const t = (clock.elapsedTime / 2.4 + it.phase) % 1;
      const s = markSize(it.q.mag) * zs * (1.4 + t * 7);
      m.scale.set(s, s, s);
      (m.material as { opacity: number }).opacity = (1 - t) * 0.75;
      m.visible = depthScale > 0 || it.pos.dot(camera.position) > 1;
    });
  });

  return (
    <group>
      {items.map((it, i) => (
        <mesh key={`${it.q.id}-${it.phase}`} ref={(el) => (refs.current[i] = el)} position={it.pos} quaternion={it.quat} raycast={() => null} renderOrder={4}>
          <ringGeometry args={[0.9, 1, 48]} />
          <meshBasicMaterial color={it.color} transparent depthWrite={false} toneMapped={false} side={2} />
        </mesh>
      ))}
    </group>
  );
}

const shortPlace = (place: string) => {
  const p = place.includes(' of ') ? place.split(' of ').slice(1).join(' of ') : place;
  return p.length > 26 ? `${p.slice(0, 25)}…` : p;
};

/** Etiquetas de los 4 mayores sismos (solo si miran hacia la cámara). */
function Labels({ quakes, earth, depthScale }: { quakes: Quake[]; earth: React.RefObject<Mesh | null>; depthScale: number }) {
  const top = useMemo(() => [...quakes].filter((q) => q.mag >= 5).sort((a, b) => b.mag - a.mag).slice(0, 4), [quakes]);
  if (depthScale > 0) return null;
  return (
    <group>
      {top.map((q) => (
        <Html key={q.id} position={latLonToVec3(q.lat, q.lon, SURFACE + 0.004)} occlude={[earth as React.RefObject<Object3D>]} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="qlabel">
            <b>M{q.mag.toFixed(1)}</b> {shortPlace(q.place)}
          </div>
        </Html>
      ))}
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
  const base = Math.max(markSize(quake.mag) * 2.2, 0.024);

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

function CameraRig({ focus, zoom, autoRotate }: { focus: FocusTarget; zoom: { dir: 1 | -1; token: number }; autoRotate: boolean }) {
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null;
  const camera = useThree((s) => s.camera);
  const dest = useRef<Vector3 | null>(null);

  useEffect(() => {
    dest.current = latLonToVec3(focus.lat, focus.lon, focus.distance);
    if (controls) controls.target.set(0, 0, 0);
  }, [focus, controls]);

  useEffect(() => {
    if (zoom.token === 0) return;
    const len = Math.min(8, Math.max(1.15, camera.position.length() * (zoom.dir > 0 ? 0.66 : 1.5)));
    dest.current = camera.position.clone().setLength(len);
  }, [zoom, camera]);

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

/** Mapa de calor de la anomalía de temperatura superficial del mar del mes indicado. */
function SeaTemp({ month }: { month: number }) {
  const grid = useRef<Int8Array | null>(null);
  const tex = useRef<CanvasTexture | null>(null);
  const matRef = useRef<MeshBasicMaterial>(null);
  const apply = useCallback(() => {
    if (!grid.current || !matRef.current) return;
    tex.current = buildSstTexture(grid.current, month, tex.current ?? undefined);
    if (matRef.current.map !== tex.current) {
      matRef.current.map = tex.current;
      matRef.current.needsUpdate = true;
    }
  }, [month]);
  useEffect(() => {
    let alive = true;
    loadSst()
      .then((g) => {
        if (!alive) return;
        grid.current = g;
        apply();
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [apply]);
  return (
    <mesh renderOrder={1}>
      <sphereGeometry args={[GLOBE_RADIUS * 1.0014, 128, 64]} />
      <meshBasicMaterial ref={matRef} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function CameraPins({ cams, activeId, earth, onPick }: { cams: LiveCamera[]; activeId: string | null; earth: React.RefObject<Mesh | null>; onPick: (id: string) => void }) {
  return (
    <>
      {cams.map((c) => (
        <Html key={c.id} position={latLonToVec3(c.lat, c.lon, 1.014)} occlude={[earth as React.RefObject<Object3D>]} zIndexRange={[7, 0]}>
          <button type="button" className={`cam-pin${c.id === activeId ? ' on' : ''}`} onClick={() => onPick(c.id)} aria-label={`Cámara en vivo: ${c.name}`} title={c.name}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <path d="M4 7h10a2 2 0 0 1 2 2v1.5l4-2.5v8l-4-2.5V15a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z" fill="currentColor" />
            </svg>
          </button>
        </Html>
      ))}
    </>
  );
}

function HazardPins({ items, activeId, earth, onPick }: { items: Hazard[]; activeId: string | null; earth: React.RefObject<Mesh | null>; onPick: (id: string) => void }) {
  return (
    <>
      {items.map((h) => (
        <Html key={h.id} position={latLonToVec3(h.lat, h.lon, 1.012)} occlude={[earth as React.RefObject<Object3D>]} zIndexRange={[6, 0]}>
          <button
            type="button"
            className={`hz-pin${h.id === activeId ? ' on' : ''}`}
            style={{ borderColor: ALERT_COLOR[h.alert], color: ALERT_COLOR[h.alert] }}
            onClick={() => onPick(h.id)}
            aria-label={`${HAZARD_LABEL[h.type]}: ${h.name}`}
            title={`${HAZARD_LABEL[h.type]} · ${h.name}`}
          >
            {HAZARD_GLYPH[h.type]}
          </button>
        </Html>
      ))}
    </>
  );
}

function OutbreakPins({ items, activeKey, earth, onPick }: { items: Outbreak[]; activeKey: string | null; earth: React.RefObject<Mesh | null>; onPick: (key: string) => void }) {
  return (
    <>
      {items.map((o) => (
        <Html key={o.id} position={latLonToVec3(o.lat, o.lon, 1.012)} occlude={[earth as React.RefObject<Object3D>]} zIndexRange={[6, 0]}>
          <button
            type="button"
            className={`hz-pin${`outbreak:${o.id}` === activeKey ? ' on' : ''}`}
            style={{ borderColor: OUTBREAK_COLOR, color: OUTBREAK_COLOR }}
            onClick={() => onPick(`outbreak:${o.id}`)}
            aria-label={`Brote: ${o.disease}, ${o.country}`}
            title={`${o.disease} · ${o.country}`}
          >
            B
          </button>
        </Html>
      ))}
    </>
  );
}

interface Dot {
  key: string;
  lat: number;
  lon: number;
  color: string;
}

/** Puntos instanciados sobre el globo (cientos sin coste); el clic devuelve la clave del punto. */
function Dots({ items, radius = 0.011, onPick }: { items: Dot[]; radius?: number; onPick: (key: string) => void }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    const c = new Color();
    items.forEach((p, i) => {
      o.position.copy(latLonToVec3(p.lat, p.lon, 1.006));
      o.lookAt(0, 0, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set(p.color));
    });
    m.count = items.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[undefined, undefined, Math.max(items.length, 1)]}
      frustumCulled={false}
      onClick={(e) => {
        if (e.instanceId == null) return;
        e.stopPropagation();
        onPick(items[e.instanceId].key);
      }}
    >
      <circleGeometry args={[radius, 14]} />
      <meshBasicMaterial side={DoubleSide} toneMapped={false} />
    </instancedMesh>
  );
}

/** Región Niño 3.4 (5°N–5°S, 170°W–120°W) coloreada por la fase del índice en el instante mostrado. */
/** Marca persistente del punto elegido: aro pulsante y halo, siempre visible mientras la ficha está abierta. */
function PointRing({ lat, lon, color }: { lat: number; lon: number; color: string }) {
  const a = useRef<Mesh>(null);
  const b = useRef<Mesh>(null);
  const pos = useMemo(() => latLonToVec3(lat, lon, 1.008), [lat, lon]);
  const normal = useMemo(() => latLonToVec3(lat, lon, 1), [lat, lon]);
  const quat = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), normal), [normal]);
  useFrame(({ clock, camera }) => {
    const zs = Math.max(0.4, zoomFactor(camera.position.length()));
    const t = clock.elapsedTime;
    const vis = normal.dot(camera.position) > 1;
    if (a.current) {
      const s = 0.045 * zs * (1 + 0.12 * Math.sin(t * 4));
      a.current.scale.set(s, s, s);
      a.current.visible = vis;
    }
    if (b.current) {
      const k = (t % 1.6) / 1.6;
      const s = 0.04 * zs * (1 + k * 2.2);
      b.current.scale.set(s, s, s);
      (b.current.material as MeshBasicMaterial).opacity = 0.7 * (1 - k);
      b.current.visible = vis;
    }
  });
  return (
    <group>
      <mesh ref={a} position={pos} quaternion={quat} renderOrder={11}>
        <ringGeometry args={[0.8, 1, 40]} />
        <meshBasicMaterial color="#ffffff" side={2} transparent opacity={1} toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
      <mesh ref={b} position={pos} quaternion={quat} renderOrder={10}>
        <ringGeometry args={[0.9, 1, 40]} />
        <meshBasicMaterial color={color} side={2} transparent opacity={0.7} toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Región Niño 1+2 (0–10° S, 90–80° O), frente a Perú y Ecuador: zona de seguimiento del Niño Costero. */
function Nino12Box({ earth }: { earth: React.RefObject<Mesh | null> }) {
  const geo = useMemo(() => {
    const pos: number[] = [];
    const idx: number[] = [];
    const n = 12;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const v = new Vector3();
        latLonToVec3(-(10 * i) / n, -90 + (10 * j) / n, 1.005, v);
        pos.push(v.x, v.y, v.z);
      }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const a = i * (n + 1) + j;
        idx.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    return g;
  }, []);
  const edge = useMemo(() => {
    const pts: Vector3[] = [];
    const add = (la: number, lo: number) => pts.push(latLonToVec3(la, lo, 1.007));
    for (let k = 0; k <= 10; k++) add(0, -90 + k);
    for (let k = 0; k <= 10; k++) add(-k, -80);
    for (let k = 0; k <= 10; k++) add(-10, -80 - k);
    for (let k = 0; k <= 10; k++) add(-10 + k, -90);
    return pts;
  }, []);
  return (
    <>
      <mesh geometry={geo} renderOrder={2}>
        <meshBasicMaterial color="#ff5a36" transparent opacity={0.28} depthWrite={false} side={DoubleSide} toneMapped={false} />
      </mesh>
      <Line points={edge} color="#ff7a52" lineWidth={1.4} transparent opacity={0.9} />
      <Html position={latLonToVec3(-5, -85, 1.02)} occlude={[earth as React.RefObject<Object3D>]} zIndexRange={[5, 0]}>
        <div className="nino12-tag">Niño 1+2 · El Niño Costero</div>
      </Html>
    </>
  );
}

function EnsoOverlay({ value, label, earth }: { value: number; label: string; earth: React.RefObject<Mesh | null> }) {
  const phase = phaseOfValue(value)!;
  const geo = useMemo(() => {
    const nLat = 10;
    const nLon = 50;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= nLat; i++)
      for (let j = 0; j <= nLon; j++) {
        const v = new Vector3();
        latLonToVec3(5 - (10 * i) / nLat, -170 + (50 * j) / nLon, 1.006, v);
        pos.push(v.x, v.y, v.z);
        uv.push(j / nLon, 1 - i / nLat);
      }
    for (let i = 0; i < nLat; i++)
      for (let j = 0; j < nLon; j++) {
        const a = i * (nLon + 1) + j;
        idx.push(a, a + nLon + 1, a + 1, a + 1, a + nLon + 1, a + nLon + 2);
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx);
    return g;
  }, []);
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const img = x.createImageData(64, 64);
    const sm = (t: number) => Math.min(1, Math.max(0, t)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, t)));
    for (let py = 0; py < 64; py++)
      for (let px = 0; px < 64; px++) {
        const a = sm(Math.min(px, 63 - px) / 18) * sm(Math.min(py, 63 - py) / 14);
        const o = (py * 64 + px) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
        img.data[o + 3] = Math.round(a * 255);
      }
    x.putImageData(img, 0, 0);
    return new CanvasTexture(c);
  }, []);
  const mat = useMemo(() => new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }), [tex]);
  useEffect(() => {
    mat.color.set(PHASE_COLOR[phase]);
    mat.opacity = phase === 'neutro' ? 0.35 : 0.45 + 0.55 * Math.min(1, Math.abs(value) / 2.5);
  }, [mat, phase, value]);
  return (
    <>
      <mesh geometry={geo} material={mat} renderOrder={2} />
      <Html position={latLonToVec3(0, -145, 1.012)} occlude={[earth as React.RefObject<Object3D>]} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
        <div className="enso-tag" style={{ borderColor: PHASE_COLOR[phase] }}>
          Niño 3.4 · {PHASE_LABEL[phase]} {label} {value > 0 ? '+' : ''}
          {value.toFixed(1)} °C
        </div>
      </Html>
    </>
  );
}

const NO_QUAKES: Quake[] = [];

export function Globe({ clusterMarks, quakes, capacity, refTime, windowMs, selected, focus, zoom, layers, enso, sstMonth, outbreaks, nuclear, mysteries, pointKey, onPoint, hazards, hazardId, onHazard, cams, camId, onCamera, indexLabel, onSelect }: GlobeProps) {
  const earthRef = useRef<Mesh>(null);
  const initial = useMemo(() => latLonToVec3(focus.lat, focus.lon, focus.distance).toArray(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const volumetric = layers.depthScale > 0;
  const seismic = layers.seismic;
  const nuclearDots = useMemo<Dot[]>(() => nuclear.map((p) => ({ key: `nuclear:${p.id}`, lat: p.lat, lon: p.lon, color: NUCLEAR_COLOR[p.status] })), [nuclear]);
  const mysteryDots = useMemo<Dot[]>(() => {
    const on = { cryptid: layers.cryptid, oopart: layers.oopart, place: layers.place, energy: layers.energy, cult: layers.cult };
    return mysteries.filter((m) => on[m.kind]).map((m) => ({ key: `mystery:${m.id}`, lat: m.lat, lon: m.lon, color: KIND_COLOR[m.kind] }));
  }, [mysteries, layers.cryptid, layers.oopart, layers.place, layers.energy, layers.cult]);
  const pointTarget = useMemo(() => {
    if (!pointKey) return null;
    if (pointKey.startsWith('outbreak:')) {
      const o = outbreaks.find((x) => `outbreak:${x.id}` === pointKey);
      return o ? { lat: o.lat, lon: o.lon, color: OUTBREAK_COLOR } : null;
    }
    const d = [...nuclearDots, ...mysteryDots].find((x) => x.key === pointKey);
    return d ? { lat: d.lat, lon: d.lon, color: d.color } : null;
  }, [pointKey, outbreaks, nuclearDots, mysteryDots]);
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
        quakes={seismic ? quakes : NO_QUAKES}
        depthScale={layers.depthScale}
        onSelect={onSelect}
        meshRef={earthRef}
      />
      <Headlight />
      {layers.atmosphere && <Atmosphere volumetric={volumetric} />}
      {hazards.length > 0 && <HazardPins items={hazards} activeId={hazardId} earth={earthRef} onPick={onHazard} />}
      {layers.outbreaks && outbreaks.length > 0 && <OutbreakPins items={outbreaks} activeKey={pointKey} earth={earthRef} onPick={onPoint} />}
      {layers.nuclear && <Dots items={nuclearDots} onPick={onPoint} />}
      {mysteryDots.length > 0 && <Dots items={mysteryDots} radius={0.017} onPick={onPoint} />}
      {pointTarget && <PointRing lat={pointTarget.lat} lon={pointTarget.lon} color={pointTarget.color} />}
      {layers.cameras && <CameraPins cams={cams} activeId={camId} earth={earthRef} onPick={onCamera} />}
      {layers.sst && <SeaTemp month={sstMonth} />}
      {layers.nino12 && <Nino12Box earth={earthRef} />}
      {layers.enso && enso !== null && <EnsoOverlay value={enso} label={indexLabel} earth={earthRef} />}
      <PlateLines ring={layers.ring} plates={layers.plates} />
      {seismic && <Quakes quakes={quakes} capacity={capacity} refTime={refTime} windowMs={windowMs} depthScale={layers.depthScale} />}
      {seismic && <Pulses quakes={quakes} depthScale={layers.depthScale} />}
      {seismic && <Labels quakes={quakes} earth={earthRef} depthScale={layers.depthScale} />}
      {seismic && <ClusterRings marks={clusterMarks} />}
      {seismic && selected && <SelectionRing quake={selected} depthScale={layers.depthScale} />}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={1.12}
        maxDistance={9}
        rotateSpeed={0.55}
        zoomSpeed={0.7}
        enablePan={false}
      />
      <CameraRig focus={focus} zoom={zoom} autoRotate={layers.autoRotate && !selected} />
    </Canvas>
  );
}
