import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { render, waitFor } from '@testing-library/react'

import { LocaleProvider } from '../src/i18n'
import { invalidateSnapshots } from '../src/lib/snapshot-store'
import {
  ANIO_BASE_MINIMO,
  ANIO_BASE_POR_SERVICIO,
  PROMESAS_POR_SERVICIO,
  cuestaConsigue,
  direccion,
  filasCuestaConsigue,
  indexar,
} from '../src/scraper/cuesta-consigue'
import { indexarCompetencias } from '../src/hooks/useCompetencias'
import { CuestaConsigueResponde } from '../src/components/eficiencia/CuestaConsigueResponde'
import { installFetchMock } from './setup/mockFetch'

/**
 * «Cuesta · Consigue · Responde» (docs/superpowers/specs/2026-10-22-lectura-
 * vecinal-eficiencia-design.md §3). Se mide contra los snapshots PUBLICADOS: si
 * llega otra entrega, la prueba mide la nueva.
 */
const leer = (f) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'))
const IND = leer('indicadores.json')
const COMP = leer('competencias.json')
const PROM = leer('promises.json')
const OFICIALES = leer('officials.json')
const FILAS = filasCuestaConsigue(IND)

describe('la derivación', () => {
  it('mide algo: una fila por cada servicio del panel, los de resultado primero', () => {
    const conResultado = IND.resultados.items.map((r) => r.servicioRelacionado)
    expect(conResultado.length).toBeGreaterThan(0)
    expect(new Set(FILAS.map((f) => f.servicioId))).toEqual(
      new Set(IND.indicadores.map((i) => i.id)),
    )
    expect(FILAS.slice(0, new Set(conResultado).size).every((f) => f.resultado)).toBe(true)
    expect(FILAS.slice(new Set(conResultado).size).every((f) => !f.resultado)).toBe(true)
  })

  it('el índice sale de valorReal y medianaParesReal, desde el año base de cada servicio', () => {
    for (const f of FILAS) {
      if (!f.coste) continue
      const ind = IND.indicadores.find((i) => i.id === f.servicioId)
      const validos = ind.serie.filter((p) => p.estado === 'declarado' && !p.atipico && p.valorReal)
      const base =
        ANIO_BASE_POR_SERVICIO[f.servicioId] ??
        Math.min(...validos.map((p) => p.anio).filter((a) => a >= ANIO_BASE_MINIMO))
      expect(f.coste.nuestro.base).toBe(base)
      const enBase = validos.find((p) => p.anio === base).valorReal
      const ultimo = validos.find((p) => p.anio === f.coste.nuestro.ultimo).valorReal
      expect(f.coste.nuestro.cambio).toBeCloseTo((ultimo / enBase - 1) * 100, 6)
    }
  })

  it('en policía, el coste, su grupo y las infracciones parten del MISMO año, 2019', () => {
    const f = FILAS.find((x) => x.servicioId === 'b132-130p-coste-unitario')
    expect(f.coste.nuestro.base).toBe(2019)
    expect(f.coste.grupo.base).toBe(2019)
    expect(f.resultado.id).toBe('crimen-infracciones-por-mil')
    expect(f.resultado.nuestro.base).toBe(2019)
    const serie = IND.resultados.items.find((i) => i.id === f.resultado.id).serie
    const valor = (anio) => serie.find((x) => x.anio === anio).valor
    expect(f.resultado.nuestro.cambio).toBeCloseTo(
      (valor(f.resultado.nuestro.ultimo) / valor(2019) - 1) * 100,
      6,
    )
    // Los servicios sin excepción siguen sin partir de antes de 2021.
    for (const otra of FILAS.filter((x) => !ANIO_BASE_POR_SERVICIO[x.servicioId])) {
      for (const s of [otra.coste?.nuestro, otra.resultado?.nuestro].filter(Boolean))
        expect(s.base, otra.servicioId).toBeGreaterThanOrEqual(ANIO_BASE_MINIMO)
    }
  })

  it('si a una de las dos series le falta el año propio, ninguna lo usa', () => {
    // Una desde 2019 y la otra desde 2021 pondría dos subidas incomparables juntas.
    const f = cuestaConsigue(
      {
        id: 'b132-130p-coste-unitario',
        serie: [2019, 2021, 2024].map((anio, i) => ({
          anio,
          estado: 'declarado',
          valorReal: 100 + i,
        })),
      },
      {
        id: 'r',
        servicioRelacionado: 'b132-130p-coste-unitario',
        etiqueta: 'e',
        unidad: '‰',
        periodo: '2024',
        serie: [2020, 2021, 2024].map((anio, i) => ({ anio, valor: 50 + i })),
      },
    )
    expect(f.coste.nuestro.base).toBe(2021)
    expect(f.resultado.nuestro.base).toBe(2021)
  })

  it('si la cantidad que divide cambia entre los dos años, la fila da las dos', () => {
    let con = 0
    for (const f of FILAS.filter((x) => x.coste)) {
      const serie = IND.indicadores.find((i) => i.id === f.servicioId).serie
      const en = (anio) => serie.find((p) => p.anio === anio).denominador
      const [base, ultima] = [en(f.coste.nuestro.base), en(f.coste.nuestro.ultimo)]
      expect(f.coste.cantidad, f.servicioId).toEqual(base === ultima ? null : { base, ultima })
      if (f.coste.cantidad) con++
    }
    // Las dos ramas ocurren en el snapshot: si no, esto no probaría nada.
    expect(con).toBeGreaterThan(0)
    expect(con).toBeLessThan(FILAS.length)
  })

  it('el denominador congelado se dice, con su año', () => {
    for (const f of FILAS) {
      const den = IND.indicadores.find((i) => i.id === f.servicioId).declaracion?.denominador
      expect(f.coste?.congelado ?? false).toBe(!!den?.congelada)
      if (den?.congelada) expect(f.coste.congeladoDesde).toBe(den.desde ?? null)
    }
  })

  it('un resultado de un solo año no tiene dirección', () => {
    const r = cuestaConsigue(
      { id: 'x', serie: [] },
      {
        id: 'r',
        servicioRelacionado: 'x',
        etiqueta: 'e',
        unidad: '%',
        periodo: '2022',
        serie: [{ anio: 2022, valor: 6 }],
      },
    )
    expect(r.resultado.nuestro).toBeNull()
    expect(r.coste).toBeNull()
  })

  it('indexar y direccion', () => {
    const s = indexar(
      [
        { anio: 2021, valor: 50 },
        { anio: 2024, valor: 75 },
      ],
      2021,
    )
    expect(s.cambio).toBeCloseTo(50)
    expect(indexar([{ anio: 2021, valor: 50 }], 2021)).toBeNull()
    expect(direccion(0.4)).toBe('igual')
    expect(direccion(12)).toBe('sube')
    expect(direccion(-3)).toBe('baja')
  })

  it('el mapa de promesas apunta a promesas y servicios que existen', () => {
    const ids = new Set(PROM.items.map((p) => p.id))
    const servicios = new Set(IND.indicadores.map((i) => i.id))
    for (const [servicio, promesas] of Object.entries(PROMESAS_POR_SERVICIO)) {
      expect(servicios, servicio).toContain(servicio)
      for (const id of promesas) expect(ids, id).toContain(id)
    }
  })
})

function pinta({ nombresOn = true, data = IND, competencias = COMP } = {}) {
  installFetchMock({ '/data/promises.json': PROM, '/data/officials.json': OFICIALES })
  return render(
    <LocaleProvider>
      <CuestaConsigueResponde
        data={data}
        competencias={competencias}
        porClave={nombresOn ? indexarCompetencias(competencias) : new Map()}
        nombresOn={nombresOn}
      />
    </LocaleProvider>,
  )
}

afterEach(() => {
  localStorage.clear()
  invalidateSnapshots()
})

describe('lo que lee el vecino', () => {
  it('las frases de dirección no llevan valor', () => {
    const { container } = pinta()
    const frases = [...container.querySelectorAll('[data-ccr]')].map((e) => e.textContent)
    expect(frases.length).toBeGreaterThanOrEqual(FILAS.length)
    for (const f of frases)
      expect(f).not.toMatch(/\b(mejor|peor|bien|mal|eficiente|ineficiente)\b/i)
  })

  it('la fila dice las dos cantidades cuando el divisor cambia, y calla cuando no', () => {
    const { container } = pinta()
    const es = (n) => n.toLocaleString('es-ES', { useGrouping: 'always' })
    for (const f of FILAS.filter((x) => x.coste)) {
      const fila = container.querySelector(`[data-ccr-servicio="${f.servicioId}"]`)
      const nota = fila.querySelector('[data-ccr-cantidad]')
      if (!f.coste.cantidad) expect(nota, f.servicioId).toBeNull()
      else {
        const { base, ultima } = f.coste.cantidad
        expect(nota.textContent).toContain(`${es(base)} en ${f.coste.nuestro.base}`)
        expect(nota.textContent).toContain(`${es(ultima)} en ${f.coste.nuestro.ultimo}`)
      }
    }
  })

  it('el nombre sólo va en «Responde», nunca junto a la cifra de coste', async () => {
    const { container } = pinta()
    const nombres = COMP.asignaciones
      .filter((a) => FILAS.some((f) => f.servicioId === a.clave))
      .map((a) => a.nombre)
    expect(nombres.length).toBeGreaterThan(0)
    for (const fila of container.querySelectorAll('[data-ccr-servicio]')) {
      const [cuesta, consigue, responde] = fila.querySelectorAll('.cp-ccr-columnas > section')
      for (const n of nombres) {
        expect(cuesta.textContent).not.toContain(n)
        expect(consigue.textContent).not.toContain(n)
      }
      const a = COMP.asignaciones.find((x) => x.clave === fila.dataset.ccrServicio)
      if (a) expect(responde.textContent).toContain(a.nombre)
    }
  })

  it('con la ventana LOREG, ningún nombre; y se dice por qué', () => {
    const { container } = pinta({ nombresOn: false })
    for (const a of COMP.asignaciones) expect(container.textContent).not.toContain(a.nombre)
    expect(container.textContent).toContain('no se publican durante el periodo electoral')
  })

  it('antes del mandato actual no se nombra a nadie, y se dice', () => {
    const { container } = pinta()
    expect(container.textContent).toContain('no nombramos a nadie')
  })

  it('las promesas del mapa se pintan; un servicio sin ellas lo dice', async () => {
    const { container } = pinta()
    await waitFor(() => {
      for (const [servicio, ids] of Object.entries(PROMESAS_POR_SERVICIO)) {
        const fila = container.querySelector(`[data-ccr-servicio="${servicio}"]`)
        if (!fila) continue
        for (const id of ids)
          expect(fila.textContent).toContain(PROM.items.find((p) => p.id === id).title)
      }
    })
    const sin = FILAS.filter((f) => f.promesas.length === 0)
    expect(container.querySelectorAll('[data-ccr="sin-promesa"]')).toHaveLength(sin.length)
  })

  it('la línea no cruza un año sin dato: se corta, y la leyenda dice cuál falta', () => {
    const { container } = pinta()
    const figura = [...container.querySelectorAll('figure')].find((f) =>
      f.textContent.includes('Sin dato: 2020'),
    )
    expect(figura, 'ninguna figura dice que falta 2020').toBeTruthy()
    // 2019 queda solo: un tramo más en la línea y un punto por serie.
    expect(figura.querySelector('path.cp-traza').getAttribute('d').match(/M/g)).toHaveLength(2)
    expect(figura.querySelectorAll('circle')).toHaveLength(2)
    // La fila dice por qué parte de otro año, y sólo ella.
    expect(container.textContent.match(/Esta fila compara desde 2019/g)).toHaveLength(1)
    // Las infracciones sí tienen 2020, y su línea va entera.
    const crimen = [...container.querySelectorAll('figure')].find(
      (f) => /2019 = 100/.test(f.textContent) && !/Sin dato/.test(f.textContent),
    )
    expect(crimen.querySelector('path.cp-traza').getAttribute('d').match(/M/g)).toHaveLength(1)
  })

  it('la frase no-causal del resultado va en el cuerpo', () => {
    const { container } = pinta()
    // El bloque lleva UN resultado por tarjeta, el primero (la biblioteca tiene
    // dos; el de visitas vive en su ficha): se mide la frase de cada uno que lleva.
    const llevados = FILAS.filter((f) => f.resultado).map((f) => f.resultado.id)
    expect(llevados.length).toBeGreaterThan(0)
    for (const r of IND.resultados.items.filter((x) => llevados.includes(x.id)))
      expect(container.textContent).toContain(r.comoSeLee)
  })

  it('la nota del grupo dice lo que hay: su serie, sólo su último año, o ninguno', () => {
    const { container } = pinta()
    const casos = new Set()
    for (const f of FILAS.filter((x) => x.resultado?.nuestro)) {
      const fila = container.querySelector(`[data-ccr-servicio="${f.servicioId}"]`)
      const consigue = fila.querySelectorAll('.cp-ccr-columnas > section')[1]
      const nota = consigue.querySelector('[data-ccr="nota-grupo"]').textContent
      if (f.resultado.grupo) {
        casos.add('serie')
        expect(nota).toContain(`mismos ${f.resultado.nGrupo} municipios`)
        expect(consigue.textContent).toContain('Mediana de municipios parecidos')
        expect(nota).not.toContain('sólo tenemos el último año')
      } else if (f.resultado.nPares != null) {
        casos.add('ultimo')
        expect(nota).toContain('sólo tenemos el último año')
      } else {
        casos.add('ninguno')
        expect(nota).toContain('no se compara')
      }
    }
    // Mide algo: los datos publicados traen al menos un resultado con serie
    // del grupo y uno con sólo el último año. «Ninguno» era el agua hasta que
    // tuvo banda (scrape:agua-pares); ahora se prueba con una fila hecha a mano.
    expect(casos.has('serie')).toBe(true)
    expect(casos.has('ultimo')).toBe(true)
  })

  it('sin banda, la nota dice que no se compara (fila sin pares, hecha a mano)', () => {
    const agua = IND.resultados.items.find((r) => r.servicioRelacionado === 'a161-coste-unitario')
    const sinPares = {
      ...IND,
      resultados: {
        ...IND.resultados,
        items: IND.resultados.items.map((r) => (r === agua ? { ...r, pares: null } : r)),
      },
    }
    const { container } = pinta({ data: sinPares })
    const fila = container.querySelector('[data-ccr-servicio="a161-coste-unitario"]')
    const consigue = fila.querySelectorAll('.cp-ccr-columnas > section')[1]
    expect(consigue.querySelector('[data-ccr="nota-grupo"]').textContent).toContain('no se compara')
  })

  it('los servicios sin resultado van plegados, y cada uno dice que no lo tiene', () => {
    const { container } = pinta()
    const resto = container.querySelector('[data-ccr-resto]')
    const sin = FILAS.filter((f) => !f.resultado)
    expect(resto.querySelectorAll('[data-ccr-servicio]')).toHaveLength(sin.length)
    expect(resto.querySelector('summary').textContent).toContain(String(sin.length))
    for (const fila of resto.querySelectorAll('[data-ccr-servicio]'))
      expect(fila.textContent).toContain('El Ministerio no pide ningún resultado de este servicio')
  })
})

describe('el retrato en «Responde»', () => {
  const POLICIA = 'b132-130p-coste-unitario'
  const titular = COMP.asignaciones.find((a) => a.clave === POLICIA)
  const foto = OFICIALES.officials.find((o) => o.slug === titular.oficial)?.photoUrl

  it('mide algo: el titular de la policía tiene retrato en el padrón', () => {
    expect(foto).toMatch(/\.jpg$/)
  })

  it('pinta la foto del padrón, no las iniciales (pasaba conFoto sin foto)', async () => {
    const { container } = pinta()
    const fila = container.querySelector(`[data-ccr-servicio="${POLICIA}"]`)
    await waitFor(() => expect(fila.querySelector(`img[src="${foto}"]`)).not.toBeNull())
  })

  it('con la foto retirada no la pinta: se va la foto, se queda el nombre', async () => {
    const retirada = {
      ...COMP,
      asignaciones: COMP.asignaciones.map((a) =>
        a.oficial === titular.oficial ? { ...a, fotoRetirada: true } : a,
      ),
    }
    const { container } = pinta({ competencias: retirada })
    const fila = container.querySelector(`[data-ccr-servicio="${POLICIA}"]`)
    await waitFor(() => expect(fila.textContent).toContain(titular.nombre))
    expect(fila.querySelector('img')).toBeNull()
  })
})
