import { describe, it, expect } from 'vitest'
import {
  DESENLACES_COTEJO,
  cotejarLinea,
  palabrasCorrientes,
  type FuentesOficiales,
} from '../src/scraper/cotejo-oficial'
import type { Disputa, LineaDoble } from '../src/scraper/transcripcion-doble'

const cargos = [
  { slug: 'a', name: 'Rafael Folgado Navarro', party: 'Compromís' },
  { slug: 'b', name: 'Salvador Evaristo Ferrer Cortina', party: 'PP' },
  { slug: 'c', name: 'Pedro Tortajada Raga', party: 'PP' },
  { slug: 'd', name: 'Rafael Gómez Sánchez', party: 'PSOE' },
  { slug: 'e', name: 'José Manuel Gallardo Martínez', party: 'EU-Podem' },
]
// Trozos del acta de `1sk3q3c` (7-7-2025).
const acta = `El interesado valoró la indemnización en 46.702,62 euros. Procedimiento 338/2022.
Dar cuenta de las Resoluciones de la número 1851/2025 a la 2343/2025, de 2000 a 2025.
AlHaq, Asociación Addameer de Apoyo a Prisioneros, Al-Haq Europa.
8.- Moción 77/2025. Por todo esto, el Pleno, por 13 votos a favor (11 PSOE, 1 EUPV – Unides Podem per Riba-roja y 1 Compromís per Riba-roja: Acord per Guanyar), y 8 en contra (7 PP y 1 VOX), acordó: aprobar.`
const todo: FuentesOficiales = { cargos, acta }

const linea = (texto: string, ...disputas: Disputa[]): LineaDoble => ({
  inicio: 0,
  fin: 5,
  voz: 'SPEAKER_00',
  texto,
  disputas,
  horaEstimada: false,
})
const d = (tipo: Disputa['tipo'], palabras: string, tiempos: string): Disputa => ({
  tipo,
  palabras,
  tiempos,
})

describe('cotejarLinea · cifras contra el acta', () => {
  it('el acta da la razón al otro modelo aunque las palabras se emparejen torcidas', () => {
    const l = linea(
      'valora la indemnització en 46.000 46.712 euros.',
      d('cifra', '46.000', ''),
      d('cifra', '46.712', '47.000'),
      d('cifra', 'euros', '46.702'),
    )
    expect(cotejarLinea(l, todo)).toEqual([
      {
        tipo: 'cifra',
        palabras: '46.000 · 46.712',
        tiempos: '47.000 · 46.702',
        desenlace: 'tiempos',
        consta: [{ lado: 'tiempos', valor: '46702', fuente: 'acta', dato: '46.702,62' }],
      },
    ])
  })

  it('2343 consta; el «2000» del otro es un año y no cuenta', () => {
    const l = linea(
      'de la número 1851 a 2343.',
      d('cifra', '2343', '2000'),
      d('cifra', 'Eh', '343'),
    )
    expect(cotejarLinea(l, todo)[0].desenlace).toBe('palabras')
  })

  it('una cifra que no consta de ningún lado lo dice', () => {
    const l = linea('suman un total de 115 €', d('cifra', '', '1.115'), d('cifra', '115', 'euros'))
    expect(cotejarLinea(l, todo)).toMatchObject([
      { tipo: 'cifra', desenlace: 'ninguno', consta: [] },
    ])
  })

  it('un número pequeño está en cualquier acta: no se coteja', () => {
    expect(cotejarLinea(linea('eren 17 dies', d('cifra', '17', 'set')), todo)).toEqual([])
  })

  it('sin acta no se dice «ninguno»: no se ha comprobado', () => {
    const l = linea('en 46.712 euros', d('cifra', '46.712', '46.702'))
    expect(cotejarLinea(l, { cargos, acta: null })).toEqual([])
  })

  it('un importe con céntimos es el mismo que sin ellos', () => {
    const l = linea('són 46.702,62', d('cifra', '46.702,62', '46.712'))
    expect(cotejarLinea(l, todo)[0].desenlace).toBe('palabras')
  })
})

describe('cotejarLinea · votaciones', () => {
  it('un recuento que casa con una votación del acta queda respaldado', () => {
    const [c] = cotejarLinea(
      linea('Pues 13 a favor i 8 en contra.', d('cifra', '13', 'Vostè')),
      todo,
    )
    expect(c.tipo).toBe('votacion')
    expect(c.desenlace).toBe('palabras')
    expect(c.consta[0].dato).toContain('13 votos a favor')
  })
  it('uno que no casa con ninguna, no', () => {
    const [c] = cotejarLinea(
      linea('Pues 12 a favor i 9 en contra.', d('cifra', '12', 'Vostè')),
      todo,
    )
    expect(c).toMatchObject({ tipo: 'votacion', desenlace: 'ninguno', consta: [] })
  })
  it('un solo sentido no basta para reconocer una votación', () => {
    expect(cotejarLinea(linea('Són 13 a favor.', d('cifra', '13', 'Vostè')), todo)).toEqual([])
  })
})

describe('cotejarLinea · nombres', () => {
  it('con el grupo dicho en la línea sólo valen los cargos de ese grupo', () => {
    const [c] = cotejarLinea(linea('Compromís, Rafa.', d('nombre', 'Rafa', 'Salva')), todo)
    expect(c.desenlace).toBe('palabras')
    expect(c.consta).toEqual([
      { lado: 'palabras', valor: 'Rafa', fuente: 'cargos', dato: 'Rafael Folgado Navarro' },
    ])
  })
  it('un nombre que llevan dos cargos no desempata: queda sin comprobar', () => {
    const l = linea('Més paraules? Rafa.', d('nombre', 'Rafa', 'Salva'))
    expect(cotejarLinea(l, todo)).toEqual([])
  })
  it('una palabra corriente con mayúscula no prueba nada, conste o no', () => {
    // «Podem» es «podemos» y «Compromís», «compromiso»: vistas las dos en `1sk3q3c`.
    const corrientes = palabrasCorrientes(['sí que podem fer-ho', 'un compromís ferm, anem'])
    const f = { ...todo, corrientes }
    expect(cotejarLinea(linea('Canviem. Podem.', d('nombre', 'Podem', '')), f)).toEqual([])
    expect(cotejarLinea(linea('Tots.', d('nombre', 'Tots', 'Compromís')), f)).toEqual([
      { tipo: 'nombre', palabras: 'Tots', tiempos: 'Compromís', desenlace: 'ninguno', consta: [] },
    ])
    expect(cotejarLinea(linea('Bé, Anem.', d('nombre', 'Anem', '')), f)).toEqual([])
  })
  it('un título en mayúsculas del acta no es un nombre propio', () => {
    const f = { ...todo, acta: `${acta} SALVA DE APLAUSOS` }
    const [c] = cotejarLinea(linea('Compromís, Rafa.', d('nombre', 'Rafa', 'Salva')), f)
    expect(c.desenlace).toBe('palabras')
  })
  it('«Al-Haq» y «AlHaq» son el mismo nombre', () => {
    const f = { ...todo, acta: 'AlHaq, Asociación' }
    const [c] = cotejarLinea(linea('eh Al-Haq,', d('nombre', 'Al-Haq', 'ALAC')), f)
    expect(c.desenlace).toBe('palabras')
  })
  it('un apellido que nadie lleva no consta, y no se propone otro', () => {
    const [c] = cotejarLinea(
      linea('don Pedro Torremocha Dárraga', d('nombre', 'Torremocha', 'Torcal')),
      todo,
    )
    expect(c).toMatchObject({ tipo: 'nombre', desenlace: 'ninguno', consta: [] })
  })
  it('una entidad que nombra el acta', () => {
    const l = linea('Al-Haq, Asociación Addameer', d('nombre', 'Addameer', 'de'))
    const [c] = cotejarLinea(l, todo)
    expect([c.desenlace, c.consta[0].fuente]).toEqual(['palabras', 'acta'])
  })
  it('el mismo grupo escrito de dos modos vale por los dos lados', () => {
    const l = linea('Esquerra Unida-Podem.', d('nombre', 'Unida-Podem', 'Podemos'))
    expect(cotejarLinea(l, todo)[0].desenlace).toBe('los-dos')
  })
  it('un trozo suelto del nombre de un grupo no da la razón a nadie', () => {
    const f = { ...todo, acta: `${acta} Esquerra Unida` }
    const c = (p: string, t: string) => cotejarLinea(linea(`eh ${p}`, d('nombre', p, t)), f)
    expect(c('Izquierda', 'Esquerra')[0].desenlace).toBe('los-dos')
    expect(c('Unida', 'pero')).toEqual([])
  })
  it('sin acta, un nombre que no es de cargo queda sin comprobar', () => {
    const l = linea('està en Aldaia', d('nombre', 'Aldaia', 'fallida'))
    expect(cotejarLinea(l, { cargos, acta: null })).toEqual([])
    expect(cotejarLinea(l, todo)[0].desenlace).toBe('ninguno')
  })
})

it('ni toca la línea ni levanta la disputa', () => {
  const l = linea('Compromís, Rafa.', d('nombre', 'Rafa', 'Salva'))
  const antes = JSON.stringify(l)
  const out = cotejarLinea(l, todo)
  expect(JSON.stringify(l)).toBe(antes)
  expect(out.length).toBeGreaterThan(0)
  for (const c of out) expect(DESENLACES_COTEJO).toContain(c.desenlace)
})
