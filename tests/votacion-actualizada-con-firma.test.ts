/**
 * Cambiar el área o el cotejo de una votación publicada deja constancia firmada en
 * `updates[]`. Un voto cuenta en la página del área que diga, y «verificado» le quita
 * al lector una salvedad: ninguna de las dos cosas puede pasar sin que conste.
 *
 * Las órdenes corren en un directorio temporal, nunca contra el public/data/ real.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { rechazoDeArea } from '../scripts/lib/votacion-publicada'
import { CAMPOS_PROHIBIDOS } from '../src/scraper/competencias'
import {
  ALLOWED_DEPARTMENT_SLUGS,
  canonicalizeDepartment,
  DEPARTMENT_LABEL,
} from '../src/scraper/departments'
import {
  CAMPOS_ACTUALIZABLES,
  correctVoteBreakdown,
  correctVoteOutcome,
  procedenciaDeUnDocumento,
  quienCoteja,
  retractVoteBreakdown,
  retractVoteRecord,
  revokeRetraction,
  updateVote,
  validateSnapshot,
  VOTE_SOURCE_KIND_IDS,
  type PlenoVote,
  type PlenoVotesSnapshot,
  type VoteSourceKind,
  type VoteSourceRef,
} from '../src/scraper/pleno-votes'
import {
  ACTA_DE_SESION,
  FICHEROS_DE_SESION,
  PAGINA_DE_SESION,
  VIDEO_DE_SESION,
} from './helpers/ordenes-de-votos'
import { makeSnapshot, makeVote } from './helpers/pleno-votes-snapshot'
import { TSX_DIRECTO } from './setup/tsx-directo'

const ID = 'fixa-01'
const URL_DE: Record<VoteSourceKind, string> = {
  acta: ACTA_DE_SESION,
  regmeet: PAGINA_DE_SESION,
  transcripcion: '/data/pleno-transcripts/fixa.txt',
  video: VIDEO_DE_SESION,
}
const cita = (kind: VoteSourceKind) => ({
  kind,
  url: URL_DE[kind],
  publisher: 'Ayuntamiento de Riba-roja de Túria',
  retrievedAt: '2026-03-20',
})
const ref = (kind: VoteSourceKind): VoteSourceRef => ({
  ...cita(kind),
  verification: 'sin-verificar',
})
const EDITOR = 'María de la Fuente Llorens'
const cotejado = (kind: VoteSourceKind, contra: VoteSourceKind, por = EDITOR): VoteSourceRef => ({
  ...ref(kind),
  verification: 'verificado',
  quote: 'votan a favor los concejales del grupo socialista',
  verifiedBy: por,
  verifiedAgainst: cita(contra),
})
const firma = (dia = '02') => ({
  reason: 'El punto lo propuso otra concejalía, según el acta.',
  editor: EDITOR,
  at: `2026-12-${dia}T10:00:00.000Z`,
})
const voto = (over: Partial<PlenoVote> = {}, breakdown = ref('transcripcion')) =>
  makeVote(ID, {
    department: 'Cultura',
    provenance: { outcome: ref('regmeet'), breakdown },
    sourceUrl: URL_DE.regmeet,
    ...over,
  })
const base = () => makeSnapshot([voto(), makeVote('fixa-02')])
const fila = (s: PlenoVotesSnapshot) => s.items.find((v) => v.id === ID)!
const pon = (s: PlenoVotesSnapshot, cambio: Partial<PlenoVote>, dia = '02') =>
  validateSnapshot(updateVote(s, { ...fila(s), ...cambio }, firma(dia)))
const conCotejo = (s: PlenoVotesSnapshot, dia = '02') =>
  pon(
    s,
    { provenance: { ...fila(s).provenance!, breakdown: cotejado('transcripcion', 'acta') } },
    dia,
  )

describe('el libro de actualizaciones', () => {
  it('guarda cada campo, lo de antes y lo de después, quién, cuándo y por qué', () => {
    const s = pon(base(), { department: 'Turismo', note: 'Votación nominal' })
    expect(fila(s)).toEqual(voto({ department: 'Turismo', note: 'Votación nominal' }))
    expect(s.updates).toEqual([
      {
        voteId: ID,
        updatedAt: firma().at,
        editor: EDITOR,
        reason: firma().reason,
        changes: [
          { field: 'department', before: 'Cultura', after: 'Turismo' },
          { field: 'note', before: null, after: 'Votación nominal' },
        ],
      },
    ])
    expect(s.corrections).toEqual([])
  })

  it('no aparece mientras esté vacío: el fichero publicado se escribe igual', () => {
    const texto = readFileSync('public/data/pleno-votes.json', 'utf8')
    const real = JSON.parse(texto)
    const otra = JSON.stringify(validateSnapshot(real), null, 2) + '\n'
    if (real.updates === undefined) expect(otra).not.toContain('"updates"')
    expect(otra).toBe(texto)
    expect(validateSnapshot({ ...base(), updates: [] })).not.toHaveProperty('updates')
  })

  it.each(['outcome', 'title', 'votes', 'dueBy', 'sourceUrl', 'provenance.breakdown.url'])(
    '%s no es actualizable',
    (campo) => expect(CAMPOS_ACTUALIZABLES.has(campo)).toBe(false),
  )

  it('se niega a lo que no es suyo, y a no cambiar nada', () => {
    expect(() => pon(base(), { outcome: 'rechazado' })).toThrow(/outcome/)
    expect(() => pon(base(), {})).toThrow(/no cambia nada/)
    expect(() => updateVote(base(), makeVote('fixa-09'), firma())).toThrow(/no está publicada/)
    expect(() => pon(base(), { votes: [{ bloc: 'PP', direction: 'a_favor' }] })).toThrow(/reparto/)
  })

  type Crudo = ReturnType<typeof JSON.parse>
  it.each<[string, (s: Crudo) => void, RegExp]>([
    ['el área cambiada a mano', (s) => (s.items[0].department = 'Salud'), /último cambio firmado/],
    ['el área borrada a mano', (s) => delete s.items[0].department, /último cambio firmado/],
    [
      'un «antes» que no es lo que dejó la anterior',
      (s) => (s.updates[1].changes[0].before = 'Salud'),
      /decía «Salud», y lo anterior dejó «Turismo»/,
    ],
    [
      'fuera de orden',
      (s) => (s.updates[1].updatedAt = '2026-11-01T00:00:00.000Z'),
      /no están en orden/,
    ],
    [
      'una que no cambia nada',
      (s) => (s.updates[0].changes[0].after = 'Cultura'),
      /no cambia nada/,
    ],
    ['una sin cambios', (s) => (s.updates[0].changes = []), /changes está vacío/],
    ['un campo ajeno', (s) => (s.updates[0].changes[0].field = 'outcome'), /«outcome»/],
    [
      'un campo repetido',
      (s) => s.updates[0].changes.push(s.updates[0].changes[0]),
      /aparece dos veces/,
    ],
    ['un valor que no es texto', (s) => (s.updates[0].changes[0].after = 3), /texto o null/],
    ['una clave de más', (s) => (s.updates[0].comentario = 'x'), /no lleva «comentario»/],
    ['una clave de más en el cambio', (s) => (s.updates[0].changes[0].quien = 'x'), /«quien»/],
    ['sin firma', (s) => (s.updates[0].editor = ' '), /editor/],
    ['sin motivo', (s) => (s.updates[0].reason = 'corto'), /reason/],
    ['sin fecha', (s) => (s.updates[0].updatedAt = 'ayer'), /updatedAt/],
    [
      'un voto que no está ni se retiró',
      (s) => (s.items = s.items.filter((v: PlenoVote) => v.id !== ID)),
      /no tiene voto/,
    ],
  ])('el validador rechaza %s', (_que, rompe, dice) => {
    const s = JSON.parse(
      JSON.stringify(pon(pon(base(), { department: 'Turismo' }), { department: 'Fiestas' }, '03')),
    )
    expect(() => validateSnapshot(s)).not.toThrow()
    rompe(s)
    expect(() => validateSnapshot(s)).toThrow(dice)
  })

  it('ni juzga ni nombra: rechaza la lista de campos prohibidos', () => {
    expect(CAMPOS_PROHIBIDOS.size).toBeGreaterThan(0)
    for (const k of CAMPOS_PROHIBIDOS) {
      const s = pon(base(), { department: 'Turismo' })
      expect(() => validateSnapshot({ ...s, updates: [{ ...s.updates![0], [k]: 'x' }] })).toThrow(
        /ni nombra a nadie/,
      )
    }
  })

  it('una corrección posterior trae otra fuente, y con ella otro cotejo', () => {
    const s = validateSnapshot(
      correctVoteBreakdown(
        conCotejo(base()),
        ID,
        { votes: [{ bloc: 'PSOE', direction: 'a_favor' }], breakdownSource: ref('acta') },
        firma('03'),
      ),
    )
    // Y se puede volver a cotejar: el «antes» es lo que dejó la corrección.
    const breakdown = cotejado('acta', 'video')
    const otra = pon(s, { provenance: { ...fila(s).provenance!, breakdown } }, '04')
    expect(otra.updates).toHaveLength(2)
    const mala = structuredClone(otra)
    mala.updates![1].changes.find((c) => c.field.endsWith('verification'))!.before = null
    expect(() => validateSnapshot(mala)).toThrow(/lo anterior dejó «sin-verificar»/)
  })

  it('y la del resultado, la fecha de consulta de la fila', () => {
    const s = correctVoteOutcome(
      pon(base(), { retrievedAt: '2026-11-30' }),
      ID,
      { outcome: 'rechazado', source: ref('acta') },
      firma('03'),
    )
    expect(() => validateSnapshot(s)).not.toThrow()
    expect(fila(s).retrievedAt).toBe(ref('acta').retrievedAt)
  })

  it('retirar el desglose cotejado, y devolverlo, no choca con el libro', () => {
    const s = validateSnapshot(retractVoteBreakdown(conCotejo(base()), ID, firma('03')))
    expect(fila(s).votes).toEqual([])
    const vuelta = validateSnapshot(revokeRetraction(s, ID, 'breakdown', firma('04')))
    expect(fila(vuelta).provenance!.breakdown!.verification).toBe('verificado')
  })

  it('una retirada entera explica la ausencia, y la vuelta trae lo último firmado', () => {
    const s = pon(base(), { department: 'Turismo' })
    const fuera = validateSnapshot(retractVoteRecord(s, ID, firma('03')))
    const levantada = validateSnapshot(revokeRetraction(fuera, ID, 'record', firma('04')))
    const con = (v: PlenoVote) => validateSnapshot({ ...levantada, items: [...levantada.items, v] })
    expect(() => con(fila(s))).not.toThrow()
    expect(() => con(voto())).toThrow(/department.*último cambio firmado/)
  })
})

describe('qué área y qué cotejo valen', () => {
  it('un área del sitio, por su clave o su rótulo, que cuente donde dice', () => {
    for (const slug of ALLOWED_DEPARTMENT_SLUGS)
      for (const area of [slug, DEPARTMENT_LABEL[slug].es]) {
        expect(canonicalizeDepartment(area), area).toBe(slug)
        expect(rechazoDeArea(area), area).toBeNull()
      }
    expect(rechazoDeArea(undefined)).toBeNull()
    // `canonicalizeDepartment` sí lo reconoce, y aun así es texto libre.
    expect(rechazoDeArea('Cultura, de Fulano de Tal')).toMatch(/no es un área/)
  })

  it('el resultado, contra el acta o el portal; el desglose, contra el acta o el vídeo', () => {
    // Y nunca contra otro documento de la clase que ya se cita.
    expect(quienCoteja('outcome', 'transcripcion')).toEqual(['acta', 'regmeet'])
    expect(quienCoteja('outcome', 'regmeet')).toEqual(['acta'])
    expect(quienCoteja('breakdown', 'transcripcion')).toEqual(['acta', 'video'])
    expect(quienCoteja('breakdown', 'acta')).toEqual(['video'])
    for (const mitad of ['outcome', 'breakdown'] as const)
      for (const citada of VOTE_SOURCE_KIND_IDS)
        expect(quienCoteja(mitad, citada), `${mitad} ${citada}`).not.toEqual([])
  })
})

it('lo que entra por el formulario o la forma corta nunca llega cotejado', () => {
  let leidas = 0
  for (const kind of VOTE_SOURCE_KIND_IDS)
    for (const conDesglose of [true, false]) {
      const p = procedenciaDeUnDocumento({
        url: URL_DE[kind],
        conDesglose,
        retrievedAt: '2026-05-20',
      })
      if ('rechazo' in p) continue
      for (const r of [p.provenance.outcome, p.provenance.breakdown]) {
        if (!r) continue
        leidas += 1
        expect(r.verification).toBe('sin-verificar')
        expect(r).not.toHaveProperty('verifiedBy')
      }
    }
  expect(leidas).toBeGreaterThan(VOTE_SOURCE_KIND_IDS.length)
})

let d: string
const fichero = () => join(d, 'public/data/pleno-votes.json')
const dato = (f: string, v: unknown) =>
  writeFileSync(join(d, 'public/data', f), JSON.stringify(v, null, 2) + '\n')
beforeEach(() => {
  d = mkdtempSync(join(tmpdir(), 'voto-actualizado-'))
  mkdirSync(join(d, 'public/data/pleno-transcripts'), { recursive: true })
  for (const [f, v] of Object.entries(FICHEROS_DE_SESION)) dato(f, v)
})
afterEach(() => rmSync(d, { recursive: true, force: true }))

function orden(script: string, ...argv: string[]) {
  const antes = readFileSync(fichero(), 'utf8')
  const r = spawnSync(process.execPath, [...TSX_DIRECTO, resolve('scripts', script), ...argv], {
    cwd: d,
    encoding: 'utf8',
    timeout: 60_000,
  })
  const despues = readFileSync(fichero(), 'utf8')
  return { ...r, intacto: antes === despues, snap: JSON.parse(despues) as PlenoVotesSnapshot }
}
const FIRMADO = ['--reason', firma().reason, '--editor', EDITOR]
function publica(snap: PlenoVotesSnapshot, v: PlenoVote, ...firmado: string[]) {
  dato('pleno-votes.json', snap)
  writeFileSync(join(d, 'voto.json'), JSON.stringify(v))
  return orden('apply-pleno-vote.ts', '--file', 'voto.json', ...firmado)
}
function seNiega(r: ReturnType<typeof orden>, dice: RegExp) {
  expect(r.status, r.stdout + r.stderr).toBe(1)
  expect(r.stderr).toMatch(dice)
  expect(r.stderr).not.toMatch(/\n\s+at /)
  expect(r.intacto).toBe(true)
}
const otraMitad = (mitad: 'outcome' | 'breakdown', r: VoteSourceRef) =>
  voto({ provenance: { ...voto().provenance!, [mitad]: r } })

describe('npm run pleno-vote', () => {
  it('sin firma no cambia el área, y dice cómo', () => {
    seNiega(
      publica(base(), voto({ department: 'Turismo' })),
      /department: «Cultura» → «Turismo»[\s\S]*--reason "…" --editor "…"/,
    )
  })

  it('con firma la cambia, lo anota y pide rehacer los recuentos', () => {
    const r = publica(base(), voto({ department: 'Turismo' }), ...FIRMADO)
    expect(r.status, r.stderr).toBe(0)
    expect(fila(r.snap).department).toBe('Turismo')
    expect(r.snap.updates).toMatchObject([{ voteId: ID, editor: EDITOR }])
    expect(r.stdout).toContain('npm run refresh')
  })

  it.each<[string, PlenoVote, string[], RegExp]>([
    ['un área inventada', voto({ department: 'De Fulano' }), FIRMADO, /no es un área/],
    [
      'la cuenta de rol',
      voto({ department: 'Turismo' }),
      ['--reason', firma().reason, '--editor', 'civicpulse-curator'],
      /--editor/,
    ],
    [
      'un motivo corto',
      voto({ department: 'Turismo' }),
      ['--reason', 'corto', '--editor', EDITOR],
      /--reason/,
    ],
    ['media firma', voto({ department: 'Turismo' }), ['--reason', firma().reason], /van juntos/],
    [
      'un cotejo sin persona',
      otraMitad('breakdown', cotejado('transcripcion', 'acta', 'civicpulse-curator')),
      FIRMADO,
      /breakdown\.verifiedBy/,
    ],
    [
      'un cotejo contra una transcripción',
      voto(
        {
          provenance: { outcome: ref('regmeet'), breakdown: cotejado('acta', 'transcripcion') },
        },
        ref('acta'),
      ),
      FIRMADO,
      /Lo coteja: video/,
    ],
    [
      'un resultado cotejado contra el vídeo',
      otraMitad('outcome', cotejado('regmeet', 'video')),
      FIRMADO,
      /Lo coteja: acta/,
    ],
    [
      'un cotejo cuya clase no es la de su dirección',
      otraMitad('breakdown', {
        ...cotejado('transcripcion', 'acta'),
        verifiedAgainst: { ...cita('acta'), url: 'https://example.org/a.pdf' },
      }),
      FIRMADO,
      /dice ser "acta"/,
    ],
  ])('se niega con %s', (_que, entrante, firmado, dice) => {
    const kind = entrante.provenance!.breakdown!.kind
    seNiega(publica(makeSnapshot([voto({}, ref(kind))]), entrante, ...firmado), dice)
  })

  it('la firma se mira antes de leer nada', () => {
    dato('pleno-votes.json', base())
    const argv = ['--file', 'no-existe.json', '--reason', firma().reason, '--editor', 'curator']
    seNiega(orden('apply-pleno-vote.ts', ...argv), /--editor/)
  })

  it('una votación nueva cotejada cumple la misma regla, y no se firma aparte', () => {
    const snap = makeSnapshot([makeVote('fixa-02')])
    const nueva = (por: string) => otraMitad('breakdown', cotejado('transcripcion', 'acta', por))
    seNiega(publica(snap, nueva('curator')), /breakdown\.verifiedBy/)
    seNiega(publica(snap, nueva(EDITOR), ...FIRMADO), /no está publicado/)
    const r = publica(snap, nueva(EDITOR))
    expect(r.status, r.stderr).toBe(0)
    expect(r.snap).not.toHaveProperty('updates')
  })
})

describe('npm run promote-vote', () => {
  it('no deja sin cotejar lo que una persona cotejó', () => {
    dato('pleno-votes.json', conCotejo(base()))
    const { plenoId, plenoDate, itemNumber, title, outcome, votes } = voto()
    dato('pleno-votes-suggestions.json', {
      items: [{ plenoId, plenoDate, itemNumber, outcome, votes }],
    })
    dato('plenos-agendas.json', {
      plenos: [{ id: plenoId, agenda: [{ number: itemNumber, title, department: 'Cultura' }] }],
    })
    dato('plenos.json', { items: [{ id: plenoId, date: plenoDate, link: URL_DE.regmeet }] })
    writeFileSync(join(d, 'public/data/pleno-transcripts/fixa.txt'), 'texto')
    seNiega(
      orden('promote-pleno-vote-suggestion.ts', plenoId, String(itemNumber)),
      /cotejado \(breakdown\)[\s\S]*pleno-vote -- --file/,
    )
  })
})
