/**
 * «Cuesta · Consigue · Responde»: lo que un servicio cuesta, lo que se
 * consigue y quién responde de él, uno al lado del otro. NO siempre en los
 * mismos años ni contra el mismo grupo: cada serie acaba donde acaba su fuente
 * (el transporte sin mediana de 2024, la criminalidad con 2025) y cada resultado
 * trae el grupo de la suya; por eso cada frase dice de qué año a qué año mide.
 *
 * El panel ya tenía las tres cosas, pero separadas: el coste en el libro, el
 * resultado dentro de la ficha y el nombre al final de la ficha. Un vecino que
 * pregunta «¿lo hacen bien?» no podía ponerlas una al lado de otra. Este módulo
 * las alinea; no las une. Ninguna cifra se divide por otra (un coste entre un
 * resultado inventaría una relación que ningún dato sostiene, ver
 * `components/eficiencia/Resultado.jsx`), y ninguna palabra lleva valor: la
 * dirección se dice («sube», «baja»), el juicio no.
 *
 * Diseño: docs/superpowers/specs/2026-10-22-lectura-vecinal-eficiencia-design.md §3.
 *
 * ## Por qué un índice, y por qué desde 2021
 *
 * Coste y resultado tienen unidades que no se comparan (€/efectivo, ‰
 * habitantes), y el grupo de pares tiene su propio nivel. Pasar las series a
 * índice (año base = 100) deja ver lo único que se puede comparar entre ellas:
 * cuánto se movieron. La base es 2021 y no antes por dos hechos del dato, no
 * por gusto: 2020 es la entrega que el ayuntamiento no presentó, y es el suelo
 * de la pandemia en la serie de infracciones (empezar ahí exageraría cualquier
 * subida). Si un servicio no tiene 2021, la base es su primer año posterior.
 *
 * Un resultado que ya es un porcentaje (`escala: 'porcentaje'`) NO se indexa:
 * se dice en puntos. Muchos de esos años valen 0 %, y sobre una base cero no
 * hay índice posible: la serie perdería su dirección y la fila diría «sólo hay
 * un año publicado», que es falso. Y donde la base es pequeña el índice existe
 * pero engaña: un cambio de pocos puntos de cada cien se leería como una subida
 * de varias veces la base. La regla del año base es la misma, con el cero
 * incluido; el grupo tampoco se indexa. La dirección y los puntos salen de las
 * cifras tal como se imprimen (`impreso`), no del umbral de `direccion`.
 *
 * La policía local es la excepción y parte de 2019 (`ANIO_BASE_POR_SERVICIO`):
 * en sus dos series 2021 también es un año bajo —las infracciones por habitante
 * siguen por debajo de 2019, y el coste por efectivo también—, así que empezar
 * ahí infla las dos subidas. Las dos se mueven juntas o ninguna: una desde 2019
 * y la otra desde 2021 haría parecer mayor la que parte del año bajo.
 *
 * ## Qué NO dice
 *
 * Con el denominador congelado (el caso de casi todo el panel), el coste por
 * unidad sigue al coste total: «sube por efectivo» puede ser más
 * efectivos o mejores sueldos, y la fila tiene que decirlo. El resultado no es
 * producto del servicio municipal (las infracciones las registran todos los
 * cuerpos). Y la serie de pares del resultado no existe todavía: sólo su último
 * percentil — salvo donde la fuente da la de un panel fijo (`paresSerie`, las
 * bibliotecas). Ninguna de las ausencias se rellena aquí.
 */

import type { Declarado } from './resultados'

/** Primer año que puede ser base. Ver «Por qué desde 2021» arriba. */
export const ANIO_BASE_MINIMO = 2021

/** Servicios con un año base propio. Ver «Por qué desde 2021» arriba. */
export const ANIO_BASE_POR_SERVICIO: Readonly<Record<string, number>> = {
  'b132-130p-coste-unitario': 2019,
}

/**
 * Promesas del gobierno municipal que hablan de cada servicio, por id de
 * `/promesas`. Es un enlace EDITORIAL, como una asignación `editorial` de
 * `competencias.json`: lo ponemos nosotros leyendo el título de la promesa, y
 * por eso es corto y explícito. Un servicio sin entrada no tiene promesa
 * conocida, y la fila lo dice.
 */
export const PROMESAS_POR_SERVICIO: Readonly<Record<string, readonly string[]>> = {
  'a1621-coste-unitario': ['ac-psoe-1bkbwjs', 'ac-psoe-1ah9zqk'],
}

interface PuntoSerie {
  anio: number
  estado?: string
  numerador?: number | null
  valorReal?: number | null
  medianaParesReal?: number | null
  atipico?: boolean
}

export interface IndicadorCC {
  id: string
  etiqueta?: string
  unidad?: string
  serie?: PuntoSerie[]
  declaracion?: { denominador?: { congelada?: boolean; desde?: number | null } | null } | null
}

export interface ResultadoCC {
  id: string
  servicioRelacionado: string
  etiqueta: string
  unidad: string
  periodo: string
  serie?: { anio: number; valor: number }[]
  pares?: { percentil?: number | null; mediana?: number | null; n?: number } | null
  paresSerie?: { anio: number; mediana: number; n: number }[] | null
  decimales?: number
  /** Valor y serie van de 0 a 100: la evolución se dice en puntos, no en índice. */
  escala?: 'porcentaje'
  /** La cifra cuenta grados que declara una encuesta: de estado o de calidad. */
  declara?: Declarado
  /** La cuenta que acompaña a la cifra, ya en texto. */
  absoluto?: string
  /** En qué fase aparece el último cambio; nunca por qué. */
  contexto?: string
  comoSeLee?: string
  caveats?: string[]
}

export interface PuntoIndice {
  anio: number
  indice: number
}

export interface SerieIndexada {
  base: number
  puntos: PuntoIndice[]
  ultimo: number
  /** Cambio del último año sobre la base, en puntos porcentuales. */
  cambio: number
}

export interface CambioEnPuntos {
  base: number
  ultimo: number
  /** Última cifra impresa menos la de la base, en puntos porcentuales. */
  cambio: number
  /**
   * `igual`: ninguna fase desde la base se imprime distinta. `vuelve`: la última
   * da la cifra de la base, pero entre medias se imprimió otra.
   */
  lectura: 'sube' | 'baja' | 'igual' | 'vuelve'
}

export interface CuestaConsigue {
  servicioId: string
  /** El año base propio, si la fila lo usa; la página dice por qué. */
  basePropia: number | null
  coste: {
    nuestro: SerieIndexada
    grupo: SerieIndexada | null
    congelado: boolean
    congeladoDesde: number | null
    /** La cantidad que divide, si no es la misma en el año base y en el último. */
    cantidad: { base: number; ultima: number } | null
  } | null
  resultado: {
    id: string
    etiqueta: string
    unidad: string
    periodo: string
    /** El año (o la fase) de `valor`. */
    anio: number
    /** Ninguna otra fase trae esta cifra, tampoco antes de la base de la fila. */
    unica: boolean
    valor: number
    /** Indexada sólo con dos años o más; un año suelto no tiene dirección. */
    nuestro: SerieIndexada | null
    /** Sólo con `escala: 'porcentaje'` (y entonces `nuestro` y `grupo` son null). */
    puntos: CambioEnPuntos | null
    escala: 'porcentaje' | null
    declara: Declarado | null
    /**
     * La mediana del grupo indexada sobre la MISMA base, cuando la fuente da su
     * serie (`paresSerie`, panel fijo). Sin ella, del grupo sólo hay el último
     * percentil y la fila lo dice.
     */
    grupo: SerieIndexada | null
    /** n del panel fijo de `grupo`. */
    nGrupo: number | null
    decimales: number
    percentil: number | null
    nPares: number | null
    absoluto: string | null
    contexto: string | null
    comoSeLee: string | null
  } | null
  promesas: readonly string[]
}

/**
 * Un coste por unidad baja también cuando sube la unidad: la policía pasa de 52 a
 * 61 efectivos declarados en 2025. Sin las dos cantidades al lado, el porcentaje
 * se lee como si sólo se hubiera movido el dinero.
 */
function cantidadQueCambia(
  puntos: readonly { anio: number; denominador?: number | null }[],
  s: SerieIndexada,
): { base: number; ultima: number } | null {
  const en = (anio: number) => puntos.find((p) => p.anio === anio)?.denominador
  const base = en(s.base)
  const ultima = en(s.ultimo)
  return num(base) && num(ultima) && base !== ultima ? { base, ultima } : null
}

/** Primer año ≥ mínimo con valor; null sin ninguno. */
function anioBase(anios: number[]): number | null {
  const posibles = anios.filter((a) => a >= ANIO_BASE_MINIMO).sort((a, b) => a - b)
  return posibles[0] ?? null
}

/** Una serie {año, valor} a índice sobre `base`. null si la base no tiene valor. */
export function indexar(
  puntos: { anio: number; valor: number }[],
  base: number,
): SerieIndexada | null {
  const enBase = puntos.find((p) => p.anio === base)?.valor
  if (!enBase || !Number.isFinite(enBase)) return null
  const desde = puntos.filter((p) => p.anio >= base).sort((a, b) => a.anio - b.anio)
  if (desde.length < 2) return null
  const conIndice = desde.map((p) => ({ anio: p.anio, indice: (p.valor / enBase) * 100 }))
  const ultimo = conIndice[conIndice.length - 1]
  return { base, puntos: conIndice, ultimo: ultimo.anio, cambio: ultimo.indice - 100 }
}

/**
 * Un porcentaje tal como lo imprime la página, siempre con sus decimales
 * («22,0»). Es también la comparación: dos fases cambian si se IMPRIMEN
 * distintas. Una sola función para la cifra, la dirección y el `contexto`
 * (`eiel-resultados.ts`), porque dos formatos no redondean igual los empates.
 */
export function impreso(n: number, decimales: number): string {
  return n.toLocaleString('es-ES', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })
}

/** El número que se lee en `impreso`: el mismo redondeo, sin la coma. */
const comoSeLeeImpreso = (n: number, decimales: number): number =>
  Number(
    n.toLocaleString('en-US', {
      minimumFractionDigits: decimales,
      maximumFractionDigits: decimales,
      useGrouping: false,
    }),
  )

/** Las fases que mira la fila: de la base (primera desde 2021) a la última, en orden. */
function ventana(serie: { anio: number; valor: number }[]): { anio: number; valor: number }[] {
  return serie.filter((p) => p.anio >= ANIO_BASE_MINIMO).sort((a, b) => a.anio - b.anio)
}

/**
 * La fase del último cambio impreso dentro de la ventana de la fila; null si no
 * hay ninguno. Lo usan la fila y el `contexto`: con dos ventanas, una decía «se
 * mantiene» y la otra nombraba un cambio.
 */
export function ultimoCambioImpreso(
  serie: { anio: number; valor: number }[],
  decimales: number,
): number | null {
  const v = ventana(serie)
  // Sin `findLast`: corre en el navegador, y los de antes de 2022 no lo traen.
  for (let i = v.length - 1; i > 0; i--)
    if (impreso(v[i].valor, decimales) !== impreso(v[i - 1].valor, decimales)) return v[i].anio
  return null
}

/**
 * El cambio de un porcentaje de la base a la última fase, en puntos. Un cero en
 * la base es un valor como otro. null con menos de dos fases en la ventana.
 *
 * Los puntos son la resta de las dos cifras IMPRESAS: con la de las crudas, dos
 * cifras distintas podían acabar en «sube 0,0 puntos».
 */
function enPuntos(
  serie: { anio: number; valor: number }[],
  decimales: number,
): CambioEnPuntos | null {
  const v = ventana(serie)
  if (v.length < 2) return null
  const base = v[0]
  const ultimo = v[v.length - 1]
  const cambio = Number(
    (comoSeLeeImpreso(ultimo.valor, decimales) - comoSeLeeImpreso(base.valor, decimales)).toFixed(
      decimales,
    ),
  )
  const lectura =
    cambio > 0
      ? 'sube'
      : cambio < 0
        ? 'baja'
        : ultimoCambioImpreso(serie, decimales) === null
          ? 'igual'
          : 'vuelve'
  return { base: base.anio, ultimo: ultimo.anio, cambio, lectura }
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function cuestaConsigue(
  indicador: IndicadorCC,
  resultado: ResultadoCC | null | undefined,
): CuestaConsigue {
  // Sólo lo declarado y no atípico: una entrega «que no puede ser un coste» no
  // es un punto de la serie, es un aviso.
  const validos = (indicador.serie ?? []).filter(
    (p) => p.estado === 'declarado' && !p.atipico && num(p.valorReal),
  )
  const serieRes = (resultado?.serie ?? []).filter((p) => num(p.valor))
  // El año propio vale sólo si lo tienen todas las series de la fila.
  const propio = ANIO_BASE_POR_SERVICIO[indicador.id]
  const basePropia =
    propio !== undefined &&
    [validos, serieRes].every((s) => !s.length || s.some((p) => p.anio === propio))
      ? propio
      : null
  const base = basePropia ?? anioBase(validos.map((p) => p.anio))
  let coste: CuestaConsigue['coste'] = null
  if (base !== null) {
    const nuestro = indexar(
      validos.map((p) => ({ anio: p.anio, valor: p.valorReal as number })),
      base,
    )
    const grupo = indexar(
      validos
        .filter((p) => num(p.medianaParesReal))
        .map((p) => ({ anio: p.anio, valor: p.medianaParesReal as number })),
      base,
    )
    const den = indicador.declaracion?.denominador
    if (nuestro)
      coste = {
        nuestro,
        grupo,
        congelado: !!den?.congelada,
        congeladoDesde: den?.congelada && num(den.desde) ? den.desde : null,
        cantidad: cantidadQueCambia(validos, nuestro),
      }
  }

  let res: CuestaConsigue['resultado'] = null
  if (resultado) {
    const serie = serieRes
    const baseRes = basePropia ?? anioBase(serie.map((p) => p.anio))
    const escala = resultado.escala ?? null
    const decimales = num(resultado.decimales) ? resultado.decimales : 1
    const ultimo = serie.slice().sort((a, b) => b.anio - a.anio)[0]
    if (ultimo)
      res = {
        id: resultado.id,
        etiqueta: resultado.etiqueta,
        unidad: resultado.unidad,
        periodo: resultado.periodo,
        anio: ultimo.anio,
        unica: serie.length === 1,
        valor: ultimo.valor,
        nuestro: baseRes !== null && !escala ? indexar(serie, baseRes) : null,
        puntos: escala ? enPuntos(serie, decimales) : null,
        escala,
        declara: resultado.declara ?? null,
        grupo:
          baseRes !== null && !escala && resultado.paresSerie?.length
            ? indexar(
                resultado.paresSerie.map((p) => ({ anio: p.anio, valor: p.mediana })),
                baseRes,
              )
            : null,
        nGrupo: resultado.paresSerie?.length ? resultado.paresSerie[0].n : null,
        decimales,
        percentil: num(resultado.pares?.percentil) ? resultado.pares!.percentil! : null,
        nPares: num(resultado.pares?.n) ? resultado.pares!.n! : null,
        absoluto: resultado.absoluto ?? null,
        contexto: resultado.contexto ?? null,
        comoSeLee: resultado.comoSeLee ?? null,
      }
  }

  return {
    servicioId: indicador.id,
    basePropia,
    coste,
    resultado: res,
    promesas: PROMESAS_POR_SERVICIO[indicador.id] ?? [],
  }
}

/**
 * Las filas del bloque: TODOS los servicios del panel. Primero los que tienen
 * un resultado publicado, en el orden de los resultados; después el resto, por
 * coste declarado del último año, de mayor a menor.
 *
 * Al principio sólo entraban los servicios con resultado, y eso escondía dos
 * cosas que un vecino tiene que ver de los otros trece: cómo se ha movido su
 * coste frente al grupo, y quién tiene la competencia. Un «Consigue» vacío no
 * es motivo para callarlas; se dice que está vacío.
 */
export function filasCuestaConsigue(data: {
  indicadores?: IndicadorCC[]
  resultados?: { items?: ResultadoCC[] } | null
}): CuestaConsigue[] {
  const indicadores = data.indicadores ?? []
  const porId = new Map(indicadores.map((i) => [i.id, i]))
  const out: CuestaConsigue[] = []
  const vistos = new Set<string>()
  for (const r of data.resultados?.items ?? []) {
    const ind = porId.get(r.servicioRelacionado)
    if (!ind || vistos.has(ind.id)) continue
    vistos.add(ind.id)
    out.push(cuestaConsigue(ind, r))
  }
  const costeUltimo = (i: IndicadorCC) => {
    const s = (i.serie ?? []).filter((p) => p.estado === 'declarado' && num(p.numerador))
    return s.length ? (s[s.length - 1].numerador as number) : 0
  }
  const resto = indicadores
    .filter((i) => !vistos.has(i.id))
    .sort((a, b) => costeUltimo(b) - costeUltimo(a))
  for (const i of resto) out.push(cuestaConsigue(i, null))
  return out
}

/**
 * La palabra de dirección de un cambio. Sin valor: «sube» no es «peor».
 * Por debajo de un punto de cambio, «se mantiene»: decir «sube un 0 %» es ruido.
 */
export function direccion(cambio: number): 'sube' | 'baja' | 'igual' {
  if (Math.abs(cambio) < 1) return 'igual'
  return cambio > 0 ? 'sube' : 'baja'
}
