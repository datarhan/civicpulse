/**
 * La transcripción de los horarios publicados. Se copia de cada documento, no de memoria ni de
 * otra copia, y `npm run check:ciudad-horarios` vuelve a abrirlos todos.
 *
 * Lo que no entra, a propósito: patrullas, turnos y medios de la Policía; la plantilla del
 * centro de salud; las paradas, horas y rutas del autobús de los colegios; los nombres de las
 * farmacias y de cualquier persona. La poda y los enseres se sacan la tarde de antes, y dos
 * documentos municipales dicen horas distintas: van las dos en un aviso, no en `zonas`.
 *
 * Un sitio que OpenStreetMap no señala con ese nombre no se dibuja: se lista.
 */
import type { DiaSemana, Paso, Tramo } from '../../../src/ciudad/dia'
import type { Autobus, Centro, Fuente, Horarios, Zona } from '../../../src/ciudad/horarios'

export const COMPROBADO = '2026-12-29'
const min = (h: string) => {
  const [a, b] = h.split(':').map(Number)
  return a * 60 + b
}
const cada = (de: string, a: string, paso: number) => {
  const r: number[] = []
  for (let t = min(de); t <= min(a); t += paso) r.push(t)
  return r
}
const LV: DiaSemana[] = [1, 2, 3, 4, 5]
const LJ: DiaSemana[] = [1, 2, 3, 4]
const TODOS: DiaSemana[] = [1, 2, 3, 4, 5, 6, 7]
const t = (d: DiaSemana[], ...h: string[]): Tramo[] =>
  h.map((x) => {
    const [a, b] = x.split('-')
    return [d, min(a), min(b)]
  })

// ── fuentes ────────────────────────────────────────────────────────────────
const RR = 'https://www.ribarroja.es/es/'
const FICHERO = 'https://www.ribarroja.es/sites/www.ribarroja.es/files/'
const TURISMO =
  'https://www.ribarojadeturiaturismo.com/rt/web_php/index.php?contenido=descripcion&id_boto='
const F = {
  conectaLV: {
    nombre: 'Ayuntamiento, CONectametro casco urbano, de lunes a viernes',
    url:
      FICHERO +
      '_20260615%2017_02_2025%20CONECTAMETRO%20SEPTIEMBRE%20L-V%20CASC%20URB%202025%20%281%29.pdf',
    sha256: '0ae3f97aa9f38bf528b5e25c89585adb74446b3a243fc2caad16bc302bd693c4',
  },
  conectaS: {
    nombre: 'Ayuntamiento, CONectametro casco urbano, sábados',
    url: FICHERO + '_20240722-HORARIO-SABADOS.pdf',
    sha256: '3089dd65f77b2efb5389f7d95f445d9bc6183d78eb0b489a1d370001ee548e3a',
  },
  conectaU: {
    nombre: 'Ayuntamiento, CONectametro urbanizaciones norte y oeste',
    url: FICHERO + '_20240722-HORARI-URBANITZACIONS.pdf',
    sha256: '915021e6ce27b329d724c6a7aed9fa3841beed21d66a0bdd843851b6aa51491a',
  },
  arriba: {
    nombre: 'Ayuntamiento, arRIBAbús a los polígonos',
    url: FICHERO + '20260619%20Horario_ARRIBAB%C3%9AS.Marzo_26.jpeg',
    sha256: 'f3a5e7a26a3fca52349bb2c94524054b79986963222f0da3b137eeb52dbca749',
  },
  m134: {
    nombre: 'ATMV, Metrobús 134A Vilamarxant – Riba-roja, actualizado el 1-8-2026',
    url: 'https://metgovalencia.com/wp-content/uploads/2026/07/Linea_134A-con-verano.pdf',
    conFecha: true,
    sha256: '9b2e445ffd27b7f11a9ea2639951b9388ec5665585db3ecaa707f366763e383f',
  },
  m134n: {
    nombre: 'ATMV, Metrobús nocturno 134N València – Vilamarxant, actualizado el 1-6-2026',
    url: 'https://metgovalencia.com/wp-content/uploads/2026/06/Linea_134N.pdf',
    conFecha: true,
    sha256: 'f0c79caebe09062f3f0a063dfb2e92447d50ec05dfe7f9d9f726e957d84f5ac2',
  },
  limpieza: {
    nombre: 'Ayuntamiento, cartel de limpieza viaria',
    url: FICHERO + 'Ayto_NetejaViaria_Web_000.pdf',
    sha256: '98f97aebe3286de581687d91fdc08d406f47942814e27658d7d5d55c43de9c36',
  },
  calendario: {
    nombre: 'Ayuntamiento, calendario de recogida de enseres y poda',
    url: FICHERO + '20260615%20CALENDARIO%20RECOGIDA%20ENSERES%20Y%20PODA._page-0001.pdf',
    sha256: '98f4443774e83d9dc2161257db30ad7cfbcfb92e22be8270fe0cb16d4b08e98b',
  },
  neta: {
    nombre: 'Ayuntamiento, cartel «Per una Riba-roja neta!», recogida de poda y muebles',
    url: FICHERO + '20260615%20PER%20UNA%20RIBA-ROJA%20NETA%20MODIFICAT.pdf',
    sha256: 'ffd728b02b0b8ab833f7f2a3d3f7015690f4facd6c0ca922fdac29c7fd80245a',
  },
  eres: {
    nombre: 'CEIP Eres Altes, horario del curso 2026-2027',
    url: 'https://portal.edu.gva.es/eresaltes/el-col%C2%B7legi/horari/',
    conFecha: true,
    literal: [
      'D’octubre a maig De dilluns a dijous: de 9.15 a 13.00 h i de 15.00 a 16.30 h. Divendres: de 9.15 a 13.15 h.',
    ],
  },
  camp: {
    nombre: 'CEIP Camp de Túria, horario de octubre a mayo, curso 2026-27',
    url: 'https://portal.edu.gva.es/ceipcampdeturia/wp-content/uploads/sites/160/2026/09/Horari-de-octubre-a-maig-26-27.pdf',
    conFecha: true,
    sha256: '26f3e465b40edf350d10c5353597c2c702ace9a78c2657f71bc2de200b0ccd33',
  },
  quint: {
    nombre: 'IES El Quint, atención de secretaría',
    url: 'https://portal.edu.gva.es/ieselquint/secretaria-2/horari-datencio-i-contacte/',
    literal: ['De dilluns a divendres: 9:00-11:00 h i de 11:30-13:00 h'],
  },
  nadal: {
    nombre: 'IES Pla de Nadal, atención de secretaría',
    url: 'https://portal.edu.gva.es/iespladenadal/',
    literal: ["SECRETARIA horari d'atenció al públic: De dilluns a divendres de 09:00h a 13:00h"],
  },
  bibliotecas: {
    nombre: 'Ayuntamiento, bibliotecas municipales',
    url: RR + 'bibliotecas_municipales',
    conFecha: true,
    literal: [
      'Horarios del 1 de octubre al 30 de junio',
      'Biblioteca I Trinquet: C/ Trinquet, 1 Tf 962770552 Abierta por la mañana de lunes a viernes de 9h a 14h. Abierta por las tardes: lunes, martes, miércoles y viernes de 17h a 20h.',
      'Biblioteca II Cervantes: C/ Cervantes s/n Tf 961653513 Abierta por la mañana de lunes a viernes de 9h a 14h. Abierta tardes: martes y jueves de 17h a 20h.',
      'Del 14 de diciembre de 2026 al 10 de febrero de 2027 - De lunes a domingo de 8:00h a 2:00h.',
    ],
  },
  museos: {
    nombre: 'Turismo de Riba-roja, museo visigodo del castillo',
    url: TURISMO + '4027',
    literal: [
      'Horario de invierno (del 1 de octubre al 31 de mayo): Martes de 17:00 a 20:00 horas. Miércoles a sábado de 10:00 a 14:00 horas y de 17:00 a 20:00 horas. Domingo 10:00 a 14:00 horas.',
    ],
  },
  salud: {
    nombre: 'Ayuntamiento, centro de salud',
    url: RR + 'sanidad/centro_de_salud/contenidos/8438776/6736950',
    literal: [
      'Presencialmente: ◦ Lunes a jueves: 8:00 a 19:00 h ◦ Viernes: 8:00 a 15:00 h',
      'ATENCIÓN CONTINUADA (URGENCIAS) Servicio disponible 24 horas.',
    ],
  },
  policia: {
    nombre: 'Ayuntamiento, seguridad ciudadana',
    url: RR + 'seccion/seguridad-ciudadana',
    literal: [
      'La Policía Local de Riba-roja de Túria actúa como un servicio público de asistencia al ciudadano durante las 24 horas del día.',
    ],
  },
  telefonos: {
    nombre: 'Ayuntamiento, teléfonos de interés',
    url: RR + 'pagina/tel%C3%A9fonos-de-inter%C3%A9s',
    literal: [
      'Mercado Muncipal Horario De lunes a sábado de 8:00 a 14:00 horas. Viernes de 8:00 a 19:00 horas de forma ininterrumpida',
      'Destacados Ayuntamiento Riba-roja del Turia Registro de entrada, Población, Urbanismo, Actividades, Medio ambiente: L a V: 9-14 h/X: 16:30-18 h',
    ],
  },
  ecoparque: {
    nombre: 'Ayuntamiento, ecoparque',
    url: RR + 'ecoparque-riba-roja',
    literal: ['De lunes a sábado de 8:00 a 14:00 horas y de 16:00 a 20:00 horas'],
  },
  consorcio: {
    nombre: 'Consorcio Valencia Interior, ecoparques',
    url: 'https://consorciovalenciainterior.com/ecoparques/',
    literal: [
      'Ecoparque de Riba-roja de Túria HORARIO: De lunes a domingo de 8:00 a 14:00 horas y de 16:00 a 20:00 horas.',
    ],
  },
  registro: {
    nombre: 'Ayuntamiento, cartel del registro',
    url: FICHERO + '20221020%20Horari%20registre%20general%20atencio%20ciutadana.png',
    sha256: '28a60bf490adb583e9020e9bbc2650585b4ab8bb30bcfa7413d6e46544f138e8',
  },
  tourist: {
    nombre: 'Turismo de Riba-roja, Tourist Info',
    url: TURISMO + '4003',
    literal: ['Horario de atención al público lunes a viernes de 9:00 a 14:00 horas'],
  },
  touristAyto: {
    nombre: 'Ayuntamiento, patrimonio y turismo',
    url: RR + 'seccion/patrimoni-y-turisme',
    literal: [
      'Martes a jueves: 9:00 a 14:00 horas. Viernes: 9:00 a 14:00 i 16:00 a 18:00 horas. Sábados: 10:00 a 14:00 horas.',
    ],
  },
  cementerio: {
    nombre: 'Ayuntamiento, cartel del cementerio municipal',
    url: FICHERO + '20261203%20PHOTO-2023-10-27-14-27-18.jpg',
    sha256: '3b4c5328edd7a0338dd5572a3124a1bfeadcb184b24ed2a951283564c16968e5',
  },
  omic: {
    nombre: 'Ayuntamiento, oficina de consumo (OMIC)',
    url: RR + 'seccion/omic',
    literal: ['Invierno (octubre-mayo): de lunes a viernes, de 08:30 a 14:00 h.'],
  },
  juzgado: {
    nombre: 'Ayuntamiento, Juzgado de Paz',
    url: RR + 'ayuntamiento/juzgado_de_paz',
    literal: [
      'Horario: 9:00 a 14:00 horas de lunes a viernes. Julio y Agosto de 9:00 a 13:00 horas',
    ],
  },
  parque: {
    nombre: 'Generalitat, Parque Natural del Turia',
    url: 'https://parquesnaturales.gva.es/es/web/pn-turia/centro-de-visitantes',
    literal: ['De septiembre a febrero: De lunes a viernes de 9.00 a 14.00 horas.'],
  },
  farmacias: {
    nombre: 'Ayuntamiento, farmacias de guardia',
    url: RR + 'farmacias',
    literal: ['Ver más farmacias'],
    enlace: true,
  },
  quemas: {
    nombre: 'Ayuntamiento, plan local de quemas',
    url: RR + 'agricultura/plan_local_de_quemas/contenidos/6110085/2742655',
    literal: ['En los documentos adjuntos se encuentra: Memoria P'],
    enlace: true,
  },
} satisfies Record<
  string,
  { nombre: string; url: string; conFecha?: true; enlace?: true } & (
    { sha256: string } | { literal: string[] }
  )
>
type F_ = keyof typeof F
const N = Object.keys(F) as F_[]
const de = (k: F_) => N.indexOf(k)
/** Sólo se enlazan, así que basta con que la página siga ahí: su texto no dice ninguna hora. */
export const SOLO_ENLACE = N.filter((k) => 'enlace' in F[k]).map(de)
const fuentes: Fuente[] = N.map((k) => {
  const f = F[k]
  return {
    nombre: f.nombre,
    url: f.url,
    comprobado: COMPROBADO,
    sinFecha: !('conFecha' in f),
    prueba: 'sha256' in f ? { sha256: f.sha256 } : { literal: f.literal },
  }
})

// ── autobuses ──────────────────────────────────────────────────────────────
/** Los nombres, como los imprime cada cartel. */
const PARADAS = {
  mas: "Mas d'Escoto",
  pol: 'Dependències policials',
  malla: 'La Mallà',
  casa: 'Casa Cultura',
  mati: 'Parc de Mati',
  trin: 'Trinquet Municipal',
  met: 'Estació Metro',
  nou: "Carrer 9 d'Octubre",
  gen: 'Parc Generalitat',
  v26: 'Vilamarxant, Ctra. CV-50 frente 26',
  v117: 'Ctra. Vilamarxant 117',
  mrr: 'Metro Riba-roja de Túria',
  pou: "Pou d'Escoto",
  parc: 'Parc Policia',
  aud: 'Auditori',
  audFord: 'Auditori (concesionario Ford)',
  audParc: 'Auditori (Parc Vicent Andrés Estellés)',
  matiV: 'Mati',
  gel: 'Gelateria Mati',
  trav: 'Masía de Traver',
  mol: 'El Molinet',
  pma: 'Parc Montealcedo',
  entre: 'Entrenaranjos',
  clot: 'Metro Clot, línea 2',
  bric: 'Bric. Moreno',
  enll: 'Enllaç CONectametro',
  c28: 'Ctra. Vilamarxant, frente n.º 28',
  poli: 'Poliesportiu',
  tir: 'Camp de Tir',
  cany: "Canyà l'Anguila",
  lor: 'Loriguilla',
  cara: 'Carasols',
  reva: 'Residencial Reva',
  s12: 'Pol. Ind. Reva S-12',
  s13: 'Pol. Ind. Reva S-13',
  oli: "Pol. Ind. L'Oliveral",
  plv: 'PLV',
  n61: 'Vilamarxant, Ctra. CV-50 61',
  n118: 'Ctra. Vilamarxant 118',
  eli61: "L'Eliana, Ctra. Riba-roja 61",
  eli86: "L'Eliana, Ctra. Riba-roja 86",
  lev: 'San Antonio de Benagéber, Hospital Levante',
  fac: 'Burjassot, Facultades',
  ryc: 'València, Gran Vía Ramón y Cajal 2',
} as const
type P = keyof typeof PARADAS
const paso = (id: P, m: number): Paso => [id, m, m]
/** Los viajes que tardan lo mismo: cada salida más los minutos hasta cada parada. */
const iguales = (paradas: P[], minutos: number[], salidas: number[]): Paso[][] =>
  salidas.map((s) => paradas.map((p, i) => paso(p, s + minutos[i])))
/** Un cuadro con una columna por viaje, como está impreso. «-»: ese viaje no para ahí. */
const cuadro = (filas: [P, string][]): Paso[][] => {
  const H = filas.map(([p, h]) => [p, h.trim().split(/\s+/)] as const)
  const n = H[0][1].length
  if (H.some(([, h]) => h.length !== n)) throw new Error('cuadro con filas desiguales')
  return Array.from({ length: n }, (_, i) =>
    H.filter(([, h]) => h[i] !== '-').map(([p, h]) => paso(p, min(h[i]))),
  )
}
const IDA: P[] = ['mas', 'pol', 'malla', 'casa', 'mati', 'trin', 'met']
const VUELTA: P[] = ['met', 'casa', 'mati', 'nou', 'gen', 'mas']
const conecta = (via: string, dias: DiaSemana[], viajes: Paso[][], notas: string[]): Autobus => ({
  linea: 'CONectametro',
  via,
  de: via === 'conecta-ida' ? "Mas d'Escoto" : 'Estació Metro',
  a: via === 'conecta-ida' ? 'Estació Metro' : "Mas d'Escoto",
  dias,
  notas,
  viajes,
  // La web enlaza los dos carteles como «septiembre-julio».
  hasta: '2027-07-31',
  fuente: de(dias === LV ? 'conectaLV' : 'conectaS'),
})
// El sábado hay tres huecos, a mediodía y por la tarde.
const SABADO = [
  '7:01',
  '7:41',
  '8:21',
  '9:01',
  '9:41',
  '10:21',
  '13:01',
  '13:41',
  '14:21',
  '16:21',
  '17:01',
  '17:41',
  '18:21',
  '19:41',
  '20:21',
  '21:01',
  '21:41',
].map(min)

const m134 = (via: string, dias: DiaSemana[], viajes: Paso[][], hasta: string | null): Autobus => ({
  linea: 'Metrobús 134A',
  via,
  de: via === '134a-ida' ? 'Vilamarxant' : 'Riba-roja de Túria',
  a: via === '134a-ida' ? 'Riba-roja de Túria' : 'Vilamarxant',
  dias,
  notas: ['cadencia', '105a'],
  viajes,
  hasta,
  fuente: de('m134'),
})
/** El nocturno del viernes y del sábado: las 2:15 de esa noche son las 26:15 de ese día. */
const nocturno = (salida: string, a: string, paradas: P[], ultimo: string): Autobus => ({
  linea: 'Metrobús 134N',
  via: null,
  de: salida,
  a,
  dias: [5, 6],
  notas: ['nocturno'],
  viajes: iguales(
    paradas,
    a === 'València' ? [0, 11, 25, 33, 47, 59] : [0, 11, 25, 33, 46, 59],
    cada('26:15', ultimo, 60),
  ),
  hasta: null,
  fuente: de('m134n'),
})
const HACIA_METRO: P[] = ['v26', 'v117', 'mrr']
const LABORABLE_METRO = [
  ...iguales(
    HACIA_METRO,
    [0, 14, 22],
    [...['6:10', '6:40', '7:12', '7:41'].map(min), ...cada('8:12', '20:42', 30)],
  ),
  ...iguales(HACIA_METRO, [0, 12, 20], [min('21:12')]),
]
const VIERNES_METRO = iguales(
  HACIA_METRO,
  [0, 12, 20],
  ['21:50', '22:35', '23:15', '23:55', '24:35', '25:15'].map(min),
)
const LABORABLE_VILA = [
  ...iguales(
    ['mrr', 'v26'],
    [0, 37],
    [...['6:35', '7:04', '7:35'].map(min), ...cada('8:05', '20:35', 30)],
  ),
  ...iguales(['mrr', 'v26'], [0, 20], ['21:05', '21:34'].map(min)),
]
const VIERNES_VILA = iguales(
  ['mrr', 'v26'],
  [0, 20],
  ['22:10', '22:55', '23:35', '24:15', '24:55', '25:43'].map(min),
)

const autobuses: Autobus[] = [
  conecta(
    'conecta-ida',
    LV,
    [
      ...iguales(IDA, [0, 3, 5, 7, 9, 12, 14], [min('5:47')]),
      // Al pie del cartel: la salida de las 17:15 es del Pou d'Escoto, no del Mas.
      ...iguales(IDA, [0, 5, 7, 9, 11, 14, 16], [...cada('6:15', '22:15', 30), min('22:42')]).map(
        (v): Paso[] => (v[0][1] === min('17:15') ? [paso('pou', v[0][1]), ...v.slice(1)] : v),
      ),
    ],
    ['pou-1715'],
  ),
  conecta(
    'conecta-vuelta',
    LV,
    // La de las 17:01 deja en blanco la última parada.
    iguales(VUELTA, [0, 4, 7, 8, 11, 14], cada('6:01', '23:01', 30)).map((v) =>
      v[0][1] === min('17:01') ? v.slice(0, -1) : v,
    ),
    ['pou-1715'],
  ),
  conecta(
    'conecta-ida',
    [6],
    iguales(
      IDA,
      [0, 3, 5, 7, 9, 12, 14],
      SABADO.map((s) => s - 14),
    ),
    [],
  ),
  conecta(
    'conecta-vuelta',
    [6],
    // El cartel imprime 17:55 en Casa Cultura, después de la parada siguiente: no se copia.
    iguales(VUELTA, [0, 4, 7, 8, 11, 14], SABADO).map((v) =>
      v[0][1] === min('17:41') ? v.filter(([p]) => p !== 'casa') : v,
    ),
    ['sabado-1755'],
  ),
  {
    linea: 'CONectametro urbanizaciones',
    via: null,
    de: "Pou d'Escoto",
    a: 'Metro Clot, línea 2',
    dias: LV,
    notas: [],
    viajes: cuadro([
      ['parc', '-     -     -     11:10 -     14:40 -     -     -     20:10'],
      ['pou', '6:45  7:45  8:40  11:15 -     14:45 -     17:45 -     20:15'],
      ['parc', '6:50  7:50  8:43  11:20 12:43 14:50 15:50 17:50 18:50 20:20'],
      ['aud', '6:53  7:53  8:45  11:23 12:45 14:53 15:53 17:53 18:53 20:23'],
      ['gel', '6:55  7:55  8:47  11:25 12:48 14:55 15:55 17:55 18:55 20:25'],
      ['trin', '6:57  7:57  8:49  11:27 12:50 14:57 15:57 17:57 18:57 20:27'],
      ['trav', '-     -     8:55  -     12:55 -     -     -     -     -'],
      ['met', '6:59  7:59  8:59  11:29 12:59 14:59 15:59 17:59 18:59 20:29'],
      ['mol', '7:04  8:04  9:04  11:34 13:04 15:04 16:04 18:04 19:04 20:34'],
      ['pma', '7:06  8:06  9:06  11:36 13:06 15:06 16:06 18:06 19:06 20:36'],
      ['entre', '7:08  8:08  9:08  11:38 13:08 15:08 16:08 18:08 19:08 20:38'],
      ['clot', '7:13  8:13  9:13  11:43 13:13 15:13 16:13 18:13 19:13 20:43'],
    ]),
    hasta: null,
    fuente: de('conectaU'),
  },
  {
    linea: 'CONectametro urbanizaciones',
    via: null,
    de: 'Metro Clot, línea 2',
    a: "Pou d'Escoto",
    dias: LV,
    notas: [],
    viajes: cuadro([
      ['clot', '7:14 8:14 9:14 11:44 13:14 15:14 16:14 18:14 19:14 20:44'],
      ['entre', '7:18 8:18 9:18 11:48 13:18 15:18 16:18 18:18 19:18 20:48'],
      ['pma', '7:21 8:21 9:21 11:51 13:21 15:21 16:21 18:21 19:21 20:51'],
      ['mol', '7:23 8:23 9:23 11:53 13:23 15:23 16:23 18:23 19:23 20:53'],
      ['met', '7:29 8:29 9:29 11:59 13:29 15:29 16:29 18:29 19:29 20:59'],
      ['trin', '7:32 8:32 9:32 12:02 13:32 15:32 16:32 18:32 19:32 21:02'],
      ['nou', '7:34 8:34 9:34 12:04 13:34 15:34 16:34 18:34 19:34 21:04'],
      ['bric', '7:36 8:36 9:36 12:06 13:36 15:36 16:36 18:36 19:36 21:06'],
      ['parc', '7:38 8:38 9:38 12:08 13:38 15:38 16:38 18:38 19:38 21:08'],
      ['pou', '7:40 8:40 9:40 12:10 13:40 15:40 16:40 18:40 19:40 21:10'],
      ['enll', '-    -    9:45 -     13:45 -     16:45 -     19:45 21:15'],
    ]),
    hasta: null,
    fuente: de('conectaU'),
  },
  {
    linea: 'arRIBAbús',
    via: null,
    de: 'Metro, línea 9',
    a: 'Polígonos',
    dias: LV,
    notas: ['cortos'],
    viajes: cuadro([
      ['met', '5:07 6:07 7:07 9:07 11:00 13:07 15:07 17:07 19:07 21:07'],
      ['trin', '5:10 6:10 7:10 9:10 11:03 13:10 15:10 17:10 19:10 21:10'],
      ['c28', '5:13 6:13 7:13 9:13 11:06 13:13 15:13 17:13 19:13 21:13'],
      ['gen', '5:16 6:16 7:16 9:16 11:09 13:16 15:16 17:16 19:16 21:16'],
      ['poli', '-    -    -    -    -     -     -     -     -     21:18'],
      ['malla', '-    -    -    -    -     -     -     -     -     21:20'],
      ['audFord', '5:19 6:19 7:19 9:19 11:12 13:19 15:19 17:19 19:19 21:22'],
      ['tir', '5:21 6:21 7:21 9:21 11:14 13:21 15:21 17:21 19:21 21:24'],
      ['cany', '5:23 6:23 7:23 9:23 11:16 13:23 15:23 17:23 19:23 21:26'],
      ['lor', '5:28 6:28 7:28 9:28 11:21 13:28 15:28 17:28 19:28 21:31'],
      ['reva', '5:34 6:34 7:34 9:34 11:27 13:34 15:34 17:34 19:34 21:37'],
      ['s12', '5:37 6:37 7:37 9:37 -     13:37 15:37 17:37 19:37 21:40'],
      ['s13', '5:42 6:42 7:42 9:42 -     13:42 15:42 17:42 19:42 21:45'],
      ['oli', '5:47 6:47 7:47 9:47 -     13:47 15:47 17:47 19:47 21:50'],
      ['plv', '5:50 6:50 7:50 9:50 -     13:50 15:50 17:50 19:50 21:53'],
    ]),
    hasta: null,
    fuente: de('arriba'),
  },
  {
    linea: 'arRIBAbús',
    via: null,
    de: 'Polígonos',
    a: 'Metro, línea 9',
    dias: LV,
    notas: ['cortos'],
    viajes: cuadro([
      ['plv', '6:10 7:05 10:10 -     14:10 16:10 18:10 20:10 22:10'],
      ['oli', '6:13 7:08 10:13 -     14:13 16:13 18:13 20:13 22:13'],
      ['s13', '6:18 7:13 10:18 -     14:18 16:18 18:18 20:18 22:18'],
      ['s12', '6:23 7:18 10:23 -     14:23 16:23 18:23 20:23 22:23'],
      ['reva', '6:26 7:21 10:26 11:30 14:26 16:26 18:26 20:26 22:26'],
      ['lor', '6:32 7:27 10:32 11:36 14:32 16:32 18:32 20:32 22:32'],
      ['cany', '6:37 7:32 10:37 11:41 14:37 16:37 18:37 20:37 22:37'],
      ['cara', '6:38 7:33 10:38 11:42 14:38 16:38 18:38 20:38 22:38'],
      ['tir', '6:39 7:34 10:39 11:43 14:39 16:39 18:39 20:39 22:39'],
      ['gen', '6:43 7:38 10:43 11:47 14:43 16:43 18:43 20:43 22:43'],
      ['poli', '-    -    -     -     -     -     18:45 -     -'],
      ['malla', '-    -    -     -     -     -     18:47 -     -'],
      ['audParc', '6:47 7:42 10:47 11:51 14:47 16:47 18:49 20:47 22:47'],
      ['matiV', '6:49 -    10:49 11:53 14:49 16:49 18:51 20:49 22:49'],
      ['trin', '6:52 -    10:52 11:56 14:52 16:52 18:54 20:52 22:52'],
      ['met', '6:54 -    10:54 11:58 14:54 16:56 18:56 20:54 22:54'],
    ]),
    hasta: null,
    fuente: de('arriba'),
  },
  m134('134a-ida', LJ, LABORABLE_METRO, '2027-07-31'),
  m134('134a-ida', [5], [...LABORABLE_METRO, ...VIERNES_METRO], '2027-07-31'),
  m134(
    '134a-ida',
    [6],
    [
      ...iguales(HACIA_METRO, [0, 10, 16], [min('8:45')]),
      ...iguales(HACIA_METRO, [0, 9, 15], cada('9:25', '25:25', 40)),
    ],
    null,
  ),
  m134(
    '134a-ida',
    [7],
    [
      ...iguales(HACIA_METRO, [0, 8, 14], [min('8:45')]),
      ...iguales(HACIA_METRO, [0, 9, 15], cada('9:25', '18:45', 40)),
      ...iguales(HACIA_METRO, [0, 10, 16], cada('19:25', '20:45', 40)),
    ],
    null,
  ),
  m134('134a-vuelta', LJ, LABORABLE_VILA, '2027-07-31'),
  m134('134a-vuelta', [5], [...LABORABLE_VILA, ...VIERNES_VILA], '2027-07-31'),
  m134(
    '134a-vuelta',
    [6],
    [
      ...iguales(['mrr', 'v26'], [0, 16], cada('9:05', '23:05', 40)),
      ...iguales(['mrr', 'v26'], [0, 14], cada('23:45', '25:45', 40)),
    ],
    null,
  ),
  m134('134a-vuelta', [7], iguales(['mrr', 'v26'], [0, 16], cada('9:05', '21:05', 40)), null),
  nocturno('Vilamarxant', 'València', ['n61', 'v117', 'eli61', 'lev', 'fac', 'ryc'], '29:15'),
  nocturno('València', 'Vilamarxant', ['ryc', 'fac', 'lev', 'eli86', 'n118', 'n61'], '30:15'),
]

// ── limpieza, poda y enseres ───────────────────────────────────────────────
const NORTE = [
  'molinet',
  'clot',
  'mandor',
  'alcedo',
  'palcedo',
  'entre',
  'gallipont',
  'rosa',
  'monica',
]
const limpia = (dia: DiaSemana, areas: string[], ...sinPunto: string[]): Zona => ({
  tarea: 'limpieza',
  dia,
  areas,
  sinPunto,
  avisoPrevio: null,
  hasta: null,
  fuente: de('limpieza'),
})
const recoge = (
  tarea: 'poda' | 'enseres',
  dia: DiaSemana,
  areas: string[],
  ...sinPunto: string[]
): Zona => ({
  tarea,
  dia,
  areas,
  sinPunto,
  avisoPrevio: '900 714 318',
  hasta: null,
  fuente: de('calendario'),
})
const L1 = ['monica', 'molinet', 'gallipont', 'vella', 'traver']
const L2 = ['alcedo', 'palcedo', 'entre', 'llobatera', 'pous']
const L3 = ['clot', 'rosa', 'reva', 'mas']
const L2_SIN = ['Carrasquereta', 'camino de El Collao']
const SUR = ['vella', 'traver', 'reva', 'pous']
const URBANIZACIONES = [...NORTE.filter((x) => x !== 'palcedo'), ...SUR]
const zonas: Zona[] = [
  limpia(1, L1),
  limpia(2, L2, ...L2_SIN),
  limpia(3, L3, 'Ciudad Jardín'),
  limpia(4, L1),
  limpia(5, L2, ...L2_SIN),
  limpia(6, L3, 'Camí de les Ànimes'),
  recoge('poda', 1, NORTE),
  recoge('poda', 2, SUR, 'diseminados dirección Loriguilla'),
  recoge('poda', 3, ['casco', 'pou', 'llobatera'], 'resto de diseminados'),
  recoge('poda', 4, NORTE),
  recoge('poda', 5, SUR, 'diseminados dirección Loriguilla'),
  recoge('enseres', 2, ['casco'], 'diseminados'),
  recoge('enseres', 3, URBANIZACIONES),
  recoge('enseres', 4, ['casco'], 'diseminados'),
  recoge('enseres', 5, URBANIZACIONES),
]

// ── sitios con horario ─────────────────────────────────────────────────────
const centro = (
  id: string,
  servicio: string,
  nombre: string,
  fuente: F_,
  tramos: Tramo[],
  mas: Partial<Centro> = {},
): Centro => ({
  id,
  servicio,
  nombre,
  tramos,
  siempre: null,
  nota: null,
  otra: null,
  fuera: null,
  entradas: null,
  enMapa: true,
  hasta: null,
  fuente: de(fuente),
  ...mas,
})
const LECTIVO = [...t(LJ, '9:15-13:00', '15:00-16:30'), ...t([5], '9:15-13:15')]
const centros: Centro[] = [
  centro('eres-altes', 'educacion', 'CEIP Eres Altes', 'eres', LECTIVO, {
    entradas: LECTIVO,
    hasta: '2027-05-31',
  }),
  centro('camp-de-turia', 'educacion', 'CEIP Camp de Túria', 'camp', LECTIVO, {
    entradas: LECTIVO,
    hasta: '2027-05-31',
  }),
  centro(
    'el-quint',
    'educacion',
    'IES El Quint, secretaría',
    'quint',
    t(LV, '9:00-11:00', '11:30-13:00'),
    { nota: 'secretaria' },
  ),
  centro(
    'pla-de-nadal',
    'educacion',
    'IES Pla de Nadal, secretaría',
    'nadal',
    t(LV, '9:00-13:00'),
    { nota: 'secretaria', hasta: '2027-06-30' },
  ),
  centro(
    'trinquet',
    'cultura',
    'Biblioteca del Trinquet',
    'bibliotecas',
    [...t(LV, '9:00-14:00'), ...t([1, 2, 3, 5], '17:00-20:00')],
    { hasta: '2027-06-30' },
  ),
  centro(
    'cervantes',
    'cultura',
    'Biblioteca Cervantes',
    'bibliotecas',
    [...t(LV, '9:00-14:00'), ...t([2, 4], '17:00-20:00')],
    { hasta: '2027-06-30' },
  ),
  centro('estudio', 'cultura', 'Sala de estudio', 'bibliotecas', t(TODOS, '8:00-26:00'), {
    nota: 'estudio',
    hasta: '2027-02-10',
    enMapa: false,
  }),
  centro(
    'museos',
    'cultura',
    'Museos del castillo',
    'museos',
    [
      ...t([2], '17:00-20:00'),
      ...t([3, 4, 5, 6], '10:00-14:00', '17:00-20:00'),
      ...t([7], '10:00-14:00'),
    ],
    { hasta: '2027-05-31' },
  ),
  centro(
    'salud',
    'salud',
    'Centro de salud',
    'salud',
    [...t(LJ, '8:00-19:00'), ...t([5], '8:00-15:00')],
    { siempre: 'urgencias', nota: 'cita' },
  ),
  centro('policia', 'seguridad', 'Policía Local', 'policia', [], { siempre: 'operativa' }),
  centro(
    'mercado',
    'comercio-turismo',
    'Mercado municipal',
    'telefonos',
    [...t([1, 2, 3, 4, 6], '8:00-14:00'), ...t([5], '8:00-19:00')],
    { enMapa: false },
  ),
  centro('tourist', 'comercio-turismo', 'Tourist Info', 'tourist', t(LV, '9:00-14:00'), {
    otra: {
      tramos: [
        ...t([2, 3, 4], '9:00-14:00'),
        ...t([5], '9:00-14:00', '16:00-18:00'),
        ...t([6], '10:00-14:00'),
      ],
      fuente: de('touristAyto'),
    },
  }),
  centro(
    'ecoparque',
    'residuos-limpieza',
    'Ecoparque',
    'ecoparque',
    t([1, 2, 3, 4, 5, 6], '8:00-14:00', '16:00-20:00'),
    { otra: { tramos: t(TODOS, '8:00-14:00', '16:00-20:00'), fuente: de('consorcio') } },
  ),
  centro(
    'registro',
    'gobierno',
    'Registro municipal',
    'registro',
    [...t(LV, '9:00-14:00'), ...t([3], '16:00-18:00')],
    {
      nota: 'registro',
      otra: {
        tramos: [...t(LV, '9:00-14:00'), ...t([3], '16:30-18:00')],
        fuente: de('telefonos'),
      },
      hasta: '2027-05-31',
      enMapa: false,
    },
  ),
  centro('omic', 'gobierno', 'Oficina de consumo (OMIC)', 'omic', t(LV, '8:30-14:00'), {
    nota: 'omic',
    hasta: '2027-05-31',
    enMapa: false,
  }),
  centro('juzgado', 'gobierno', 'Juzgado de Paz', 'juzgado', t(LV, '9:00-14:00'), {
    hasta: '2027-06-30',
    enMapa: false,
  }),
  centro(
    'cementerio',
    'gobierno',
    'Cementerio municipal',
    'cementerio',
    [...t([2, 3, 4, 5], '15:00-18:00'), ...t([7], '8:00-13:00')],
    { nota: 'cementerio', hasta: '2027-03-19', enMapa: false },
  ),
  centro(
    'parque-natural',
    'parques',
    'Centro de visitantes del Parque Natural del Turia',
    'parque',
    t(LV, '9:00-14:00'),
    { fuera: 'Vilamarxant', nota: 'parque', hasta: '2027-02-28', enMapa: false },
  ),
]

export const HORARIOS: Horarios = {
  comprobado: COMPROBADO,
  paradas: PARADAS,
  autobuses,
  zonas,
  vispera: [de('calendario'), de('neta')],
  centros,
  noEncontrado: [
    { familia: 'educacion', clave: 'colegios' },
    { familia: 'educacion', clave: 'institutos' },
    { familia: 'educacion', clave: 'conservatorio' },
    { familia: 'salud', clave: 'rehabilitacion' },
    { familia: 'seguridad', clave: 'guardia' },
    { familia: 'fuego', clave: 'bomberos' },
    { familia: 'residuos', clave: 'basura' },
    { familia: 'residuos', clave: 'casco' },
    { familia: 'jardineria', clave: 'jardineria' },
    { familia: 'agricultura', clave: 'riego' },
    { familia: 'deporte', clave: 'deporte' },
    { familia: 'comercio', clave: 'mercadillo' },
  ],
  enlaces: [
    { familia: 'salud', clave: 'farmacias', fuente: de('farmacias') },
    { familia: 'agricultura', clave: 'quemas', fuente: de('quemas') },
  ],
  fuentes,
}

// ── OpenStreetMap ──────────────────────────────────────────────────────────
/** Qué objeto de OpenStreetMap es cada cosa. Una parada del cartel que no está allí no se pone. */
export const OSM = {
  vias: {
    'conecta-ida': 21165563,
    'conecta-vuelta': 21165562,
    '134a-ida': 19361762,
    '134a-vuelta': 19361763,
  },
  paradas: {
    mas: 'node/14061423843',
    pol: 'node/14061423844',
    casa: 'node/14061423840',
    mati: 'node/14061423841',
    trin: 'node/14061567402',
    met: 'node/14061423845',
    nou: 'node/14061937818',
    gen: 'node/14061423842',
    v26: 'node/13006880609',
    v117: 'node/13006880617',
    mrr: 'node/5452270989',
  },
  areas: {
    monica: ['Santa Mónica', 'node/865432672'],
    molinet: ['El Molinet', 'node/865433770'],
    gallipont: ['Gallipont', 'node/1243439349'],
    alcedo: ['Montealcedo', 'node/615180665'],
    palcedo: ['Parque Montealcedo', 'node/12359042826'],
    entre: ['Entrenaranjos', 'node/615180666'],
    clot: ['Clot de Navarrete', 'node/12359042827'],
    rosa: ['Santa Rosa', 'node/615180659'],
    mandor: ['La Vallesa de Mandor', 'node/12356664808'],
    vella: ['València la Vella', 'node/615180643'],
    traver: ['Masía de Traver', 'node/569980825'],
    llobatera: ['La Llobatera', 'node/12359042825'],
    pous: ['Els Pous', 'node/566999451'],
    reva: ['Residencial Reva', 'node/2063696042'],
    mas: ["Mas d'Escoto", 'node/11688398913'],
    pou: ["Pou d'Escoto", 'node/615163560'],
    casco: ['Casco urbano', 'node/1470838804'],
  } as Record<string, [string, ...string[]]>,
  // «Carrasqueta» está dos veces, a más de un kilómetro, y no se sabe cuál dice el cartel.
  // Gallipont I y II caen fuera del término: el Gallipont del cartel es el punto de dentro.
  vecinas: [
    'node/1243439854',
    'way/138294177',
    'node/615180641',
    'node/615180642',
    'node/615180639',
    'node/615180650',
    'node/615180661',
    'node/615180662',
    'node/615180660',
    'node/615180664',
    'node/615190800',
    'node/566999452',
    'node/6088862590',
    'node/6915764190',
    'node/12362294650',
    'node/12362294653',
    'node/12362294666',
    'node/12362294668',
    'node/12362294669',
    'node/2063695530',
    'node/2063695494',
    'node/12359042824',
    'node/12359042823',
    'node/307530992',
    'node/2063695781',
    'node/13544357320',
  ],
  centros: {
    'eres-altes': 'way/1178031442',
    'camp-de-turia': 'way/1242095512',
    'el-quint': 'way/152522318',
    'pla-de-nadal': 'way/152520279',
    trinquet: 'way/566219300',
    cervantes: 'way/662835745',
    museos: 'way/542763134',
    salud: 'node/474556218',
    policia: 'node/473144158',
    tourist: 'node/5265684321',
    ecoparque: 'way/904368583',
  },
}
