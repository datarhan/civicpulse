import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { cleanup, render, waitFor } from '@testing-library/react'

import { LocaleProvider } from '../src/i18n'
import { invalidateSnapshots } from '../src/lib/snapshot-store'
import {
  ANIO_BASE_MINIMO,
  ANIO_BASE_POR_SERVICIO,
  PROMESAS_POR_SERVICIO,
  cuestaConsigue,
  direccion,
  filasCuestaConsigue,
  impreso,
  indexar,
  ultimoCambioImpreso,
} from '../src/scraper/cuesta-consigue'
import { indexarCompetencias } from '../src/hooks/useCompetencias'
import { CuestaConsigueResponde } from '../src/components/eficiencia/CuestaConsigueResponde'
import { Resultado } from '../src/components/eficiencia/Resultado'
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

describe('un resultado que es un porcentaje se dice en puntos', () => {
  const SERVICIO = IND.indicadores[0]
  const RES = {
    id: 'porcentaje-de-prueba',
    servicioRelacionado: SERVICIO.id,
    etiqueta: 'superficie declarada en mal estado',
    unidad: '%',
    periodo: '2025',
    comoSeLee: 'No mide el servicio: es lo que declara la encuesta.',
  }
  const serie = (...pares) => pares.map(([anio, valor]) => ({ anio, valor }))
  const porcentaje = (...pares) => ({ ...RES, escala: 'porcentaje', serie: serie(...pares) })
  /** La columna «Consigue» de la fila, con `r` como único resultado del panel. */
  const consigue = (r) => {
    const { container } = pinta({
      data: { ...IND, resultados: { ...IND.resultados, items: [r] } },
    })
    const fila = container.querySelector(`[data-ccr-servicio="${SERVICIO.id}"]`)
    return fila.querySelectorAll('.cp-ccr-columnas > section')[1]
  }
  const frase = (seccion) => seccion.querySelector('[data-ccr="resultado"]').textContent.trim()

  it('un porcentaje se mueve en puntos, y la base puede ser cero', () => {
    const f = cuestaConsigue(SERVICIO, porcentaje([2021, 0], [2024, 0], [2025, 22]))
    expect(f.resultado.nuestro).toBeNull()
    expect(f.resultado.puntos).toEqual({
      base: 2021,
      ultimo: 2025,
      cambio: 22,
      lectura: 'sube',
    })
  })

  it('la base es la del índice (nunca antes de 2021), y el grupo tampoco se indexa', () => {
    const f = cuestaConsigue(SERVICIO, {
      ...porcentaje([2025, 30], [2019, 5], [2022, 10]),
      paresSerie: [
        { anio: 2022, mediana: 4, n: 9 },
        { anio: 2025, mediana: 8, n: 9 },
      ],
    })
    expect(f.resultado.puntos).toEqual({
      base: 2022,
      ultimo: 2025,
      cambio: 20,
      lectura: 'sube',
    })
    expect(f.resultado.grupo).toBeNull()
  })

  it('de cero a cero se mantiene; nunca «sólo hay un año»', () => {
    const s = consigue(porcentaje([2021, 0], [2025, 0]))
    expect(frase(s)).toBe('De la fase 2021 a la fase 2025, la cifra se mantiene.')
    expect(s.textContent).not.toContain('Sólo hay un año')
  })

  it('vuelve a cero: «baja 12,0 puntos porcentuales»', () => {
    const s = consigue(porcentaje([2021, 12], [2025, 0]))
    expect(frase(s)).toBe('De la fase 2021 a la fase 2025, la cifra baja 12,0 puntos porcentuales.')
  })

  it('nunca un porcentaje de un porcentaje: 0,33 → 2,67, con dos decimales, «sube 2,34 puntos»', () => {
    const s = consigue({ ...porcentaje([2021, 0.33], [2025, 2.67]), decimales: 2 })
    expect(frase(s)).toBe('De la fase 2021 a la fase 2025, la cifra sube 2,34 puntos porcentuales.')
  })

  it('los puntos son la resta de las dos cifras impresas', () => {
    // 0,33 → 2,67 se imprime 0,3 → 2,7; 4,752 → 4,917, 4,8 → 4,9.
    expect(frase(consigue(porcentaje([2021, 0.33], [2025, 2.67])))).toContain('sube 2,4 puntos')
    expect(frase(consigue(porcentaje([2021, 4.752], [2025, 4.917])))).toContain('sube 0,1 puntos')
    // Lo que no llega a imprimirse no se mueve: nunca «sube 0,0 puntos».
    expect(frase(consigue(porcentaje([2021, 4.86], [2025, 4.94])))).toBe(
      'De la fase 2021 a la fase 2025, la cifra se mantiene.',
    )
  })

  it('vuelve a la cifra de la base: ni «se mantiene» ni una dirección', () => {
    const r = porcentaje([2021, 5], [2024, 10], [2025, 5])
    expect(cuestaConsigue(SERVICIO, r).resultado.puntos.lectura).toBe('vuelve')
    expect(frase(consigue(r))).toBe(
      'La fase 2025 da la misma cifra que la fase 2021, con otras cifras entre medias.',
    )
  })

  it('una sola fase con la cifra: se dice que no hay otra', () => {
    const r = porcentaje([2025, 22])
    expect(cuestaConsigue(SERVICIO, r).resultado.puntos).toBeNull()
    expect(frase(consigue(r))).toBe(
      'La cifra es de la fase 2025: no hay otra con la que compararla.',
    )
  })

  it('una sola desde la base, con otra anterior: no se niega la anterior y se dice la ventana', () => {
    const r = porcentaje([2019, 5], [2025, 22])
    expect(cuestaConsigue(SERVICIO, r).resultado.puntos).toBeNull()
    expect(frase(consigue(r))).toBe(
      `La cifra es de la fase 2025; esta fila sólo compara fases desde ${ANIO_BASE_MINIMO}.`,
    )
  })

  it('ninguna desde la base y varias antes: la misma frase, con la última fase', () => {
    const r = porcentaje([2018, 5], [2019, 9])
    expect(cuestaConsigue(SERVICIO, r).resultado.puntos).toBeNull()
    expect(frase(consigue(r))).toBe(
      `La cifra es de la fase 2019; esta fila sólo compara fases desde ${ANIO_BASE_MINIMO}.`,
    )
  })

  it('en valenciano, la vuelta y la fase única', () => {
    localStorage.setItem('cp:lang', 'ca')
    expect(frase(consigue(porcentaje([2021, 5], [2024, 10], [2025, 5])))).toBe(
      'La fase 2025 dona la mateixa xifra que la fase 2021, amb altres xifres entremig.',
    )
    expect(frase(consigue(porcentaje([2025, 22])))).toBe(
      "La xifra és de la fase 2025: no n'hi ha cap altra amb què comparar-la.",
    )
    expect(frase(consigue(porcentaje([2019, 5], [2025, 22])))).toBe(
      `La xifra és de la fase 2025; esta fila només compara fases des de ${ANIO_BASE_MINIMO}.`,
    )
  })

  it('en valenciano, sin banda: «Esta xifra»', () => {
    localStorage.setItem('cp:lang', 'ca')
    const s = consigue({ ...porcentaje([2021, 5], [2025, 22]), pares: null })
    expect(s.querySelector('[data-ccr="nota-grupo"]').textContent).toBe(
      'Esta xifra no es compara amb altres municipis.',
    )
  })

  it('la cuenta y el contexto se pintan en la fila; la cifra, con sus decimales («22,0 %»)', () => {
    const s = consigue({
      ...porcentaje([2021, 0], [2025, 22]),
      absoluto: '16 de 129 zonas verdes',
      contexto: 'El cambio aparece en la fase 2025.',
    })
    expect(s.querySelector('.cp-ccr-cifra').textContent).toBe('22,0 %')
    expect(s.querySelector('[data-ccr="absoluto"]').textContent).toBe('16 de 129 zonas verdes')
    const contexto = s.querySelector('[data-ccr="contexto"]')
    expect(contexto.textContent).toBe('El cambio aparece en la fase 2025.')
    const direccionP = s.querySelector('[data-ccr="resultado"]')
    expect(
      direccionP.compareDocumentPosition(contexto) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('la ficha pinta lo mismo: cifra, cuenta y contexto tras la frase no-causal', () => {
    const r = {
      ...porcentaje([2021, 0], [2025, 22]),
      valor: 22,
      absoluto: '16 de 129 zonas verdes',
      contexto: 'El cambio aparece en la fase 2025.',
      fuente: { atribucion: 'Fuente', nombre: 'fuente', url: 'https://example.org' },
    }
    installFetchMock({})
    const texto = render(<Resultado resultado={r} />).container.textContent
    expect(texto).toContain('22,0 %')
    expect(texto).toContain('16 de 129 zonas verdes')
    expect(texto).toContain(`${r.comoSeLee}${r.contexto}`)
  })

  it('sin figura de índice, y la nota dice que no se compara', () => {
    const s = consigue(porcentaje([2021, 10], [2025, 22]))
    expect(s.querySelector('svg')).toBeNull()
    expect(s.querySelector('[data-ccr="nota-grupo"]').textContent).toBe(
      'Esta cifra no se compara con otros municipios.',
    )
  })

  describe('la nota de «Responde» dice de qué no es nadie', () => {
    const asignada = COMP.asignaciones.find((x) => IND.indicadores.some((i) => i.id === x.clave))
    const HOY = {
      literal:
        'El cargo nombra este servicio con las palabras del propio ayuntamiento, así que la línea va tal cual. Sirve para saber a quién preguntar: no dice que la cifra sea de nadie.',
      editorial:
        'El salto del área al servicio lo damos nosotros, no el ayuntamiento con sus palabras. Sirve para saber a quién preguntar: no dice que la cifra sea de nadie.',
    }
    const CON_ESTADO = {
      es: {
        literal: HOY.literal.replace(
          'la cifra sea de nadie',
          'el coste ni el estado declarado sean de nadie',
        ),
        editorial: HOY.editorial.replace(
          'la cifra sea de nadie',
          'el coste ni el estado declarado sean de nadie',
        ),
      },
      ca: {
        literal:
          "El càrrec esmenta este servei amb les paraules del mateix ajuntament, així que la línia va tal qual. Servix per a saber a qui preguntar: no diu que el cost ni l'estat declarat siguen de ningú.",
        editorial:
          "El salt de l'àrea al servei el fem nosaltres, no l'ajuntament amb les seues paraules. Servix per a saber a qui preguntar: no diu que el cost ni l'estat declarat siguen de ningú.",
      },
    }
    const HOY_CA = Object.fromEntries(
      Object.entries(CON_ESTADO.ca).map(([confianza, frase]) => [
        confianza,
        frase.replace("el cost ni l'estat declarat siguen de ningú", 'la xifra siga de ningú'),
      ]),
    )
    /** Con su marca: `a quién preguntar` va en negrita en todas. */
    const conNegrita = (frase) => frase.replace(/a (quién|qui) preguntar/, '<strong>$&</strong>')
    /** La nota de la fila de `servicioId`, con la confianza y los resultados que se den. */
    const nota = (servicioId, confianza, items) => {
      const { container } = pinta({
        data: items ? { ...IND, resultados: { ...IND.resultados, items } } : IND,
        competencias: confianza
          ? {
              ...COMP,
              asignaciones: COMP.asignaciones.map((x) =>
                x.clave === servicioId ? { ...x, confianza, razon: 'razón de prueba' } : x,
              ),
            }
          : COMP,
      })
      const fila = container.querySelector(`[data-ccr-servicio="${servicioId}"]`)
      const notas = [...fila.querySelectorAll('p')].filter((p) =>
        /a (quién|qui) preguntar/.test(p.textContent),
      )
      expect(notas).toHaveLength(1)
      return notas[0].innerHTML
    }

    it.each([
      ['es', 'el coste ni la calidad declarada del servicio sean de nadie'],
      ['ca', 'el cost ni la qualitat declarada del servei siguen de ningú'],
    ])('con una calidad declarada al lado, no la llama estado: %s', (lang, fin) => {
      localStorage.setItem('cp:lang', lang)
      const r = {
        ...porcentaje([2021, 0], [2025, 22]),
        declara: 'calidad',
        servicioRelacionado: asignada.clave,
      }
      const dicha = nota(asignada.clave, 'literal', [r])
      expect(dicha.endsWith(`${fin}.`)).toBe(true)
      expect(dicha).not.toMatch(/estado declarado|estat declarat/)
    })

    it('un porcentaje que no declara nada no es un estado declarado: sólo la cifra', () => {
      const r = { ...porcentaje([2021, 0], [2025, 22]), servicioRelacionado: asignada.clave }
      expect(nota(asignada.clave, 'literal', [r])).toBe(conNegrita(HOY.literal))
    })

    it.each([
      ['es', 'literal'],
      ['es', 'editorial'],
      ['ca', 'literal'],
      ['ca', 'editorial'],
    ])('con un estado declarado al lado, cubre el coste y el estado: %s, %s', (lang, confianza) => {
      localStorage.setItem('cp:lang', lang)
      const r = {
        ...porcentaje([2021, 0], [2025, 22]),
        declara: 'estado',
        servicioRelacionado: asignada.clave,
      }
      expect(nota(asignada.clave, confianza, [r])).toBe(conNegrita(CON_ESTADO[lang][confianza]))
    })

    it.each([
      ['es', HOY],
      ['ca', HOY_CA],
    ])('sin estado declarado, sólo la cifra: %s', (lang, frases) => {
      localStorage.setItem('cp:lang', lang)
      const sinEscala = FILAS.filter((f) => f.resultado && !f.resultado.escala)
      let medidas = 0
      for (const { servicioId } of sinEscala) {
        const a = COMP.asignaciones.find((x) => x.clave === servicioId)
        if (!a) continue
        expect(nota(servicioId, null, null)).toBe(conNegrita(frases[a.confianza]))
        medidas++
        cleanup()
      }
      // Las dos clases de atribución, no sólo la que hoy tengan las filas con resultado.
      for (const confianza of ['literal', 'editorial']) {
        expect(nota(asignada.clave, confianza, [])).toBe(conNegrita(frases[confianza]))
        cleanup()
      }
      // El agua y las bibliotecas traen resultado, y ninguno es un porcentaje declarado.
      expect(medidas).toBeGreaterThan(1)
    })
  })

  it('impreso y ultimoCambioImpreso', () => {
    expect(impreso(22, 1)).toBe('22,0')
    expect(impreso(0.334, 2)).toBe('0,33')
    expect(ultimoCambioImpreso(serie([2025, 5], [2021, 1], [2024, 5]), 1)).toBe(2024)
    expect(ultimoCambioImpreso(serie([2019, 1], [2021, 5], [2025, 5]), 1)).toBeNull()
    expect(ultimoCambioImpreso([], 1)).toBeNull()
  })

  it('los resultados de hoy no cambian', () => {
    const sinEscala = IND.resultados.items.filter((r) => !r.escala)
    expect(sinEscala.length).toBeGreaterThan(0)
    let conIndice = 0
    for (const r of sinEscala) {
      const { resultado } = cuestaConsigue(SERVICIO, r)
      expect(resultado.puntos, r.id).toBeNull()
      expect(resultado.escala, r.id).toBeNull()
      const anios = r.serie.map((p) => p.anio).filter((a) => a >= ANIO_BASE_MINIMO)
      expect(resultado.nuestro, r.id).toEqual(indexar(r.serie, Math.min(...anios)))
      if (resultado.nuestro) conIndice++
    }
    expect(conIndice).toBeGreaterThan(0)

    const { container } = pinta()
    const filas = FILAS.filter((f) => f.resultado && !f.resultado.escala)
    expect(filas.length).toBeGreaterThan(0)
    for (const { servicioId, resultado: r } of filas) {
      const fila = container.querySelector(`[data-ccr-servicio="${servicioId}"]`)
      const s = fila.querySelectorAll('.cp-ccr-columnas > section')[1]
      const cifra = r.valor.toLocaleString('es-ES', { maximumFractionDigits: r.decimales })
      expect(s.querySelector('.cp-ccr-cifra').textContent).toBe(`${cifra} ${r.unidad}`)
      expect(s.textContent).not.toContain('puntos porcentuales')
      expect(!!s.querySelector('svg'), r.id).toBe(!!r.nuestro)
    }
  })
})
