import { describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import DepartamentoDetalle from '../../src/pages/DepartamentoDetalle'
import Metodologia from '../../src/pages/Metodologia'
import PlenoDetalle from '../../src/pages/PlenoDetalle'
import { VoteOutcomeCorrected } from '../../src/components/plenos/VoteOutcomeCorrected'
import { CATALOGUE } from '../../src/i18n'
import {
  correctVoteOutcome,
  correctVoteBreakdown,
  retractVoteBreakdown,
  validateSnapshot,
} from '../../src/scraper/pleno-votes'
import { makeSnapshot, makeVote } from '../helpers/pleno-votes-snapshot'
import { installFetchMock } from '../setup/mockFetch'

/**
 * La corrección del resultado o del título se ve donde se ve la votación: qué
 * decía antes, por qué se cambió y qué documento lo dice.
 */
const ID = 'fixa-01'
const ACTA = 'https://www.ribarroja.es/actas/pleno.pdf'
const TITULO = 'Aprobación del expediente de contratación, título corregido'
const MOTIVO = 'El acta de la sesión recoge otra cosa en este punto.'
const EDITOR = 'María de la Fuente Llorens'

const publicada = () =>
  makeSnapshot([makeVote(ID, { department: 'Urbanismo' }), makeVote('fixa-02')])
const corregida = (snap = publicada(), cambio = { outcome: 'rechazado', title: TITULO }) =>
  validateSnapshot(
    correctVoteOutcome(
      snap,
      ID,
      {
        ...cambio,
        source: {
          kind: 'acta',
          url: ACTA,
          publisher: 'Ayuntamiento de Riba-roja de Túria',
          retrievedAt: '2026-12-01',
          verification: 'sin-verificar',
        },
      },
      { reason: MOTIVO, editor: EDITOR, at: '2026-12-02T10:00:00.000Z' },
    ),
  )
const notas = (c) => [...c.querySelectorAll('[data-resultado-corregido]')]
const texto = (el) => el.textContent.replace(/\s+/g, ' ')

describe('VoteOutcomeCorrected', () => {
  it('dice qué decía antes, el motivo y la fuente, y no quién lo firmó', () => {
    const snap = corregida()
    const { container } = render(<VoteOutcomeCorrected votos={snap} voteId={ID} />)
    const [nota] = notas(container)
    expect(texto(nota)).toContain('Resultado corregido el 2 dic 2026: antes decía «Aprobado».')
    expect(texto(nota)).toContain(
      `Título corregido el 2 dic 2026: antes decía «${publicada().items[0].title}».`,
    )
    expect(texto(nota)).toContain(MOTIVO)
    expect(texto(nota)).not.toContain(EDITOR)
    const enlace = nota.querySelector('a')
    expect(enlace.getAttribute('href')).toBe(ACTA)
    expect(enlace.textContent).toContain('Acta oficial')
  })

  it('una nota por corrección, y nada en la votación que no se corrigió', () => {
    const snap = corregida(corregida(undefined, { outcome: 'rechazado' }), { outcome: 'aplazado' })
    const { container } = render(<VoteOutcomeCorrected votos={snap} voteId={ID} />)
    expect(notas(container).map(texto)).toEqual([
      expect.stringContaining('«Aprobado»'),
      expect.stringContaining('«Rechazado»'),
    ])
    for (const props of [
      { votos: snap, voteId: 'fixa-02' },
      { votos: publicada(), voteId: ID },
      { votos: null, voteId: ID },
    ]) {
      const { container: vacia } = render(<VoteOutcomeCorrected {...props} />)
      expect(vacia.innerHTML).toBe('')
    }
  })

  it('dos correcciones con la misma hora se pintan las dos, sin claves repetidas', () => {
    const una = corregida(undefined, { outcome: 'rechazado' })
    const snap = corregida(una, { outcome: 'aplazado' })
    expect(new Set(snap.corrections.map((c) => c.correctedAt)).size).toBe(1)
    const avisos = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container } = render(<VoteOutcomeCorrected votos={snap} voteId={ID} />)
    expect(notas(container)).toHaveLength(2)
    expect(avisos).not.toHaveBeenCalled()
    avisos.mockRestore()
  })

  it('las frases están en los dos idiomas, con sus huecos', () => {
    for (const clave of ['resultadoCorregido', 'tituloCorregido'])
      for (const idioma of ['es', 'ca']) {
        const frase = CATALOGUE[idioma][`plenoDetail.voto.${clave}`]
        expect(frase).toContain('{fecha}')
        expect(frase).toContain('{anterior}')
      }
  })
})

const monta = (ruta, patron, Pagina, votos) => {
  installFetchMock({
    '/data/officials.json': { officials: [] },
    '/data/promises.json': { items: [] },
    '/data/plenos.json': {
      items: [{ id: 'fixa', title: 'Pleno ordinario', date: '2026-03-12', link: ACTA }],
    },
    '/data/plenos-agendas.json': {
      plenos: [{ id: 'fixa', date: '2026-03-12', title: 'Pleno ordinario', agenda: [] }],
    },
    '/data/quejas.json': { stats: { total: 0 }, items: [] },
    '/data/pleno-votes.json': votos,
  })
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path={patron} element={<Pagina />} />
      </Routes>
    </MemoryRouter>,
  ).container
}

describe('las páginas que pintan el resultado', () => {
  // Con el desglose retirado: la nota es del resultado y no depende de la barra.
  const votos = corregida(
    retractVoteBreakdown(publicada(), ID, {
      reason: MOTIVO,
      editor: EDITOR,
      at: '2026-12-01T10:00:00.000Z',
    }),
  )
  it.each([
    ['/plenos/fixa#pestana-votos', '/plenos/:id', PlenoDetalle],
    ['/departamentos/urbanismo', '/departamentos/:slug', DepartamentoDetalle],
  ])('%s', async (ruta, patron, Pagina) => {
    window.location.hash = ruta.split('#')[1] ?? ''
    const container = monta(ruta, patron, Pagina, votos)
    await waitFor(() => expect(notas(container)).toHaveLength(1))
    expect(container.textContent).toContain(TITULO)
    window.location.hash = ''
  })

  it('y el resumen de la sesión lo marca junto al resultado', async () => {
    const container = monta('/plenos/fixa', '/plenos/:id', PlenoDetalle, votos)
    await waitFor(() =>
      expect(
        [...container.querySelectorAll('.cp-plenos-votos-desenlace')].map((e) => e.textContent),
      ).toEqual(['Rechazado · votación corregida · reparto por grupos retirado', 'Aprobado']),
    )
  })
})

describe('la cuenta de aprobadas dice cuántas votaciones se han corregido', () => {
  const enlace = (c) => c.querySelector('[data-votaciones-corregidas]')
  const firma = { reason: MOTIVO, editor: EDITOR, at: '2026-12-03T10:00:00.000Z' }
  const conDesglose = (snap) => {
    const { provenance } = corregida().items[0]
    return validateSnapshot(
      correctVoteBreakdown(
        snap,
        'fixa-02',
        {
          votes: [{ bloc: 'PSOE', direction: 'a_favor', seats: 11 }],
          breakdownSource: provenance.outcome,
        },
        firma,
      ),
    )
  }
  const espera = (c) =>
    waitFor(() => expect(c.querySelectorAll('.cp-plenos-votos li')).toHaveLength(2))

  it('el desglose corregido también cuenta, y la marca coincide con el resumen', async () => {
    const container = monta('/plenos/fixa', '/plenos/:id', PlenoDetalle, conDesglose(corregida()))
    await espera(container)
    expect(texto(enlace(container))).toBe('2 de estas votaciones están corregidas ↓')
    expect(enlace(container).getAttribute('href')).toBe('#pestana-votos')
    const marcas = [...container.querySelectorAll('.cp-plenos-votos-desenlace')]
    expect(marcas.filter((m) => m.textContent.includes('votación corregida'))).toHaveLength(2)
  })

  it('con una sola, en singular, y en los dos idiomas', async () => {
    const container = monta('/plenos/fixa', '/plenos/:id', PlenoDetalle, corregida())
    await espera(container)
    expect(texto(enlace(container))).toBe('1 de estas votaciones está corregida ↓')
    const ca = CATALOGUE.ca
    expect(ca['plenoDetail.line.corregidas.uno']).toBe('{n} d’estes votacions està corregida')
    expect(ca['plenoDetail.line.corregidas.varios']).toBe('{n} d’estes votacions estan corregides')
  })

  it('un desglose corregido y después retirado se dice sólo retirado', async () => {
    const snap = validateSnapshot(
      retractVoteBreakdown(conDesglose(publicada()), 'fixa-02', {
        ...firma,
        at: '2026-12-04T10:00:00.000Z',
      }),
    )
    const container = monta('/plenos/fixa', '/plenos/:id', PlenoDetalle, snap)
    await espera(container)
    expect(enlace(container)).toBeNull()
    expect(container.textContent).not.toContain('votación corregida')
  })

  it('sin correcciones no hay línea', async () => {
    const container = monta('/plenos/fixa', '/plenos/:id', PlenoDetalle, publicada())
    await espera(container)
    expect(enlace(container)).toBeNull()
  })
})

describe('/metodologia', () => {
  it('dice que el resultado y el título se corrigen con firma y a la vista', () => {
    installFetchMock({})
    const { container } = render(<Metodologia />)
    const punto = [...container.querySelectorAll('li')].find((li) =>
      li.textContent.startsWith('Los votos de pleno son el hecho primario'),
    )
    expect(texto(punto)).toContain(
      'El resultado y el título de una votación se corrigen igual, con la firma de una persona y citando el acta o la página de la sesión en el portal. En ese caso lo que decían antes sigue a la vista junto a la votación, con la fecha, el motivo y el documento.',
    )
  })
})
