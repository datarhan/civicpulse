import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { CATALOGUE, LocaleProvider } from '../src/i18n'
import { invalidateSnapshots } from '../src/lib/snapshot-store'
import { fmtDateLong } from '../src/lib/formatters'
import { indexarCompetencias } from '../src/hooks/useCompetencias'
import { CONFIANZAS } from '../src/scraper/competencias'
import { PROMESAS_POR_SERVICIO } from '../src/scraper/cuesta-consigue'
import { CompetenciaDelegada } from '../src/components/eficiencia/CompetenciaDelegada'
import { CuestaConsigueResponde } from '../src/components/eficiencia/CuestaConsigueResponde'
import ServicioDetalle from '../src/pages/ServicioDetalle'
import { installFetchMock } from './setup/mockFetch'

/**
 * La tarjeta «Responde», entera en cada idioma.
 *
 * Nombra a personas, así que el castellano publicado no puede moverse al pasar
 * sus frases al catálogo: `fixtures/responde-es.json` es el `innerHTML` de cada
 * estado, sacado del componente ANTES de tocarlo (22-12-2026), y se compara
 * byte a byte. En valenciano se exige lo contrario: ni una frase nuestra en
 * castellano, y los datos —nombre, cargo, partido, boletín, razón, promesa—
 * tal como los escribió su fuente.
 */
const leer = (f) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'))
const IND = leer('indicadores.json')

const [LITERAL, EDITORIAL] = CONFIANZAS
const CON_PROMESAS = Object.keys(PROMESAS_POR_SERVICIO)[0]
const SIN_PROMESAS = IND.indicadores.find((i) => !PROMESAS_POR_SERVICIO[i.id]).id
const DATOS = {
  nombre: 'Nombre De Prueba',
  cargo: 'Concejalía de Áreas y Barrios',
  partido: 'PARTIDO',
  razon: 'El decreto delega el área entera y no nombra el servicio por separado.',
  boletin: 'BOP de València núm. 132, anuncio 2023/08985',
  promesa: 'Título literal de la promesa, en su lengua',
}
const asignacion = (clave, confianza, extra = {}) => ({
  clave,
  cargo: DATOS.cargo,
  oficial: 'cargo-de-prueba',
  nombre: DATOS.nombre,
  partido: DATOS.partido,
  confianza,
  ...(confianza === EDITORIAL ? { razon: DATOS.razon } : {}),
  firmadoEl: '2026-08-23',
  ...extra,
})
const comp = (asignaciones, extra = {}) => ({
  mandato: { id: '2023-2027', desde: '2023-06-17', hasta: null },
  fuente: {
    decreto: {
      url: 'https://ejemplo.test/bop',
      expediente: `${DATOS.boletin} · el original, núm. 127`,
      fecha: '2023-07-10',
    },
  },
  asignaciones,
  ...extra,
})
const PROMESAS = {
  frozenUntil: null,
  items: PROMESAS_POR_SERVICIO[CON_PROMESAS].map((id, i) => ({
    id,
    title: DATOS.promesa,
    party: DATOS.partido,
    status: i === 0 ? 'cumplida' : 'en-verificacion',
  })),
}

const guarda = globalThis.fetch
afterEach(() => {
  cleanup()
  localStorage.clear()
  invalidateSnapshots()
  globalThis.fetch = guarda
})

function idioma(locale) {
  cleanup()
  localStorage.setItem('cp:lang', locale)
  invalidateSnapshots()
}

/** La columna «Responde» de `servicio`, ya con sus promesas. */
async function columna(locale, { servicio, competencias, nombresOn = true, escala = {} }) {
  idioma(locale)
  installFetchMock({ '/data/promises.json': PROMESAS, '/data/officials.json': { officials: [] } })
  const data = {
    indicadores: [{ id: servicio, etiqueta: 'Servicio', serie: [] }],
    resultados: {
      items: [
        {
          id: 'r',
          servicioRelacionado: servicio,
          etiqueta: 'e',
          unidad: '%',
          periodo: '2025',
          serie: [{ anio: 2025, valor: 6 }],
          ...escala,
        },
      ],
    },
  }
  const { container } = render(
    <LocaleProvider>
      <CuestaConsigueResponde
        data={data}
        competencias={competencias}
        porClave={nombresOn ? indexarCompetencias(competencias) : new Map()}
        nombresOn={nombresOn}
      />
    </LocaleProvider>,
  )
  const seccion = container.querySelectorAll('.cp-ccr-columnas > section')[2]
  if (servicio === CON_PROMESAS)
    await waitFor(() => expect(seccion.textContent).toContain(DATOS.promesa))
  return seccion
}

/** La línea suelta de /gestion: la misma pieza, sin retrato. */
async function linea(locale, a) {
  idioma(locale)
  return render(
    <LocaleProvider>
      <CompetenciaDelegada asignacion={a} />
    </LocaleProvider>,
  ).container
}

/** La tarjeta de la ficha del servicio, con su rótulo. */
async function ficha(locale) {
  idioma(locale)
  installFetchMock({
    '/data/indicadores.json': IND,
    '/data/competencias.json': comp([asignacion(SIN_PROMESAS, EDITORIAL)]),
    '/data/promises.json': PROMESAS,
    '/data/officials.json': { officials: [] },
  })
  const { container } = render(
    <LocaleProvider>
      <MemoryRouter initialEntries={[`/eficiencia/${SIN_PROMESAS}`]}>
        <Routes>
          <Route path="/eficiencia/:id" element={<ServicioDetalle />} />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>,
  )
  let tarjeta
  await waitFor(() => {
    tarjeta = container.querySelector('a[href="/cargos/cargo-de-prueba"]')?.closest('.cp-card')
    expect(tarjeta).toBeTruthy()
  })
  return tarjeta
}

const ESTADOS = {
  'delegada, con promesas': (l) =>
    columna(l, {
      servicio: CON_PROMESAS,
      competencias: comp([asignacion(CON_PROMESAS, LITERAL)]),
    }),
  'editorial con su razón, sin promesas': (l) =>
    columna(l, {
      servicio: SIN_PROMESAS,
      competencias: comp([asignacion(SIN_PROMESAS, EDITORIAL)]),
    }),
  'sin asignar': (l) =>
    columna(l, {
      servicio: SIN_PROMESAS,
      competencias: comp([], { sinAsignar: [{ clave: SIN_PROMESAS, motivo: DATOS.razon }] }),
    }),
  'en veda': (l) =>
    columna(l, {
      servicio: CON_PROMESAS,
      competencias: comp([asignacion(CON_PROMESAS, LITERAL)]),
      nombresOn: false,
    }),
  'sin fecha de mandato ni decreto': (l) =>
    columna(l, {
      servicio: SIN_PROMESAS,
      competencias: comp([asignacion(SIN_PROMESAS, LITERAL)], {
        mandato: undefined,
        fuente: undefined,
      }),
    }),
  'decreto sin boletín ni fechas': (l) =>
    columna(l, {
      servicio: SIN_PROMESAS,
      competencias: comp([asignacion(SIN_PROMESAS, LITERAL, { firmadoEl: undefined })], {
        fuente: { decreto: { url: 'https://ejemplo.test/bop' } },
      }),
    }),
  'junto a un estado declarado': (l) =>
    columna(l, {
      servicio: SIN_PROMESAS,
      competencias: comp([asignacion(SIN_PROMESAS, LITERAL)]),
      escala: { escala: 'porcentaje', declara: 'estado' },
    }),
  'junto a una calidad declarada': (l) =>
    columna(l, {
      servicio: SIN_PROMESAS,
      competencias: comp([asignacion(SIN_PROMESAS, LITERAL)]),
      escala: { escala: 'porcentaje', declara: 'calidad' },
    }),
  'línea de /gestion, literal': (l) => linea(l, asignacion('x', LITERAL)),
  'línea de /gestion, editorial': (l) => linea(l, asignacion('x', EDITORIAL)),
  'ficha del servicio': ficha,
}

describe('en castellano, lo publicado no se mueve', () => {
  const fijado = JSON.parse(readFileSync('tests/fixtures/responde-es.json', 'utf8'))

  it('hay un fijado por estado', () => {
    expect(Object.keys(fijado)).toEqual(Object.keys(ESTADOS))
  })

  it.each(Object.entries(ESTADOS))('%s', async (estado, pinta) => {
    expect((await pinta('es')).innerHTML).toBe(fijado[estado])
  })
})

/** Cada texto que se lee, en orden, con los que sólo se oyen o salen al pasar. */
function textos(nodo) {
  const out = []
  const paseo = document.createTreeWalker(nodo, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let n = paseo.nextNode(); n; n = paseo.nextNode()) {
    if (n.nodeType === 3) out.push(n.textContent.trim())
    else
      for (const a of ['aria-label', 'title', 'alt'])
        if (n.getAttribute(a)) out.push(n.getAttribute(a))
  }
  return out.filter(Boolean)
}
const enlaces = (nodo) => [...nodo.querySelectorAll('a')].map((a) => a.getAttribute('href'))

/** Lo que tiene que leerse igual en los dos idiomas: lo que escribió la fuente. */
const ES_DATO = [
  DATOS.nombre,
  DATOS.cargo,
  DATOS.razon,
  DATOS.promesa,
  `${DATOS.partido} ·`,
  DATOS.partido,
  `· ${DATOS.boletin}`,
  // «de» es la misma palabra en las dos lenguas, y la fecha va en cifras.
  ', de 2023-07-10',
  // Las iniciales del retrato que no hay, y la puntuación.
  'ND',
  '·',
  '(',
  ')',
  '↗',
]

describe('en valenciano no queda nada nuestro en castellano', () => {
  it.each(Object.entries(ESTADOS))('%s', async (_estado, pinta) => {
    const enEs = await pinta('es')
    const es = { textos: textos(enEs), enlaces: enlaces(enEs) }
    const enCa = await pinta('ca')
    const ca = { textos: textos(enCa), enlaces: enlaces(enCa) }

    // El mismo árbol: cada texto se compara con el que ocupa su sitio.
    expect(ca.textos).toHaveLength(es.textos.length)
    expect(es.textos.length).toBeGreaterThan(3)
    const iguales = es.textos.filter((x, i) => x === ca.textos[i])
    expect(iguales.filter((x) => !ES_DATO.includes(x))).toEqual([])
    // Y al revés: ningún dato se ha traducido.
    const datos = (xs) => xs.filter((x) => ES_DATO.includes(x))
    expect(datos(ca.textos)).toEqual(datos(es.textos))
    expect(ca.enlaces).toEqual(es.enlaces)
  })

  it.each([
    [
      'delegada, con promesas',
      [
        'Competència delegada',
        'El càrrec esmenta este servei amb les paraules del mateix ajuntament',
        'Servix per a saber a qui preguntar: no diu que la xifra siga de ningú.',
        `Republicat del decret de delegació d'àrees ↗ · ${DATOS.boletin}, de 2023-07-10 · atribució signada el 2026-08-23`,
        `Abans del ${fmtDateLong('2023-06-17', 'ca')}, quan va començar este mandat`,
        'El que va prometre el govern municipal',
        '· Complida',
      ],
    ],
    [
      'editorial con su razón, sin promesas',
      ["L'atribució la fem nosaltres — per què", 'No consta cap promesa sobre este servei'],
    ],
    ['sin asignar', ['Cap delegació esmenta este servei.']],
    ['en veda', ['Els noms no es publiquen durant el període electoral.']],
    ['ficha del servicio', ["Qui respon d'esta àrea", 'atribució signada el']],
  ])('%s: lo que se lee', async (estado, frases) => {
    const t = (await ESTADOS[estado]('ca')).textContent.replace(/\s+/g, ' ')
    for (const f of frases) expect(t).toContain(f)
  })

  it('en veda tampoco se nombra a nadie en valenciano', async () => {
    expect((await ESTADOS['en veda']('ca')).textContent).not.toContain(DATOS.nombre)
  })
})

it('en valenciano, a una persona no se la «nomena»: se da su nombre', () => {
  const suyas = Object.entries(CATALOGUE.ca).filter(([k]) => k.startsWith('eficiencia.ccr.'))
  expect(suyas.length).toBeGreaterThan(20)
  for (const [k, v] of suyas) expect(v, k).not.toMatch(/\bnomen/i)
  expect(CATALOGUE.ca['eficiencia.ccr.responde.antes']).toContain('no donem el nom de ningú')
})
