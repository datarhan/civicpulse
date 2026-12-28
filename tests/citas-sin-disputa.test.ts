/**
 * El extractor de declaraciones no cita lo que el motor de dos modelos marcó.
 *
 * Dos barreras: el modelo no llega a leer esas líneas, y una cita sólo se admite
 * si está seguida en un tramo de líneas limpias. Lo que no se puede comprobar
 * —ficha de otra transcripción, ficha que falta— se niega.
 */
import { spawn } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import {
  MARCA_OCULTA,
  buscadorDeCitas,
  ocultarDisputas,
  type FichaDeDisputas,
} from '../src/scraper/citas-sin-disputa'
import { extractClaimsWithLlm } from '../src/scraper/pleno-claim-llm'
import { lineaDeTranscripcion } from '../src/scraper/transcripcion-doble'
import { parseDiarizedTranscript } from '../src/scraper/voice-id'

const l = (inicio: number, texto: string, voz = 'SPEAKER_01') => ({
  inicio,
  fin: inicio + 5,
  voz,
  texto,
})
const LIMPIA_1 = l(10, 'El contracte de neteja puja a cinquanta mil euros.')
const DISPUTADA = l(20, 'La parcel·la es va vendre per 1.115 euros el mes passat.')
const LIMPIA_2 = l(30, 'I el termini acaba al juny, com ja vam dir ací.')
const LIMPIA_3 = l(40, 'Per això votarem a favor de la proposta.')
const SIN_HORA = l(50, 'Ho vam demanar per escrit fa tres mesos.')
const TODAS = [LIMPIA_1, DISPUTADA, LIMPIA_2, LIMPIA_3, SIN_HORA]
const TEXTO = TODAS.map(lineaDeTranscripcion).join('\n') + '\n'
const FICHA: FichaDeDisputas = {
  id: 'px',
  lineas: 5,
  disputadas: 1,
  conHoraEstimada: 1,
  items: [
    {
      ...DISPUTADA,
      horaEstimada: false,
      disputas: [{ tipo: 'cifra', palabras: '1.115', tiempos: '115' }],
    },
    { ...SIN_HORA, horaEstimada: true, disputas: [] },
  ],
}
const oculto = (texto = TEXTO, ficha: unknown = FICHA) => ocultarDisputas(texto, ficha, 'px')
const limpio = () => {
  const r = oculto()
  if (r.ok === false) throw new Error(r.motivo)
  return r
}

describe('ocultarDisputas', () => {
  it('quita el texto de la línea en disputa y de la de hora estimada, y sólo el de ésas', () => {
    const r = limpio()
    expect(r.ocultas).toEqual({ total: 2, disputadas: 1, conHoraEstimada: 1 })
    expect(r.texto).not.toMatch(/1\.115|parcel|demanar/)
    const lineas = r.texto.trimEnd().split('\n')
    expect(lineas).toHaveLength(5)
    expect(lineas[0]).toBe(lineaDeTranscripcion(LIMPIA_1))
    expect(lineas[1]).toBe(`[20.0 → 25.0] (SPEAKER_01) ${MARCA_OCULTA}`)
    // Sigue siendo una transcripción para quien la lea detrás.
    expect(parseDiarizedTranscript(r.texto)).toHaveLength(5)
  })

  it('sin nada marcado, el texto sale igual', () => {
    const r = oculto(TEXTO, { ...FICHA, disputadas: 0, conHoraEstimada: 0, items: [] })
    expect(r).toMatchObject({ ok: true, texto: TEXTO, ocultas: { total: 0 } })
  })

  it.each([
    ['es de otra sesión', TEXTO, { ...FICHA, id: 'py' }],
    ['tiene otro número de líneas', TEXTO.replace(/\n[^\n]*\n$/, '\n'), FICHA],
    ['habla de una línea que el texto no trae', TEXTO.replace('1.115', '115'), FICHA],
    ['trae menos filas marcadas de las que cuenta', TEXTO, { ...FICHA, items: [FICHA.items[1]] }],
    ['trae menos horas estimadas de las que cuenta', TEXTO, { ...FICHA, items: [FICHA.items[0]] }],
    ['trae filas sin forma', TEXTO, { ...FICHA, items: [{}, {}] }],
    ['no es una ficha', TEXTO, {}],
    ['es ilegible', TEXTO, null],
  ])('se niega si la ficha %s', (_, texto, ficha) => {
    const r = oculto(texto, ficha)
    expect(r.ok).toBe(false)
    if (r.ok === false) expect(r.motivo.length).toBeGreaterThan(10)
  })

  it('una línea repetida igual, hora incluida, se oculta en todos sus sitios', () => {
    const r = ocultarDisputas(
      TEXTO + lineaDeTranscripcion(DISPUTADA) + '\n',
      { ...FICHA, lineas: 6 },
      'px',
    )
    expect(r.ok && r.texto).not.toMatch(/1\.115/)
  })
})

describe('buscadorDeCitas', () => {
  const admite = (cita: string) => buscadorDeCitas(limpio().texto)(cita)
  it('admite una cita literal de una línea limpia, con otra puntuación y otras mayúsculas', () => {
    expect(admite('el contracte de neteja puja a cinquanta mil euros')).toBe(true)
  })
  it('admite la que cruza dos líneas limpias seguidas', () => {
    expect(admite('com ja vam dir ací. Per això votarem a favor')).toBe(true)
  })
  it('rechaza la que cose dos líneas limpias por encima de una oculta', () => {
    expect(admite('cinquanta mil euros. I el termini acaba al juny')).toBe(false)
  })
  it('rechaza la de la línea oculta, la que lleva la marca y la que no está', () => {
    expect(admite(DISPUTADA.texto)).toBe(false)
    expect(admite(`euros ${MARCA_OCULTA} I el termini`)).toBe(false)
    expect(admite('El contracte de neteja puja a seixanta mil euros.')).toBe(false)
    expect(admite('…')).toBe(false)
  })
  it('no casa a media palabra', () => {
    expect(admite('ontracte de neteja puja a cinquanta')).toBe(false)
  })
})

const declaracion = (verbatim: string, confidence = 0.9) => ({
  type: 'afirmacion_numerica',
  speakerSlug: null,
  verbatim,
  context: 'Es parla del contracte de neteja i del seu import.',
  topic: 'fiscal',
  entities: { amountEuros: 50000 },
  accusationSubtype: null,
  confidence,
  reasoning: 'Xifra concreta',
})

describe('extractClaimsWithLlm con citaAdmitida', () => {
  const extrae = (claims: unknown[], citaAdmitida?: (v: string) => boolean) =>
    extractClaimsWithLlm(
      limpio().texto,
      {
        plenoId: 'px',
        plenoDate: '2026-01-01',
        currentSeats: [{ bloc: 'PSOE', seats: 11 }],
        windowChars: 5000,
        citaAdmitida,
      },
      async (): Promise<any> => ({ claims }),
    )

  it('descarta la cita que no se admite y la cuenta', async () => {
    const r = await extrae(
      [declaracion(LIMPIA_1.texto), declaracion('cinquanta mil euros. I el termini acaba')],
      buscadorDeCitas(limpio().texto),
    )
    expect(r.items.map((c) => c.verbatim)).toEqual([LIMPIA_1.texto])
    expect(r.stats.citasNoAdmitidas).toBe(1)
  })

  it('la descartada no se lleva por delante a la buena que empieza igual', async () => {
    const r = await extrae(
      [
        declaracion('El contracte de neteja puja a cinquanta mil euros. I el termini'),
        declaracion(LIMPIA_1.texto),
      ],
      buscadorDeCitas(limpio().texto),
    )
    expect(r.items.map((c) => c.verbatim)).toEqual([LIMPIA_1.texto])
  })

  it('sin la opción no se descarta nada', async () => {
    const r = await extrae([declaracion('una cita que no está en el texto')])
    expect(r.items).toHaveLength(1)
    expect(r.stats.citasNoAdmitidas).toBe(0)
  })
})

describe('extract-pleno-claims, la orden de verdad', () => {
  let caja = ''
  let servidor: Server | null = null
  afterEach(() => {
    servidor?.close()
    servidor = null
    rmSync(caja, { recursive: true, force: true })
  })

  /** Arenero con un modelo de mentira que apunta lo que le preguntan. */
  async function corre(montar: (raiz: string) => void) {
    caja = mkdtempSync(join(tmpdir(), 'extract-disputas-'))
    const data = join(caja, 'public/data')
    mkdirSync(join(data, 'pleno-transcripts'), { recursive: true })
    const escribir = (f: string, v: unknown) => writeFileSync(join(data, f), JSON.stringify(v))
    escribir('promises.json', { frozenUntil: null, items: [] })
    escribir('plenos.json', { items: [{ id: 'px', date: '2026-01-01' }] })
    writeFileSync(join(data, 'pleno-transcripts/px.txt'), TEXTO)
    copyFileSync(resolve('public/data/officials.json'), join(data, 'officials.json'))
    montar(caja)
    const preguntas: string[] = []
    servidor = createServer((req, res) => {
      let cuerpo = ''
      req.on('data', (d) => (cuerpo += d))
      req.on('end', () => {
        preguntas.push(cuerpo)
        const claims = [declaracion(LIMPIA_1.texto), declaracion(DISPUTADA.texto)]
        const contenido = JSON.stringify({ claims })
        res.setHeader('content-type', 'application/json')
        res.end(
          JSON.stringify({
            message: { role: 'assistant', content: contenido },
            response: contenido,
            done: true,
          }),
        )
      })
    })
    await new Promise<void>((ok) => servidor!.listen(0, '127.0.0.1', ok))
    const { port } = servidor.address() as AddressInfo
    const hijo = spawn(
      resolve('node_modules/.bin/tsx'),
      [resolve('scripts/extract-pleno-claims.ts'), 'px'],
      {
        cwd: caja,
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          TMPDIR: process.env.TMPDIR,
          LLM_BACKEND: 'ollama',
          OLLAMA_URL: `http://127.0.0.1:${port}`,
        },
      },
    )
    let salida = ''
    hijo.stdout.on('data', (d) => (salida += d))
    hijo.stderr.on('data', (d) => (salida += d))
    const codigo = await new Promise<number | null>((ok) => hijo.on('close', ok))
    const items = JSON.parse(
      readFileSync(join(data, 'pleno-claims-suggestions.json'), 'utf8'),
    ).items
    return { codigo, salida, preguntas, items: items as { verbatim: string }[] }
  }
  const conFicha = (ficha: unknown) => (raiz: string) => {
    mkdirSync(join(raiz, 'pleno-disputas'))
    writeFileSync(join(raiz, 'pleno-disputas/px.json'), JSON.stringify(ficha))
  }

  it('con ficha, el modelo no lee lo marcado y su cita no se escribe', async () => {
    const r = await corre(conFicha(FICHA))
    expect(r.codigo, r.salida).toBe(0)
    expect(r.preguntas.length).toBeGreaterThan(0)
    expect(r.preguntas.join('')).toContain('cinquanta mil euros')
    expect(r.preguntas.join('')).not.toMatch(/1\.115 euros|Ho vam demanar/)
    expect(r.items.map((c) => c.verbatim)).toEqual([LIMPIA_1.texto])
    expect(r.salida).toMatch(
      /2 de 5 líneas ocultas al modelo \(1 en disputa, 1 con hora estimada\)/,
    )
    expect(r.salida).toMatch(/1 cita\(s\) descartada\(s\)/)
  }, 60_000)

  it('sin ficha ni rastro del motor, extrae como siempre', async () => {
    const r = await corre(() => {})
    expect(r.preguntas.join('')).toContain('1.115 euros')
    expect(r.items.length).toBeGreaterThan(0)
  }, 60_000)

  it('una ficha que no casa con el texto: no pregunta a nadie', async () => {
    const r = await corre(conFicha({ ...FICHA, lineas: 9 }))
    expect(r.preguntas).toEqual([])
    expect(r.items).toEqual([])
    expect(r.salida).toMatch(/px: .*no se extrae/)
    // Ni vacía ni backend caído: saltada, con su motivo, y no sale 0.
    expect(r.salida).toMatch(/(^|[^-])attempted 0 · .*skipped .*disputas.*=1/m)
    expect(r.codigo).toBe(1)
  }, 60_000)

  it('una ficha ilegible: no pregunta a nadie', async () => {
    const r = await corre((raiz) => {
      mkdirSync(join(raiz, 'pleno-disputas'))
      writeFileSync(join(raiz, 'pleno-disputas/px.json'), '{')
    })
    expect(r.preguntas).toEqual([])
    expect(r.codigo).toBe(1)
  }, 60_000)

  it('el grupo sale de la línea limpia, no de una oculta con las mismas palabras', async () => {
    // A más de ALIGN_DRIFT_SECONDS, para que el mapa dé a cada línea su grupo.
    const oculta = l(10, `Diuen: ${LIMPIA_1.texto}`, 'SPEAKER_02')
    const limpia = { ...LIMPIA_1, inicio: 1000, fin: 1005 }
    const lineas = [oculta, limpia, { ...LIMPIA_3, inicio: 1010, fin: 1015 }]
    const fila = (label: string, bloc: string) => ({
      label,
      bloc,
      slug: null,
      heardAs: null,
      evidence: [],
      namesIndividual: false,
      weak: false,
    })
    const segmento = (x: typeof oculta) => ({
      start: x.inicio,
      end: x.fin,
      speaker: x.voz,
      text: x.texto,
    })
    const r = await corre((raiz) => {
      writeFileSync(
        join(raiz, 'public/data/pleno-transcripts/px.txt'),
        lineas.map(lineaDeTranscripcion).join('\n') + '\n',
      )
      conFicha({
        ...FICHA,
        lineas: 3,
        conHoraEstimada: 0,
        items: [{ ...FICHA.items[0], ...oculta }],
      })(raiz)
      mkdirSync(join(raiz, 'pleno-speaker-map'))
      writeFileSync(
        join(raiz, 'pleno-speaker-map/px.json'),
        JSON.stringify({
          segments: lineas.map(segmento),
          rows: [fila('SPEAKER_02', 'PP'), fila('SPEAKER_01', 'PSOE')],
        }),
      )
    })
    expect(r.salida).toMatch(/3\/3 transcript line\(s\) attributed/)
    expect(r.items).toMatchObject([{ verbatim: LIMPIA_1.texto, speakerGroup: 'PSOE' }])
  }, 60_000)

  it('la negativa conserva las declaraciones que ya había', async () => {
    const vieja = {
      ...declaracion('una de antes'),
      id: 'v1',
      plenoId: 'px',
      plenoDate: '2026-01-01',
    }
    const r = await corre((raiz) => {
      conFicha({ ...FICHA, lineas: 9 })(raiz)
      writeFileSync(
        join(raiz, 'public/data/pleno-claims-suggestions.json'),
        JSON.stringify({ items: [vieja] }),
      )
    })
    expect(r.items.map((c) => c.verbatim)).toEqual(['una de antes'])
    expect(r.salida).not.toMatch(/dead backend/)
  }, 60_000)

  it('un texto del motor sin su ficha: no pregunta a nadie', async () => {
    const r = await corre((raiz) => {
      mkdirSync(join(raiz, '.cache/transcripcion-doble/px'), { recursive: true })
      writeFileSync(join(raiz, '.cache/transcripcion-doble/px/transcripcion.txt'), TEXTO)
    })
    expect(r.preguntas).toEqual([])
    expect(r.salida).toMatch(/px: .*pleno-disputas\/px\.json/)
    expect(r.codigo).toBe(1)
  }, 60_000)
})
