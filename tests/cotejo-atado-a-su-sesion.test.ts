/**
 * «Verificado» dice que una persona miró un documento de ESA sesión. Con la clase
 * bastaba: valían la portada de ribarroja.es y cualquier vídeo de YouTube.
 */
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  cambiosEntreFilas,
  retractVoteBreakdown,
  revokeRetraction,
  updateVote,
  validateSnapshot,
  validateVote,
  type PlenoVote,
  type VoteSourceKind,
  type VoteSourceRef,
} from '../src/scraper/pleno-votes'
import {
  ACTA_DE_SESION,
  mesaDeVotaciones,
  PAGINA_DE_SESION,
  VIDEO_DE_SESION,
} from './helpers/ordenes-de-votos'
import { makeSnapshot, makeVote } from './helpers/pleno-votes-snapshot'

const ID = 'fixa-01'
const EDITOR = 'María de la Fuente Llorens'
const REASON = 'Cotejado con el documento de la sesión, punto por punto.'
const FIRMADO = ['--reason', REASON, '--editor', EDITOR]
const OTRO_VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
const PORTADA = 'https://www.ribarroja.es/'

const cita = (kind: VoteSourceKind, url: string) => ({
  kind,
  url,
  publisher: 'Ayuntamiento de Riba-roja de Túria',
  retrievedAt: '2026-04-01',
})
const sin = (kind: VoteSourceKind, url: string): VoteSourceRef => ({
  ...cita(kind, url),
  verification: 'sin-verificar',
})
const con = (ref: VoteSourceRef, kind: VoteSourceKind, url: string): VoteSourceRef => ({
  ...ref,
  verification: 'verificado',
  quote: 'votan a favor los concejales del grupo socialista',
  verifiedBy: EDITOR,
  verifiedAgainst: cita(kind, url),
})
const TRANSCRITO = sin('transcripcion', '/data/pleno-transcripts/fixa.txt')
const DEL_PORTAL = sin('regmeet', PAGINA_DE_SESION)
const DEL_ACTA = sin('acta', ACTA_DE_SESION)
const voto = (outcome = DEL_PORTAL, breakdown = TRANSCRITO) => ({
  ...makeVote(ID),
  provenance: { outcome, breakdown },
  sourceUrl: outcome.url,
})

let mesa: ReturnType<typeof mesaDeVotaciones>
beforeEach(() => {
  mesa = mesaDeVotaciones()
})
afterEach(() => mesa.cierra())

/** Marca una fila publicada, y publica ya marcada una nueva: la regla es la misma. */
function lasDosVias(publicada: unknown, marcada: unknown) {
  mesa.dato('pleno-votes.json', makeSnapshot([publicada as PlenoVote]))
  const firmada = mesa.publica(marcada, ...FIRMADO)
  mesa.dato('pleno-votes.json', makeSnapshot([makeVote('fixa-02')]))
  return [firmada, mesa.publica(marcada)]
}

describe('el documento contra el que se coteja es de esa sesión', () => {
  it.each<[string, unknown, unknown, RegExp]>([
    [
      'la portada del Ayuntamiento',
      voto(),
      voto(DEL_PORTAL, con(TRANSCRITO, 'acta', PORTADA)),
      /breakdown.*no es el acta de esa sesión/,
    ],
    [
      'un vídeo cualquiera',
      voto(),
      voto(DEL_PORTAL, con(TRANSCRITO, 'video', OTRO_VIDEO)),
      /breakdown.*ese vídeo no consta/,
    ],
    [
      'la portada, para el resultado',
      voto(),
      voto(con(DEL_PORTAL, 'acta', PORTADA)),
      /outcome.*no es el acta de esa sesión/,
    ],
    [
      'la página de otra sesión',
      voto(DEL_ACTA),
      voto(con(DEL_ACTA, 'regmeet', PAGINA_DE_SESION.replace('abc', 'xyz'))),
      /outcome.*no es la página de esa sesión/,
    ],
  ])('%s no coteja', (_que, publicada, marcada, dice) => {
    for (const r of lasDosVias(publicada, marcada)) {
      expect(r.status, r.stdout + r.stderr).toBe(1)
      expect(r.stderr).toMatch(dice)
      expect(r.intacto).toBe(true)
    }
  })

  it.each<[string, unknown, unknown]>([
    ['el acta', voto(), voto(DEL_PORTAL, con(TRANSCRITO, 'acta', ACTA_DE_SESION))],
    ['el vídeo', voto(), voto(DEL_PORTAL, con(TRANSCRITO, 'video', VIDEO_DE_SESION))],
    ['el acta, para el resultado', voto(), voto(con(DEL_PORTAL, 'acta', ACTA_DE_SESION))],
    [
      'la página, si el resultado se cita al acta',
      voto(DEL_ACTA),
      voto(con(DEL_ACTA, 'regmeet', PAGINA_DE_SESION)),
    ],
  ])('%s de la sesión sí', (_que, publicada, marcada) => {
    for (const r of lasDosVias(publicada, marcada)) expect(r.status, r.stderr).toBe(0)
  })

  it('sin el acta en la lista no se sabe, y no vale la fecha de la carpeta', () => {
    mesa.dato('pleno-actas.json', { items: [] })
    for (const r of lasDosVias(voto(), voto(DEL_PORTAL, con(TRANSCRITO, 'acta', ACTA_DE_SESION))))
      expect(r.stderr).toMatch(/todavía no está en nuestra lista/)
  })

  it('un resultado citado al portal lo coteja el acta, y la negativa lo dice', () => {
    const [r] = lasDosVias(voto(), voto(con(DEL_PORTAL, 'regmeet', `${PAGINA_DE_SESION}&x=1`)))
    expect(r.status).toBe(1)
    expect(r.stderr).toMatch(/Lo coteja: acta(?!, )/)
    // Y con una clase que el validador deja pasar, la orden no ofrece el portal.
    const [v] = lasDosVias(voto(), voto(con(DEL_PORTAL, 'video', VIDEO_DE_SESION)))
    expect(v.stderr).toMatch(/Lo coteja: acta(?!, )/)
  })
})

describe('la firma y los tipos, también sin pasar por la orden', () => {
  const sig = (editor: string) => ({ reason: REASON, editor, at: '2026-12-02T10:00:00.000Z' })

  it('actualizar y levantar una retirada no los firma una cuenta de rol', () => {
    const s = makeSnapshot([makeVote(ID)])
    const entrante = { ...makeVote(ID), department: 'Cultura' }
    expect(() => updateVote(s, entrante, sig('civicpulse-curator'))).toThrow(/no una persona/)
    expect(() => updateVote(s, entrante, sig(EDITOR))).not.toThrow()
    const marcado = voto(DEL_PORTAL, {
      ...con(TRANSCRITO, 'acta', ACTA_DE_SESION),
      verifiedBy: 'civicpulse-curator',
    })
    expect(() => updateVote(makeSnapshot([voto()]), marcado, sig(EDITOR))).toThrow(/verifiedBy/)
    // Lo ya guardado no se juzga con esta regla.
    expect(() => validateVote(marcado)).not.toThrow()
    // Retirar es decir menos, y lo firma cualquiera; devolverlo, no.
    const fuera = validateSnapshot(retractVoteBreakdown(s, ID, sig('civicpulse-curator')))
    expect(() => revokeRetraction(fuera, ID, 'breakdown', sig('civicpulse-curator'))).toThrow(
      /no una persona/,
    )
  })

  it('ninguna fila publicada lleva una firma que la regla rechazaría', () => {
    const real = readFileSync('public/data/pleno-votes.json', 'utf8')
    expect(JSON.parse(real).items.length).toBeGreaterThan(0)
    expect(real).not.toMatch(/"verifiedBy": "civicpulse/)
  })

  it('5 y "5" no son lo mismo', () => {
    const a = makeVote(ID)
    const cambios = cambiosEntreFilas(a, { ...a, itemNumber: '1' as never })
    expect(cambios.map((c) => c.field)).toEqual(['itemNumber'])
  })

  it('un texto vacío en el libro no es un valor', () => {
    const s = updateVote(makeSnapshot([makeVote(ID)]), { ...makeVote(ID), note: 'x' }, sig(EDITOR))
    expect(() => validateSnapshot(s)).not.toThrow()
    s.updates![0].changes[0].before = ''
    expect(() => validateSnapshot(s)).toThrow(/texto o null/)
  })
})
