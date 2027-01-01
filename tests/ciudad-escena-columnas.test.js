import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { BLOQUE, pares } from '../src/ciudad/diferencia'
import { DONDE } from '../src/ciudad/donde'
import { ALTO, AYTO, CAPACIDAD, creaColumnas, IA, SITIOS } from '../src/ciudad/escena/columnas'
import { JUNTAR, REPARTIR } from '../src/ciudad/escena/cintas'
import { coloca, colocaConLista, losQueSeNombran } from '../src/ciudad/escena/rotulos-par'
import { SERVICIOS } from '../src/scraper/servicios-municipales'

const lee = (f) => JSON.parse(readFileSync(f, 'utf8'))
const ia = lee('public/data/ciudad-ia.json')
const m = ia.modelos[0]
const ALCANCES = [...m.ejercicios.map((e) => ({ anio: e.anio })), 'todos']
const filas = (alcance) => pares(ia, m, alcance)
const bloqueDe = (alcance) => (alcance === 'todos' ? BLOQUE.todos : BLOQUE.anio)

/** Las torres de verdad, sin gráfica: las matrices se escriben igual. */
function monta(quieto = true) {
  const cam = new THREE.PerspectiveCamera(30, 1.5, 10, 30000)
  cam.position.set(-3000, 2000, -2000)
  cam.lookAt(-960, 0, -3480)
  cam.updateMatrixWorld()
  const mundo = {
    esc: new THREE.Scene(),
    alt: (x) => 100 + x / 100,
    cam,
    quieto,
    camara: { ctl: { target: new THREE.Vector3(-960, 0, -3480) } },
    renderer: { shadowMap: {} },
    pinta() {},
  }
  return { mundo, col: creaColumnas(mundo) }
}

describe('dónde se levanta cada par', () => {
  const ids = SERVICIOS.map((s) => s.id)
  it('los quince, separados para que no se toquen', () => {
    expect(Object.keys(SITIOS).sort()).toEqual([...ids].sort())
    for (const a of ids)
      for (const b of ids)
        if (a < b)
          expect(
            Math.hypot(SITIOS[a].x - SITIOS[b].x, SITIOS[a].z - SITIOS[b].z),
            `${a} ${b}`,
          ).toBeGreaterThan(95)
  })
  it('los que no tienen un lugar en el mapa van sueltos, y ninguno más', () => {
    for (const id of ids) expect(SITIOS[id].suelto, id).toBe(DONDE[id] === null)
  })
  it('los que tienen edificios se levantan junto a uno suyo', () => {
    const { lugares } = lee('public/data/ciudad/lugares.json')
    let miradas = 0
    for (const id of ids.filter((x) => DONDE[x] === 'lugares')) {
      // En el fichero el norte es positivo; en la escena, negativo.
      const suyos = lugares
        .filter((l) => l.servicio === id)
        .flatMap((l) => (l.punto ? [l.punto] : l.contorno))
      const lejos = Math.min(
        ...suyos.map(([x, y]) => Math.hypot(x - SITIOS[id].x, -y - SITIOS[id].z)),
      )
      expect(lejos, id).toBeLessThan(110)
      miradas++
    }
    expect(miradas).toBeGreaterThan(5)
  })
})

describe('la altura de cada torre es su importe', () => {
  // Por software, a segundos por imagen, subir a trozos dejaba las torres a medias 40 segundos.
  it('suben en segundo y medio, vayan como vayan las imágenes', () => {
    const { col } = monta(false)
    // Las imágenes no llegan a ritmo fijo: tras una de segundos puede venir otra enseguida.
    for (const ritmo of [[17], [200], [1300], [8, 1300], [8, 8, 8, 700]])
      for (const anio of [2019, 2020, 2021]) {
        col.pon(filas({ anio }), BLOQUE.anio)
        let [t, n] = [0, 0]
        for (; !col.quieta() && n < 400; n++) {
          const ms = ritmo[n % ritmo.length]
          col.paso(ms)
          t += ms
        }
        expect(col.quieta(), `${ritmo}`).toBe(true)
        expect(t, `${ritmo}`).toBeLessThan(1500 + Math.max(...ritmo) + 20)
        if (ritmo[0] === 17) expect(n).toBeGreaterThan(30)
      }
  })
  it('los colores de la leyenda son los de las torres', () => {
    const css = readFileSync('src/index.css', 'utf8')
    expect(css).toContain(`--ciudad-ayto: ${AYTO};`)
    expect(css).toContain(`--ciudad-modelo: ${IA};`)
  })
  it('en todos los años y en la suma, cada una con su color', () => {
    const { col } = monta()
    for (const alcance of ALCANCES) {
      const v = filas(alcance)
      col.pon(v, bloqueDe(alcance))
      const leidas = col.lee()
      expect(leidas).toHaveLength(v.length)
      for (const [i, t] of leidas.entries()) {
        const de = (c) => (c / 100 / bloqueDe(alcance)) * ALTO
        expect(t.id).toBe(v[i].id)
        expect(t.real.alto, t.id).toBeCloseTo(de(v[i].real), 2)
        expect(t.central.alto, t.id).toBeCloseTo(de(v[i].central), 2)
        expect([t.real.color, t.central.color]).toEqual([AYTO, IA])
        if (v[i].partida === null) expect(t.partida).toBeNull()
        else expect(t.partida, t.id).toBeCloseTo(de(v[i].partida), 2)
      }
      expect(col.piezas()).toBeLessThan(CAPACIDAD)
    }
  })
  it('si no caben, avisa en vez de dejar una torre a medias', () => {
    const { col } = monta()
    const muchos = filas({ anio: 2025 }).map((p) => ({ ...p, real: p.real * 50 }))
    expect(() => col.pon(muchos, BLOQUE.anio)).toThrow(/no caben/)
  })
  it('crecen poco a poco, y al acabar miden lo mismo que de golpe', () => {
    const { col } = monta(false)
    const v = filas({ anio: 2025 })
    col.pon(v, BLOQUE.anio)
    expect(col.quieta()).toBe(false)
    expect(col.lee()[0].real.alto).toBeLessThan(1)
    for (let i = 0; i < 400 && !col.quieta(); i++) col.paso(50)
    expect(col.quieta()).toBe(true)
    const { col: otra } = monta()
    otra.pon(v, BLOQUE.anio)
    expect(col.lee()).toEqual(otra.lee())
  })
  it('una torre que baja hasta cero mide cero, y no lo que mida otra pieza', () => {
    const { col } = monta(false)
    const par = (central) => [
      { id: 'salud', real: 1e8, central, partida: 5e7 },
      { id: 'cultura', real: 9e8, central: 9e8, partida: 5e7 },
    ]
    for (const central of [3e7, 0]) {
      col.pon(par(central), BLOQUE.anio)
      for (let i = 0; i < 400 && !col.quieta(); i++) col.paso(17)
    }
    expect(col.quieta()).toBe(true)
    expect(col.lee()[0].central).toEqual({ alto: 0, color: null })
  })
  it('sin filas no queda ninguna', () => {
    const { mundo, col } = monta()
    col.pon(filas({ anio: 2025 }), BLOQUE.anio)
    expect(mundo.esc.children.filter((x) => x.visible).length).toBeGreaterThan(2)
    col.pon(null, BLOQUE.anio)
    expect(col.lee()).toEqual([])
    expect(mundo.esc.children.filter((x) => x.visible)).toEqual([])
  })
})

describe('tocar una torre', () => {
  it('si dos quedan en línea, es la de delante', () => {
    const { mundo, col } = monta()
    col.pon(filas({ anio: 2025 }), BLOQUE.anio)
    const [a, b] = [SITIOS.gobierno, SITIOS.educacion]
    const y = mundo.alt(a.x) + 30
    const rayo = (p, q) => {
      const o = new THREE.Vector3(p.x, y, p.z)
      const d = new THREE.Vector3(q.x, y, q.z).sub(o).normalize()
      return new THREE.Raycaster(o.addScaledVector(d, -500), d)
    }
    expect(col.toca(rayo(a, b))).toBe('gobierno')
    expect(col.toca(rayo(b, a))).toBe('educacion')
    expect(
      col.toca(new THREE.Raycaster(new THREE.Vector3(0, 5000, 0), new THREE.Vector3(0, 1, 0))),
    ).toBeNull()
  })
})

describe('los letreros', () => {
  it('se nombran las diferencias mayores, cuatro o tres, y nunca una que es igual', () => {
    for (const alcance of ALCANCES)
      for (const n of [4, 3]) {
        const v = filas(alcance)
        const d = (p) => Math.abs(p.central - p.real)
        const ids = losQueSeNombran(v, n)
        const menor = Math.min(...ids.map((id) => d(v.find((p) => p.id === id))))
        expect(ids).toHaveLength(n)
        for (const p of v.filter((x) => !ids.includes(x.id)))
          expect(d(p)).toBeLessThanOrEqual(menor)
      }
    expect(losQueSeNombran([{ id: 'salud', real: 5, central: 5 }], 4)).toEqual([])
  })
  const marca = (id, x, y) => ({ id, x, y, ancho: 100, alto: 30 })
  const torre = (id, x, s) => ({ id, i: x - 20, d: x + 20, s, f: s + 200 })
  it('ninguno pisa a otro, ni la torre de otro, y el tallo llega a la suya', () => {
    const marcas = [marca('a', 400, 300), marca('b', 430, 310), marca('c', 460, 305)]
    const torres = [torre('a', 400, 300), torre('b', 430, 310), torre('c', 460, 305)]
    const { puestos, fuera } = coloca({ w: 1000, h: 800, marcas, torres, tapas: [] })
    expect(fuera).toEqual([])
    const cajas = [...puestos].map(([id, p]) => ({
      id,
      i: p.a - 50,
      d: p.a + 50,
      s: p.b - 30,
      f: p.b,
    }))
    const pisa = (p, q) => p.i < q.d && p.d > q.i && p.s < q.f && p.f > q.s
    for (const c of cajas) {
      for (const o of cajas) if (o !== c) expect(pisa(c, o), `${c.id} ${o.id}`).toBe(false)
      for (const q of torres) if (q.id !== c.id) expect(pisa(c, q), `${c.id} ${q.id}`).toBe(false)
      const suya = marcas.find((q) => q.id === c.id)
      expect(c.i).toBeLessThan(suya.x)
      expect(c.d).toBeGreaterThan(suya.x)
      expect(c.f).toBeLessThan(suya.y)
    }
  })
  it('ningún tallo cruza el letrero de otro, y cada uno se aparta de su vecino', () => {
    // Como en 2025: dos torres altas casi pegadas, y la de atrás más arriba.
    const marcas = [marca('a', 400, 300), marca('b', 440, 325)]
    const torres = [torre('a', 400, 300), torre('b', 440, 325)]
    const { puestos } = coloca({ w: 1000, h: 800, marcas, torres, tapas: [] })
    expect(puestos.size).toBe(2)
    expect(puestos.get('a').a).toBeLessThan(400)
    expect(puestos.get('b').a).toBeGreaterThan(440)
    for (const [id, p] of puestos)
      for (const q of marcas.filter((x) => x.id !== id)) {
        const tallo = puestos.get(q.id).b
        const cruza = q.x > p.caja[0] && q.x < p.caja[1] && tallo < p.caja[3] && q.y > p.caja[2]
        expect(cruza, `${q.id} sobre ${id}`).toBe(false)
      }
  })
  it('en un móvil estrecho, la lista no crece hasta quedarse con todos', () => {
    // Lo que había en pantalla a 375 px cuando pasó.
    const pide = {
      w: 351,
      h: 500,
      marcas: [
        { id: 's', x: 182, y: 178, ancho: 123, alto: 19 },
        { id: 'p', x: 217, y: 164, ancho: 123, alto: 19 },
        { id: 'g', x: 176, y: 211, ancho: 149, alto: 19 },
      ],
      torres: [
        { id: 's', i: 174, d: 191, s: 178, f: 250 },
        { id: 'p', i: 211, d: 224, s: 164, f: 175 },
        { id: 'g', i: 169, d: 184, s: 211, f: 227 },
      ],
      tapas: [
        [8, 343, 8, 105],
        [299, 343, 118, 162],
        [8, 343, 294, 424],
      ],
    }
    const lista = (ids) => [8, 157, 118, 118 + 23 * ids.length]
    const sale = colocaConLista(pide, lista, ['s', 'p', 'g'])
    expect(sale.puestos.size).toBeGreaterThan(0)
    expect([...sale.puestos.keys(), ...sale.fuera].sort()).toEqual(['g', 'p', 's'])
  })
  it('la lista de los que no caben no echa a los que sí caben', () => {
    const marcas = [marca('a', 400, 300), { ...marca('b', 0, 0), x: null }]
    // Con los dos dentro taparía el sitio de «a»; con uno, no.
    const lista = (ids) => [300, 500, 0, ids.length * 150]
    const pide = { w: 1000, h: 800, marcas, torres: [], tapas: [] }
    expect(colocaConLista(pide, lista, ['a', 'b']).fuera).toEqual(['b'])
  })
  it('el que no cabe, está detrás o queda fuera de la imagen va a la lista, no se calla', () => {
    const marcas = [marca('a', 400, 300), marca('b', 5, 300), { ...marca('c', 0, 0), x: null }]
    const tapas = [[300, 500, 0, 300]]
    expect(coloca({ w: 1000, h: 800, marcas, torres: [], tapas }).fuera).toEqual(['a', 'b', 'c'])
  })
})

describe('los tres pasos de un par', () => {
  const alto = (centimos) => (centimos / 100 / BLOQUE.anio) * ALTO
  const solo = (col, id) =>
    col.lee().filter((x) => x.id !== id && (x.real.alto || x.central.alto || x.partida !== null))
  /** Lo hueco que se ve: dónde empieza y lo que mide. */
  const hueco = (mundo) => {
    const malla = mundo.esc.children.filter((x) => x.isInstancedMesh)[1]
    if (!malla.count) return null
    const [M, V, E] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3()]
    malla.getMatrixAt(0, M)
    M.decompose(V, new THREE.Quaternion(), E)
    const color = new THREE.Color()
    malla.getColorAt(0, color)
    return { alto: E.y, color: `#${color.getHexString()}` }
  }

  it('en cada año y servicio: de dónde partía, lo que hizo y el Ayuntamiento, a su altura', () => {
    const n = { subio: 0, bajo: 0, igual: 0 }
    for (const e of m.ejercicios) {
      const { col, mundo } = monta()
      const v = filas({ anio: e.anio })
      col.pon(v, BLOQUE.anio)
      for (const p of v.filter((x) => x.partida !== null)) {
        col.elige(p.id)
        const mira = (paso, central, real) => {
          expect(col.cuenta(p.id, paso)).toBe(true)
          const x = col.lee().find((q) => q.id === p.id)
          const quien = `${e.anio} ${p.id} ${paso}`
          expect(x.central.alto, quien).toBeCloseTo(alto(central), 2)
          expect(x.real.alto, quien).toBeCloseTo(alto(real), 2)
          expect(x.partida, quien).toBeCloseTo(alto(p.partida), 2)
          expect(solo(col, p.id), quien).toEqual([])
          return x
        }
        mira(1, p.partida, 0)
        expect(hueco(mundo)).toBeNull()
        const hizo = mira(2, p.central, 0)
        const d = (p.sube - p.baja) * Math.abs(alto(p.central) - alto(p.partida))
        // Lo que añadió, de otro azul; lo que quitó, hueco; y ninguno de los dos si lo dejó igual.
        expect(hizo.central.color !== IA, `${e.anio} ${p.id}`).toBe(d > 0)
        if (d < 0) {
          expect(hueco(mundo).alto).toBeCloseTo(-d, 2)
          expect(hueco(mundo).color).toBe('#ffffff')
        } else expect(hueco(mundo)).toBeNull()
        mira(3, p.central, p.real)
        if (Math.abs(p.central - p.real) > 3_000_000) expect(hueco(mundo).color).toBe('#ffffff')
        mira(0, p.central, p.real)
        n[d > 0 ? 'subio' : d < 0 ? 'bajo' : 'igual']++
      }
    }
    expect(Math.min(...Object.values(n))).toBeGreaterThan(20)
  })
  it('dejado a medias vuelven todas, y tocar donde había otra no la elige', () => {
    const { col } = monta()
    const v = filas({ anio: 2025 })
    col.pon(v, BLOQUE.anio)
    const antes = col.lee()
    const p = col.enPantalla(900, 600).find((x) => x.id === 'cultura')
    const ray = new THREE.Raycaster()
    const apunta = () => {
      const s = SITIOS.cultura
      const desde = new THREE.Vector3(s.x, 900, s.z)
      ray.set(desde, new THREE.Vector3(0, -1, 0))
      return col.toca(ray)
    }
    expect(p.x).not.toBeNull()
    expect(apunta()).toBe('cultura')
    for (const paso of [1, 2, 3]) {
      col.elige('gobierno')
      col.cuenta('gobierno', paso)
      expect(apunta()).toBeNull()
      col.elige(paso === 2 ? 'salud' : null)
      for (let i = 0; !col.quieta() && i < 400; i++) col.paso(50)
      col.elige(null)
      expect(col.lee()).toEqual(antes)
    }
  })
  it('otro año lo deja, y no hay nada que acabar ni que contar de quien entra ese año', () => {
    const { col } = monta()
    col.pon(filas({ anio: 2025 }), BLOQUE.anio)
    col.elige('gobierno')
    col.cuenta('gobierno', 2)
    col.pon(filas({ anio: 2016 }), BLOQUE.anio)
    expect(solo(col, 'gobierno').length).toBeGreaterThan(10)
    expect(col.cuenta('gobierno', 0)).toBe(false)
    expect(col.cuenta('transporte', 1)).toBe(false)
  })
})

describe('todas las torres a la vez', () => {
  const alto = (centimos) => (centimos / 100 / BLOQUE.anio) * ALTO
  const de = (p) => p.partida ?? p.central
  /** A cuánto está cada torre: [modelo, Ayuntamiento]. */
  const estan = (col) =>
    Object.fromEntries(col.lee().map((x) => [x.id, [x.central.alto, x.real.alto]]))
  const mira = (col, v, central, real, quien) => {
    const e = estan(col)
    for (const p of v) {
      expect(e[p.id][0], `${quien} ${p.id}`).toBeCloseTo(alto(central(p)), 2)
      expect(e[p.id][1], `${quien} ${p.id}`).toBeCloseTo(alto(real(p)), 2)
    }
  }
  const acaba = (col) => {
    for (let i = 0; !col.quieta() && i < 400; i++) col.paso(50)
  }

  it.each([
    ['con movimiento', false],
    ['sin movimiento', true],
  ])('%s, cada momento de cada año acaba a su altura', (_, quieto) => {
    let anios = 0
    for (const { anio } of m.ejercicios) {
      const { col } = monta(quieto)
      const v = filas({ anio })
      col.pon(v, BLOQUE.anio)
      acaba(col)
      const antes = col.lee()
      const nada = () => 0
      for (const [momento, central, real] of [
        [1, de, nada],
        [2, (p) => Math.min(de(p), p.central), nada],
        [3, (p) => p.central, nada],
        [4, (p) => p.central, (p) => p.real],
      ]) {
        expect(col.cuentaTodas(momento)).toBe(true)
        acaba(col)
        mira(col, v, central, real, `${anio} ${momento}`)
      }
      expect(col.cuentaTodas(0)).toBe(true)
      acaba(col)
      expect(col.lee(), String(anio)).toEqual(antes)
      anios++
    }
    expect(anios).toBeGreaterThan(10)
  })
  it('lo que quita va al montón y sólo después sale: nunca las dos cosas', () => {
    const { col } = monta(false)
    const v = filas({ anio: 2025 })
    col.pon(v, BLOQUE.anio)
    col.cuentaTodas(1)
    acaba(col)
    expect(col.cintas()).toBe(0)
    col.cuentaTodas(2)
    // Una cinta por cada servicio al que quitó, y el montón.
    const tramos = (n) => n * 36 + 1
    for (let ms = 0; ms < 1500; ms += 100) col.paso(100)
    expect(col.cintas()).toBe(tramos(v.filter((p) => p.baja).length))
    for (let ms = 1500; ms < JUNTAR + 200; ms += 100) col.paso(100)
    // Todo está en el montón, y nadie ha recibido nada.
    expect(col.cintas()).toBe(1)
    mira(
      col,
      v,
      (p) => Math.min(de(p), p.central),
      () => 0,
      'montón',
    )
    col.cuentaTodas(3)
    for (let ms = 0; ms < 1000; ms += 100) col.paso(100)
    expect(col.cintas()).toBe(tramos(v.filter((p) => p.sube).length))
    mira(
      col,
      v,
      (p) => Math.min(de(p), p.central),
      () => 0,
      'de camino',
    )
    for (let ms = 1000; ms < REPARTIR + 200; ms += 100) col.paso(100)
    mira(
      col,
      v,
      (p) => p.central,
      () => 0,
      'repartido',
    )
  })
  it('sin movimiento no hay cintas ni montón', () => {
    const { col } = monta(true)
    col.pon(filas({ anio: 2025 }), BLOQUE.anio)
    for (const momento of [1, 2, 3, 4]) {
      col.cuentaTodas(momento)
      expect(col.cintas()).toBe(0)
      expect(col.monton(900, 600)).toBeNull()
    }
  })
  it.each([1, 2, 3, 4])('dejado en el %i, se elija una o no, vuelven todas', (momento) => {
    const { col } = monta(false)
    col.pon(filas({ anio: 2021 }), BLOQUE.anio)
    acaba(col)
    const antes = col.lee()
    for (const id of [null, 'salud']) {
      col.cuentaTodas(momento)
      col.paso(50)
      col.elige(id)
      expect(col.todos()).toBe(false)
      expect(col.cintas()).toBe(0)
      acaba(col)
      col.elige(null)
      expect(col.lee()).toEqual(antes)
    }
  })
  it('otro año a medias lo deja, y pinta el suyo', () => {
    const { col } = monta(false)
    col.pon(filas({ anio: 2025 }), BLOQUE.anio)
    col.cuentaTodas(2)
    col.paso(500)
    const v = filas({ anio: 2024 })
    col.pon(v, BLOQUE.anio)
    acaba(col)
    expect(col.todos()).toBe(false)
    expect(col.cintas()).toBe(0)
    mira(
      col,
      v,
      (p) => p.central,
      (p) => p.real,
      '2024',
    )
  })
  it('sin torres no hay nada que contar', () => {
    const { col } = monta()
    expect(col.cuentaTodas(1)).toBe(false)
  })
})
