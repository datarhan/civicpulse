/**
 * Las secuencias de órdenes que dejaban un resultado sin sostén o cambiado sin
 * rastro. De punta a punta en un directorio temporal: nunca contra el
 * public/data/ del repositorio.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { corporacionPublicada } from '../scripts/lib/corporacion'
import {
  correccionesDeResultado,
  desmentidas,
  validateSnapshot,
  type PlenoVote,
  type PlenoVotesSnapshot,
  type VoteByBloc,
} from '../src/scraper/pleno-votes'
import { FICHEROS_DE_CORPORACION, makeSnapshot, makeVote } from './helpers/pleno-votes-snapshot'
import { empaqueta } from './setup/guion-empaquetado'

const ID = 'fixa-01'
const ACTA =
  'https://regmeet.com/files/uploads/aytoribarroja/12-03-2026.Pleno2026-03-13/documentos/2026-07-30_13-45-56_0.pdf'
const FIRMA = [
  '--reason',
  'El acta de la sesión recoge otra cosa en este punto.',
  '--editor',
  'María de la Fuente Llorens',
]
const CONTRARIO: VoteByBloc[] = [
  { bloc: 'PSOE', direction: 'en_contra', seats: 11 },
  { bloc: 'PP', direction: 'a_favor', seats: 7 },
]
const FUENTE = {
  kind: 'acta' as const,
  url: ACTA,
  publisher: 'Ayuntamiento de Riba-roja de Túria',
  retrievedAt: '2026-04-01',
  verification: 'sin-verificar' as const,
}
const voto = (over: Partial<PlenoVote> = {}) =>
  makeVote(ID, {
    provenance: { outcome: FUENTE, breakdown: FUENTE },
    sourceUrl: ACTA,
    sourcePublisher: FUENTE.publisher,
    ...over,
  })

let d: string
const fichero = () => join(d, 'public/data/pleno-votes.json')
const texto = () => readFileSync(fichero(), 'utf8')
const lee = (): PlenoVotesSnapshot => validateSnapshot(JSON.parse(texto()))
const dato = (f: string, v: unknown) =>
  writeFileSync(join(d, 'public/data', f), JSON.stringify(v, null, 2) + '\n')

beforeEach(() => {
  d = mkdtempSync(join(tmpdir(), 'vuelta-votacion-'))
  mkdirSync(join(d, 'public/data'), { recursive: true })
  dato('plenos.json', { items: [{ id: 'fixa', date: '2026-03-12' }] })
  for (const [f, v] of Object.entries(FICHEROS_DE_CORPORACION)) dato(f, v)
  dato('pleno-actas.json', { items: [{ plenoId: 'fixa', url: ACTA }] })
})
afterEach(() => rmSync(d, { recursive: true, force: true }))

const paquete = empaqueta([
  'scripts/apply-pleno-vote.ts',
  'scripts/corregir-desglose-voto.ts',
  'scripts/corregir-resultado-voto.ts',
  'scripts/retract-pleno-vote.ts',
])
function orden(script: string, ...argv: string[]) {
  return spawnSync(process.execPath, [paquete(`scripts/${script}`), ...argv], {
    cwd: d,
    encoding: 'utf8',
    timeout: 60_000,
  })
}
function va(script: string, ...argv: string[]) {
  const r = orden(script, ...argv)
  expect(r.status, r.stdout + r.stderr).toBe(0)
  return r
}
function seNiega(dice: RegExp[], script: string, ...argv: string[]) {
  const antes = texto()
  const r = orden(script, ...argv)
  expect(r.status, r.stdout).not.toBe(0)
  for (const re of dice) expect(r.stderr).toMatch(re)
  expect(r.stderr).not.toMatch(/\n\s+at /)
  expect(texto()).toBe(antes)
  return r
}
const publica = (v: unknown): [string, string, string] => {
  writeFileSync(join(d, 'voto.json'), JSON.stringify(v))
  return ['apply-pleno-vote.ts', '--file', 'voto.json']
}
const corrigeVoto = (votos: string) =>
  ['corregir-desglose-voto.ts', ID, '--votos', votos, '--fuente', ACTA, ...FIRMA] as const
const corrigeResultado = (...cambio: string[]) =>
  ['corregir-resultado-voto.ts', ID, ...cambio, '--fuente', ACTA, ...FIRMA] as const
const retira = (...mas: string[]) => ['retract-pleno-vote.ts', ID, ...mas, ...FIRMA] as const

describe('un «aprobado» que el reparto desmiente no entra por ninguna orden', () => {
  it('ni al devolver un desglose retirado', () => {
    dato('pleno-votes.json', makeSnapshot([voto({ outcome: 'rechazado', votes: CONTRARIO })]))
    va(...retira('--breakdown'))
    va(...corrigeResultado('--resultado', 'aprobado'))
    seNiega([/menos votos a favor/, /corregir-resultado/], ...retira('--unretract', '--breakdown'))
  })

  it('ni al corregir el desglose', () => {
    dato('pleno-votes.json', makeSnapshot([voto()]))
    const con = corrigeVoto('PSOE:en_contra:11,PP:a_favor:7')
    seNiega([/menos votos a favor/, /corrige antes el resultado.*corregir-resultado/], ...con)
    // Y por ahí se sale: primero el resultado, después el desglose.
    va(...corrigeResultado('--resultado', 'rechazado'))
    va(...con)
  })

  it('ni al publicar una nueva', () => {
    dato('pleno-votes.json', makeSnapshot([makeVote('fixa-02')]))
    seNiega([/menos votos a favor/], ...publica({ ...voto(), votes: CONTRARIO }))
  })

  it('un reparto que sólo recoge a quien se opuso sí entra', () => {
    dato('pleno-votes.json', makeSnapshot([makeVote('fixa-02')]))
    va(...publica({ ...voto(), votes: [{ bloc: 'VOX', direction: 'en_contra', seats: 1 }] }))
  })

  it('sin los escaños de la corporación no se juzga, y lo avisa', () => {
    rmSync(join(d, 'public/data/officials.json'))
    dato('pleno-votes.json', makeSnapshot([makeVote('fixa-02')]))
    const r = va(...publica({ ...voto(), votes: CONTRARIO }))
    expect(r.stderr).toMatch(/sin los escaños de cada grupo/)
  })

  it('y la negativa de pleno-vote no propone un resultado que no cabe', () => {
    dato('pleno-votes.json', makeSnapshot([voto({ outcome: 'rechazado', votes: CONTRARIO })]))
    const r = seNiega(
      [/corregir-voto[\s\S]*corregir-resultado/],
      ...publica(voto({ votes: CONTRARIO })),
    )
    expect(r.stderr).toMatch(/antes el reparto/)
  })
})

describe('una votación corregida vuelve como se retiró', () => {
  /** Corregido el desglose, retirada entera y levantada. */
  function deVuelta(): PlenoVote {
    dato('pleno-votes.json', makeSnapshot([voto(), makeVote('fixa-02')]))
    va(...corrigeVoto('PSOE:a_favor:11,PP:abstencion:7'))
    const fila = lee().items.find((v) => v.id === ID)!
    va(...retira())
    va(...retira('--unretract'))
    return fila
  }

  it.each<[string, (f: PlenoVote) => unknown, RegExp[], 'suelto'?]>([
    ['el resultado', (f) => ({ ...f, outcome: 'rechazado' }), [/resultado/, /corregir-resultado/]],
    [
      'el título',
      (f) => ({ ...f, title: `${f.title}, cambiado` }),
      [/título/, /corregir-resultado/],
    ],
    [
      'un plazo',
      (f) => ({
        ...f,
        dueBy: '2026-09-12',
        dueBySource: 'con plazo de ejecución de seis meses desde la aprobación',
      }),
      [/plazo/],
    ],
    [
      'la fuente del resultado',
      (f) => ({
        ...f,
        sourceUrl: 'https://www.ribarroja.es/otra.pdf',
        provenance: {
          ...f.provenance,
          outcome: { ...FUENTE, url: 'https://www.ribarroja.es/otra.pdf' },
        },
      }),
      [/fuente del resultado/],
    ],
    [
      'la sesión, el punto y la fecha',
      (f) => ({ ...f, plenoId: 'fixb', itemNumber: 3, plenoDate: '2026-04-20' }),
      [/id "fixa-01" no es el del punto 3 de fixb/],
      'suelto',
    ],
    [
      'la fecha de la sesión',
      (f) => ({ ...f, plenoDate: '2026-04-20' }),
      [/la fecha de la sesión/],
    ],
  ])('no con %s de otra forma', (_que, cambia, dice, suelto) => {
    const fila = deVuelta()
    // El id que no casa lo para antes `validateVote`, vuelva de una retirada o no.
    const otra = cambia(fila) as PlenoVote
    // Aunque plenos.json diga hoy la fecha nueva: manda la archivada.
    dato('plenos.json', { items: [{ id: otra.plenoId, date: otra.plenoDate }] })
    seNiega([...(suelto ? [] : [/como se retiró/]), ...dice], ...publica(otra))
  })

  it('tal cual sí, y después se corrige dejando constancia', () => {
    const fila = deVuelta()
    va(...publica(fila))
    expect(lee().items.find((v) => v.id === ID)).toEqual(fila)
    va(...corrigeResultado('--resultado', 'rechazado'))
    va(...corrigeVoto('PSOE:en_contra:11,PP:a_favor:7'))
    expect(correccionesDeResultado(lee(), ID)).toMatchObject([{ originalOutcome: 'aprobado' }])
    // Y retirar otra vez el desglose no choca con la fila archivada.
    va(...retira('--breakdown'))
  })

  it('sin correcciones, como hasta ahora: puede volver cambiada, y corregirse luego', () => {
    dato('pleno-votes.json', makeSnapshot([voto()]))
    va(...retira())
    va(...retira('--unretract'))
    va(...publica(voto({ outcome: 'rechazado' })))
    va(...corrigeResultado('--resultado', 'aplazado'))
    expect(lee().items[0].outcome).toBe('aplazado')
  })
})

describe('corregir-resultado avisa de los hallazgos que habría que releer', () => {
  it('los que citan la votación, y los demás de su sesión', () => {
    dato('pleno-votes.json', makeSnapshot([voto()]))
    const ficha = (id: string, mas: object) => ({ id, plenoId: 'fixa', title: 'x', ...mas })
    dato('pleno-findings.json', {
      items: [
        ficha('f-cita', { summary: `como en ${ID}, se aprobó` }),
        ficha('f-sesion', { sourceClaimIds: [`${ID}3-cit-abc123`] }),
        { ...ficha('f-otra', {}), plenoId: 'fixb' },
      ],
    })
    const r = va(...corrigeResultado('--resultado', 'rechazado'))
    expect(r.stdout).toMatch(/citan esta votación: f-cita\n/)
    expect(r.stdout).toMatch(/de la misma sesión.*: f-sesion\n/)
    expect(r.stdout).not.toContain('f-otra')
  })

  it.each([[undefined], [{}], [[]], [{ items: {} }], [null]])(
    'sin poder leerlos (%j), lo dice; ni los da por ninguno ni revienta',
    (roto) => {
      dato('pleno-votes.json', makeSnapshot([voto()]))
      if (roto !== undefined) dato('pleno-findings.json', roto)
      const r = va(...corrigeResultado('--resultado', 'rechazado'))
      expect(r.stdout).toMatch(/No se han podido leer las fichas de pleno-findings\.json/)
      expect(r.stdout).not.toContain('Ningún hallazgo')
      expect(r.stderr).toBe('')
      expect(lee().items[0].outcome).toBe('rechazado')
    },
  )
})

it('los datos publicados pasan la regla del reparto', () => {
  const real = JSON.parse(readFileSync('public/data/pleno-votes.json', 'utf8'))
  const escanosEn = corporacionPublicada()
  const aprobadas = real.items.filter((v: PlenoVote) => v.outcome === 'aprobado' && v.votes.length)
  expect(aprobadas.length).toBeGreaterThan(0)
  // De todas las sesiones publicadas se sabe la corporación: la regla las juzga.
  for (const v of real.items) expect(escanosEn(v.plenoDate), v.id).not.toBeNull()
  expect(desmentidas(real, escanosEn)).toEqual([])
  // Y muerde con una sola fila desmentida.
  const mala = { ...makeVote('fixa-01'), votes: CONTRARIO }
  const con = { ...real, items: [...real.items, mala] }
  expect(desmentidas(con, escanosEn).map((v) => v.id)).toEqual(['fixa-01'])
})
