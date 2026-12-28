import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { retirarCiudadIaEnDist } from '../publication-denylist.js'
import { mira } from '../scripts/check-ciudad-ia-servida'
import { ciudadIaVisible, estadoDeVeda, FICHEROS_IA } from '../src/lib/ciudad-ia-visible.js'

const AHORA = new Date('2027-01-10T12:00:00Z')

describe('si se puede enseñar la ciudad con IA', () => {
  it.each([
    ['sin veda', { frozenUntil: null }, 'no'],
    ['una veda que ya pasó', { frozenUntil: '2026-06-10' }, 'no'],
    ['una veda en marcha', { frozenUntil: '2027-06-10' }, 'si'],
    ['una veda que acaba hoy ya ha acabado', { frozenUntil: '2027-01-10' }, 'no'],
    ['una fecha que no se entiende', { frozenUntil: 'junio' }, 'no-se-sabe'],
    ['un vacío', { frozenUntil: '' }, 'no-se-sabe'],
    ['un número', { frozenUntil: 0 }, 'no-se-sabe'],
    ['la clave no está', {}, 'no-se-sabe'],
    ['no hay fichero', undefined, 'no-se-sabe'],
    ['otra cosa', 'texto', 'no-se-sabe'],
  ])('%s', (_, promesas, estado) => {
    expect(estadoDeVeda(promesas, AHORA)).toBe(estado)
    expect(ciudadIaVisible(promesas, AHORA)).toBe(estado === 'no')
  })
})

describe('lo que la compilación deja en la salida', () => {
  const dist = (promesas: string | null) => {
    const d = join(mkdtempSync(join(tmpdir(), 'ciudad-ia-')), 'data')
    mkdirSync(d)
    for (const f of FICHEROS_IA) writeFileSync(join(d, f), '{}')
    if (promesas !== null) writeFileSync(join(d, 'promises.json'), promesas)
    return d
  }
  const quedan = (d: string) => FICHEROS_IA.filter((f) => existsSync(join(d, f))).length
  const libre = '{"frozenUntil":null}'

  it('con el interruptor puesto y sin veda, los dos', async () => {
    const d = dist(libre)
    expect(await retirarCiudadIaEnDist(d, 'true', AHORA)).toEqual([])
    expect(quedan(d)).toBe(2)
  })
  it.each([
    ['sin interruptor', undefined, libre],
    ['con otra cosa en el interruptor', '1', libre],
    ['en veda', 'true', '{"frozenUntil":"2027-06-10"}'],
    ['sin promises.json', 'true', null],
    ['con un promises.json roto', 'true', '{'],
  ])('%s, ninguno', async (_, interruptor, promesas) => {
    const d = dist(promesas)
    expect(await retirarCiudadIaEnDist(d, interruptor, AHORA)).toHaveLength(2)
    expect(quedan(d)).toBe(0)
  })
  it('si uno no se puede quitar, la compilación se para', async () => {
    const d = join(mkdtempSync(join(tmpdir(), 'ciudad-ia-')), 'data')
    mkdirSync(join(d, FICHEROS_IA[0], 'dentro'), { recursive: true })
    await expect(retirarCiudadIaEnDist(d, 'false', AHORA)).rejects.toThrow(/ciudad-ia/)
  })
})

describe('mirar qué sirve el sitio', () => {
  const contesta =
    (cuerpo: string, status = 200) =>
    async () =>
      new Response(cuerpo, { status })
  const EN_VEDA = { frozenUntil: '2027-06-10' }
  it('sin veda no hay nada que mirar, y lo dice', async () => {
    const r = await mira(contesta('{}'), { frozenUntil: null }, AHORA)
    expect(r).toMatchObject({ mal: false })
    expect(r.texto).toMatch(/no hay veda/)
  })
  it('en veda, el HTML del sitio o un 404 quieren decir que no está', async () => {
    for (const c of [contesta('<!doctype html>'), contesta('', 404)])
      expect((await mira(c, EN_VEDA, AHORA)).mal).toBe(false)
  })
  it('en veda, o sin saber si la hay, un JSON servido es rojo', async () => {
    for (const p of [EN_VEDA, undefined]) {
      const r = await mira(contesta('{"version":1}'), p, AHORA)
      expect(r.mal).toBe(true)
      expect(r.texto).toMatch(/ciudad-ia\.json/)
    }
  })
  it('no poder preguntar también es rojo: no se ha comprobado', async () => {
    const cae = async () => {
      throw new Error('sin red')
    }
    for (const c of [cae, contesta('', 503)]) {
      const r = await mira(c, EN_VEDA, AHORA)
      expect(r.mal).toBe(true)
      expect(r.texto).toMatch(/no se ha podido comprobar/)
    }
  })
})
