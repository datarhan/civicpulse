/**
 * Que el extractor de declaraciones no cite lo que el motor de dos modelos marcó
 * (`transcripcion-doble.ts`): las líneas en que los dos no coinciden y las que
 * llevan la hora estimada.
 *
 * Dos barreras. La primera quita esas líneas de lo que lee el modelo: mirar sólo
 * la cita no basta, porque la cifra de una declaración y su contexto pueden salir
 * de la línea de al lado. La segunda exige que la cita esté seguida en un tramo
 * de líneas limpias: sin ella, el modelo podría coser lo de antes y lo de después
 * de una línea oculta en una frase que nadie dijo.
 *
 * El motor sigue en pruebas y no publica nada. Quien lo publique tiene que dejar
 * su `disputas.json` en `pleno-disputas/<id>.json`, en la raíz del repositorio.
 */
import { normaliseForQuoteMatch } from './quote-match'
import { lineaDeTranscripcion, type Disputa } from './transcripcion-doble'

/** Lo que ve el modelo en lugar del texto de una línea marcada. */
export const MARCA_OCULTA = '[línea sin verificar]'

/** Lo que se usa del `disputas.json` que escribe `transcribe:doble`. */
export interface FichaDeDisputas {
  id: string
  lineas: number
  disputadas: number
  conHoraEstimada: number
  items: {
    inicio: number
    fin: number
    voz: string
    texto: string
    horaEstimada: boolean
    disputas: Disputa[]
  }[]
}

export type Ocultacion =
  | {
      ok: true
      texto: string
      lineas: number
      ocultas: { total: number; disputadas: number; conHoraEstimada: number }
    }
  | { ok: false; motivo: string }

function esFicha(x: unknown): x is FichaDeDisputas {
  const f = x as FichaDeDisputas | null
  return (
    !!f &&
    [f.lineas, f.disputadas, f.conHoraEstimada].every(Number.isInteger) &&
    Array.isArray(f.items) &&
    f.items.every(
      (i) =>
        !!i &&
        Number.isFinite(i.inicio) &&
        Number.isFinite(i.fin) &&
        typeof i.voz === 'string' &&
        typeof i.texto === 'string' &&
        typeof i.horaEstimada === 'boolean' &&
        Array.isArray(i.disputas),
    )
  )
}

/**
 * La transcripción sin el texto de las líneas marcadas. Se niega si la ficha no es
 * de ese texto: ocultar «casi todas» se leería igual que haberlas ocultado.
 */
export function ocultarDisputas(transcripcion: string, ficha: unknown, id: string): Ocultacion {
  const no = (motivo: string): Ocultacion => ({ ok: false, motivo })
  if (!esFicha(ficha)) return no('la ficha de disputas no tiene la forma esperada')
  if (ficha.id !== id) return no(`la ficha de disputas es de la sesión ${ficha.id}`)
  const lineas = transcripcion.split('\n')
  const conTexto = lineas.filter((l) => l.trim()).length
  if (conTexto !== ficha.lineas)
    return no(`la transcripción tiene ${conTexto} líneas y su ficha de disputas, ${ficha.lineas}`)
  const disputadas = ficha.items.filter((i) => i.disputas.length > 0).length
  const conHoraEstimada = ficha.items.filter((i) => i.horaEstimada).length
  if (disputadas !== ficha.disputadas || conHoraEstimada !== ficha.conHoraEstimada)
    return no('la ficha de disputas no trae todas las líneas marcadas que dice tener')
  const presentes = new Set(lineas)
  const marcadas = new Map(
    ficha.items.map((i) => [
      lineaDeTranscripcion(i),
      lineaDeTranscripcion({ ...i, texto: MARCA_OCULTA }),
    ]),
  )
  const ausentes = [...marcadas.keys()].filter((l) => !presentes.has(l)).length
  if (ausentes) return no(`${ausentes} líneas de la ficha de disputas no están en la transcripción`)
  return {
    ok: true,
    texto: lineas.map((l) => marcadas.get(l) ?? l).join('\n'),
    lineas: conTexto,
    ocultas: { total: ficha.items.length, disputadas, conHoraEstimada },
  }
}

/** ¿Está la cita, palabra por palabra, seguida en un tramo sin líneas ocultas? */
export function buscadorDeCitas(textoOculto: string): (cita: string) => boolean {
  const tramos: string[][] = [[]]
  for (const linea of textoOculto.split('\n')) {
    if (linea.endsWith(MARCA_OCULTA)) tramos.push([])
    else tramos[tramos.length - 1].push(normaliseForQuoteMatch(linea))
  }
  const heno = tramos.map((t) => ` ${t.filter(Boolean).join(' ')} `)
  return (cita) => {
    const aguja = normaliseForQuoteMatch(cita)
    return aguja !== '' && heno.some((h) => h.includes(` ${aguja} `))
  }
}
