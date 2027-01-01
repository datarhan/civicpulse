/** Lo que `creaDia` dibuja con los ficheros publicados, sin gráfica: posiciones, focos y rótulos. */
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { creaDia } from '../src/ciudad/escena/dia'
import { creaRotulos } from '../src/ciudad/escena/rotulos'
import { parteVias, viaDeMetro } from '../src/ciudad/escena/trazado'
import { descodifica } from '../src/ciudad/formato'

const json = (f) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'))
const alSur = (p) => Array.from(p, (n, i) => (i % 2 ? -n : n))
const b = readFileSync('public/data/ciudad/calles.bin')
const vias = descodifica('calles', b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)).map(
  (c) => ({ c: c.clase, p: alSur(c.contorno) }),
)
const partidas = parteVias(vias, alSur(json('ciudad/lugares').termino.flat()))
const via9 = viaDeMetro(vias)
const datos = {
  metro: json('metro-dia'),
  horarios: json('ciudad-dia/horarios'),
  recorridos: json('ciudad-dia/recorridos'),
}

function monta(lejos = 3300) {
  const caja = document.createElement('div')
  document.body.append(caja)
  Object.defineProperty(caja, 'clientWidth', { value: 1200 })
  Object.defineProperty(caja, 'clientHeight', { value: 800 })
  const esc = new THREE.Scene()
  const cam = new THREE.PerspectiveCamera(30, 1.5, 10, 30_000)
  cam.position.set(-1500, 3000, -2000)
  cam.lookAt(-150, 0, -3650)
  cam.updateMatrixWorld()
  const m = {
    esc,
    caja,
    cam,
    vias,
    via9,
    alt: () => 0,
    altV: () => 0,
    en9(s) {
      const p =
        via9[
          Math.max(
            1,
            via9.findIndex((q) => q[2] >= s),
          )
        ]
      return [p[0], p[1], 0]
    },
    quieto: false,
    est: { y: 99, puertas: [] },
    luz: { ponValor() {} },
    pinta: vi.fn(),
    celda: { en: () => [] },
    camara: { dist: () => lejos },
    vida: { escuela() {} },
    calles: {
      partidas,
      cinta() {
        const q = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial())
        esc.add(q)
        return q
      },
    },
  }
  m.rotulos = creaRotulos(m)
  const dicho = []
  const dia = creaDia(m, (min, d) => dicho.push([d, min]))
  const [bus, tren, camion, focos] = esc.children.find((g) => g.isGroup).children
  return { m, dia, dicho, bus, tren, camion, focos }
}
const anda = (dia, segundos) => {
  for (let i = 0; i < segundos * 60; i++) dia.paso(1000 / 60)
}
const rotulos = (m, clase) => [...m.caja.querySelectorAll(`[data-clase="${clase}"]`)]

describe('un día, dibujado', () => {
  it('el rótulo de un autobús va con su autobús desde el primer momento', () => {
    const { m, dia, bus } = monta()
    // Como lo hace la página al entrar un martes a las 9:20.
    m.cam.position.set(-150, 9000, -2000)
    m.cam.lookAt(-150, 0, -3650)
    m.cam.updateMatrixWorld()
    dia.ponCapas({ transporte: true, limpieza: false, centros: false })
    dia.pon(datos, 2)
    dia.ponReloj(560, 1)
    m.rotulos.paso()
    expect(bus.count).toBeGreaterThan(0)
    const uno = rotulos(m, 'bus').find((e) => e.style.visibility === 'visible')
    const antes = uno.style.transform
    anda(dia, 1)
    m.rotulos.paso()
    expect(rotulos(m, 'bus')).toContain(uno)
    expect(uno.style.visibility).toBe('visible')
    expect(uno.style.transform).not.toBe(antes)
  })

  it('en rápido los vehículos van sin nombre, y al frenar lo recuperan', () => {
    const { m, dia, bus } = monta()
    dia.pon(datos, 2)
    dia.ponReloj(560, 15)
    expect(bus.count).toBeGreaterThan(0)
    expect(rotulos(m, 'bus')).toHaveLength(0)
    dia.ponReloj(null, 1)
    expect(rotulos(m, 'bus')).toHaveLength(bus.count)
  })

  it('un foco por sitio abierto, y un autobús o un tren por viaje en marcha', () => {
    const { m, dia, bus, tren, focos } = monta()
    dia.pon(datos, 1)
    dia.ponReloj(556, 0)
    expect(focos.count).toBe(m.caja.dataset.abiertos.split(' ').length)
    expect(focos.count).toBeGreaterThan(4)
    expect(`${bus.count} ${tren.count / 4}`).toBe(m.caja.dataset.enmarcha)
    expect(bus.count).toBeGreaterThan(0)
  })

  it('a las doce pasa al día siguiente, y lo que venía de anoche sigue en marcha', () => {
    const { m, dia, dicho, bus } = monta()
    dia.pon(datos, 5)
    dia.ponReloj(1439, 1)
    expect(bus.count).toBeGreaterThan(0)
    anda(dia, 2)
    // Al parar se dice la hora sin esperar.
    dia.ponReloj(null, 0)
    expect(dia.ahora().dia).toBe(6)
    expect(dicho.at(-1)[0]).toBe(6)
    expect(m.caja.dataset.reloj).toMatch(/^6 [01]$/)
    expect(bus.count).toBeGreaterThan(0)
  })

  it('sin los centros en el mapa no queda gente a la puerta de los colegios', () => {
    const { m, dia } = monta()
    dia.pon(datos, 1)
    dia.ponReloj(555, 0)
    expect(m.est.escolar).toBe(true)
    dia.ponCapas({ transporte: true, limpieza: true, centros: false })
    expect(m.est.puertas).toEqual([])
    expect(m.est.escolar).toBe(false)
  })

  it('la estación dice la próxima salida publicada, y de madrugada nada', () => {
    const { m, dia } = monta()
    dia.pon(datos, 1)
    dia.ponReloj(556, 0)
    const salen = datos.metro.cuadros[datos.metro.semana[1]]
      .filter((v) => v.linea === 'L9')
      .flatMap((v) => v.paradas.slice(0, -1).filter(([id]) => id === '186'))
      .map(([, , sale]) => sale)
    const proxima = Math.min(...salen.filter((x) => x >= 556))
    const dos = (n) => String(n).padStart(2, '0')
    expect(rotulos(m, 'estacion').map((e) => e.textContent)).toEqual([
      `L9 · ${dos(Math.floor(proxima / 60))}:${dos(proxima % 60)}`,
    ])
  })

  it('de lejos, cada calle lleva un solo color', () => {
    const pinta = (lejos) => {
      const { m, dia } = monta(lejos)
      const calles = []
      m.calles.cinta = (_q, _a, _s, color, _c, suyas) => {
        const q = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial())
        calles.push([q, color, suyas])
        return q
      }
      dia.pon(datos, 1)
      dia.ponReloj(600, 0)
      const vistas = calles.filter(([q]) => q.visible).slice(-9)
      const cuenta = new Map()
      for (const [, color, suyas] of vistas)
        for (const v of suyas)
          if (partidas.includes(v)) cuenta.set(v, (cuenta.get(v) ?? new Set()).add(color))
      return [...cuenta.values()].map((s) => s.size)
    }
    expect(Math.max(...pinta(900))).toBeGreaterThan(1)
    const lejos = pinta(4000)
    expect(lejos.length).toBeGreaterThan(50)
    expect(Math.max(...lejos)).toBe(1)
  })
})

describe('de cerca', () => {
  const lunes = (lejos) => {
    const x = monta(lejos)
    const calles = []
    x.m.calles.cinta = (_q, _a, _s, color) => {
      const q = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial())
      calles.push({ q, color: new THREE.Color(color) })
      return q
    }
    x.dia.pon(datos, 3)
    x.dia.ponReloj(555, 0)
    return { ...x, deHoy: () => calles.filter(({ q }) => q.visible && q.material.opacity === 1) }
  }
  const viveza = (c) => c.getHSL({}).s * c.getHSL({}).l
  it('el color de la limpieza se apaga y no tapa las ruedas; de lejos es el de la leyenda', () => {
    const lejos = lunes(3800).deHoy()
    expect(lejos.length).toBeGreaterThan(0)
    for (const { q, color } of lejos) expect(q.material.color.equals(color)).toBe(true)
    const cerca = lunes(360).deHoy()
    expect(cerca.length).toBeGreaterThan(0)
    for (const { q, color } of cerca) {
      expect(viveza(q.material.color)).toBeLessThan(viveza(color) * 0.6)
      expect(q.position.y).toBeLessThan(-0.4)
    }
  })
  it('cambia al acercarse con el reloj parado', () => {
    const { m, dia, deHoy } = lunes(3800)
    m.camara.dist = () => 360
    dia.reajusta()
    for (const { q, color } of deHoy()) expect(q.material.color.equals(color)).toBe(false)
  })
  it('de un colegio se encuadran su rótulo, su gente y sus autobuses', () => {
    const { m, dia } = lunes(3800)
    const { puntos } = dia.sitio('eres-altes')
    const rotulo = rotulos(m, 'entrada').find((e) => e.dataset.sitio === 'eres-altes')
    expect(rotulo).toBeTruthy()
    const [{ gente, buses }] = m.est.puertas
    expect(puntos).toHaveLength(1 + gente.length + buses.length)
  })
})

describe('los rótulos', () => {
  const arriba = (x, nombre, clase) => ({ nombre, x, z: -3650, y: 0, clase, id: undefined })
  it('entre dos que se pisan se queda el que más importa, aunque llegue después', () => {
    const { m } = monta()
    m.rotulos.pon([arriba(-150, 'cerrado', 'cerrado'), arriba(-150, 'un bus', 'bus')])
    m.rotulos.paso()
    expect(rotulos(m, 'bus')[0].style.visibility).toBe('visible')
    m.rotulos.pon([
      arriba(-150, 'cerrado', 'cerrado'),
      arriba(-150, 'un bus', 'bus'),
      arriba(-150, 'el cole', 'entrada'),
    ])
    m.rotulos.paso()
    expect(rotulos(m, 'entrada')[0].style.visibility).toBe('visible')
    expect(rotulos(m, 'bus')[0].style.visibility).toBe('hidden')
  })
  it('un sitio abierto no se apaga porque pase un autobús', () => {
    const { m } = monta()
    m.rotulos.pon([arriba(-150, 'un bus', 'bus'), arriba(-150, 'centro', 'abierto')])
    m.rotulos.paso()
    expect(rotulos(m, 'abierto')[0].style.visibility).toBe('visible')
  })
})

describe('por dónde se empieza el día', () => {
  it('por un colegio, si entran o salen a esa hora; si no, por ninguno', () => {
    const { dia } = monta()
    dia.pon(datos, 3)
    const ids = datos.horarios.centros.filter((c) => c.entradas).map((c) => c.id)
    const [abre] = datos.horarios.centros.find((c) => c.entradas).entradas[0].slice(1)
    expect(ids).toContain(dia.colegio(3, abre))
    expect(dia.colegio(3, abre - 60)).toBeNull()
    expect(dia.colegio(7, abre)).toBeNull()
  })
  it('sin los centros a la vista no hay a dónde ir', () => {
    const { dia } = monta()
    dia.pon(datos, 3)
    dia.ponCapas({ transporte: true, limpieza: true, centros: false })
    const [abre] = datos.horarios.centros.find((c) => c.entradas).entradas[0].slice(1)
    expect(dia.colegio(3, abre)).toBeNull()
  })
})
