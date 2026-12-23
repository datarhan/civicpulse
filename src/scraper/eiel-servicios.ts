/**
 * Las tarjetas de coste cuya ficha lista los sitios que la EIEL declara en mal
 * estado, y la tabla de `eiel.json` de la que sale cada lista.
 *
 * Va aparte y sin imports para que el navegador pueda leerlo: `eiel.ts` arrastra
 * `node:crypto`.
 */
export const TABLA_EIEL_DE_SERVICIO = {
  'a171-170p-coste-unitario': 'zonasVerdes',
  'a342-340p-coste-unitario': 'deportivas',
} as const

/** Cómo se consiguieron las respuestas cuando no las pidió el programa (`fuente.descarga`). */
export const MODOS_DE_DESCARGA = ['descargado a mano'] as const

type ClaveDeLista = (typeof TABLA_EIEL_DE_SERVICIO)[keyof typeof TABLA_EIEL_DE_SERVICIO]

/** Lo que aquí se lee de un resultado de `indicadores.json`. */
interface ResultadoDeEncuesta {
  servicioRelacionado?: string | null
  declara?: string
  periodo?: string
}

interface SitioDeclarado {
  nombre: string | null
  entidad: string
  m2Propia: number
}

/** Lo que aquí se lee de `eiel.json`; todo opcional, porque puede no estar. */
interface SnapshotConListas {
  tablas?: Partial<
    Record<ClaveDeLista, { ultimo?: { fase: number; filas: SitioDeclarado[] } | null }>
  > | null
}

const claveDe = (servicioId: string): ClaveDeLista | undefined =>
  (TABLA_EIEL_DE_SERVICIO as Record<string, ClaveDeLista>)[servicioId]

const esDeLaEncuesta = (r: ResultadoDeEncuesta, servicioId: string) =>
  r.servicioRelacionado === servicioId && !!r.declara

/**
 * ¿Hay publicada alguna cifra de la encuesta? Se mira en los resultados del panel,
 * que es donde el lector la ve: un `eiel.json` escrito y sin recalcular no enseña
 * ninguna. De ello depende que /metodologia explique el estado declarado.
 */
export function hayEstadoDeclarado(
  resultados: readonly ResultadoDeEncuesta[] | null | undefined,
): boolean {
  return !!resultados?.some((r) => !!r.declara)
}

/** ¿Merece la pena pedir `eiel.json`? Sólo si el servicio tiene lista y resultado. */
export function puedeTenerLista(
  servicioId: string,
  resultados: readonly ResultadoDeEncuesta[] | null | undefined,
): boolean {
  return !!claveDe(servicioId) && !!resultados?.some((r) => esDeLaEncuesta(r, servicioId))
}

/**
 * La lista que la ficha pinta, o null. Nunca sin el resultado de la MISMA fase,
 * que es quien lleva cómo se lee la cifra y sus salvedades. La usa también quien
 * elige la ficha de la revisión lectora, para no elegir una que no la pinta.
 */
export function listaDeclarada(
  servicioId: string,
  resultados: readonly ResultadoDeEncuesta[],
  eiel: SnapshotConListas | null | undefined,
): { clave: ClaveDeLista; fase: number; filas: SitioDeclarado[] } | null {
  const clave = claveDe(servicioId)
  const ultimo = clave && eiel?.tablas?.[clave]?.ultimo
  if (!ultimo || !Array.isArray(ultimo.filas)) return null
  const conSuFase = resultados.some(
    (r) => esDeLaEncuesta(r, servicioId) && r.periodo === `fase ${ultimo.fase}`,
  )
  return conSuFase ? { clave, fase: ultimo.fase, filas: ultimo.filas } : null
}
