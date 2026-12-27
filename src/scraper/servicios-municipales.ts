/**
 * Los quince servicios en que CivicPulse agrupa los programas del presupuesto.
 *
 * La agrupación es NUESTRA, no del Ministerio ni del Ayuntamiento, y también la
 * marca de `obligatorio`: dice que dentro del servicio hay partes que el
 * artículo 26.1 de la LRBRL obliga a prestar, no que lo sea todo él.
 *
 * El mapa es cerrado. Un grupo de programa que no esté en ningún servicio ni en
 * `FUERA` para la pasada: nunca cae en «otros».
 */
import { enCentimos, type EjercicioProgramas } from './ejecucion-programas'

export type ServicioId =
  | 'seguridad'
  | 'calles-agua-urbanismo'
  | 'residuos-limpieza'
  | 'parques'
  | 'sociales'
  | 'empleo'
  | 'salud'
  | 'educacion'
  | 'cultura'
  | 'fiestas'
  | 'deporte'
  | 'comercio-turismo'
  | 'transporte'
  | 'informacion'
  | 'gobierno'

export interface Servicio {
  id: ServicioId
  nombre: string
  grupos: readonly string[]
  obligatorio: boolean
}

export const SERVICIOS: readonly Servicio[] = [
  {
    id: 'seguridad',
    nombre: 'Seguridad y emergencias',
    grupos: ['130', '132', '133', '134', '135', '136'],
    obligatorio: true,
  },
  {
    id: 'calles-agua-urbanismo',
    nombre: 'Calles, luz, agua, urbanismo y cementerio',
    grupos: ['150', '151', '152', '153', '155', '160', '161', '164', '165', '452', '454', '459'],
    obligatorio: true,
  },
  {
    id: 'residuos-limpieza',
    nombre: 'Residuos y limpieza',
    grupos: ['162', '163'],
    obligatorio: true,
  },
  {
    id: 'parques',
    nombre: 'Parques y medio ambiente',
    grupos: ['170', '171', '172'],
    obligatorio: true,
  },
  {
    id: 'sociales',
    nombre: 'Servicios sociales',
    grupos: ['230', '231', '232', '233'],
    obligatorio: true,
  },
  { id: 'empleo', nombre: 'Empleo', grupos: ['241'], obligatorio: false },
  { id: 'salud', nombre: 'Salud pública', grupos: ['311', '312', '313'], obligatorio: false },
  {
    id: 'educacion',
    nombre: 'Educación',
    grupos: ['320', '321', '322', '323', '324', '325', '326', '327'],
    obligatorio: false,
  },
  {
    id: 'cultura',
    nombre: 'Cultura, bibliotecas y ocio',
    grupos: ['330', '332', '333', '334', '335', '336', '337'],
    obligatorio: true,
  },
  { id: 'fiestas', nombre: 'Fiestas', grupos: ['338'], obligatorio: false },
  { id: 'deporte', nombre: 'Deporte', grupos: ['340', '341', '342'], obligatorio: true },
  {
    id: 'comercio-turismo',
    nombre: 'Comercio, turismo, empresa y consumo',
    grupos: ['414', '422', '425', '430', '431', '432', '433', '493'],
    obligatorio: false,
  },
  { id: 'transporte', nombre: 'Transporte', grupos: ['441', '442'], obligatorio: false },
  {
    id: 'informacion',
    nombre: 'Sociedad de la información',
    grupos: ['462', '491', '492'],
    obligatorio: false,
  },
  {
    id: 'gobierno',
    nombre: 'Gobierno y administración',
    grupos: ['912', '920', '924', '925', '929', '931', '932', '933', '934'],
    obligatorio: false,
  },
]

/** Grupos que no son un servicio al vecino, con el motivo. */
export const FUERA: Readonly<Record<string, string>> = {
  '011': 'Deuda: devolución de préstamos e intereses',
  '211': 'Pensiones a cargo del Ayuntamiento',
  '221': 'Otras prestaciones a favor del personal municipal',
  '941': 'Transferencias a comunidades autónomas',
  '943': 'Transferencias a otras entidades locales',
}

/** Años en que la serie de un servicio cambia por cómo se anotó, o no se sabe por qué. */
export const COSTURAS: readonly { servicio: ServicioId; anio: number; nota: string }[] = [
  {
    servicio: 'residuos-limpieza',
    anio: 2014,
    nota: 'En 2014 no hay fila de limpieza viaria (163): empieza en 2015. Por eso va junto a los residuos.',
  },
  {
    servicio: 'transporte',
    anio: 2016,
    nota: 'Empieza en 2016: antes no hay importe en ese grupo de programa.',
  },
  {
    servicio: 'calles-agua-urbanismo',
    anio: 2023,
    nota: 'El alumbrado público (165) salta ese año. La fuente no dice si costó más o si antes se anotaba en otro programa.',
  },
]

const SERVICIO_DE = new Map<string, ServicioId | 'fuera'>([
  ...SERVICIOS.flatMap((s) => s.grupos.map((g) => [g, s.id] as const)),
  ...Object.keys(FUERA).map((g) => [g, 'fuera'] as const),
])

export function servicioDe(grupo: string): ServicioId | 'fuera' {
  const s = SERVICIO_DE.get(grupo)
  if (!s) throw new Error(`el grupo de programa ${grupo} no está en ningún servicio`)
  return s
}

/**
 * Gasto de cada servicio en un ejercicio. `decidible` son los capítulos 2 y 4
 * (compras y subvenciones), sin las subvenciones del grupo 136, que aparecen en
 * 2017 cuando baja el 943 en un importe parecido. Un servicio sin ninguna fila
 * ese año no está en el mapa: no es un cero.
 */
export function porServicio(
  e: EjercicioProgramas,
): Map<ServicioId, { total: number; decidible: number }> {
  const c = new Map<ServicioId, { total: number; decidible: number }>()
  for (const p of e.gastos.programas) {
    const id = servicioDe(p.codigo)
    if (id === 'fuera') continue
    const s = c.get(id) ?? { total: 0, decidible: 0 }
    for (const [cap, importe] of Object.entries(p.porCapitulo)) {
      s.total += enCentimos(importe)
      if (cap === '2' || (cap === '4' && p.codigo !== '136')) s.decidible += enCentimos(importe)
    }
    c.set(id, s)
  }
  return new Map(
    SERVICIOS.flatMap(({ id }) => {
      const s = c.get(id)
      return s ? [[id, { total: s.total / 100, decidible: s.decidible / 100 }] as const] : []
    }),
  )
}
