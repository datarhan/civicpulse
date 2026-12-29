/** La transcripción de los horarios: que el fichero servido sea ella, y que no diga lo que no debe. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { hhmm } from '../src/ciudad/dia'
import { caducada, lee, type Horarios, type Recorridos, type Sitio } from '../src/ciudad/horarios'
import { HORARIOS, OSM, SOLO_ENLACE } from '../scripts/lib/ciudad/horarios'
import { serie } from '../scripts/build-ciudad-horarios'
import { desenlace, juzga, resumen, textoDe, type Lectura } from '../scripts/check-ciudad-horarios'

const crudo = (f: string) => readFileSync(join('public/data', f), 'utf8')
const texto = crudo('ciudad-dia/horarios.json')
const h = lee(JSON.parse(texto))
const r: Recorridos = JSON.parse(crudo('ciudad-dia/recorridos.json'))

describe('el fichero servido', () => {
  it('es la transcripción, byte por byte', () => {
    expect(texto).toBe(serie(HORARIOS))
  })
  it('los tres del día caben en 150.000 bytes y 21.000 comprimidos', () => {
    const f = ['metro-dia.json', 'ciudad-dia/horarios.json', 'ciudad-dia/recorridos.json'].map(
      crudo,
    )
    expect(f.reduce((s, x) => s + Buffer.byteLength(x), 0)).toBeLessThanOrEqual(150_000)
    expect(f.reduce((s, x) => s + gzipSync(x).length, 0)).toBeLessThanOrEqual(21_000)
  })
  it('no lleva coordenadas: las de OpenStreetMap van en el suyo', () => {
    expect(JSON.stringify({ ...h, fuentes: [] })).not.toMatch(/\d\.\d/)
    expect(Object.keys(r).sort()).toEqual([
      'areas',
      'centros',
      'fecha',
      'paradas',
      'vecinas',
      'vias',
    ])
  })
})

describe('cada fila tiene de dónde sale', () => {
  it('la fuente existe, con fecha, dirección y prueba', () => {
    for (const f of h.fuentes) {
      expect(f.comprobado).toMatch(/^2026-12-\d\d$/)
      if ('sha256' in f.prueba) expect(f.prueba.sha256).toMatch(/^[0-9a-f]{64}$/)
      else expect(f.prueba.literal.length).toBeGreaterThan(0)
      expect(f.url).not.toContain('ribarojaneta')
    }
  })
  it('la frase copiada lleva horas o fechas, salvo donde sólo se enlaza', () => {
    h.fuentes.forEach((f, i) => {
      if ('sha256' in f.prueba || SOLO_ENLACE.includes(i)) return
      for (const l of f.prueba.literal) expect(l, f.nombre).toMatch(/\d/)
    })
  })
  it('ninguna fuente sobra', () => {
    const usa = new Set([
      ...[...h.autobuses, ...h.zonas, ...h.centros, ...h.enlaces].map((x) => x.fuente),
      ...h.centros.flatMap((c) => (c.otra ? [c.otra.fuente] : [])),
      ...h.vispera,
    ])
    expect(usa.size).toBe(h.fuentes.length)
  })
})

describe('lo que se dice de cada servicio', () => {
  it('cada familia que se pidió tiene un sitio, un enlace o un «no hemos encontrado»', () => {
    const tiene = new Set([
      ...h.centros.map((c) => c.servicio),
      ...h.noEncontrado.map((x) => x.familia),
      ...h.enlaces.map((x) => x.familia),
    ])
    for (const f of [
      'educacion',
      'cultura',
      'salud',
      'seguridad',
      'fuego',
      'residuos',
      'residuos-limpieza',
      'parques',
      'jardineria',
      'agricultura',
      'comercio-turismo',
      'gobierno',
      'deporte',
    ])
      expect(tiene, f).toContain(f)
  })
  it('nada de patrullas, medios ni menores', () => {
    expect(texto).not.toMatch(/patrulla|turno de (la )?polic|cámara|dron|menor/i)
    // Tampoco la plantilla del centro de salud, ni el autobús de los colegios.
    expect(texto).not.toMatch(/enfermer|celador|médic|pediatr|monitor|escolar/i)
  })
  it('la poda y los enseres llevan siempre el teléfono y ninguna hora', () => {
    const z = h.zonas.filter((x) => x.tarea !== 'limpieza')
    expect(z.length).toBeGreaterThan(5)
    for (const x of z) expect(x.avisoPrevio).toBe('900 714 318')
    expect(texto).not.toMatch(/21:00|18 a 20/)
  })
  it('sólo tienen entradas los colegios que publican la hora de su alumnado', () => {
    expect(h.centros.filter((c) => c.entradas).map((c) => c.id)).toEqual([
      'eres-altes',
      'camp-de-turia',
    ])
    expect(h.noEncontrado.map((x) => x.clave)).toContain('colegios')
  })
})

describe('los autobuses', () => {
  const de = (linea: string, a: string, d: number) =>
    h.autobuses
      .filter((b) => b.linea === linea && b.a === a && b.dias.includes(d as 1))
      .flatMap((b) => b.viajes)
  it('las salidas de cada día, contadas en el cartel', () => {
    const n = (l: string, a: string) => [1, 5, 6, 7].map((d) => de(l, a, d).length)
    expect(n('CONectametro', 'Estació Metro')).toEqual([35, 35, 17, 0])
    expect(n('CONectametro', "Mas d'Escoto")).toEqual([35, 35, 17, 0])
    expect(n('CONectametro urbanizaciones', "Pou d'Escoto")).toEqual([10, 10, 0, 0])
    expect(n('arRIBAbús', 'Polígonos')).toEqual([10, 10, 0, 0])
    expect(n('arRIBAbús', 'Metro, línea 9')).toEqual([9, 9, 0, 0])
    expect(n('Metrobús 134A', 'Riba-roja de Túria')).toEqual([31, 37, 26, 19])
    expect(n('Metrobús 134A', 'Vilamarxant')).toEqual([31, 37, 26, 19])
  })
  it('lo raro del cartel se queda fuera y se dice', () => {
    const b = h.autobuses.find((x) => x.via === 'conecta-vuelta' && x.dias.includes(6))!
    const v = b.viajes.find((x) => hhmm(x[0][1]) === '17:41')!
    expect(v.map(([id]) => id)).toEqual(['met', 'mati', 'nou', 'gen', 'mas'])
    expect(b.notas).toContain('sabado-1755')
    const l = de('CONectametro', "Mas d'Escoto", 1).find((x) => hhmm(x[0][1]) === '17:01')!
    expect(l.at(-1)![0]).toBe('gen')
    const p = de('CONectametro', 'Estació Metro', 1).filter((x) => x[0][0] !== 'mas')
    expect(p.map((x) => [x[0][0], hhmm(x[0][1])])).toEqual([['pou', '17:15']])
  })
  it('lo que halló la segunda lectura contra el cartel', () => {
    // La tabla da 2 minutos entre las dos últimas paradas en todos los viajes menos en éste.
    const v = de('arRIBAbús', 'Metro, línea 9', 1).find((x) => hhmm(x[0][1]) === '16:10')!
    expect(hhmm(v.at(-1)![1])).toBe('16:56')
    const s = h.autobuses.filter((b) => b.linea === 'CONectametro' && b.dias.includes(6))
    expect(s.map((b) => b.hasta)).toEqual(['2027-07-31', '2027-07-31'])
  })
  it('una hora que va hacia atrás no pasa', () => {
    const mal: Horarios = structuredClone(HORARIOS)
    mal.autobuses[0].viajes[0][2][1] -= 30
    expect(() => lee(mal)).toThrow(/hacia atrás/)
    expect(() => lee('<!doctype html>')).toThrow()
  })
})

describe('los recorridos', () => {
  const alSegmento = ([x, y]: Sitio, [ax, ay]: Sitio, [bx, by]: Sitio) => {
    const [dx, dy] = [bx - ax, by - ay]
    const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    return Math.hypot(x - ax - dx * k, y - ay - dy * k)
  }
  it('cada línea que se dibuja tiene el suyo, y sus paradas caen a menos de 50 m', () => {
    let vistas = 0
    for (const b of h.autobuses.filter((x) => x.via)) {
      const v = r.vias[b.via!]
      expect(v.length, b.via!).toBeGreaterThan(20)
      for (const id of new Set(b.viajes.flat().map((p) => p[0]))) {
        if (!r.paradas[id]) continue
        vistas++
        const d = Math.min(...v.slice(1).map((q, i) => alSegmento(r.paradas[id], v[i], q)))
        expect(d, `${b.via} ${id}`).toBeLessThan(50)
      }
      for (const viaje of b.viajes)
        expect(viaje.filter(([id]) => r.paradas[id]).length).toBeGreaterThan(1)
    }
    expect(vistas).toBeGreaterThan(30)
  })
  it('todo lo que se nombra en una zona o se dice que está en el mapa tiene su punto', () => {
    const usadas = new Set(h.zonas.flatMap((z) => z.areas))
    expect([...usadas].sort()).toEqual(Object.keys(r.areas).sort())
    expect(Object.keys(r.centros).sort()).toEqual(
      h.centros
        .filter((c) => c.enMapa)
        .map((c) => c.id)
        .sort(),
    )
    expect(r.vecinas).toHaveLength(OSM.vecinas.length)
  })
})

describe('la caducidad', () => {
  it('el último día aún vale y el siguiente no', () => {
    expect(caducada({ hasta: '2027-02-10' }, '2027-02-10')).toBe(false)
    expect(caducada({ hasta: '2027-02-10' }, '2027-02-11')).toBe(true)
    expect(caducada({ hasta: null }, '2040-01-01')).toBe(false)
  })
})

describe('la guarda', () => {
  const html = '<p>Abre de&nbsp;<b>9:00</b>\n a 14:00</p><script>9:00 a 14:00</script>'
  const bien: Lectura = { estado: 200, cuerpo: Buffer.from(html) }
  const con = (literal: string) => ({ prueba: { literal: [literal] } })
  it('lee el texto como se ve, sin guiones ni etiquetas', () => {
    expect(textoDe(html)).toBe('Abre de 9:00 a 14:00')
  })
  it('coincide, cambiado y sin comprobar no se confunden', () => {
    expect(juzga(con('de 9:00 a 14:00'), bien)).toBe('coincide')
    expect(juzga(con('de 9:00 a 13:00'), bien)).toBe('cambiado')
    const doble = Buffer.from('<p>de 9 a 14</p><p>de 9 a 14</p>')
    expect(juzga(con('de 9 a 14'), { estado: 200, cuerpo: doble })).toBe('cambiado')
    expect(juzga(con('de 9:00 a 14:00'), { estado: 403, cuerpo: Buffer.from('') })).toBe(
      'sin comprobar',
    )
    expect(juzga(con('de 9:00 a 14:00'), null)).toBe('sin comprobar')
    expect(juzga(con('de 9:00 a 14:00'), { estado: 404, cuerpo: Buffer.from('') })).toBe('cambiado')
    expect(juzga({ prueba: { sha256: 'a'.repeat(64) } }, bien)).toBe('cambiado')
  })
  it('lo caducado y lo cambiado salen con 1; lo no leído con 0 y con su marca', () => {
    expect(desenlace(['coincide', 'cambiado'], [])).toBe(1)
    expect(desenlace(['coincide'], ['Sala de estudio'])).toBe(1)
    expect(desenlace(['coincide', 'sin comprobar'], [])).toBe(0)
    expect(resumen(['coincide', 'sin comprobar'], [])).toContain('NO COMPROBADO')
    expect(resumen(['coincide', 'coincide'], [])).toContain('todas coinciden')
    for (const e of [
      ['sin comprobar', 'sin comprobar'],
      ['coincide', 'sin comprobar'],
    ] as const)
      expect(resumen([...e], [])).not.toContain('todas coinciden')
  })
})
