import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { DONDE } from '../src/ciudad/donde'

const lee = (f: string) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'))

describe('dónde se ve cada servicio', () => {
  it('decide sobre los servicios que hay, ni uno más ni uno menos', () => {
    const ids = lee('ejecucion-programas.json').servicios.lista.map((s: { id: string }) => s.id)
    expect(ids).toHaveLength(15)
    expect(Object.keys(DONDE).sort()).toEqual([...ids].sort())
  })

  it('un servicio con lugares tiene alguno comprobado, y ningún lugar se queda sin salir', () => {
    const conSitio = new Set(
      lee('ciudad/lugares.json').lugares.map((l: { servicio: string }) => l.servicio),
    )
    const dicen = Object.keys(DONDE).filter((k) => DONDE[k] === 'lugares')
    expect(dicen.sort()).toEqual([...conSitio].sort())
  })
})
