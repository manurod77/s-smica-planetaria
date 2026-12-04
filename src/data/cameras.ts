/**
 * Cámaras públicas en vivo (volcanes y zonas sísmicas).
 * Regla: solo se listan fuentes con página oficial o pública verificable. `youtubeId` se incluye únicamente
 * cuando la fuente publica el identificador de su transmisión; si no hay, la cámara se abre en su sitio de origen.
 * Las transmisiones pueden estar fuera de línea o cambiar de identificador: siempre hay enlace a la fuente.
 */
export interface LiveCamera {
  id: string;
  name: string;
  place: string;
  lat: number;
  lon: number;
  /** institución o sitio que publica la cámara */
  source: string;
  /** página oficial/pública donde se ve la cámara */
  url: string;
  /** texto del botón de enlace */
  linkLabel: string;
  /** identificador de la transmisión de YouTube, si la fuente lo publica */
  youtubeId?: string;
  note?: string;
}

export const CAMERAS: LiveCamera[] = [
  {
    id: 'kilauea-v1',
    name: 'Kīlauea · V1cam (cráter Halemaʻumaʻu)',
    place: 'Hawái, EE. UU.',
    lat: 19.4069,
    lon: -155.2834,
    source: 'USGS Hawaiian Volcano Observatory (dominio público)',
    url: 'https://url.usgs.gov/v1cam',
    linkLabel: 'Abrir en YouTube (USGS)',
    youtubeId: 'HggWKlZv9yk',
    note: 'Cámara con zoom e inclinación; el USGS puede cambiar el encuadre.',
  },
  {
    id: 'kilauea-v2',
    name: 'Kīlauea · V2cam (este del cráter)',
    place: 'Hawái, EE. UU.',
    lat: 19.4069,
    lon: -155.2834,
    source: 'USGS Hawaiian Volcano Observatory (dominio público)',
    url: 'https://url.usgs.gov/v2cam',
    linkLabel: 'Abrir en YouTube (USGS)',
  },
  {
    id: 'popocatepetl',
    name: 'Popocatépetl',
    place: 'México',
    lat: 19.0225,
    lon: -98.6278,
    source: 'Webcams de México (en YouTube)',
    url: 'https://www.youtube.com/results?search_query=Popocat%C3%A9petl+en+vivo+Webcams+de+M%C3%A9xico',
    linkLabel: 'Buscar transmisión en YouTube',
    note: 'Las imágenes del Cenapred se actualizan cada minuto; el video continuo lo transmite Webcams de México.',
  },
  {
    id: 'etna',
    name: 'Etna · cráteres de la cumbre',
    place: 'Sicilia, Italia',
    lat: 37.751,
    lon: 14.9934,
    source: 'SkylineWebcams; monitoreo oficial: INGV Osservatorio Etneo',
    url: 'https://www.skylinewebcams.com/webcam/italia/sicilia/catania/vulcano-etna-crateri.html',
    linkLabel: 'Abrir en SkylineWebcams',
    note: 'Una cámara no reemplaza los avisos oficiales del INGV.',
  },
  {
    id: 'stromboli',
    name: 'Stromboli y Etna · transmisión del INGV',
    place: 'Islas Eolias, Italia',
    lat: 38.789,
    lon: 15.213,
    source: 'INGV Osservatorio Etneo',
    url: 'https://www.ct.ingv.it',
    linkLabel: 'Abrir portal del INGV',
    note: 'El portal del INGV publica transmisión en tiempo real del Etna y las islas Eolias.',
  },
  {
    id: 'sakurajima',
    name: 'Sakurajima',
    place: 'Kagoshima, Japón',
    lat: 31.593,
    lon: 130.657,
    source: 'Yahoo! JAPAN (cámaras Ushine y Chūō-minato)',
    url: 'https://emergency-weather.yahoo.co.jp/weather/en/volcano/506/',
    linkLabel: 'Abrir cámaras en Yahoo! JAPAN',
  },
  {
    id: 'sabancaya',
    name: 'Sabancaya · cámara Chivay',
    place: 'Arequipa, Perú',
    lat: -15.787,
    lon: -71.857,
    source: 'IGP · Centro Vulcanológico Nacional (CENVUL)',
    url: 'https://www.gob.pe/41854-centro-vulcanologico-nacional-cenvul',
    linkLabel: 'Abrir CENVUL (IGP)',
    note: 'El IGP monitorea con cámaras en tiempo real; sus imágenes se publican en los reportes vulcanológicos.',
  },
  {
    id: 'ubinas',
    name: 'Ubinas · cámara de monitoreo',
    place: 'Moquegua, Perú',
    lat: -16.355,
    lon: -70.903,
    source: 'IGP · Centro Vulcanológico Nacional (CENVUL)',
    url: 'https://www.gob.pe/41854-centro-vulcanologico-nacional-cenvul',
    linkLabel: 'Abrir CENVUL (IGP)',
    note: 'El IGP monitorea con cámaras en tiempo real; sus imágenes se publican en los reportes vulcanológicos.',
  },
];
