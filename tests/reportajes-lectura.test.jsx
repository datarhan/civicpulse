import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { REPORTAJE_SLUGS } from '../src/reportajes'
import { GLOSARIO } from '../src/glosario'
import { CATALOGUE } from '../src/i18n'
import { TONE_NAMES } from '../src/components/Primitives'
import {
  CorrectionNotice,
  CorrectionNote,
  TONO_CORRECCIONES,
} from '../src/components/reportajes/CorrectionNote'
import { TerminoEnLinea } from '../src/components/Termino'
import {
  contarPalabras,
  minutosDeLectura,
  palabrasDe,
  PALABRAS_POR_MINUTO,
} from '../src/lib/tiempo-lectura'

// La 4a.8 de las dos lecturas en /reportajes: el tiempo de lectura contado del
// texto, el aviso de correcciones fuera del rojo, la primera clave en la ficha
// del índice y los términos del glosario atados en el cuerpo de las piezas. Las
// piezas se pintan con su instantánea publicada, no con un objeto inventado.

const instantanea = (slug) =>
  JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8'))

vi.mock('../src/hooks/useReportaje', () => ({
  useReportaje: (slug) => ({ loading: false, error: null, data: instantanea(slug) }),
}))
// Coste efectivo lee también la ficha societaria de la empresa, que va plegada
// y no ata ningún término; sin ella la pieza se pinta entera igual.
vi.mock('../src/hooks/useSociedades', async (original) => ({
  ...(await original()),
  useSociedades: () => ({ loading: false, error: null, data: null }),
}))

const PAGINAS = {
  'matriculas-y-moviles': () => import('../src/pages/reportajes/MatriculasYMoviles'),
  'conteo-visitantes': () => import('../src/pages/reportajes/ConteoVisitantes'),
  'coste-efectivo': () => import('../src/pages/reportajes/CosteEfectivo'),
  basuras: () => import('../src/pages/reportajes/Basuras'),
  'inteligencia-turistica': () => import('../src/pages/reportajes/InteligenciaTuristica'),
  'reconstruccion-dana': () => import('../src/pages/reportajes/ReconstruccionDana'),
}

/** La pieza pintada en un contenedor del DOM, para leerla como el lector. */
async function pieza(slug) {
  const { default: Pagina } = await PAGINAS[slug]()
  const div = document.createElement('div')
  div.innerHTML = renderToStaticMarkup(
    <MemoryRouter>
      <Pagina />
    </MemoryRouter>,
  )
  return div
}

const sinTildes = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

describe('el tiempo de lectura se cuenta del texto', () => {
  it('cuenta palabras, con cifras y siglas, y no los signos sueltos', () => {
    expect(contarPalabras('Ofertó 55.381,40 € al mes — por la UTE.')).toBe(7)
    expect(contarPalabras('Riba-roja · 98/2025 · l’última')).toBe(3)
    expect(contarPalabras('')).toBe(0)
  })

  it('redondea a minutos y nunca dice cero', () => {
    expect(minutosDeLectura(0)).toBe(1)
    expect(minutosDeLectura(PALABRAS_POR_MINUTO * 3)).toBe(3)
    expect(minutosDeLectura(PALABRAS_POR_MINUTO * 3.6)).toBe(4)
  })

  it('no pega dos párrafos en una palabra, y aparta figura, índice, registro, lo plegado y su propia cifra', () => {
    const div = document.createElement('div')
    div.innerHTML =
      '<p>uno dos</p><p>tres</p>' +
      '<svg><text>cinco seis</text></svg>' +
      '<nav>siete ocho</nav>' +
      '<section id="correcciones">nueve diez</section>' +
      '<details><summary>cuatro</summary><p>once doce trece</p></details>' +
      '<span data-tiempo-lectura="">12 min de lectura</span>'
    // «uno dos tres» y el rótulo del pliegue, «cuatro»; lo plegado no.
    expect(palabrasDe(div)).toBe(4)
    // Y no toca la página: el nodo sigue entero.
    expect(div.querySelector('svg')).not.toBeNull()
  })

  for (const slug of REPORTAJE_SLUGS) {
    it(`«${slug}»: la cuenta sale de la pieza pintada y es de una pieza larga`, async () => {
      const div = await pieza(slug)
      const raiz = div.querySelector('.cp-pieza')
      expect(raiz, 'la pieza no se pintó dentro de .cp-pieza').not.toBeNull()
      expect(div.querySelector('[data-tiempo-lectura]')).not.toBeNull()
      // La auditoría midió entre 1.752 y 5.850 palabras; un umbral bajo dice
      // que se contó el cuerpo y no sólo la cabecera.
      expect(palabrasDe(raiz)).toBeGreaterThan(1000)
    })
  }
})

describe('el aviso de correcciones no es rojo', () => {
  const correcciones = [
    { fecha: '2026-08-02', texto: 'Una **nota**. Otra frase.' },
    { fecha: '2026-10-29', texto: 'Otra nota.' },
  ]

  it('su tono es uno de TONE_NAMES y no `crit`', () => {
    expect(TONE_NAMES).toContain(TONO_CORRECCIONES)
    expect(TONO_CORRECCIONES).not.toBe('crit')
  })

  it('ni el aviso de arriba ni el registro del final usan los colores de fallo', () => {
    const html = renderToStaticMarkup(
      <>
        <CorrectionNotice correcciones={correcciones} />
        <CorrectionNote correcciones={correcciones} />
      </>,
    )
    // Mira algo: los dos se pintaron.
    expect(html).toContain('href="#correcciones"')
    expect(html).toContain('id="correcciones"')
    expect(html).not.toMatch(/--crit/)
    expect(html).toContain('var(--soft)')
  })
})

describe('TerminoEnLinea: envuelve la palabra, no la reescribe', () => {
  it('el botón dice exactamente el texto de la pieza y abre la definición', () => {
    render(
      <p>
        los <TerminoEnLinea clave="pliego">pliegos</TerminoEnLinea> firmados
      </p>,
    )
    const boton = screen.getByRole('button', { name: 'pliegos' })
    expect(boton.closest('p').textContent).toBe('los pliegos firmados')
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(boton)
    expect(boton).toHaveAttribute('aria-expanded', 'true')
    const panel = document.getElementById(boton.getAttribute('aria-controls'))
    expect(panel.textContent).toContain(CATALOGUE.es['glosario.pliego.def'])
    // Dentro de un párrafo, la definición no puede ser un <div> ni un <p>.
    expect(panel.closest('p')).not.toBeNull()
    expect(panel.querySelector('div, p')).toBeNull()
  })

  it('la puntuación pegada va con la palabra sin partir, y la definición se abre detrás', () => {
    render(
      <p>
        el «
        <TerminoEnLinea clave="costeEfectivo" pegada="»">
          coste efectivo
        </TerminoEnLinea>{' '}
        de cada
      </p>,
    )
    const boton = screen.getByRole('button', { name: 'coste efectivo' })
    expect(boton.closest('p').textContent).toBe('el «coste efectivo» de cada')
    const caja = boton.parentElement
    expect(caja.style.whiteSpace).toBe('nowrap')
    expect(caja.textContent).toBe('coste efectivo»')
    fireEvent.click(boton)
    const panel = document.getElementById(boton.getAttribute('aria-controls'))
    // Fuera de la caja sin partir: si no, la definición tampoco partiría.
    expect(caja.contains(panel)).toBe(false)
    expect(getComputedStyle(panel).whiteSpace).not.toBe('nowrap')
  })

  it('Escape cierra, y al cerrar el foco vuelve a la palabra', () => {
    render(
      <p>
        un <TerminoEnLinea clave="lote">lote</TerminoEnLinea> grande
      </p>,
    )
    const boton = screen.getByRole('button', { name: 'lote' })
    fireEvent.click(boton)
    const cerrar = screen.getByRole('button', { name: CATALOGUE.es['glosario.cerrar'] })
    cerrar.focus()
    fireEvent.keyDown(cerrar, { key: 'Escape' })
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect(document.activeElement).toBe(boton)
    fireEvent.click(boton)
    fireEvent.click(screen.getByRole('button', { name: CATALOGUE.es['glosario.cerrar'] }))
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    expect(document.activeElement).toBe(boton)
  })

  it('una clave fuera del glosario se queda en texto llano', () => {
    const html = renderToStaticMarkup(
      <p>
        un <TerminoEnLinea clave="noExiste">expediente</TerminoEnLinea> cualquiera
      </p>,
    )
    expect(html).toBe('<p>un expediente cualquiera</p>')
  })
})

describe('los términos del glosario en el cuerpo de las piezas', () => {
  /** @type {Record<string, Element[]>} */
  const atados = {}

  it('mira algo: las piezas atan términos', async () => {
    for (const slug of REPORTAJE_SLUGS) {
      atados[slug] = [...(await pieza(slug)).querySelectorAll('[data-termino]')]
    }
    expect(Object.values(atados).flat().length).toBeGreaterThanOrEqual(10)
  })

  for (const slug of REPORTAJE_SLUGS) {
    it(`«${slug}»: cada término una vez, con definición, en prosa nuestra y sin pegarse`, async () => {
      const botones = [...(await pieza(slug)).querySelectorAll('[data-termino]')]
      const claves = botones.map((b) => b.getAttribute('data-termino'))
      expect(new Set(claves).size, 'un término atado dos veces').toBe(claves.length)
      for (const b of botones) {
        const clave = b.getAttribute('data-termino')
        expect(GLOSARIO).toContain(clave)
        expect(CATALOGUE.es[`glosario.${clave}.def`]).toBeTruthy()
        expect(CATALOGUE.ca[`glosario.${clave}.def`]).toBeTruthy()
        // La palabra atada es la del término: comparten raíz.
        const termino = sinTildes(CATALOGUE.es[`glosario.${clave}.termino`])
        expect(termino, `«${b.textContent}» no es «${termino}»`).toContain(
          sinTildes(b.textContent).slice(0, 5),
        )
        // Nunca dentro de una cita: un literal de la fuente no se toca.
        expect(b.closest('blockquote, figure, [data-literal]')).toBeNull()
        // Con su espacio a cada lado: «en laentrega» se publicó una vez. Se
        // mide alrededor del botón mismo (un rango desde el principio del
        // párrafo), no buscando la palabra, que podría salir antes en él.
        const p = b.closest('p, li, div')
        const antesR = document.createRange()
        antesR.setStart(p, 0)
        antesR.setEndBefore(b)
        const despuesR = document.createRange()
        despuesR.setStartAfter(b)
        despuesR.setEnd(p, p.childNodes.length)
        const antes = antesR.toString().slice(-1) || ' '
        const despues = despuesR.toString().slice(0, 1) || ' '
        expect(antes, `pegado por delante de «${b.textContent}»`).toMatch(/[\s«(]/)
        expect(despues, `pegado por detrás de «${b.textContent}»`).toMatch(/[\s»),.;:]/)
      }
    })
  }
})

describe('la ficha del índice dice la primera clave', () => {
  it('cada pieza publicada con claves enseña la primera, con su rótulo', async () => {
    const { default: Reportajes } = await import('../src/pages/Reportajes')
    render(
      <MemoryRouter>
        <Reportajes />
      </MemoryRouter>,
    )
    const publicadas = REPORTAJE_SLUGS.map(instantanea).filter(
      (p) => p.meta.estado === 'publicado' && p.claves?.length,
    )
    expect(publicadas.length).toBeGreaterThan(0)
    const fichas = [...document.querySelectorAll('[data-clave-ficha]')]
    expect(fichas).toHaveLength(publicadas.length)
    for (const p of publicadas) {
      expect(
        fichas.some((f) => f.textContent.endsWith(p.claves[0].texto)),
        `falta la primera clave de «${p.meta.slug}»`,
      ).toBe(true)
    }
    for (const f of fichas) {
      expect(f.textContent.startsWith(CATALOGUE.es['reportajes.claves.enFicha'])).toBe(true)
    }
  })
})
