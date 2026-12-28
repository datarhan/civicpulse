import { describe, it, expect } from 'vitest'
import {
  lugaresDelMapa,
  sugerirNombres,
  type FuentesDeNombres,
} from '../src/scraper/sugerencia-nombre'
import type { Disputa, LineaDoble } from '../src/scraper/transcripcion-doble'

const cargos = [
  { slug: 'a', name: 'Pedro Tortajada Raga', party: 'PP' },
  { slug: 'b', name: 'José Manuel Gallardo Martínez', party: 'EU-Podem' },
  { slug: 'c', name: 'José Manuel Vila Oltra', party: 'PSOE' },
  { slug: 'd', name: 'José Luis Fernández Santamaría', party: 'VOX' },
  { slug: 'e', name: 'José Luis Ramos March', party: 'PSOE' },
  { slug: 'f', name: 'Salvador Evaristo Ferrer Cortina', party: 'PP' },
]
const barrios = [
  'Urbanització La Reva',
  'Polígon Industrial Poio de Reva',
  "Polígon Industrial L'Oliveral",
  'Santa Rosa',
  'Parque Monte Alcedo',
  'Urbanització El Terreno',
]
const fuentes: FuentesDeNombres = { cargos, lugares: lugaresDelMapa(barrios) }
const linea = (texto: string, ...disputas: Disputa[]): LineaDoble => ({
  inicio: 0,
  fin: 5,
  voz: 'SPEAKER_00',
  texto,
  disputas,
  horaEstimada: false,
})
const n = (palabras: string, tiempos: string): Disputa => ({ tipo: 'nombre', palabras, tiempos })
const propone = (l: LineaDoble, f = fuentes) => sugerirNombres(l, f).map((s) => s.propuesta)

describe('sugerirNombres · cargos', () => {
  const toma = linea(
    'concejal del Grupo Popu- eh Popular, don Pedro Torremocha Dárraga, el cual',
    n('Popu', ''),
    n('Torremocha', 'Torcal'),
    n('Dárraga', 'Garraga'),
  )
  it('nombre de pila común a los dos y apellidos que se parecen: propone el cargo, sin tocar la línea', () => {
    const antes = structuredClone(toma)
    expect(sugerirNombres(toma, fuentes)).toEqual([
      {
        palabras: 'Pedro Torremocha Dárraga',
        tiempos: 'Torcal Garraga',
        propuesta: 'Pedro Tortajada Raga',
        lista: 'cargos',
      },
    ])
    expect(toma).toEqual(antes)
  })

  it('el segundo apellido cuenta aunque sólo el primero esté en disputa (`1sk3q3c`, 9:55)', () => {
    const l = linea(
      'don Pedro Torremocha Dárraga, el cual ya ha suscrito',
      n('Torremocha', 'Torcal'),
    )
    expect(sugerirNombres(l, fuentes)).toEqual([
      {
        palabras: 'Pedro Torremocha Dárraga',
        tiempos: 'Torcal',
        propuesta: 'Pedro Tortajada Raga',
        lista: 'cargos',
      },
    ])
  })

  it('tras una coma ya no es su apellido', () => {
    expect(propone(linea('Pedro Torremocha, Dárraga', n('Torremocha', 'Torcal')))).toEqual([])
  })

  it('basta con que se parezca lo que oyó uno de los dos', () => {
    expect(
      propone(linea('don Pedro Tortosa Ragués', n('Tortosa', 'Torcal'), n('Ragués', 'Garraga'))),
    ).toEqual(['Pedro Tortajada Raga'])
  })

  it('un apellido que no se parece es otra persona', () => {
    expect(
      propone(linea('don Pedro Llopis Climent', n('Llopis', 'Lopis'), n('Climent', 'Clemente'))),
    ).toEqual([])
  })

  it('sin nombre de pila delante no propone, por mucho que se parezca', () => {
    expect(propone(linea('el señor Tortajado', n('Tortajado', 'Tortajedo')))).toEqual([])
  })

  it('el nombre de pila también en disputa no apoya nada', () => {
    expect(
      propone(linea('don Pedro Tortajado', n('Pedro', 'Pere'), n('Tortajado', 'Torcal'))),
    ).toEqual([])
  })

  it('nombre compuesto: elige por el apellido entre los que lo llevan', () => {
    expect(propone(linea('té la paraula José Manuel Gallarte', n('Gallarte', 'Gallart')))).toEqual([
      'José Manuel Gallardo Martínez',
    ])
  })

  it('el nombre de pila corto, incompleto o con tratamiento también vale', () => {
    const f = {
      ...fuentes,
      cargos: [...cargos, { slug: 'g', name: 'Rafael Folgado Navarro', party: 'Compromís' }],
    }
    expect(propone(linea('gràcies, Rafa Golgado.', n('Golgado', 'Folgat')), f)).toEqual([
      'Rafael Folgado Navarro',
    ])
    expect(propone(linea('Salvador Ferré', n('Ferré', 'Ferrés')), f)).toEqual([
      'Salvador Evaristo Ferrer Cortina',
    ])
    expect(propone(linea('Don Pedro Tortajado', n('Tortajado', 'Torcal')), f)).toEqual([
      'Pedro Tortajada Raga',
    ])
  })

  it('otro nombre de pila delante es otra persona', () => {
    expect(propone(linea('Juan Pedro Tortajado', n('Tortajado', 'Torcal')))).toEqual([])
  })

  it('si el apellido vale para dos cargos, calla', () => {
    const f = {
      ...fuentes,
      cargos: [
        { slug: 'x', name: 'Laura Fernández Boix', party: 'PP' },
        { slug: 'y', name: 'Laura Hernández Puig', party: 'PSOE' },
      ],
    }
    expect(propone(linea('Laura Ernández', n('Ernández', 'Ernánde')), f)).toEqual([])
  })

  it('si la línea nombra otro grupo, no es ese cargo', () => {
    expect(propone(linea('Per Vox, Pedro Tortajado', n('Tortajado', 'Torcal')))).toEqual([])
  })

  it('no propone lo que el texto ya dice', () => {
    expect(propone(linea('Pedro Tortajada', n('Tortajada', 'Torcal')))).toEqual([])
    expect(
      propone(linea('Pedro Tortajada Raga', n('Tortajada', 'Torcal'), n('Raga', 'Garraga'))),
    ).toEqual([])
  })

  it('sin lista de cargos de esa fecha no propone a nadie', () => {
    expect(propone(toma, { ...fuentes, cargos: [] })).toEqual([])
  })
})

const robert = { slug: 'r', name: 'Robert Raga Gadea', party: 'PSOE' }
const conMas = (...mas: typeof cargos) => ({ ...fuentes, cargos: [...cargos, ...mas] })

describe('sugerirNombres · cargos, casos hallados al revisar', () => {
  it.each([
    [
      'un grupo lejano no veta',
      'Como dijo Vox antes de cerrar aquel punto del orden del día, Pedro Tortajado',
      'Tortajado',
      'Torcal',
    ],
    ['«podem» es un verbo', 'no podem seguir, Pedro Tortajado', 'Tortajado', 'Torcal'],
    [
      'la palabra sale antes en la línea',
      'El señor Tortajado ha jurado. Don Pedro Tortajado es concejal',
      'Tortajado',
      'Torcal',
    ],
    [
      'una mayúscula de principio de frase',
      'Gracias Pedro Tortajado por venir',
      'Tortajado',
      'Torcal',
    ],
    ['entre comillas', 'dice «Pedro Tortajado» y', 'Tortajado', 'Torcal'],
    ['sólo el segundo apellido en disputa', 'la palabra Pedro Tortajada Rada', 'Rada', 'Braga'],
  ])('propone: %s', (_, texto, p, t) => {
    const f = { ...fuentes, corrientes: new Set(['gracias']) }
    expect(propone(linea(texto, n(p, t)), f)).toEqual(['Pedro Tortajada Raga'])
  })

  it('el grupo no deshace un empate entre dos cargos', () => {
    const f = conMas({ slug: 'h', name: 'José Ángel Hernández Carrizosa', party: 'PSOE' })
    const l = linea('Per Vox, José Hernándes', n('Hernándes', 'Ernándes'))
    expect(propone(l, f)).toEqual([])
  })

  it('las siglas del grupo delante no son un nombre de pila', () => {
    expect(propone(linea('Por el PP Pedro Tortajado', n('Tortajado', 'Torcal')))).toEqual([
      'Pedro Tortajada Raga',
    ])
  })

  it('un apellido suelto del otro modelo no vale por dos', () => {
    const l = linea('don Pedro Llopis Climent', n('Llopis', ''), n('Climent', 'Raja'))
    expect(propone(l)).toEqual([])
  })

  it('una coma separa el nombre de lo que sigue', () => {
    expect(propone(linea('Pedro, Tortajado', n('Tortajado', 'Torcal')))).toEqual([])
  })

  it('con menos de cuatro letras el nombre de pila vale sólo entero', () => {
    expect(propone(linea('Ped Tortajado', n('Tortajado', 'Torcal')))).toEqual([])
  })

  it('un nombre de pila en otra clase de disputa tampoco apoya', () => {
    const l = linea('va Pedro Tortajado', n('Tortajado', 'Torcal'), {
      tipo: 'texto',
      palabras: 'Pedro',
      tiempos: 'Pere',
    })
    expect(propone(l)).toEqual([])
  })

  it('sólo a medias parecido no basta, ni con uno ni con dos apellidos', () => {
    // 0,56 con «Tortajada» y 0,46 con «Tortajada Raga».
    expect(propone(linea('Pedro Tortella', n('Tortella', '')))).toEqual([])
    expect(propone(linea('Pedro Tortosa Ragués', n('Tortosa', ''), n('Ragués', '')))).toEqual([])
  })

  it('un nombre que nadie disputa, o en otra clase de disputa, no trae propuesta', () => {
    expect(propone(linea('don Pedro Tortajado dice', n('dice', 'Dice')))).toEqual([])
    const l = linea('don Pedro Tortajado', {
      tipo: 'texto',
      palabras: 'Tortajado',
      tiempos: 'Torcal',
    })
    expect(propone(l)).toEqual([])
  })

  it('una coma dentro del nombre compuesto lo corta', () => {
    expect(propone(linea('José, Manuel Gallarte', n('Gallarte', 'Gallart')))).toEqual([])
  })

  it('el parecido se mide sobre la palabra más larga', () => {
    expect(propone(linea('Pedro Tortajadarenas', n('Tortajadarenas', '')))).toEqual([
      'Pedro Tortajada Raga',
    ])
  })

  it('una minúscula tras el apellido no es el segundo', () => {
    expect(propone(linea('Pedro Tortajado dice', n('Tortajado', 'Torcal')))).toEqual([
      'Pedro Tortajada Raga',
    ])
  })

  it('un grupo a pocas palabras del nombre sí veta', () => {
    const l = linea('Per Vox té ara la paraula Pedro Tortajado', n('Tortajado', 'Torcal'))
    expect(propone(l)).toEqual([])
  })

  it('la misma palabra en disputa dos veces no presta a una lo que se oyó en la otra', () => {
    const l = linea(
      'Pedro Torremocha y Robert Torremocha',
      n('Torremocha', 'Torcal'),
      n('Torremocha', 'Raga'),
    )
    expect(propone(l, conMas(robert))).toEqual([])
  })

  it('primer apellido bien y segundo mal también se propone', () => {
    const l = linea('Pedro Tortajada Rada', n('Tortajada', 'Torcal'), n('Rada', 'Garraga'))
    expect(propone(l)).toEqual(['Pedro Tortajada Raga'])
  })
})

describe('sugerirNombres · un lugar no se propone encima de otro nombre bien escrito', () => {
  it.each([
    ['el apellido de un cargo', 'el alcalde Robert Raga dijo', 'Raga'],
    ['el nombre de pila de un cargo', 'gràcies Eva, ara', 'Eva'],
    ['otro lugar del mapa', 'en Santa Rosa hay', 'Rosa'],
    ['un apellido tras el nombre de pila', 'Robert Reba diu', 'Reba'],
    ['el apellido de quien no es cargo', 'diu Paco Reba que', 'Reba'],
    ['un tratamiento abreviado', 'la sra. Reba diu', 'Reba'],
    ['un apellido tras el tratamiento', 'el senyor Reba diu', 'Reba'],
  ])('%s', (_, texto, p) => {
    const f = conMas(robert, { slug: 'v', name: 'Eva Lara Catalá', party: 'PSOE' })
    expect(sugerirNombres(linea(texto, n(p, 'Reva')), f).filter((s) => s.lista === 'mapa')).toEqual(
      [],
    )
  })

  it('una palabra que ya es de otro lugar del mapa', () => {
    const lugares = lugaresDelMapa(['Urbanització Els Pous', "el Pou d'Escoto"])
    expect(propone(linea('al Pou hi ha', n('Pou', 'Pous')), { cargos, lugares })).toEqual([])
    expect(propone(linea('al Pos hi ha', n('Pos', 'Pous')), { cargos, lugares })).toEqual([
      'Els Pous',
    ])
  })

  it('con artículo pegado también es ese lugar', () => {
    expect(propone(linea("a l'Oliverar", n("l'Oliverar", "l'Oliveral")))).toEqual(["L'Oliveral"])
  })
})

describe('sugerirNombres · lugares', () => {
  it('un modelo escribe un lugar del mapa y el otro algo parecido', () => {
    expect(sugerirNombres(linea('Des de Riba i des de', n('Riba', 'Reva')), fuentes)).toEqual([
      { palabras: 'Riba', tiempos: 'Reva', propuesta: 'La Reva · Poio de Reva', lista: 'mapa' },
    ])
  })

  it('calla si el texto ya lo escribe, si no se parecen o si el otro no oyó nada', () => {
    expect(propone(linea('Des de Reva', n('Reva', 'Riba')))).toEqual([])
    expect(propone(linea('a Regis', n('Regis', 'Reva')))).toEqual([]) // 0,4
    expect(propone(linea('hola', n('', 'Reva')))).toEqual([])
  })

  it('sólo cuentan los lugares de una palabra: «Rosa» o «Monte» sueltas no señalan ninguno', () => {
    expect([...lugaresDelMapa(barrios).sueltos.values()]).toEqual([
      'La Reva · Poio de Reva',
      "L'Oliveral",
      'El Terreno',
    ])
  })

  it('una palabra que la sesión escribe en minúscula no es un lugar', () => {
    const l = linea('el Terrenys', n('Terrenys', 'Terreno'))
    expect(propone(l)).toEqual(['El Terreno'])
    expect(propone(l, { ...fuentes, corrientes: new Set(['terreno']) })).toEqual([])
  })
})

it('sólo mira las disputas de nombre', () => {
  expect(
    propone(linea('Des de Riba', { tipo: 'texto', palabras: 'Riba', tiempos: 'Reva' })),
  ).toEqual([])
})
