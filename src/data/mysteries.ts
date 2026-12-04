/**
 * Capas de "misterios y folclore". Lista curada a mano: no es un feed en vivo.
 * Cada entrada declara su estatus (verdad documentada, fenómeno medido, folclore sin verificar o explicado) y enlaza a su fuente.
 * No se dibujan radios de acción: no existe una medida con fuente para ellos.
 */
export type MysteryKind = 'cryptid' | 'oopart' | 'place' | 'energy' | 'cult';

export type Verdict = 'medido' | 'historico' | 'folclore' | 'explicado' | 'disputado' | 'creencia';

export interface Mystery {
  id: string;
  kind: MysteryKind;
  name: string;
  place: string;
  lat: number;
  lon: number;
  /** año o periodo, si aplica */
  when?: string;
  text: string;
  verdict: Verdict;
  url: string;
  /** la ubicación es aproximada (área o región, no un punto exacto) */
  approx?: boolean;
}

export const KIND_LABEL: Record<MysteryKind, string> = {
  cryptid: 'Criptido',
  oopart: 'Objeto fuera de lugar',
  place: 'Lugar misterioso',
  energy: 'Lugar energético o portal (creencia popular)',
  cult: 'Secta o culto (hecho histórico)',
};
export const KIND_COLOR: Record<MysteryKind, string> = { cryptid: '#34d399', oopart: '#f472b6', place: '#60a5fa', energy: '#fbbf24', cult: '#f87171' };
export const VERDICT_LABEL: Record<Verdict, string> = {
  medido: 'Fenómeno real, medido',
  historico: 'Hecho histórico documentado',
  folclore: 'Folclore o avistamientos sin verificar',
  explicado: 'Falsificación o explicado por la ciencia',
  disputado: 'Interpretación disputada',
  creencia: 'Creencia popular / New Age, sin medición que la respalde',
};

const W = (t: string) => `https://en.wikipedia.org/wiki/${t}`;

export const MYSTERIES: Mystery[] = [
  // ── Criptidos ──
  { id: 'c-ness', kind: 'cryptid', name: 'Monstruo del Lago Ness', place: 'Loch Ness, Escocia', lat: 57.3, lon: -4.45, text: 'Criatura acuática atribuida al lago desde el siglo XX; las búsquedas con sonar y ADN no la han confirmado.', verdict: 'folclore', url: W('Loch_Ness_Monster') },
  { id: 'c-mothman', kind: 'cryptid', name: 'Mothman', place: 'Point Pleasant, Virginia Occidental, EE. UU.', lat: 38.8575, lon: -82.1286, when: '1966–67', text: 'Figura alada reportada por testigos locales en 1966 y 1967.', verdict: 'folclore', url: W('Mothman') },
  { id: 'c-jersey', kind: 'cryptid', name: 'Diablo de Jersey', place: 'Pine Barrens, Nueva Jersey, EE. UU.', lat: 39.75, lon: -74.75, text: 'Leyenda regional de una criatura alada de los bosques de Pine Barrens.', verdict: 'folclore', url: W('Jersey_Devil'), approx: true },
  { id: 'c-chupa', kind: 'cryptid', name: 'Chupacabras', place: 'Canóvanas, Puerto Rico', lat: 18.379, lon: -65.901, when: '1995', text: 'Nació de reportes de animales muertos en Puerto Rico en 1995 y se difundió por América.', verdict: 'folclore', url: W('Chupacabra') },
  { id: 'c-ogopogo', kind: 'cryptid', name: 'Ogopogo', place: 'Lago Okanagan, Canadá', lat: 49.911, lon: -119.5125, text: 'Serpiente lacustre del folclore del lago Okanagan.', verdict: 'folclore', url: W('Ogopogo') },
  { id: 'c-champ', kind: 'cryptid', name: 'Champ', place: 'Lago Champlain, EE. UU. y Canadá', lat: 44.53, lon: -73.33, text: 'Criatura lacustre reportada en el lago Champlain.', verdict: 'folclore', url: W('Champ_(folklore)') },
  { id: 'c-yeti', kind: 'cryptid', name: 'Yeti', place: 'Himalaya', lat: 27.988, lon: 86.925, text: 'Criatura de las montañas del Himalaya en el folclore regional; las huellas y restos analizados correspondieron a animales conocidos.', verdict: 'folclore', url: W('Yeti'), approx: true },
  { id: 'c-bigfoot', kind: 'cryptid', name: 'Bigfoot / Sasquatch', place: 'Willow Creek, California, EE. UU.', lat: 40.939, lon: -123.631, text: 'Criatura bípeda de los bosques del noroeste de Norteamérica; sin restos físicos verificados.', verdict: 'folclore', url: W('Bigfoot'), approx: true },
  { id: 'c-mokele', kind: 'cryptid', name: 'Mokele-mbembe', place: 'Lago Télé, República del Congo', lat: 1.35, lon: 17.15, text: 'Animal descrito en relatos de la cuenca del Congo; las expediciones no hallaron pruebas.', verdict: 'folclore', url: W('Mokele-mbembe'), approx: true },
  { id: 'c-bodmin', kind: 'cryptid', name: 'Bestia de Bodmin', place: 'Bodmin Moor, Inglaterra', lat: 50.55, lon: -4.6, text: 'Gran felino reportado en el páramo de Bodmin.', verdict: 'folclore', url: W('Beast_of_Bodmin_Moor'), approx: true },
  { id: 'c-flatwoods', kind: 'cryptid', name: 'Monstruo de Flatwoods', place: 'Flatwoods, Virginia Occidental, EE. UU.', lat: 38.72, lon: -80.65, when: '1952', text: 'Figura reportada por testigos tras ver un objeto luminoso en 1952.', verdict: 'folclore', url: W('Flatwoods_monster') },
  { id: 'c-frog', kind: 'cryptid', name: 'Hombre rana de Loveland', place: 'Loveland, Ohio, EE. UU.', lat: 39.27, lon: -84.26, text: 'Humanoide anfibio reportado cerca del río Little Miami.', verdict: 'folclore', url: W('Loveland_Frogman') },
  { id: 'c-nahuelito', kind: 'cryptid', name: 'Nahuelito', place: 'Lago Nahuel Huapi, Argentina', lat: -41.0, lon: -71.5, text: 'Criatura lacustre reportada en la Patagonia argentina.', verdict: 'folclore', url: W('Nahuelito'), approx: true },
  { id: 'c-pendek', kind: 'cryptid', name: 'Orang pendek', place: 'Sumatra, Indonesia', lat: -2.0, lon: 101.5, text: 'Primate bípedo pequeño de relatos de Sumatra.', verdict: 'folclore', url: W('Orang_Pendek'), approx: true },
  { id: 'c-skunk', kind: 'cryptid', name: 'Skunk ape', place: 'Myakka, Florida, EE. UU.', lat: 27.23, lon: -82.31, text: 'Versión floridana del Bigfoot.', verdict: 'folclore', url: W('Skunk_ape'), approx: true },
  { id: 'c-cadbo', kind: 'cryptid', name: 'Cadborosaurus', place: 'Bahía Cadboro, Canadá', lat: 48.46, lon: -123.29, text: 'Serpiente marina reportada en la costa del Pacífico canadiense.', verdict: 'folclore', url: W('Cadborosaurus') },
  { id: 'c-worm', kind: 'cryptid', name: 'Gusano de la muerte de Mongolia', place: 'Desierto de Gobi', lat: 42.5, lon: 105.0, text: 'Criatura del folclore del Gobi.', verdict: 'folclore', url: W('Mongolian_death_worm'), approx: true },

  // ── Objetos fuera de lugar ──
  { id: 'o-antikythera', kind: 'oopart', name: 'Mecanismo de Anticitera', place: 'Anticitera, Grecia', lat: 35.867, lon: 23.3, text: 'Mecanismo de engranajes griego antiguo recuperado de un naufragio; la investigación lo identifica como un instrumento astronómico de su época.', verdict: 'explicado', url: W('Antikythera_mechanism') },
  { id: 'o-baghdad', kind: 'oopart', name: 'Batería de Bagdad', place: 'Khujut Rabu, Irak', lat: 33.09, lon: 44.58, text: 'Jarra de cerámica con cilindro de cobre y varilla de hierro; su uso como pila eléctrica no está demostrado.', verdict: 'disputado', url: W('Baghdad_Battery'), approx: true },
  { id: 'o-pumapunku', kind: 'oopart', name: 'Pumapunku', place: 'Tiwanaku, Bolivia', lat: -16.562, lon: -68.68, text: 'Complejo de bloques de piedra muy trabajados; la arqueología lo atribuye a la cultura tiwanaku.', verdict: 'explicado', url: W('Pumapunku') },
  { id: 'o-ica', kind: 'oopart', name: 'Piedras de Ica', place: 'Ica, Perú', lat: -14.067, lon: -75.733, text: 'Piedras grabadas con escenas de dinosaurios y cirugías; los especialistas las consideran falsificaciones.', verdict: 'explicado', url: W('Ica_stones') },
  { id: 'o-piri', kind: 'oopart', name: 'Mapa de Piri Reis', place: 'Palacio de Topkapı, Estambul', lat: 41.013, lon: 28.984, when: '1513', text: 'Mapa otomano del Atlántico; la tesis de que muestra la Antártida no es aceptada por los historiadores.', verdict: 'explicado', url: W('Piri_Reis_map') },
  { id: 'o-dendera', kind: 'oopart', name: 'Relieve de Dendera', place: 'Dendera, Egipto', lat: 26.1419, lon: 32.6702, text: 'Relieve que algunos leen como una bombilla; los egiptólogos lo interpretan como simbolismo religioso.', verdict: 'explicado', url: W('Dendera_light') },
  { id: 'o-coso', kind: 'oopart', name: 'Objeto de Coso', place: 'Olancha, California, EE. UU.', lat: 36.28, lon: -118.005, when: '1961', text: 'Concreción hallada en 1961 con un objeto interior identificado como una bujía moderna.', verdict: 'explicado', url: W('Coso_artifact') },
  { id: 'o-hammer', kind: 'oopart', name: 'Martillo de London', place: 'London, Texas, EE. UU.', lat: 30.677, lon: -99.576, text: 'Martillo hallado dentro de una roca; se explica como una herramienta moderna cubierta por mineral.', verdict: 'explicado', url: W('London_Hammer'), approx: true },
  { id: 'o-klerksdorp', kind: 'oopart', name: 'Esferas de Klerksdorp', place: 'Klerksdorp, Sudáfrica', lat: -26.867, lon: 26.667, text: 'Esferas de mineral halladas en una mina; se explican como formaciones naturales (concreciones).', verdict: 'explicado', url: W('Klerksdorp_sphere'), approx: true },
  { id: 'o-spheres', kind: 'oopart', name: 'Esferas de piedra de Costa Rica', place: 'Delta del Diquís, Costa Rica', lat: 8.96, lon: -83.47, text: 'Esferas talladas por la cultura Diquís; el sitio es Patrimonio Mundial de la UNESCO.', verdict: 'historico', url: W('Stone_spheres_of_Costa_Rica'), approx: true },
  { id: 'o-voynich', kind: 'oopart', name: 'Manuscrito Voynich', place: 'Villa Mondragone, Frascati, Italia', lat: 41.817, lon: 12.683, text: 'Manuscrito del siglo XV escrito en un sistema que nadie ha descifrado; adquirido por Wilfrid Voynich en 1912.', verdict: 'disputado', url: W('Voynich_manuscript'), approx: true },
  { id: 'o-delhi', kind: 'oopart', name: 'Pilar de hierro de Delhi', place: 'Delhi, India', lat: 28.5247, lon: 77.1851, text: 'Pilar de hierro antiguo que casi no se oxida; la metalurgia lo explica por una capa protectora.', verdict: 'explicado', url: W('Iron_pillar_of_Delhi') },
  { id: 'o-kensington', kind: 'oopart', name: 'Piedra rúnica de Kensington', place: 'Kensington, Minnesota, EE. UU.', lat: 45.813, lon: -95.672, when: '1898', text: 'Piedra con runas hallada en 1898; la mayoría de los especialistas la considera una falsificación.', verdict: 'explicado', url: W('Kensington_Runestone') },

  // ── Lugares misteriosos ──
  { id: 'p-bermuda', kind: 'place', name: 'Triángulo de las Bermudas', place: 'Atlántico Norte (Miami, Bermudas, Puerto Rico)', lat: 25.0, lon: -71.0, text: 'Zona de naufragios y desapariciones famosas; los registros de aseguradoras y guardacostas no muestran más pérdidas que otras rutas muy transitadas.', verdict: 'explicado', url: W('Bermuda_Triangle'), approx: true },
  { id: 'p-dragon', kind: 'place', name: 'Mar del Diablo / Triángulo del Dragón', place: 'Mar de Filipinas, al sur de Japón', lat: 31.0, lon: 140.0, text: 'Zona del Pacífico a la que se atribuyen desapariciones de barcos.', verdict: 'folclore', url: W('Devil%27s_Sea'), approx: true },
  { id: 'p-saa', kind: 'place', name: 'Anomalía del Atlántico Sur', place: 'Sudamérica y Atlántico Sur', lat: -30.0, lon: -50.0, text: 'Región donde el campo magnético terrestre es más débil y los satélites reciben más radiación; está medida por agencias espaciales.', verdict: 'medido', url: W('South_Atlantic_Anomaly'), approx: true },
  { id: 'p-kursk', kind: 'place', name: 'Anomalía magnética de Kursk', place: 'Rusia', lat: 51.73, lon: 36.19, text: 'Gran yacimiento de mineral de hierro que altera la brújula en la zona.', verdict: 'medido', url: W('Kursk_Magnetic_Anomaly'), approx: true },
  { id: 'p-bangui', kind: 'place', name: 'Anomalía magnética de Bangui', place: 'República Centroafricana', lat: 5.5, lon: 18.5, text: 'Una de las mayores anomalías magnéticas de la corteza terrestre, medida desde satélite.', verdict: 'medido', url: W('Bangui_magnetic_anomaly'), approx: true },
  { id: 'p-hudson', kind: 'place', name: 'Anomalía de gravedad de la bahía de Hudson', place: 'Canadá', lat: 60.0, lon: -85.0, text: 'Región con gravedad algo menor al promedio, medida por satélite y vinculada al rebote de la corteza tras la glaciación.', verdict: 'medido', url: W('Hudson_Bay'), approx: true },
  { id: 'p-silence', kind: 'place', name: 'Zona del Silencio', place: 'Mapimí, México', lat: 26.7, lon: -103.8, text: 'Se dice que allí fallan las señales de radio; no hay mediciones que lo confirmen. Es una reserva de la biosfera.', verdict: 'folclore', url: W('Zone_of_Silence'), approx: true },
  { id: 'p-hessdalen', kind: 'place', name: 'Luces de Hessdalen', place: 'Hessdalen, Noruega', lat: 62.8, lon: 11.2, text: 'Luces observadas en el valle desde hace décadas y estudiadas con instrumentos; su causa no está establecida.', verdict: 'disputado', url: W('Hessdalen_light') },
  { id: 'p-marfa', kind: 'place', name: 'Luces de Marfa', place: 'Marfa, Texas, EE. UU.', lat: 30.31, lon: -104.02, text: 'Luces nocturnas vistas en el desierto; estudios las atribuyen a faros de vehículos.', verdict: 'explicado', url: W('Marfa_lights') },
  { id: 'p-maghill', kind: 'place', name: 'Colina magnética de Moncton', place: 'Nuevo Brunswick, Canadá', lat: 46.12, lon: -64.85, text: 'Cuesta donde los autos parecen subir solos; se debe a una ilusión óptica del terreno.', verdict: 'explicado', url: W('Magnetic_Hill,_New_Brunswick'), approx: true },
  { id: 'p-mystery', kind: 'place', name: 'Mystery Spot', place: 'Santa Cruz, California, EE. UU.', lat: 37.0155, lon: -122.0014, text: 'Atracción turística donde la gravedad parece alterada; son ilusiones por la inclinación del lugar.', verdict: 'explicado', url: W('Mystery_Spot') },
  { id: 'p-area51', kind: 'place', name: 'Área 51', place: 'Nevada, EE. UU.', lat: 37.2431, lon: -115.793, text: 'Base militar cuya existencia el gobierno de EE. UU. reconoció en 2013; los mitos de OVNI no tienen pruebas.', verdict: 'historico', url: W('Area_51') },

  // ── Lugares energéticos y portales: creencia popular, no mediciones ──
  { id: 'e-sedona', kind: 'energy', name: 'Vórtices de Sedona', place: 'Sedona, Arizona, EE. UU.', lat: 34.8697, lon: -111.761, text: 'Formaciones rocosas que el turismo espiritual presenta como centros de energía; no hay medición física que lo confirme.', verdict: 'creencia', url: W('Sedona,_Arizona'), approx: true },
  { id: 'e-shasta', kind: 'energy', name: 'Monte Shasta', place: 'California, EE. UU.', lat: 41.4092, lon: -122.1949, text: 'Montaña asociada en la cultura New Age con presencias y portales; es un volcán activo.', verdict: 'creencia', url: W('Mount_Shasta'), approx: true },
  { id: 'e-glaston', kind: 'energy', name: 'Glastonbury Tor', place: 'Somerset, Inglaterra', lat: 51.1443, lon: -2.6985, text: 'Colina vinculada a leyendas artúricas y a supuestas líneas de energía (ley lines), una idea sin respaldo científico.', verdict: 'creencia', url: W('Glastonbury_Tor'), approx: true },
  { id: 'e-stonehenge', kind: 'energy', name: 'Stonehenge', place: 'Wiltshire, Inglaterra', lat: 51.1789, lon: -1.8262, text: 'Monumento neolítico; la arqueología lo estudia como sitio ceremonial y astronómico, y la cultura popular le atribuye energías.', verdict: 'creencia', url: W('Stonehenge') },
  { id: 'e-giza', kind: 'energy', name: 'Gran Pirámide de Giza', place: 'Giza, Egipto', lat: 29.9792, lon: 31.1342, text: 'Tumba real del Reino Antiguo; las teorías de energía piramidal no tienen respaldo experimental.', verdict: 'creencia', url: W('Great_Pyramid_of_Giza') },
  { id: 'e-machu', kind: 'energy', name: 'Machu Picchu', place: 'Cusco, Perú', lat: -13.1631, lon: -72.545, text: 'Ciudad inca considerada por el turismo místico un lugar de gran energía; es Patrimonio Mundial de la UNESCO.', verdict: 'creencia', url: W('Machu_Picchu') },
  { id: 'e-teotihuacan', kind: 'energy', name: 'Teotihuacán', place: 'Estado de México, México', lat: 19.6925, lon: -98.8438, text: 'Antigua ciudad mesoamericana donde se celebran rituales de equinoccio ligados a la idea de recarga de energía.', verdict: 'creencia', url: W('Teotihuacan') },
  { id: 'e-uluru', kind: 'energy', name: 'Uluru', place: 'Territorio del Norte, Australia', lat: -25.3444, lon: 131.0369, text: 'Lugar sagrado del pueblo anangu; la cultura popular externa también lo vincula con energía telúrica.', verdict: 'creencia', url: W('Uluru') },
  { id: 'e-kailash', kind: 'energy', name: 'Monte Kailash', place: 'Tíbet', lat: 31.0675, lon: 81.3119, text: 'Montaña sagrada para el hinduismo, budismo, jainismo y bon; algunas corrientes la llaman eje del mundo.', verdict: 'creencia', url: W('Mount_Kailash') },
  { id: 'e-uritorco', kind: 'energy', name: 'Cerro Uritorco', place: 'Capilla del Monte, Argentina', lat: -30.8458, lon: -64.4667, text: 'Cerro asociado en la cultura popular argentina con OVNI y portales; no hay pruebas.', verdict: 'creencia', url: W('Uritorco'), approx: true },
  { id: 'e-titicaca', kind: 'energy', name: 'Lago Titicaca', place: 'Perú y Bolivia', lat: -15.9254, lon: -69.3354, text: 'Lago sagrado para las culturas andinas; en círculos New Age se lo presenta como un centro de energía.', verdict: 'creencia', url: W('Lake_Titicaca'), approx: true },
  { id: 'e-chichen', kind: 'energy', name: 'Chichén Itzá', place: 'Yucatán, México', lat: 20.6843, lon: -88.5678, text: 'Ciudad maya donde cada equinoccio se ve el descenso de la sombra de Kukulkán; hay prácticas rituales actuales.', verdict: 'creencia', url: W('Chichen_Itza') },
  { id: 'e-visoko', kind: 'energy', name: 'Pirámides de Visoko', place: 'Bosnia y Herzegovina', lat: 43.9775, lon: 18.1761, text: 'Colinas que un empresario presentó como pirámides; los arqueólogos las identifican como formaciones naturales.', verdict: 'creencia', url: W('Bosnian_pyramids_in_Visoko'), approx: true },
  { id: 'e-rennes', kind: 'energy', name: 'Rennes-le-Château', place: 'Aude, Francia', lat: 42.9275, lon: 2.2625, text: 'Pueblo ligado a leyendas de tesoros y secretos; sus relatos populares carecen de base documental.', verdict: 'creencia', url: W('Rennes-le-Ch%C3%A2teau'), approx: true },
  { id: 'e-bimini', kind: 'energy', name: 'Camino de Bimini', place: 'Bahamas', lat: 25.77, lon: -79.27, text: 'Formación submarina que algunos tomaron por una calle de la Atlántida; estudios geológicos la explican como roca de playa natural.', verdict: 'creencia', url: W('Bimini_Road'), approx: true },
  { id: 'e-delphi', kind: 'energy', name: 'Delfos', place: 'Fócida, Grecia', lat: 38.4824, lon: 22.501, text: 'Santuario del oráculo de Apolo; en el discurso esotérico se lo llama ombligo del mundo.', verdict: 'creencia', url: W('Delphi') },

  // ── Sectas y cultos: solo hechos históricos documentados ──
  { id: 'k-jonestown', kind: 'cult', name: 'Jonestown (Templo del Pueblo)', place: 'Guyana', lat: 7.689, lon: -59.95, when: '1978', text: 'Asentamiento del Templo del Pueblo, donde murieron más de 900 personas en noviembre de 1978.', verdict: 'historico', url: W('Jonestown') },
  { id: 'k-heaven', kind: 'cult', name: 'Heaven’s Gate', place: 'Rancho Santa Fe, California, EE. UU.', lat: 33.024, lon: -117.2, when: '1997', text: 'Treinta y nueve miembros murieron en un suicidio colectivo en 1997.', verdict: 'historico', url: W('Heaven%27s_Gate_(religious_group)') },
  { id: 'k-aum', kind: 'cult', name: 'Aum Shinrikyo · atentado con sarín', place: 'Metro de Tokio, Japón', lat: 35.6735, lon: 139.7503, when: '1995', text: 'Atentado con gas sarín en el metro de Tokio; murieron 13 personas.', verdict: 'historico', url: W('Tokyo_subway_sarin_attack') },
  { id: 'k-waco', kind: 'cult', name: 'Asedio de Waco (Davidianos)', place: 'Waco, Texas, EE. UU.', lat: 31.596, lon: -96.988, when: '1993', text: 'Asedio de 51 días a la comunidad davidiana que terminó con un incendio.', verdict: 'historico', url: W('Waco_siege'), approx: true },
  { id: 'k-solar', kind: 'cult', name: 'Orden del Templo Solar', place: 'Cheiry, Suiza', lat: 46.75, lon: 6.833, when: '1994–97', text: 'Muertes colectivas de miembros en Suiza, Canadá y Francia entre 1994 y 1997.', verdict: 'historico', url: W('Order_of_the_Solar_Temple'), approx: true },
  { id: 'k-kanungu', kind: 'cult', name: 'Movimiento para la Restauración de los Diez Mandamientos', place: 'Kanungu, Uganda', lat: -0.897, lon: 29.776, when: '2000', text: 'Un incendio en una iglesia del grupo mató a cientos de personas en marzo de 2000.', verdict: 'historico', url: W('Movement_for_the_Restoration_of_the_Ten_Commandments_of_God') },
  { id: 'k-dalles', kind: 'cult', name: 'Ataque con salmonela de los rajneeshis', place: 'The Dalles, Oregón, EE. UU.', lat: 45.6, lon: -121.18, when: '1984', text: 'Seguidores de Rajneesh contaminaron comida con salmonela y enfermaron a 751 personas.', verdict: 'historico', url: W('1984_Rajneeshee_bioterror_attack') },
  { id: 'k-dignidad', kind: 'cult', name: 'Colonia Dignidad', place: 'Parral, Chile', lat: -36.387, lon: -71.588, when: '1961–', text: 'Enclave cerrado donde se documentaron abusos y que sirvió como centro de detención bajo la dictadura chilena.', verdict: 'historico', url: W('Colonia_Dignidad') },
  { id: 'k-miller', kind: 'cult', name: 'La Gran Decepción (millerismo)', place: 'Hampton, Nueva York, EE. UU.', lat: 43.55, lon: -73.3, when: '1844', text: 'Seguidores de William Miller esperaron el fin del mundo el 22 de octubre de 1844.', verdict: 'historico', url: W('Great_Disappointment'), approx: true },
  { id: 'k-munster', kind: 'cult', name: 'Rebelión anabaptista de Münster', place: 'Münster, Alemania', lat: 51.9625, lon: 7.6256, when: '1534–35', text: 'Los anabaptistas tomaron la ciudad y proclamaron un reino apocalíptico hasta su caída en 1535.', verdict: 'historico', url: W('M%C3%BCnster_rebellion') },
  { id: 'k-canudos', kind: 'cult', name: 'Guerra de Canudos', place: 'Bahía, Brasil', lat: -9.9, lon: -39.15, when: '1896–97', text: 'Comunidad mesiánica de Antônio Conselheiro destruida por el ejército brasileño.', verdict: 'historico', url: W('War_of_Canudos'), approx: true },
];
