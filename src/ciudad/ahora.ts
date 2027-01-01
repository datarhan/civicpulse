/**
 * «Ahora» en Riba-roja: el día y la hora de Madrid, el sol de hoy y qué horarios valen hoy.
 *
 * Una semana normal no sirve para decir «ahora»: el 1 de enero de 2027 fue viernes, y un viernes
 * normal pone en la calle autobuses que no salieron y colegios que no abrieron. Así que lo que un
 * festivo o unas vacaciones cambian se pone como lo dice su fuente, o se quita y se dice.
 */
import { enMadrid } from '../lib/horario-metro'
import { DIA, type DiaSemana } from './dia'
import type { Autobus, Centro, Horarios } from './horarios'
import type { MetroDia } from './salidas-dia'

const MINUTO = 60_000

export interface Ahora {
  fecha: string
  dia: DiaSemana
  /** Con sus segundos: el tren va por donde va. */
  min: number
}

export const diaDe = (fecha: string) =>
  (new Date(`${fecha}T00:00:00Z`).getUTCDay() || 7) as DiaSemana
const mas = (fecha: string, dias: number) =>
  new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * DIA * MINUTO).toISOString().slice(0, 10)

export function ahora(t: number): Ahora {
  const { fecha, hora } = enMadrid(t)
  const [h, m] = hora.split(':').map(Number)
  return { fecha, dia: diaDe(fecha), min: h * 60 + m + (t % MINUTO) / MINUTO }
}

// ─── El sol ─────────────────────────────────────────────────────────────────

export type Sol = [sale: number, sePone: number]
const RAD = Math.PI / 180
const [LAT, LON] = [39.5439, -0.5711]

/** A qué minuto de Madrid sale y se pone el sol en Riba-roja, con las fórmulas de la NOAA. */
export function solDe(fecha: string): Sol {
  const anio = Number(fecha.slice(0, 4))
  const dia = (Date.parse(`${fecha}T00:00:00Z`) - Date.UTC(anio, 0, 1)) / (DIA * MINUTO)
  const g = ((2 * Math.PI) / 365) * dia
  const ecuacion =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(g) -
      0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) -
      0.040849 * Math.sin(2 * g))
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g)
  const angulo =
    Math.acos(
      Math.cos(90.833 * RAD) / (Math.cos(LAT * RAD) * Math.cos(decl)) -
        Math.tan(LAT * RAD) * Math.tan(decl),
    ) / RAD
  const mediodia = Date.parse(`${fecha}T12:00:00Z`)
  const [h] = enMadrid(mediodia).hora.split(':').map(Number)
  const desfase = (h - 12) * 60
  const centro = 720 - 4 * LON - ecuacion + desfase
  return [centro - 4 * angulo, centro + 4 * angulo]
}

// ─── El calendario ──────────────────────────────────────────────────────────

/**
 * Los festivos de Riba-roja que se han copiado, enteros: nacionales y autonómicos del BOE, y los
 * dos locales del DOGV. Fuera de estas fechas no se sabe si un día es festivo.
 */
export const CALENDARIO = {
  desde: '2026-12-25',
  hasta: '2027-12-31',
  // BOE-A-2026-21254 (BOE núm. 254, de 13-10-2026) y, los locales, la resolución de 25-11-2026 de
  // la Dirección General de Trabajo, Cooperativismo y Seguridad Laboral (DOGV de 4-12-2026).
  festivos: {
    '2026-12-25': 'navidad',
    '2027-01-01': 'anioNuevo',
    '2027-01-06': 'reyes',
    '2027-03-19': 'sanJose',
    '2027-03-26': 'viernesSanto',
    '2027-03-29': 'lunesPascua',
    '2027-04-05': 'sanVicente',
    '2027-05-01': 'trabajo',
    '2027-09-14': 'cristo',
    '2027-10-09': 'comunitat',
    '2027-10-12': 'hispanidad',
    '2027-11-01': 'todosSantos',
    '2027-12-06': 'constitucion',
    '2027-12-08': 'inmaculada',
    '2027-12-25': 'navidad',
  } as Record<string, string>,
  // Resolución de 15-06-2026 de la Dirección General de Centros Docentes (DOGV núm. 10387).
  vacaciones: [
    ['2026-12-22', '2027-01-06'],
    ['2027-03-25', '2027-04-05'],
  ],
  /**
   * Hasta cuándo se da por bueno el horario de clase que se copió en diciembre. El curso acaba el
   * 18 de junio, pero de junio no hemos encontrado el horario de estos colegios.
   */
  clase: ['2027-01-07', '2027-05-31'],
} as const

/**
 * Lo que abren los centros cuyo cartel da otro horario para unos días, por la clave de su nota.
 * `null`: cierra. Es lo mismo que dicen los textos `ciudad.dia.nota.*`.
 */
const DE_MANANA = [480, 780] as const
const CIERRAN = { estudio: null, parque: null, cementerio: DE_MANANA }
const ESPECIAL: Record<string, Record<string, readonly [number, number] | null>> = {
  '12-24': CIERRAN,
  '12-25': CIERRAN,
  '12-31': CIERRAN,
  '01-01': CIERRAN,
  '01-05': { estudio: [510, 870], cementerio: DE_MANANA },
  '01-06': CIERRAN,
}
const especial = (fecha: string, c: Centro) => ESPECIAL[fecha.slice(5)]?.[c.nota ?? '']

const entre = (f: string, [a, b]: readonly string[]) => f >= a && f <= b

export interface Jornada {
  /** La clave del festivo, null si no lo es, o undefined si no se sabe. */
  festivo: string | null | undefined
  /** Si hay clase. `null`: no se sabe. Un sábado no la hay, pero eso ya lo dice el horario. */
  clase: boolean | null
}

export function jornadaDe(fecha: string): Jornada {
  const sabido = entre(fecha, [CALENDARIO.desde, CALENDARIO.hasta])
  const festivo = sabido ? (CALENDARIO.festivos[fecha] ?? null) : undefined
  const clase =
    festivo || CALENDARIO.vacaciones.some((v) => entre(fecha, v))
      ? false
      : entre(fecha, CALENDARIO.clase)
        ? true
        : null
  return { festivo, clase }
}

const esFestivo = (fecha: string) => !!jornadaDe(fecha).festivo

// ─── Lo que vale hoy ────────────────────────────────────────────────────────

/** Los trenes de hoy y los de anoche, con el cuadro que FGV publica para cada fecha. */
function metroDeHoy(m: MetroDia, fecha: string): MetroDia {
  const semana = { ...m.semana }
  for (const f of [fecha, mas(fecha, -1)]) if (m.fechas?.[f]) semana[diaDe(f)] = m.fechas[f]
  return { ...m, semana }
}

/**
 * En festivo, el 134A lleva el horario del domingo, y el 134N sale también las vísperas de
 * festivo. De los demás no hay horario de festivo.
 */
function autobusesDeHoy(L: Autobus[], fecha: string): Autobus[] {
  const noches = [fecha, mas(fecha, -1)].map((f) => ({
    d: diaDe(f),
    festivo: esFestivo(f),
    vispera: esFestivo(mas(f, 1)),
  }))
  return L.map((b) => {
    const dias = new Set(b.dias)
    for (const { d, festivo, vispera } of noches) {
      if (b.linea === 'Metrobús 134N') {
        if (vispera) dias.add(d)
      } else if (festivo && d !== 7) {
        if (b.linea === 'Metrobús 134A' && b.dias.includes(7)) dias.add(d)
        else dias.delete(d)
      }
    }
    return { ...b, dias: [...dias].sort() as DiaSemana[] }
  }).filter((b) => b.dias.length > 0 && (!noches[0].festivo || b.linea.startsWith('Metrobús 134')))
}

/** El centro con lo que su cartel dice para hoy y para anoche, y lo de siempre en `normal`. */
function centroDeHoy(c: Centro, fecha: string): Centro {
  let { tramos } = c
  for (const f of [fecha, mas(fecha, -1)]) {
    const e = especial(f, c)
    if (e === undefined) continue
    const d = diaDe(f)
    tramos = tramos
      .map(([dias, a, b]) => [dias.filter((x) => x !== d), a, b] as Centro['tramos'][number])
      .filter(([dias]) => dias.length)
    if (e) tramos.push([[d], ...e])
  }
  return tramos === c.tramos ? c : { ...c, tramos, normal: c.tramos }
}

/** Los horarios sin lo que hoy no vale. Un día corriente, los mismos objetos. */
export function deHoy(
  metro: MetroDia | null,
  h: Horarios | null,
  fecha: string,
): { metro: MetroDia | null; horarios: Horarios | null } {
  const ayer = mas(fecha, -1)
  const festivo = esFestivo(fecha)
  const sinColes = !festivo && diaDe(fecha) <= 5 && !jornadaDe(fecha).clase
  const raro =
    sinColes ||
    [ayer, fecha, mas(fecha, 1)].some(esFestivo) ||
    [ayer, fecha].some((f) => ESPECIAL[f.slice(5)])
  return {
    metro: metro?.fechas?.[fecha] || metro?.fechas?.[ayer] ? metroDeHoy(metro, fecha) : metro,
    horarios:
      !h || !raro
        ? h
        : {
            ...h,
            autobuses: autobusesDeHoy(h.autobuses, fecha),
            zonas: festivo ? h.zonas.filter((z) => z.dia !== diaDe(fecha)) : h.zonas,
            centros: h.centros
              .filter((c) =>
                festivo
                  ? c.siempre !== null || especial(fecha, c) !== undefined
                  : !(sinColes && c.servicio === 'educacion'),
              )
              .map((c) =>
                festivo && c.siempre
                  ? { ...c, tramos: [], normal: c.tramos, otra: null }
                  : centroDeHoy(c, fecha),
              ),
          },
  }
}

/** Lo que hay que decir de hoy, como claves de `ciudad.ahora.*`. Vacío: un día corriente. */
export function avisosDe(metro: MetroDia | null, h: Horarios | null, fecha: string): string[] {
  const { festivo, clase } = jornadaDe(fecha)
  const laborable = diaDe(fecha) <= 5
  const hay = (linea: string, otro?: 'otro día') =>
    h?.autobuses.some((b) => b.linea === linea && !(otro && b.dias.includes(diaDe(fecha))))
  return [
    festivo && metro && 'festivoMetro',
    festivo && hay('Metrobús 134A') && 'festivoBus',
    festivo && h && 'festivoResto',
    !festivo && metro?.fechas?.[fecha] && 'otroMetro',
    !festivo && laborable && clase === false && 'vacaciones',
    !festivo && laborable && clase === null && 'sinClase',
    !festivo && h?.centros.some((c) => especial(fecha, c) !== undefined) && 'otraHora',
    esFestivo(mas(fecha, 1)) && hay('Metrobús 134N', 'otro día') && 'visperaFestivo',
    festivo === undefined && 'sinCalendario',
  ].filter((k): k is string => typeof k === 'string')
}

// ─── El cielo ───────────────────────────────────────────────────────────────

/** Cuánto tapan las nubes, de 0 a 1, según el código de tiempo de la OMM que da Open-Meteo. */
export function nubesDe(codigo: number | null | undefined): number {
  if (codigo === null || codigo === undefined || codigo <= 1) return 0
  return codigo === 2 ? 0.4 : 1
}
