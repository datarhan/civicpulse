/**
 * La orden de la EIEL de punta a punta, con el mismo montaje que usa el CLI
 * (`correrEiel`), un `fetch` de mentira y las carpetas en un sitio temporal.
 *
 * Preguntar a la fuente y publicar son dos permisos distintos: el ministerio
 * puede contestar a uno y callar en el otro.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NO_LLM_STATS, startRun } from '../src/scraper/run-manifest'
import { TABLAS_EIEL } from '../src/scraper/eiel'
import {
  IDS_EIEL,
  consultaAutomatizadaAdmitida,
  licenciaComprobada,
  resultadosEiel,
  type EielSnapshot,
} from '../src/scraper/eiel-resultados'
import {
  PERMISOS,
  SIN_CONSULTA,
  SIN_LICENCIA,
  correrEiel,
  type PermisosEiel,
} from '../scripts/lib/eiel-orden'

const RESPUESTA = { donde: 'prueba', texto: 'texto de prueba', fecha: '2026-12-22' }
const FUENTE: EielSnapshot['fuente'] = {
  nombre: 'EIEL (prueba)',
  url: 'https://ejemplo.test/eiel',
  atribucion: 'Ministerio de prueba',
  licencia: 'licencia de prueba',
  licenciaComprobada: RESPUESTA,
}
const LOS_DOS: PermisosEiel = { fuente: FUENTE, consulta: RESPUESTA }
const SIN_PUBLICAR: PermisosEiel = {
  fuente: { ...FUENTE, atribucion: null, licencia: null, licenciaComprobada: null },
  consulta: RESPUESTA,
}
const SIN_PREGUNTAR: PermisosEiel = { fuente: FUENTE, consulta: null }
const NINGUNO: PermisosEiel = { ...SIN_PUBLICAR, consulta: null }

/** Las páginas reales que hay de fixture; las demás fases, vacías como la de 2026. */
const deFixture = async (url: string, init: RequestInit): Promise<Response> => {
  const tabla = /\/([A-Z_]+)\?/.exec(url)?.[1]
  const { fase } = init.headers as Record<string, string>
  const ruta = (t: string, f: string) =>
    join(__dirname, 'fixtures', `eiel_${t}-${f}_2026-12-22.json`)
  const suya = ruta(String(tabla), fase)
  return new Response(readFileSync(existsSync(suya) ? suya : ruta('PARQUE', '2026'), 'utf8'))
}

let dir: string
let dicho: string[]
const red = vi.fn(deFixture)
const recalcular = vi.fn()
const cache = () => join(dir, 'cache')
const out = () => join(dir, 'eiel.json')
const avance = () => join(cache(), 'avance.json')

const correr = (confirmar: boolean, permisos: PermisosEiel) =>
  correrEiel({
    confirmar,
    permisos,
    rec: startRun('prueba', { getStats: () => NO_LLM_STATS }),
    entorno: {
      cache: cache(),
      out: out(),
      promesas: join(dir, 'promises.json'),
      pausaMs: 0,
      pedir: red as unknown as typeof fetch,
      recalcular,
    },
  })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'eiel-'))
  writeFileSync(join(dir, 'promises.json'), JSON.stringify({ frozenUntil: null }))
  dicho = []
  red.mockClear()
  recalcular.mockReset()
  vi.spyOn(console, 'log').mockImplementation((l) => void dicho.push(String(l)))
})
afterEach(() => {
  vi.restoreAllMocks()
  red.mockImplementation(deFixture)
  rmSync(dir, { recursive: true, force: true })
})

describe('correrEiel: dos permisos', () => {
  it('sin permisos explícitos usa las dos constantes que rellena el ministerio', () => {
    expect(PERMISOS.consulta).toBe(consultaAutomatizadaAdmitida)
    expect(PERMISOS.fuente.licenciaComprobada).toBe(licenciaComprobada)
  })

  it.each([
    ['con la licencia puesta', SIN_PREGUNTAR],
    ['sin ninguno de los dos', NINGUNO],
  ])('sin permiso para preguntar, el avance no pide nada: %s', async (_n, permisos) => {
    red.mockImplementation(async () => {
      throw new Error('no debía salir a la red')
    })
    await correr(false, permisos)
    expect(red).not.toHaveBeenCalled()
    expect(dicho).toEqual([`[eiel] ${SIN_CONSULTA}`])
    expect(readdirSync(dir)).toEqual(['promises.json'])
  })

  it('sin licencia, --confirmar se para antes de mirar la caché', async () => {
    for (const permisos of [SIN_PUBLICAR, NINGUNO]) {
      dicho = []
      await correr(true, permisos)
      expect(dicho).toEqual([`[eiel] ${SIN_LICENCIA}`])
    }
    expect(red).not.toHaveBeenCalled()
  })

  it('con permiso para preguntar y sin licencia, el avance se lee y no se escribe', async () => {
    await correr(false, SIN_PUBLICAR)
    expect(red).toHaveBeenCalled()
    expect(dicho.at(-1)).toBe(`[eiel] ${SIN_LICENCIA}`)
    expect(existsSync(avance())).toBe(true)
    expect(existsSync(out())).toBe(false)
  })
})

describe('correrEiel: el avance y su confirmación', () => {
  it('confirma lo leído sin volver a preguntar, aunque ya no se admita la consulta', async () => {
    await correr(false, LOS_DOS)
    const fases = red.mock.calls.length / TABLAS_EIEL.length
    expect(Number.isInteger(fases) && fases > 1).toBe(true)
    expect(existsSync(out())).toBe(false)
    expect(recalcular).not.toHaveBeenCalled()

    red.mockClear()
    await correr(true, SIN_PREGUNTAR)
    expect(red).not.toHaveBeenCalled()
    expect(recalcular).toHaveBeenCalledOnce()
    const escrito: EielSnapshot = JSON.parse(readFileSync(out(), 'utf8'))
    expect(escrito.generatedAt).toBe(JSON.parse(readFileSync(avance(), 'utf8')).consultadoEl)
    expect(resultadosEiel(escrito).items.map((i) => i.id)).toEqual(IDS_EIEL)
  })

  it('en veda, confirmar no escribe', async () => {
    writeFileSync(join(dir, 'promises.json'), JSON.stringify({ frozenUntil: '2999-01-01' }))
    await correr(false, LOS_DOS)
    await correr(true, LOS_DOS)
    expect(existsSync(out())).toBe(false)
    expect(recalcular).not.toHaveBeenCalled()
  })

  it('si la red cae a medias no queda ningún avance que confirmar', async () => {
    await correr(false, LOS_DOS)
    expect(existsSync(avance())).toBe(true)
    red.mockImplementationOnce(deFixture).mockImplementationOnce(async () => {
      throw new TypeError('fetch failed')
    })
    await expect(correr(false, LOS_DOS)).rejects.toThrow(/^\[eiel\] INFRAESTR_VIARIA fase \d+: /)
    expect(existsSync(avance())).toBe(false)
    await expect(correr(true, LOS_DOS)).rejects.toThrow(/no hay ningún avance/)
    expect(existsSync(out())).toBe(false)
  })
})
