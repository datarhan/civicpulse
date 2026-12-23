import { describe, expect, it } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import DepartamentoDetalle from '../../src/pages/DepartamentoDetalle'
import Metodologia from '../../src/pages/Metodologia'
import PlenoDetalle from '../../src/pages/PlenoDetalle'
import { VoteOutcomeCorrected } from '../../src/components/plenos/VoteOutcomeCorrected'
import { CATALOGUE } from '../../src/i18n'
import {
  correctVoteOutcome,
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
