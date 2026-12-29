/** La aritmética del reloj: medianoches, domingos, trenes parados y sitios que cierran de madrugada. */
import { describe, expect, it } from 'vitest'
import {
  enMarcha,
  estado,
  hhmm,
  posicion,
  salidas,
  siguiente,
  vispera,
  type Paso,
  type Tramo,
} from '../src/ciudad/dia'

const h = (t: string) => {
  const [a, b] = t.split(':').map(Number)
  return a * 60 + b
}
const paso = (id: string, llega: string, sale = llega): Paso => [id, h(llega), h(sale)]

describe('el día de antes y el de después', () => {
  it('dan la vuelta a la semana', () => {
    expect([vispera(1), vispera(2), siguiente(7), siguiente(6)]).toEqual([7, 1, 1, 7])
  })
  it('las horas de más de 24 se escriben con las del reloj', () => {
    expect([hhmm(h('25:43')), hhmm(h('9:05')), hhmm(1440)]).toEqual(['01:43', '09:05', '00:00'])
  })
})

describe('abierto o cerrado', () => {
  const noche: Tramo[] = [[[1, 2, 3, 4, 5, 6, 7], h('8:00'), h('26:00')]]
  it('el lunes a la una sigue abierto por el domingo', () => {
    expect(estado(noche, false, 1, 60)).toEqual({ abierto: true, hasta: 120 })
  })
  it('sólo el viernes hasta las 26: el sábado a la 1:59 sí y a las 2:00 no', () => {
    const v: Tramo[] = [[[5], h('8:00'), h('26:00')]]
    expect(estado(v, false, 6, 119)).toEqual({ abierto: true, hasta: 120 })
    expect(estado(v, false, 6, 120)).toEqual({ abierto: false, abre: null })
    expect(estado(v, false, 5, 119)).toEqual({ abierto: false, abre: h('8:00') })
  })
  it('entre la mañana y la tarde dice a qué hora vuelve a abrir', () => {
    // Desordenados a propósito.
    const t: Tramo[] = [
      [[1], h('17:00'), h('20:00')],
      [[1], h('9:00'), h('14:00')],
    ]
    expect(estado(t, false, 1, h('14:00'))).toEqual({ abierto: false, abre: h('17:00') })
    expect(estado(t, false, 1, h('8:59'))).toEqual({ abierto: false, abre: h('9:00') })
    expect(estado(t, false, 1, h('20:00'))).toEqual({ abierto: false, abre: null })
    expect(estado(t, false, 7, h('10:00'))).toEqual({ abierto: false, abre: null })
  })
  it('las 24 horas no cierran, tengan o no otras horas al lado', () => {
    expect(estado([], true, 7, 180)).toEqual({ abierto: true, hasta: null })
  })
  it('dos tramos seguidos son uno: no cierra en medio', () => {
    const t: Tramo[] = [
      [[2], h('9:00'), h('12:00')],
      [[2], h('12:00'), h('14:00')],
    ]
    expect(estado(t, false, 2, h('11:00'))).toEqual({ abierto: true, hasta: h('14:00') })
  })
})

describe('por dónde va un viaje', () => {
  const v = [paso('a', '10:00'), paso('b', '10:10', '10:14'), paso('c', '10:20')]
  it('parado en una estación no avanza', () => {
    expect(posicion(v, h('10:12'))).toEqual({ parada: 1, avance: 0 })
    expect(posicion(v, h('10:10'))).toEqual({ parada: 1, avance: 0 })
  })
  it('entre dos, lo que toca por el tiempo', () => {
    expect(posicion(v, h('10:05'))).toEqual({ parada: 0, avance: 0.5 })
    expect(posicion(v, h('10:17'))).toEqual({ parada: 1, avance: 0.5 })
  })
  it('un minuto antes de salir y uno después de llegar, en ningún sitio', () => {
    expect(posicion(v, h('9:59'))).toBeNull()
    expect(posicion(v, h('10:21'))).toBeNull()
    expect(posicion(v, h('10:20'))).toEqual({ parada: 2, avance: 0 })
  })
})

describe('la madrugada', () => {
  const viernes = [[paso('m', '25:43'), paso('v', '26:03')]]
  it('lo que sale el viernes a las 25:43 anda el sábado a la 1:50', () => {
    expect(enMarcha([], viernes, h('1:50'))).toEqual([{ i: 0, de: 'ayer' }])
    expect(enMarcha(viernes, [], h('1:50'))).toEqual([])
  })
  it('cruzar las doce no lo hace desaparecer', () => {
    const cruza = [[paso('m', '23:55'), paso('v', '24:15')]]
    expect(enMarcha(cruza, [], 1439)).toEqual([{ i: 0, de: 'hoy' }])
    expect(enMarcha([], cruza, 0)).toEqual([{ i: 0, de: 'ayer' }])
  })
})

describe('las próximas salidas', () => {
  it('donde acaba un viaje no es una salida', () => {
    const hoy = [
      [paso('185', '10:00'), paso('186', '10:02')],
      [paso('186', '10:12'), paso('185', '10:14')],
    ]
    expect(salidas(hoy, [], '186', h('9:00'))).toEqual([h('10:12')])
  })
  it('las de anoche cuentan, en orden, y las que ya salieron no', () => {
    const hoy = [[paso('m', '6:00'), paso('v', '6:20')]]
    const ayer = [
      [paso('m', '24:55'), paso('v', '25:10')],
      [paso('m', '25:43'), paso('v', '26:03')],
      [paso('m', '23:00'), paso('v', '23:20')],
    ]
    expect(salidas(hoy, ayer, 'm', 60)).toEqual([103, 360])
  })
})
