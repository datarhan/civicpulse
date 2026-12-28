/**
 * Une las dos mitades de un trozo transcrito por dos modelos de Gemini.
 *
 * Ninguno sirve solo. Medido el 25-12-2026 sobre `1sk3q3c`:
 *
 *  - un modelo general (`gemini-3.8-flash`) escribe cada frase en la lengua en
 *    que se dice y oye los turnos («Vox, José Luis»), pero sus marcas de tiempo
 *    no valen: en una de dos pasadas iguales salieron 120 s desplazadas;
 *  - el dedicado (`gemini-transcribe-1`) da el tiempo de cada palabra y separa
 *    voces, pero pasa al valenciano a quien habla castellano.
 *
 * Así que el TEXTO sale siempre del primero y el TIEMPO y la VOZ del segundo. El
 * texto no se corrige con el otro: se marca dónde no coinciden. Una disputa no
 * dice quién acierta, dice que una máquina sola sostiene esa frase, y una frase
 * así no puede citarse como literal sin que alguien la escuche.
 *
 * Los dos son de la misma casa: que coincidan no es una verificación
 * independiente.
 */
import { ETIQUETAS_POR_TROZO } from './trozo-diarizado'
import { lenguaDeTexto } from './literal-no-servible'
import { stripDiacritics } from './normalize'

export interface PalabraCronometrada {
  texto: string
  /** Segundos desde el principio del trozo. */
  inicio: number
  fin: number
  voz: string | null
}

/**
 * `cifra` y `nombre`: lo que más daño hace mal citado. `lengua`: uno de los dos
 * ha traducido. `solo-uno`: un tramo que el otro no oyó (omisión o invento).
 * `texto`: los dos oyeron algo ahí y no se parece.
 */
export const TIPOS_DE_DISPUTA = ['cifra', 'nombre', 'lengua', 'solo-uno', 'texto'] as const
export type TipoDeDisputa = (typeof TIPOS_DE_DISPUTA)[number]

export interface Disputa {
  tipo: TipoDeDisputa
  /** Lo que escribió el modelo de palabras; vacío si no oyó nada. */
  palabras: string
  /** Lo que escribió el que cronometra; vacío si no oyó nada. */
  tiempos: string
}

export interface LineaDoble {
  inicio: number
  fin: number
  voz: string
  texto: string
  disputas: Disputa[]
  /**
   * El que cronometra se saltó un tramo aquí: la hora sale de repartir las
   * palabras por el hueco y puede fallar en bastantes segundos. No sirve para
   * enlazar una cita a su segundo del vídeo.
   */
  horaEstimada: boolean
}

export type ResultadoDoble =
  | {
      ok: true
      lineas: LineaDoble[]
      /** Las líneas en el formato de `pleno-transcripts/`. */
      texto: string
      /** Parte de las palabras publicadas que el otro modelo también oyó. */
      sostenidas: number
    }
  | { ok: false; motivo: string }

/** Por debajo de esta parte de lo que oyó el otro, el texto está recortado. */
export const MIN_PARTE_DE_PALABRAS = 0.6
/** Palabras seguidas sin pareja para llamarlo un tramo y no una muletilla. */
export const TRAMO_MINIMO = 4
/** Desde aquí dos palabras son la misma dicha de otro modo («moción», «moció»). */
const PARECIDAS = 0.6
/** Lo que se le supone a una palabra que nadie cronometró. */
const S_POR_PALABRA = 0.5
/** Una palabra que «dura» más está tapando lo que el modelo se saltó. Una cifra larga, no. */
const MAX_S_POR_PALABRA = 2
/** Por debajo de esto nadie habla: esas palabras no se dijeron ahí. */
const MIN_S_POR_PALABRA = 0.2
/** Palabras a cada lado entre las que se busca el hueco de un tramo saltado. */
const ALCANCE = 60
/** Lo que cuesta, en segundos, desechar la hora de una palabra más al buscarlo. */
const COSTE_POR_PALABRA = 0.05

const NUMEROS: Record<string, number> = {}
for (const [n, formas] of Object.entries({
  0: 'cero zero',
  1: 'uno un una u primero primer primera',
  2: 'dos dues segundo segunda segon segona',
  3: 'tres tercero tercer tercera',
  4: 'cuatro quatre cuarto cuarta quart quarta',
  5: 'cinco cinc quinto quinta quint cinque cinquena',
  6: 'seis sis',
  7: 'siete set',
  8: 'ocho huit vuit',
  9: 'nueve nou',
  10: 'diez deu',
  11: 'once onze',
  12: 'doce dotze',
  13: 'trece tretze',
  14: 'catorce catorze',
  15: 'quince quinze',
  16: 'dieciseis setze',
  17: 'diecisiete disset desset',
  18: 'dieciocho divuit dihuit',
  19: 'diecinueve denou dinou',
  20: 'veinte vint',
  30: 'treinta trenta',
  40: 'cuarenta quaranta',
  50: 'cincuenta cinquanta',
  60: 'sesenta seixanta',
  70: 'setenta',
  80: 'ochenta huitanta vuitanta',
  90: 'noventa noranta',
  100: 'cien cent',
  1000: 'mil',
}))
  for (const f of formas.split(' ')) NUMEROS[f] = Number(n)

/** «nou» y «set» son también «nuevo» y «sed»: no se exige pareja a un número con letras. */
function cifra(plegada: string): string | null {
  if (/\d/.test(plegada)) return plegada.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '')
  return plegada in NUMEROS ? String(NUMEROS[plegada]) : null
}

const plegar = (s: string) =>
  stripDiacritics(s.toLowerCase().replace(/’/g, "'")).replace(
    /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu,
    '',
  )

/** Los dos escriben «Eh» y «ehm» a su aire: ni sostienen ni desmienten. */
const MULETILLA = /^(?:eh+m*|e+m+|m+h?m*|ah+)$/

function parecido(a: string, b: string): number {
  if (a === b) return 1
  const ca = cifra(a)
  if (ca !== null || cifra(b) !== null) return ca === cifra(b) ? 1 : 0
  if (!a || !b) return 0
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const sig = [i]
    for (let j = 1; j <= b.length; j++)
      sig[j] = Math.min(fila[j] + 1, sig[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    fila = sig
  }
  return 1 - fila[b.length] / Math.max(a.length, b.length)
}

/**
 * «€», «%» o una raya sueltos no se alinean con nada, pero son texto: van con la
 * palabra anterior, o con la primera si abren el trozo.
 */
function pegarSignos(textos: readonly string[]): string[] {
  const out: string[] = []
  let delante = ''
  for (const t of textos) {
    if (plegar(t)) {
      out.push(delante + t)
      delante = ''
    } else if (out.length > 0) out[out.length - 1] += ` ${t}`
    else delante += `${t} `
  }
  return out
}

/** Lo mismo en el lado que cronometra: el grupo va del principio del primero al fin del último. */
function juntarPalabras(palabras: readonly PalabraCronometrada[]): PalabraCronometrada[] {
  let i = 0
  return juntarMillares(palabras.map((p) => p.texto)).map((texto) => {
    const n = texto.split(' ').length
    const grupo = palabras.slice(i, i + n)
    i += n
    return { ...grupo[0], texto, fin: grupo[n - 1].fin }
  })
}

interface Ficha {
  texto: string
  plegada: string
  /** Abre frase: su mayúscula no dice que sea un nombre. */
  abre: boolean
}

/**
 * «115 000» es una sola cifra: el modelo de palabras separa los millares con un
 * espacio. Sólo se juntan grupos de tres tras uno de uno a tres dígitos, para no
 * pegar un año al número que lo sigue. El espacio se conserva en el texto.
 */
export function juntarMillares(textos: readonly string[]): string[] {
  const out: string[] = []
  let abierto = false
  for (const t of textos) {
    if (abierto && /^\d{3}(?!\d)/.test(t)) out[out.length - 1] += ` ${t}`
    else out.push(t)
    abierto = /(?:^|[^\d.,])\d{1,3}(?: \d{3})*$/.test(out[out.length - 1])
  }
  return out
}

/**
 * Tramos de `a` cuya hora hay que estimar: `[de, a]`, ambos incluidos.
 *
 * El dedicado no deja un hueco donde se salta algo: estira la palabra de al lado
 * o retoma tarde. Un tramo sin pareja que no cabe entre sus dos vecinas dice que
 * la hora de las vecinas tampoco vale, así que se busca alrededor la ventana más
 * corta que les venga justa al ritmo del trozo. Que sobre sitio cuesta igual que
 * que falte: si no, un silencio largo al final del trozo se lo llevaría todo.
 */
function tramosSaltados(
  pareja: readonly number[],
  crono: readonly PalabraCronometrada[],
  duracion: number,
): { de: number; a: number; inicio: number; fin: number }[] {
  const n = pareja.length
  const ritmo =
    crono.reduce(
      (t, p, j) => t + Math.min(MAX_S_POR_PALABRA, (crono[j + 1]?.inicio ?? p.fin) - p.inicio),
      0,
    ) / crono.length
  /** Donde empieza la ventana que abre en `i`, o `null` si ahí no hay hora. */
  const abre = (i: number) => (i <= 0 ? 0 : pareja[i] >= 0 ? crono[pareja[i]].inicio : null)
  /** Donde acaba la que cierra en `i`: al empezar la siguiente, no al acabar ésta. */
  const cierra = (i: number) =>
    i >= n - 1 ? duracion : pareja[i + 1] >= 0 ? crono[pareja[i + 1]].inicio : null
  const out: { de: number; a: number; inicio: number; fin: number }[] = []
  for (let i = 0; i < n; i++) {
    if (pareja[i] >= 0) continue
    let q = i
    while (q + 1 < n && pareja[q + 1] < 0) q++
    const p = i
    i = q
    const cuantas = q - p + 1
    const desde = p > 0 ? finCreible(crono[pareja[p - 1]]) : 0
    const hasta = cierra(q) ?? duracion
    if (cuantas < TRAMO_MINIMO || hasta - desde >= MIN_S_POR_PALABRA * cuantas) continue
    let mejor = { coste: Infinity, de: p, a: q, inicio: desde, fin: hasta }
    for (let de = p; de >= Math.max(0, p - ALCANCE); de--) {
      const inicio = abre(de)
      if (inicio === null) continue
      for (let a = q; a <= Math.min(n - 1, q + ALCANCE); a++) {
        const fin = cierra(a)
        if (fin === null) continue
        const palabras = a - de + 1
        const coste = Math.abs(ritmo * palabras - (fin - inicio)) + COSTE_POR_PALABRA * palabras
        if (coste < mejor.coste) mejor = { coste, de, a, inicio, fin }
      }
    }
    const previo = out.at(-1)
    if (previo && mejor.de <= previo.a) {
      previo.a = Math.max(previo.a, mejor.a)
      previo.fin = Math.max(previo.fin, mejor.fin)
      if (mejor.de < previo.de) {
        previo.de = mejor.de
        previo.inicio = mejor.inicio
      }
    } else out.push({ de: mejor.de, a: mejor.a, inicio: mejor.inicio, fin: mejor.fin })
  }
  return out
}

/** El fin de una palabra sin el tramo que tapa cuando está estirada. */
const finCreible = (p: PalabraCronometrada) =>
  /\d/.test(p.texto) ? p.fin : Math.min(p.fin, p.inicio + MAX_S_POR_PALABRA)

function fichas(textos: readonly string[]): Ficha[] {
  const out: Ficha[] = []
  let abre = true
  for (const texto of textos) {
    const plegada = plegar(texto)
    if (plegada) out.push({ texto, plegada, abre })
    // Tras una muletilla la frase sigue sin abrirse: «Eh, Vox» no hace de Vox un nombre suelto.
    abre = /[.?!…:]["»”)]*$/.test(texto) || (abre && !plegada)
  }
  return out
}

const esNombre = (f: Ficha) =>
  !f.abre && /^[^\p{L}\p{N}]*\p{Lu}/u.test(f.texto) && !cifra(f.plegada)

/** Parejas `[i, j]` de una alineación global; -1 en el lado que falta. */
function alinear(a: readonly Ficha[], b: readonly Ficha[]): [number, number, number][] {
  const n = a.length
  const m = b.length
  const ancho = m + 1
  const puntos = new Float32Array((n + 1) * ancho)
  const paso = new Uint8Array((n + 1) * ancho)
  const cache = new Map<string, number>()
  const sim = (x: string, y: string) => {
    if (x === y) return 1
    const k = `${x} ${y}`
    let v = cache.get(k)
    if (v === undefined) cache.set(k, (v = parecido(x, y)))
    return v
  }
  for (let i = 1; i <= n; i++) {
    puntos[i * ancho] = -i
    paso[i * ancho] = 1
  }
  for (let j = 1; j <= m; j++) {
    puntos[j] = -j
    paso[j] = 2
  }
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      const s = sim(a[i - 1].plegada, b[j - 1].plegada)
      const casa = puntos[(i - 1) * ancho + j - 1] + (s === 1 ? 3 : s >= PARECIDAS ? 1.5 : -1.5)
      const falta = puntos[(i - 1) * ancho + j] - 1
      const sobra = puntos[i * ancho + j - 1] - 1
      const mejor = Math.max(casa, falta, sobra)
      puntos[i * ancho + j] = mejor
      paso[i * ancho + j] = mejor === casa ? 0 : mejor === falta ? 1 : 2
    }
  const out: [number, number, number][] = []
  let i = n
  let j = m
  while (i > 0 || j > 0) {
    const p = paso[i * ancho + j]
    if (p === 0) {
      i--
      j--
      out.push([i, j, sim(a[i].plegada, b[j].plegada)])
    } else if (p === 1) out.push([--i, -1, 0])
    else out.push([-1, --j, 0])
  }
  return out.reverse()
}

/** Una voz que asoma una sola palabra a mitad de frase es ruido del que separa. */
function alisarVoces(voces: (string | null)[], abreFrase: readonly boolean[]): void {
  for (let i = 1; i < voces.length; i++) {
    const suelta = voces[i] !== voces[i - 1] && voces[i + 1] !== voces[i]
    const fraseEntera = abreFrase[i] && (i + 1 >= voces.length || abreFrase[i + 1])
    if (suelta && !fraseEntera && !abreFrase[i]) voces[i] = voces[i - 1]
  }
}

/** Una línea como se escribe en la transcripción. */
export const lineaDeTranscripcion = (
  l: Pick<LineaDoble, 'inicio' | 'fin' | 'voz' | 'texto'>,
): string => `[${l.inicio.toFixed(1)} → ${l.fin.toFixed(1)}] (${l.voz}) ${l.texto}`

export function unirTrozo(
  trozo: { texto: string; palabras: readonly PalabraCronometrada[]; duracion: number },
  { desplazamiento, indice }: { desplazamiento: number; indice: number },
): ResultadoDoble {
  const no = (motivo: string): ResultadoDoble => ({
    ok: false,
    motivo: `trozo ${indice}: ${motivo}`,
  })
  const a = fichas(juntarMillares(pegarSignos(trozo.texto.split(/\s+/).filter(Boolean))))
  // El que cronometra trae cada palabra suelta; las que son sólo signo se caen
  // de las dos listas a la vez, para que los índices sigan valiendo.
  const crono = juntarPalabras(trozo.palabras.filter((p) => plegar(p.texto)))
  if (a.length === 0) return no('el modelo de palabras no devolvió texto')
  if (crono.length === 0) return no('el modelo de tiempos no devolvió palabras')
  if (crono.some((p) => !Number.isFinite(p.inicio) || !Number.isFinite(p.fin)))
    return no('una palabra no trae marcas de tiempo — no se le inventa una')
  const b = fichas(crono.map((p) => p.texto))
  if (a.length < MIN_PARTE_DE_PALABRAS * b.length)
    return no(`el texto trae ${a.length} palabras y el otro modelo oyó ${b.length}: está recortado`)

  const pares = alinear(a, b)
  const pareja = new Array<number>(a.length).fill(-1)
  const sim = new Array<number>(a.length).fill(0)
  for (const [i, j, s] of pares)
    if (i >= 0 && j >= 0) {
      pareja[i] = j
      sim[i] = s
    }

  // ── Voz ──
  const voces: (string | null)[] = pareja.map((j) => (j >= 0 ? crono[j].voz : null))
  const conPareja = pareja.map((j) => j >= 0)
  const primera = conPareja.indexOf(true)
  for (let i = 0; i < a.length; i++)
    if (!conPareja[i])
      voces[i] = i === 0 || i < primera ? voces[Math.max(primera, 0)] : voces[i - 1]
  alisarVoces(
    voces,
    a.map((f) => f.abre),
  )
  const orden: string[] = []
  const etiqueta = (voz: string | null) => {
    if (!voz) return 'UNKNOWN'
    if (!orden.includes(voz)) orden.push(voz)
    return `SPEAKER_${String(indice * ETIQUETAS_POR_TROZO + orden.indexOf(voz)).padStart(2, '0')}`
  }
  if (new Set(voces).size > ETIQUETAS_POR_TROZO)
    return no(`más de ${ETIQUETAS_POR_TROZO} voces: la etiqueta pisaría las del trozo siguiente`)

  // ── Líneas: una por frase, partida donde cambia la voz ──
  const tramos: { de: number; a: number }[] = []
  for (let i = 0; i < a.length; i++) {
    const ultimo = tramos.at(-1)
    if (!ultimo || a[i].abre || voces[i] !== voces[i - 1]) tramos.push({ de: i, a: i })
    else ultimo.a = i
  }
  const lineaDe = new Array<number>(a.length)
  tramos.forEach((t, k) => {
    for (let i = t.de; i <= t.a; i++) lineaDe[i] = k
  })

  // ── Tiempo ──
  const saltados = tramosSaltados(pareja, crono, trozo.duracion)
  const saltadoEn = (i: number) => saltados.find((s) => i >= s.de && i <= s.a)
  const tiempo = (i: number): { inicio: number; fin: number } => {
    const s = saltadoEn(i)
    if (s) {
      const cada = (s.fin - s.inicio) / (s.a - s.de + 1)
      return { inicio: s.inicio + cada * (i - s.de), fin: s.inicio + cada * (i - s.de + 1) }
    }
    if (pareja[i] >= 0) return { ...crono[pareja[i]], fin: finCreible(crono[pareja[i]]) }
    let p = i
    while (p >= 0 && pareja[p] < 0) p--
    let q = i
    while (q < a.length && pareja[q] < 0) q++
    const desde = p >= 0 ? tiempo(p).fin : 0
    const hasta = q < a.length ? tiempo(q).inicio : trozo.duracion
    const cada = Math.max(0, Math.min(S_POR_PALABRA, (hasta - desde) / (q - p - 1)))
    return { inicio: desde + cada * (i - p - 1), fin: desde + cada * (i - p) }
  }

  // ── Disputas ──
  const disputas: Disputa[][] = tramos.map(() => [])
  const anota = (linea: number, d: Disputa) => {
    const ya = disputas[linea].some(
      (x) => x.tipo === d.tipo && x.palabras === d.palabras && x.tiempos === d.tiempos,
    )
    if (!ya) disputas[linea].push(d)
  }
  const limpio = (f: Ficha | null) =>
    f?.texto.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') ?? ''
  let ultimaA = -1
  let racha: typeof pares = []
  const cierraRacha = () => {
    const utiles = racha.filter(([i, j]) => !MULETILLA.test(i >= 0 ? a[i].plegada : b[j].plegada))
    const deA = utiles.filter(([i]) => i >= 0)
    const deB = utiles.filter(([, j]) => j >= 0)
    if (Math.max(deA.length, deB.length) >= TRAMO_MINIMO) {
      const d: Disputa = {
        tipo: deA.length === 0 || deB.length === 0 ? 'solo-uno' : 'texto',
        palabras: deA.map(([i]) => a[i].texto).join(' '),
        tiempos: deB.map(([, j]) => b[j].texto).join(' '),
      }
      const lineas = new Set(deA.map(([i]) => lineaDe[i]))
      if (lineas.size === 0) lineas.add(lineaDe[Math.max(ultimaAntes, 0)])
      for (const l of lineas) anota(l, d)
    }
    racha = []
  }
  let ultimaAntes = -1
  for (const par of pares) {
    const [i, j, s] = par
    const fa = i >= 0 ? a[i] : null
    const fb = j >= 0 ? b[j] : null
    if (s >= PARECIDAS) {
      cierraRacha()
    } else {
      if (racha.length === 0) ultimaAntes = ultimaA
      racha.push(par)
      const linea = lineaDe[i >= 0 ? i : Math.max(ultimaA, 0)]
      const na = fa && cifra(fa.plegada)
      const nb = fb && cifra(fb.plegada)
      const conDigitos = /\d/.test((fa?.plegada ?? '') + (fb?.plegada ?? ''))
      const d = { palabras: limpio(fa), tiempos: limpio(fb) }
      if (conDigitos || (na && nb)) anota(linea, { tipo: 'cifra', ...d })
      else if ((fa && esNombre(fa)) || (fb && esNombre(fb))) anota(linea, { tipo: 'nombre', ...d })
    }
    if (i >= 0) ultimaA = i
  }
  cierraRacha()

  const sinApoyo = (t: { de: number; a: number }) =>
    sim.slice(t.de, t.a + 1).every((s) => s < PARECIDAS)
  tramos.forEach((t, k) => {
    const dichas = a.slice(t.de, t.a + 1).filter((f) => !MULETILLA.test(f.plegada))
    if (dichas.length > 0 && sinApoyo(t) && disputas[k].length === 0)
      anota(k, { tipo: 'solo-uno', palabras: dichas.map((f) => f.texto).join(' '), tiempos: '' })
  })

  const lineas: LineaDoble[] = tramos.map((t, k) => {
    const suyas = a.slice(t.de, t.a + 1)
    const texto = suyas.map((f) => f.texto).join(' ')
    const js = pareja.slice(t.de, t.a + 1).filter((j) => j >= 0)
    if (js.length > 0) {
      const otro = b.slice(js[0], js[js.length - 1] + 1)
      const la = lenguaDeTexto(texto)
      const lb = lenguaDeTexto(otro.map((f) => f.texto).join(' '))
      if (la && lb && la !== lb) anota(k, { tipo: 'lengua', palabras: la, tiempos: lb })
    }
    const inicio = tiempo(t.de).inicio
    return {
      inicio: inicio + desplazamiento,
      fin: Math.max(inicio, tiempo(t.a).fin) + desplazamiento,
      // Una frase que el que separa voces no oyó no tiene voz: heredar la de la
      // anterior pondría «Vox.» en boca de quien acababa de hablar.
      voz: sinApoyo(t) ? 'UNKNOWN' : etiqueta(voces[t.de]),
      texto,
      disputas: disputas[k],
      horaEstimada: saltados.some((s) => s.de <= t.a && s.a >= t.de),
    }
  })
  return {
    ok: true,
    lineas,
    texto: lineas.map(lineaDeTranscripcion).join('\n'),
    sostenidas: sim.filter((s) => s >= PARECIDAS).length / a.length,
  }
}
