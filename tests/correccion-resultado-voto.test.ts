/**
 * El libro de correcciones de las votaciones, para el resultado y el título.
 *
 * Una entrada sin `scope` es de desglose, como todas las publicadas hasta
 * 12-2026; `scope: 'resultado'` corrige el resultado, el título o los dos.
 * Las instantáneas salen de los validadores de producción.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  ALLOWED_OUTCOMES,
  contradiceElReparto,
  correccionesDeResultado,
  correctVoteBreakdown,
  correctVoteOutcome,
  CORRECTION_SCOPES,
  latestCorrection,
  OFFICIAL_OUTCOME_KINDS,
  retractVoteBreakdown,
  retractVoteDueBy,
  retractVoteRecord,
  revokeRetraction,
  validateSnapshot,
  type PlenoVotesSnapshot,
  type VoteByBloc,
  type VoteSourceRef,
} from '../src/scraper/pleno-votes'
import { makeSnapshot, makeVote } from './helpers/pleno-votes-snapshot'

const ID = 'fixa-01'
const PUBLICADOR = 'Ayuntamiento de Riba-roja de Túria'
const ref = (kind: VoteSourceRef['kind'], url: string): VoteSourceRef => ({
  kind,
  url,
  publisher: PUBLICADOR,
  retrievedAt: '2026-12-01',
  verification: 'sin-verificar',
})
const ACTA = ref('acta', 'https://www.ribarroja.es/actas/pleno.pdf')
const PORTAL = ref('regmeet', 'https://regmeet.com/aytoribarroja/participaciones/abc')
const TITULO = 'Aprobación del expediente de contratación, título corregido'
const firma = (dia = '02') => ({
  reason: 'El acta de la sesión recoge otra cosa en este punto.',
  editor: 'María de la Fuente Llorens',
  at: `2026-12-${dia}T10:00:00.000Z`,
})
const PAREJO: VoteByBloc[] = [
  { bloc: 'PSOE', direction: 'a_favor', seats: 7 },
  { bloc: 'PP', direction: 'en_contra', seats: 7 },
]
const plazo = {
  dueBy: '2026-09-12',
  dueBySource: 'con plazo de ejecución de seis meses desde la aprobación',
}
const base = () => makeSnapshot([makeVote(ID, { votes: PAREJO, ...plazo }), makeVote('fixa-02')])
const fila = (s: PlenoVotesSnapshot) => s.items.find((v) => v.id === ID)!
const corrige = (
  s: PlenoVotesSnapshot,
  cambio: { outcome?: string; title?: string } = { outcome: 'rechazado' },
  dia = '02',
  source = ACTA,
) => correctVoteOutcome(s, ID, { ...cambio, source } as never, firma(dia))

describe('correctVoteOutcome', () => {
  it('cambia el resultado y su fuente, guarda lo que decía y no toca lo demás', () => {
    const antes = fila(base())
    const s = validateSnapshot(corrige(base()))
    expect(fila(s)).toEqual({
      ...antes,
      outcome: 'rechazado',
      provenance: { outcome: ACTA, breakdown: antes.provenance!.breakdown },
      sourceUrl: ACTA.url,
      sourcePublisher: ACTA.publisher,
      retrievedAt: ACTA.retrievedAt,
    })
    expect(correccionesDeResultado(s, ID)).toEqual([
      {
        scope: 'resultado',
        voteId: ID,
        correctedAt: firma().at,
        editor: firma().editor,
        reason: firma().reason,
        originalOutcome: 'aprobado',
        outcome: 'rechazado',
        originalSource: antes.provenance!.outcome,
        source: ACTA,
      },
    ])
    expect(s.stats.byOutcome).toMatchObject({ aprobado: 1, rechazado: 1 })
  })

  it('un título corregido no mueve la fuente del resultado, que nadie ha releído', () => {
    const antes = fila(base())
    const s = validateSnapshot(corrige(base(), { title: `  ${TITULO} ` }))
    expect(fila(s)).toEqual({ ...antes, title: TITULO })
    const [c] = correccionesDeResultado(s, ID)
    expect(c).toMatchObject({ originalTitle: antes.title, title: TITULO, source: ACTA })
    expect(c).not.toHaveProperty('outcome')
  })

  it('las correcciones se suman, y cada una guarda su «antes»', () => {
    let s = corrige(base())
    s = corrige(s, { title: TITULO }, '03')
    s = validateSnapshot(corrige(s, { outcome: 'aplazado' }, '04', PORTAL))
    expect(fila(s)).toMatchObject({ outcome: 'aplazado', title: TITULO, sourceUrl: PORTAL.url })
    expect(correccionesDeResultado(s, ID).map((c) => c.originalOutcome)).toEqual([
      'aprobado',
      undefined,
      'rechazado',
    ])
  })

  const conDesglose = () =>
    correctVoteBreakdown(
      base(),
      ID,
      { votes: [{ bloc: 'PSOE', direction: 'a_favor' }], breakdownSource: ACTA },
      firma('01'),
    )
  it.each<[string, () => PlenoVotesSnapshot]>([
    ['el desglose corregido', conDesglose],
    ['el desglose retirado', () => retractVoteBreakdown(base(), ID, firma('01'))],
    ['el plazo retirado', () => retractVoteDueBy(base(), ID, firma('01'))],
  ])('sirve con %s, que es otro campo', (_que, hacer) => {
    const previo = validateSnapshot(hacer())
    const s = validateSnapshot(corrige(previo))
    expect(fila(s).outcome).toBe('rechazado')
    expect(fila(s).votes).toEqual(fila(previo).votes)
    // Y el desglose sigue teniendo su propia última corrección.
    expect(latestCorrection(s, ID)).toEqual(latestCorrection(previo, ID))
  })

  it.each<[string, () => unknown, RegExp]>([
    ['el mismo resultado', () => corrige(base(), { outcome: 'aprobado' }), /no cambia nada/],
    [
      'el mismo título junto a otro resultado',
      () => corrige(base(), { outcome: 'rechazado', title: fila(base()).title }),
      /no cambia nada/,
    ],
    ['ni resultado ni título', () => corrige(base(), {}), /resultado o el título/],
    [
      'una transcripción',
      () => corrige(base(), undefined, '02', ref('transcripcion', '/data/pleno-transcripts/x.txt')),
      /Admitidas: acta, regmeet/,
    ],
    [
      'una clase que no es la de la dirección',
      () => corrige(base(), undefined, '02', { ...PORTAL, kind: 'acta' }),
      /dice ser "acta"/,
    ],
    [
      'una votación retirada entera',
      () => corrige(retractVoteRecord(base(), ID, firma('01'))),
      /está retirada/,
    ],
    [
      'una que no existe',
      () => correctVoteOutcome(base(), 'nada-99', { outcome: 'rechazado', source: ACTA }, firma()),
      /no está publicad/,
    ],
    [
      'un motivo corto',
      () =>
        correctVoteOutcome(
          base(),
          ID,
          { outcome: 'rechazado', source: ACTA },
          { ...firma(), reason: 'no' },
        ),
      /reason/,
    ],
  ])('se niega con %s', (_que, hacer, dice) => {
    expect(hacer).toThrow(dice)
  })

  it('un «aprobado» que el reparto publicado desmiente pide corregir antes el reparto', () => {
    const votes: VoteByBloc[] = [
      { bloc: 'PSOE', direction: 'en_contra', seats: 11 },
      { bloc: 'PP', direction: 'a_favor', seats: 7 },
    ]
    const s = makeSnapshot([makeVote(ID, { votes, outcome: 'rechazado' })])
    expect(() => corrige(s, { outcome: 'aprobado' })).toThrow(/corregir-voto/)
    expect(contradiceElReparto('aprobado', votes)).toBe(true)
    // Lo que depende de saber más no se juzga: empates, grupos sin escaños, rechazos.
    expect(contradiceElReparto('aprobado', PAREJO)).toBe(false)
    expect(contradiceElReparto('aprobado', [{ ...votes[0], seats: undefined }, votes[1]])).toBe(
      false,
    )
    expect(contradiceElReparto('rechazado', [{ ...votes[1], seats: 11 }])).toBe(false)
  })
})

describe('el validador', () => {
  it('admite sin tocarlas las correcciones ya publicadas, que son de desglose', () => {
    const raw = JSON.parse(readFileSync('public/data/pleno-votes.json', 'utf8'))
    const deDesglose = raw.corrections.filter((c: object) => !('scope' in c))
    expect(deDesglose.length).toBeGreaterThan(0)
    expect(validateSnapshot(raw).corrections).toEqual(raw.corrections)
  })

  const crudo = () => JSON.parse(JSON.stringify(validateSnapshot(corrige(base()))))
  it.each<[string, (s: ReturnType<typeof crudo>) => void, RegExp]>([
    ['el resultado cambiado a mano', (s) => (s.items[0].outcome = 'retirado'), /última corrección/],
    [
      'la fuente del resultado cambiada a mano',
      (s) => {
        s.items[0].sourceUrl = PORTAL.url
        s.items[0].provenance.outcome = PORTAL
      },
      /última corrección/,
    ],
    ['un alcance que no existe', (s) => (s.corrections[0].scope = 'otro'), /scope/],
    [
      'una que no corrige nada',
      (s) => (s.corrections[0].originalOutcome = 'rechazado'),
      /no cambia nada/,
    ],
    ['un resultado sin su «antes»', (s) => delete s.corrections[0].originalOutcome, /van juntos/],
    ['un resultado inventado', (s) => (s.corrections[0].outcome = 'ganado'), /outcome must be/],
    ['un campo de más', (s) => (s.corrections[0].concejal = 'Fulano'), /concejal/],
    ['sin firma', (s) => (s.corrections[0].editor = ' '), /editor/],
    ['sin motivo', (s) => (s.corrections[0].reason = 'corto'), /reason/],
    [
      'una fuente que no es oficial',
      (s) => (s.corrections[0].source = ref('video', 'https://youtu.be/C5ZVIzmEK4U')),
      /Admitidas/,
    ],
    [
      'una clase que no es la de la dirección',
      (s) => (s.corrections[0].source.kind = 'regmeet'),
      /dice ser "regmeet"/,
    ],
    [
      'un campo de más en la fuente',
      (s) => (s.corrections[0].source.concejal = 'Fulano'),
      /concejal/,
    ],
    [
      'un «antes» que no es lo que dejó la anterior',
      (s) => {
        s.corrections.push({
          ...s.corrections[0],
          correctedAt: '2026-12-09T00:00:00.000Z',
          originalOutcome: 'retirado',
          outcome: 'aplazado',
        })
        s.items[0].outcome = 'aplazado'
      },
      /antes decía «retirado».*dejó «rechazado»/,
    ],
    [
      'un voto que no está ni se retiró',
      (s) => (s.items = s.items.filter((v: { id: string }) => v.id !== ID)),
      /no tiene voto/,
    ],
    [
      'fuera de orden',
      (s) => s.corrections.push({ ...s.corrections[0], correctedAt: '2026-11-01T00:00:00.000Z' }),
      /orden/,
    ],
  ])('rechaza %s', (_que, rompe, dice) => {
    const s = crudo()
    expect(s.items[0].id).toBe(ID)
    expect(() => validateSnapshot(s)).not.toThrow()
    rompe(s)
    expect(() => validateSnapshot(s)).toThrow(dice)
  })

  it('el «antes» del título también sigue la cadena', () => {
    const s = corrige(corrige(base(), { title: TITULO }), { title: `${TITULO} (2)` }, '03')
    expect(() => validateSnapshot(s)).not.toThrow()
    const c = s.corrections[1] as { originalTitle: string }
    c.originalTitle = 'Un título que nadie llegó a publicar aquí'
    expect(() => validateSnapshot(s)).toThrow(/antes decía/)
  })

  it('y un título corregido que se cambia por otra vía', () => {
    const s = validateSnapshot(corrige(base(), { title: TITULO }))
    fila(s).title = 'Otro título que nadie ha firmado en ninguna parte'
    expect(() => validateSnapshot(s)).toThrow(/última corrección/)
  })

  it('retirar y levantar la retirada no resucita el resultado anterior', () => {
    const corregida = validateSnapshot(corrige(base()))
    const nueva = fila(corregida)
    const retirada = validateSnapshot(retractVoteRecord(corregida, ID, firma('05')))
    expect(retirada.retractions[0].original).toEqual(nueva)
    const levantada = validateSnapshot(revokeRetraction(retirada, ID, 'record', firma('06')))
    const con = (v: typeof nueva) =>
      validateSnapshot({ ...levantada, items: [...levantada.items, v] })
    expect(() => con(fila(base()))).toThrow(/como se retiró/)
    expect(fila(con(nueva)).outcome).toBe('rechazado')
  })

  it('las clases y los alcances salen de sus tablas', () => {
    expect(CORRECTION_SCOPES).toEqual(['resultado'])
    expect([...OFFICIAL_OUTCOME_KINDS].sort()).toEqual(['acta', 'regmeet'])
    expect(ALLOWED_OUTCOMES).toContain('rechazado')
  })
})
