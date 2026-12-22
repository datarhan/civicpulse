/**
 * El escalón que faltaba: RESULTADOS, al lado del coste y nunca dentro de él.
 *
 * `/eficiencia` publica lo que cada servicio costó. Desde su primera entrega,
 * cada tarjeta de producto termina igual: «la fuente no publica ningún
 * indicador de resultado con el que contrastarlo». Este módulo es ese
 * indicador, traído de las fuentes oficiales que sí lo publican — y con tres
 * reglas que no son documentación sino forma del tipo:
 *
 *  1. **Al lado, nunca dividido.** Un resultado no tiene numerador ni
 *     denominador de gasto: el tipo no tiene dónde ponerlos. «Euros por delito
 *     evitado» inventaría una relación que ningún dato sostiene.
 *  2. **Nunca causal.** La criminalidad municipal agrega a todos los cuerpos
 *     (el SEC junta Policía Nacional, Guardia Civil y locales); el ayuntamiento
 *     no controla la seguridad pública del término. La frase no-causal viaja
 *     en `comoSeLee`, obligatoria, y el validador la exige.
 *  3. **Nunca una ficha firmada.** `draft:indicadores` no lee este array, y el
 *     test lo fija: colgar un resultado de la gestión municipal es una
 *     afirmación materialmente distinta de las que ese cauce firma.
 *
 * Y la cuarta, heredada de `eficiencia-finding`: ningún campo puede nombrar a
 * una persona. El validador rechaza las claves del esquema de pleno igual que
 * lo hace el de fichas, por si alguien copia una fila entre familias.
 *
 * Módulo puro: sin red, sin ficheros. Los CLIs le pasan los datos.
 */

/** Claves que delatan una fila copiada de la familia equivocada. */
export const CAMPOS_PROHIBIDOS = [
  'individualSpeaker',
  'speakerGroup',
  'quotes',
  'sourceClaimIds',
  'plenoId',
  'severity',
  'curatorName',
  'numerador',
  'denominador',
] as const

export const ESCALAS = ['porcentaje'] as const

/** Lo que una encuesta declara de un servicio, cuando la cifra sale de ese grado. */
export const DECLARADOS = ['estado', 'calidad'] as const
export type Declarado = (typeof DECLARADOS)[number]

/**
 * Qué declaran estos resultados, o null. Es lo que decide si la nota de «Responde»
 * habla de un estado o de una calidad declarados. No se deduce de `escala`, que
 * sólo dice que la cifra es un porcentaje: el siguiente puede no declarar nada.
 */
export function queDeclaran(
  resultados: readonly ({ declara?: Declarado | null } | null | undefined)[],
): Declarado | null {
  return resultados.find((r) => r?.declara)?.declara ?? null
}

/** Palabras que convierten un contexto en una explicación. */
export const CAUSAL =
  /\b(porque|debido al?|a causa del?|a raíz del?|como consecuencia del?|se deben? al?|provocad[oa]s?|causad[oa]s?|por culpa del?|gracias al?)\b/i

export interface PuntoResultado {
  /** Año natural (los acumulados trimestrales NO entran: sólo años completos). */
  anio: number
  valor: number
}

export interface ParesResultado {
  /** Descripción del conjunto, p. ej. `cv-15k-40k > 20.000 hab`. */
  conjunto: string
  /** SIEMPRE el N propio de esta fuente, nunca el de las bandas de coste. */
  n: number
  percentil: number
  p25: number
  mediana: number
  p75: number
}

export interface IndicadorResultado {
  id: string
  /**
   * La tarjeta de coste JUNTO a la que se publica, si existe. «Junto» es
   * literal: el bloque se renderiza dentro de esa tarjeta, después de su banda,
   * y jamás combinado aritméticamente con ella.
   */
  servicioRelacionado: string | null
  etiqueta: string
  valor: number
  unidad: string
  periodo: string
  serie: PuntoResultado[]
  pares: ParesResultado | null
  /**
   * La mediana del grupo AÑO A AÑO, sobre un panel fijo (los mismos municipios
   * todos los años) y con su n. Opcional: casi ninguna fuente la da, y sin ella
   * la página dice que del grupo sólo hay el último año. Exige `pares`.
   */
  paresSerie?: { anio: number; mediana: number; n: number }[] | null
  /** Decimales con que se pinta la cifra (por defecto 1): «0,87 visitas» no es «0,9». */
  decimales?: number
  /**
   * La cuenta que acompaña a un porcentaje («16 de 129 zonas verdes»). Texto
   * derivado; nunca mitades de cociente.
   */
  absoluto?: string
  /** `porcentaje`: valor y serie van de 0 a 100 y su evolución se dice en puntos, no en índice. */
  escala?: (typeof ESCALAS)[number]
  /**
   * Lo pone quien construye el resultado si la cifra cuenta grados que declara una
   * encuesta. Exige `escala`.
   */
  declara?: Declarado
  /**
   * En qué fase aparece el último cambio. Nunca una explicación: el validador
   * rechaza las palabras causales.
   */
  contexto?: string
  /**
   * La frase no-causal, obligatoria y visible: qué agrega la fuente y por qué
   * el resultado no es producto del servicio municipal.
   */
  comoSeLee: string
  caveats: string[]
  fuente: { nombre: string; url: string; atribucion: string }
}

export interface ResultadosBloque {
  items: IndicadorResultado[]
  /**
   * Los resultados que NO existen, dichos: la ausencia medida es un dato. Sin
   * estación de aire en el término no hay indicador de aire, y publicar esa
   * ausencia vale más que tomar prestada la estación del vecino.
   */
  ausencias: { tema: string; motivo: string }[]
}

function esNumeroFinito(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

/**
 * Valida el bloque entero. Lanza con mensaje concreto: un resultado a medias
 * publicado es peor que ninguno, porque hereda la credibilidad de las tarjetas
 * de al lado.
 */
export function validarResultados(bloque: unknown): ResultadosBloque {
  const b = bloque as Partial<ResultadosBloque> | null
  if (!b || !Array.isArray(b.items) || !Array.isArray(b.ausencias)) {
    throw new Error('[resultados] el bloque necesita items[] y ausencias[]')
  }
  for (const raw of b.items) {
    const r = raw as unknown as Record<string, unknown>
    for (const campo of CAMPOS_PROHIBIDOS) {
      if (campo in r) {
        throw new Error(
          `[resultados] «${String(r.id ?? '?')}» trae «${campo}» — un resultado no lleva ` +
            `personas ni mitades de cociente; si viene de otra familia, no se copia`,
        )
      }
    }
    const i = raw as IndicadorResultado
    if (!i.id || !i.etiqueta) throw new Error('[resultados] item sin id o etiqueta')
    if (!esNumeroFinito(i.valor)) throw new Error(`[resultados] «${i.id}» sin valor numérico`)
    if (!i.periodo) throw new Error(`[resultados] «${i.id}» sin periodo`)
    if (!i.comoSeLee || i.comoSeLee.length < 40) {
      throw new Error(
        `[resultados] «${i.id}» sin frase no-causal (comoSeLee): es obligatoria y visible`,
      )
    }
    if (!i.fuente?.url || !i.fuente?.atribucion) {
      throw new Error(`[resultados] «${i.id}» sin fuente con url y atribución`)
    }
    for (const p of i.serie ?? []) {
      if (!esNumeroFinito(p.valor) || !esNumeroFinito(p.anio)) {
        throw new Error(`[resultados] «${i.id}» con punto de serie no numérico`)
      }
    }
    if (i.paresSerie) {
      if (!i.pares) throw new Error(`[resultados] «${i.id}» con serie del grupo y sin pares`)
      for (const p of i.paresSerie) {
        if (
          !esNumeroFinito(p.anio) ||
          !esNumeroFinito(p.mediana) ||
          !esNumeroFinito(p.n) ||
          p.n < 1
        ) {
          throw new Error(
            `[resultados] «${i.id}» con un punto de la serie del grupo sin cifra o sin n`,
          )
        }
      }
    }
    if (
      i.decimales !== undefined &&
      !(Number.isInteger(i.decimales) && i.decimales >= 0 && i.decimales <= 3)
    ) {
      throw new Error(`[resultados] «${i.id}» con decimales fuera de 0–3`)
    }
    if (i.escala !== undefined) {
      if (!ESCALAS.includes(i.escala)) {
        throw new Error(`[resultados] «${i.id}» con una escala desconocida: «${String(i.escala)}»`)
      }
      for (const n of [i.valor, ...(i.serie ?? []).map((p) => p.valor)]) {
        if (n < 0 || n > 100) {
          throw new Error(`[resultados] «${i.id}» con un porcentaje fuera de 0–100: ${n}`)
        }
      }
    }
    if (i.declara !== undefined) {
      if (!DECLARADOS.includes(i.declara)) {
        throw new Error(
          `[resultados] «${i.id}» con un «declara» desconocido: «${String(i.declara)}»`,
        )
      }
      if (i.escala === undefined) {
        throw new Error(`[resultados] «${i.id}» con «declara» y sin escala`)
      }
    }
    if (
      i.absoluto !== undefined &&
      (typeof i.absoluto !== 'string' || !i.absoluto.trim() || i.absoluto.length > 120)
    ) {
      throw new Error(`[resultados] «${i.id}» con absoluto vacío o de más de 120 caracteres`)
    }
    if (i.absoluto !== undefined && CAUSAL.test(i.absoluto.normalize('NFC'))) {
      throw new Error(
        `[resultados] «${i.id}» con un absoluto que afirma una causa: es una cuenta, no una explicación`,
      )
    }
    if (i.contexto !== undefined) {
      if (i.escala === undefined) {
        throw new Error(`[resultados] «${i.id}» con contexto y sin escala`)
      }
      if (typeof i.contexto !== 'string' || i.contexto.trim().length < 40) {
        throw new Error(`[resultados] «${i.id}» con un contexto de menos de 40 caracteres`)
      }
      if (CAUSAL.test(i.contexto.normalize('NFC'))) {
        throw new Error(
          `[resultados] «${i.id}» con un contexto que afirma una causa: dice en qué fase ` +
            `aparece el cambio, nunca por qué`,
        )
      }
    }
    if (i.pares) {
      if (!esNumeroFinito(i.pares.n) || i.pares.n < 1) {
        throw new Error(`[resultados] «${i.id}» con pares sin n propio`)
      }
      if (!i.pares.conjunto) {
        throw new Error(`[resultados] «${i.id}» con pares sin conjunto declarado`)
      }
    }
  }
  for (const a of b.ausencias) {
    if (!a?.tema || !a?.motivo || a.motivo.length < 30) {
      throw new Error('[resultados] una ausencia necesita tema y motivo explicado')
    }
  }
  return b as ResultadosBloque
}
