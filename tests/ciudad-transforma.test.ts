import { describe, expect, it } from 'vitest'
import {
  type ElementoOsm,
  type Punto,
  aUtm30,
  callesDeOsm,
  edificiosLimpios,
  inundacionDeGml,
  leeEdificios,
  leePartes,
  simplifica,
  sueloDeOsm,
} from '../scripts/lib/ciudad/transforma'
import { CLASES_CALLE, CLASES_SUELO, ORIGEN, codifica } from '../src/ciudad/formato'

// GML sintético con la forma del fichero ATOM del Catastro. Ninguna referencia existe.
const ref = (n: number) => `9999${n}00ZZ99ZZ`
const lista = (p: Punto[]) =>
  [...p, p[0]].map(([x, y]) => `${x + ORIGEN.x} ${y + ORIGEN.y}`).join(' ')
const edificio = (n: number, inicio: string | null, uso: string | null) => `
  <gml:featureMember><bu-ext2d:Building gml:id="ES.SDGC.BU.${ref(n)}">
    <bu-core2d:dateOfConstruction>${inicio ? `<bu-core2d:beginning>${inicio}-01-01T00:00:00</bu-core2d:beginning><bu-core2d:end>${inicio}-01-01T00:00:00</bu-core2d:end>` : ''}</bu-core2d:dateOfConstruction>
    <base:localId>${ref(n)}</base:localId>
    ${uso ? `<bu-ext2d:currentUse>${uso}</bu-ext2d:currentUse>` : '<bu-ext2d:currentUse xsi:nil="true"></bu-ext2d:currentUse>'}
  </bu-ext2d:Building></gml:featureMember>`
const parte = (n: number, k: number, plantas: number, p: Punto[]) => `
  <gml:featureMember><bu-ext2d:BuildingPart gml:id="ES.SDGC.BU.${ref(n)}_part${k}">
    <base:localId>${ref(n)}_part${k}</base:localId>
    <gml:posList srsDimension="2" count="${p.length + 1}"> ${lista(p)}</gml:posList>
    <bu-ext2d:numberOfFloorsAboveGround>${plantas}</bu-ext2d:numberOfFloorsAboveGround>
  </bu-ext2d:BuildingPart></gml:featureMember>`
const caja = (x: number, y: number, a: number, b: number): Punto[] => [
  [x, y],
  [x + a, y],
  [x + a, y + b],
  [x, y + b],
]
const EDIFICIOS = `<gml:FeatureCollection>${edificio(1, '1850', '1_residential')}${edificio(2, '2019', '3_industrial')}${edificio(3, null, null)}</gml:FeatureCollection>`
const PARTES = `<gml:FeatureCollection>${[
  parte(1, 1, 2, caja(0, 0, 10, 8)),
  parte(1, 2, 2, caja(10, 0, 10, 8)),
  parte(1, 3, 1, caja(20, 0, 3, 3)),
  parte(2, 1, 1, caja(100, 0, 40, 30)),
  parte(2, 2, 0, caja(140, 0, 40, 30)),
  parte(3, 1, 1, caja(0, 100, 12, 9)),
].join('')}</gml:FeatureCollection>`
const limpios = () => edificiosLimpios(leeEdificios(EDIFICIOS), leePartes(PARTES))

describe('proyección', () => {
  // Lo que imprime `gdaltransform -s_srs EPSG:4326 -t_srs EPSG:25830`.
  it.each([
    [39.5469545, -0.5666236, [709090.48637, 4380303.55249]],
    [39.465, -0.614, [705260.29836, 4371097.57464]],
    [39.565, -0.518, [713213.72242, 4382420.82409]],
  ] as const)('%f, %f', (lat, lon, [x, y]) => {
    const [a, b] = aUtm30(lat, lon)
    expect(Math.hypot(a - x, b - y)).toBeLessThan(0.05)
  })
})

describe('edificios', () => {
  it('junta las partes de la misma altura y cuenta lo que descarta', () => {
    const { edificios, descartadas } = limpios()
    const uno = edificios.filter((e) => e.uso === 'residencial')
    expect(uno).toHaveLength(1)
    expect(uno[0].plantas).toBe(2)
    expect(uno[0].contorno).toHaveLength(8)
    expect(descartadas).toEqual({ pequenas: 1, sinPlantas: 1 })
    expect(edificios).toHaveLength(3)
  })

  it('fecha cada edificio, y dice cuál no tiene año', () => {
    const por = Object.fromEntries(limpios().edificios.map((e) => [String(e.uso), e]))
    expect(por.residencial).toMatchObject({ aparece: 2014, sinAnio: false })
    expect(por.industrial).toMatchObject({ aparece: 2019, sinAnio: false })
    expect(por.null).toMatchObject({ aparece: 2014, sinAnio: true, uso: null })
  })

  it('un uso que no conoce para', () => {
    const raro = leeEdificios(EDIFICIOS.replace('3_industrial', '9_otro'))
    expect(() => edificiosLimpios(raro, leePartes(PARTES))).toThrow(/9_otro/)
  })

  it('un registro que no se entiende para', () => {
    expect(() => leePartes(PARTES.replace('<gml:posList', '<gml:otra'))).toThrow(/6/)
  })

  it('no sale ninguna referencia catastral', () => {
    const { edificios } = limpios()
    const bytes = Buffer.from(codifica('edificios', edificios)).toString('latin1')
    for (const n of [1, 2, 3]) {
      expect(JSON.stringify(edificios)).not.toContain(ref(n))
      expect(bytes).not.toContain(ref(n))
    }
  })
})

/** Un punto OSM a tantos metros del origen. Basta la aproximación: se compara consigo mismo. */
const nodo = (x: number, y: number) => ({
  lat: 39.5130955 + y / 111030,
  lon: -0.5630555 + x / 86020,
})
const via = (id: number, tags: Record<string, string>, p: Punto[]): ElementoOsm => ({
  type: 'way',
  id,
  tags,
  geometry: p.map(([x, y]) => nodo(x, y)),
})

describe('calles', () => {
  it('simplificar no borra un cruce a mitad de la calle', () => {
    const calles = callesDeOsm([
      via(1, { highway: 'residential' }, [
        [0, 0],
        [50, 0],
        [100, 0],
      ]),
      via(2, { highway: 'residential' }, [
        [50, 0],
        [50, 80],
      ]),
    ])
    const cruces = calles.flatMap((c) =>
      c.cruces.map((k) => `${c.contorno[k * 2]},${c.contorno[k * 2 + 1]}`),
    )
    expect(cruces).toHaveLength(2)
    expect(new Set(cruces).size).toBe(1)
    // El vértice de en medio de una recta sin cruce sí se va.
    expect(
      callesDeOsm([
        via(1, { highway: 'residential' }, [
          [0, 0],
          [50, 0],
          [100, 0],
        ]),
      ])[0].contorno,
    ).toHaveLength(4)
  })

  it('corta en el borde la que se sale', () => {
    const [c] = callesDeOsm([
      via(1, { highway: 'primary' }, [
        [4900, 0],
        [9000, 0],
      ]),
    ])
    expect(c.contorno).toHaveLength(4)
    expect(c.contorno[2]).toBeGreaterThan(4950)
    expect(c.contorno[2]).toBeLessThanOrEqual(5000)
  })

  it('la privada se dibuja como camino, y el túnel del metro no se dibuja', () => {
    const p: Punto[] = [
      [0, 0],
      [50, 0],
    ]
    const calles = callesDeOsm([
      via(1, { highway: 'residential', access: 'private' }, p),
      via(2, { railway: 'subway', tunnel: 'yes' }, p),
    ])
    expect(calles.map((c) => c.clase)).toEqual([CLASES_CALLE.camino])
  })

  it('una clase que no conoce para', () => {
    expect(() =>
      callesDeOsm([
        via(1, { highway: 'raceway' }, [
          [0, 0],
          [5, 5],
        ]),
      ]),
    ).toThrow(/raceway/)
  })
})

describe('suelo', () => {
  it('corta en el borde y separa el jardín del parque y el cauce seco del agua', () => {
    const p = [...caja(4900, 0, 400, 100), [4900, 0] as Punto]
    const areas = sueloDeOsm([
      via(1, { leisure: 'garden' }, p),
      via(2, { leisure: 'park' }, p),
      via(3, { natural: 'water', intermittent: 'yes' }, p),
    ])
    expect(areas.map((a) => a.clase).sort((a, b) => a - b)).toEqual([
      CLASES_SUELO.parque,
      CLASES_SUELO.cauceSeco,
      CLASES_SUELO.jardin,
    ])
    for (const a of areas) expect(Math.max(...a.contorno)).toBeLessThanOrEqual(5000)
  })

  it('cose el contorno de una relación partido en dos vías', () => {
    const g = (p: Punto[]) => p.map(([x, y]) => nodo(x, y))
    const areas = sueloDeOsm([
      {
        type: 'relation',
        id: 9,
        tags: { landuse: 'forest' },
        members: [
          {
            role: 'outer',
            geometry: g([
              [0, 0],
              [100, 0],
              [100, 100],
            ]),
          },
          {
            role: 'outer',
            geometry: g([
              [0, 0],
              [0, 100],
              [100, 100],
            ]),
          },
        ],
      },
    ])
    expect(areas).toHaveLength(1)
    expect(areas[0].contorno).toHaveLength(8)
  })
})

it('la inundación se recorta al terreno y deja fuera los charcos', () => {
  const anillo = (p: Punto[]) =>
    `<gml:LinearRing><gml:posList srsDimension="2">${lista(p)}</gml:posList></gml:LinearRing>`
  const gml = `<wfs:FeatureCollection><gml:Polygon><gml:exterior>${anillo(caja(4000, 0, 9000, 500))}</gml:exterior><gml:interior>${anillo(caja(4200, 100, 100, 100))}</gml:interior></gml:Polygon><gml:Polygon><gml:exterior>${anillo(caja(0, 0, 10, 10))}</gml:exterior></gml:Polygon></wfs:FeatureCollection>`
  const areas = inundacionDeGml(gml)
  expect(areas.map((a) => a.clase)).toEqual([0, 1])
  expect(Math.max(...areas[0].contorno)).toBe(5000)
})

it('simplifica guarda los extremos y la esquina', () => {
  const l: Punto[] = [
    [0, 0],
    [5, 0.1],
    [10, 0],
    [10, 10],
  ]
  expect(simplifica(l, 1)).toEqual([l[0], l[2], l[3]])
})
