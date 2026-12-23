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
import { TABLAS_EIEL } from '../src/scraper/eiel'
import {
  IDS_EIEL,
  consultaAutomatizadaAdmitida,
  licenciaComprobada,
  resultadosEiel,
  type EielSnapshot,
} from '../src/scraper/eiel-resultados'
import {
  PENDIENTE,
  PERMISOS,
  SIN_CONSULTA,
  SIN_LICENCIA,
  correrEiel,
  empezarPasada,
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

const pendiente = () => join(cache(), 'recalculo-pendiente')

/** Corre la orden y devuelve lo que diría su manifiesto, sin escribirlo. */
const correr = async (confirmar: boolean, permisos: PermisosEiel) => {
  const rec = empezarPasada(confirmar)
  await correrEiel({
    confirmar,
    permisos,
    rec,
    entorno: {
      raiz: join(dir, 'repo'),
      cache: cache(),
      out: out(),
      promesas: join(dir, 'promises.json'),
      pausaMs: 0,
      pedir: red as unknown as typeof fetch,
      recalcular,
    },
  })
  return rec.finish({ write: false })
}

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

  it('confirmar dice qué avance confirma: de la red y de cuándo', async () => {
    await correr(false, LOS_DOS)
    const { consultadoEl } = JSON.parse(readFileSync(avance(), 'utf8'))
    dicho = []
    await correr(true, LOS_DOS)
    expect(dicho[0]).toBe(`[eiel] se confirma el avance del ${consultadoEl}, consultado por la red`)
  })

  it('sin saber si hay veda no se pregunta ni se toca la caché', async () => {
    await correr(false, LOS_DOS)
    const antes = readFileSync(avance(), 'utf8')
    red.mockClear()
    writeFileSync(join(dir, 'promises.json'), '{')
    await expect(correr(false, LOS_DOS)).rejects.toThrow(/veda/)
    expect(red).not.toHaveBeenCalled()
    expect(readFileSync(avance(), 'utf8')).toBe(antes)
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

describe('el manifiesto dice qué pasada fue y por qué no escribió', () => {
  /** Los motivos anotados; las otras claves de `outcome` son el estado de cada página. */
  const motivos = (r: Awaited<ReturnType<typeof correr>>) =>
    Object.keys(r.manifest.outcome).filter((k) => !['con-datos', 'sin-datos'].includes(k))

  it('el modo es el del paso: confirmar no pregunta a nadie', () => {
    const modo = (c: boolean) => empezarPasada(c).finish({ write: false }).manifest
    expect(modo(false)).toMatchObject({ script: 'scrape-eiel', mode: 'fetch' })
    expect(modo(true)).toMatchObject({ script: 'scrape-eiel', mode: 'confirmar' })
  })

  it('cada negativa deja su motivo, y ninguna pasada queda descuadrada', async () => {
    const veda = (frozenUntil: string | null) =>
      writeFileSync(join(dir, 'promises.json'), JSON.stringify({ frozenUntil }))
    const pasadas: [string, Awaited<ReturnType<typeof correr>>][] = [
      ['sin-consulta', await correr(false, SIN_PREGUNTAR)],
      ['sin-licencia', await correr(true, SIN_PUBLICAR)],
      ['sin-licencia', await correr(false, SIN_PUBLICAR)],
      ['sin-confirmar', await correr(false, LOS_DOS)],
    ]
    veda('2999-01-01')
    pasadas.push(['veda', await correr(true, LOS_DOS)])
    veda(null)
    pasadas.push(['confirmado', await correr(true, LOS_DOS)])
    pasadas.push(['sin-cambios', await correr(false, LOS_DOS)])
    for (const [motivo, r] of pasadas) {
      expect(motivos(r)).toEqual([motivo])
      expect(r.manifest.outcome[motivo]).toBe(1)
      expect(r.findings, motivo).toEqual([])
    }
    // Las que se paran antes de leer no dicen haber leído nada.
    expect(pasadas.map(([, r]) => r.manifest.attempted > 0)).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
      true,
    ])
  })
})

describe('un recálculo que falla no se olvida', () => {
  const falla = () => {
    throw new Error('compute:indicadores salió con 1')
  }

  it('la marca está mientras se recalcula y se quita cuando termina', async () => {
    recalcular.mockImplementation(() => expect(existsSync(pendiente())).toBe(true))
    await correr(false, LOS_DOS)
    expect(existsSync(pendiente())).toBe(false)
    await correr(true, LOS_DOS)
    expect(recalcular).toHaveBeenCalledOnce()
    expect(existsSync(pendiente())).toBe(false)
    expect(dicho).not.toContain(`[eiel] ${PENDIENTE}`)
  })

  it('el avance siguiente lo dice, y confirmar sin cambios lo repite', async () => {
    await correr(false, LOS_DOS)
    recalcular.mockImplementationOnce(falla)
    await expect(correr(true, LOS_DOS)).rejects.toThrow(
      /eiel\.json está escrito.*npm run scrape:eiel -- --confirmar/,
    )
    expect(existsSync(out())).toBe(true)
    expect(existsSync(pendiente())).toBe(true)

    dicho = []
    const r = await correr(false, LOS_DOS)
    expect(r.manifest.outcome['sin-cambios']).toBe(1)
    expect(dicho[0]).toBe(`[eiel] ${PENDIENTE}`)
    expect(dicho.at(-1)).toMatch(/nada cambia.*rehace indicadores\.json/)
    expect(recalcular).toHaveBeenCalledOnce()

    dicho = []
    await correr(true, LOS_DOS)
    expect(dicho[0]).toBe(`[eiel] ${PENDIENTE}`)
    expect(recalcular).toHaveBeenCalledTimes(2)
    expect(existsSync(pendiente())).toBe(false)

    dicho = []
    await correr(false, LOS_DOS)
    expect(dicho).not.toContain(`[eiel] ${PENDIENTE}`)
  })

  it('no afirma que eiel.json se escribiera, ni que en veda baste con confirmar', async () => {
    // Falla la propia escritura: `out` es una carpeta que aún no existe.
    await correr(false, LOS_DOS)
    rmSync(out(), { force: true })
    const rec = empezarPasada(true)
    await expect(
      correrEiel({
        confirmar: true,
        permisos: LOS_DOS,
        rec,
        entorno: {
          raiz: join(dir, 'repo'),
          cache: cache(),
          out: join(dir, 'no-existe', 'eiel.json'),
          promesas: join(dir, 'promises.json'),
          pausaMs: 0,
          pedir: red as unknown as typeof fetch,
          recalcular,
        },
      }),
    ).rejects.toThrow(/ENOENT/)
    expect(existsSync(pendiente())).toBe(true)
    expect(existsSync(out())).toBe(false)
    dicho = []
    await correr(false, LOS_DOS)
    expect(dicho[0]).toBe(`[eiel] ${PENDIENTE}`)
    expect(PENDIENTE).not.toMatch(/eiel\.json se escribió/)
    expect(PENDIENTE).toMatch(/--confirmar.*cuando la veda termine/)
  })

  it('se dice aunque la orden se pare por falta de permiso', async () => {
    await correr(false, LOS_DOS)
    recalcular.mockImplementationOnce(falla)
    await expect(correr(true, LOS_DOS)).rejects.toThrow()
    dicho = []
    await correr(false, SIN_PREGUNTAR)
    expect(dicho).toEqual([`[eiel] ${PENDIENTE}`, `[eiel] ${SIN_CONSULTA}`])
  })
})

describe('el avance enseña por qué sale cada sitio de la lista', () => {
  it('con las páginas recién leídas, no con lo que guarda eiel.json', async () => {
    await correr(false, LOS_DOS)
    await correr(true, LOS_DOS)
    red.mockImplementation(async (url, init) => {
      const texto = await (await deFixture(url, init)).text()
      const j = JSON.parse(texto)
      for (const f of j.content) if (f.nombre === 'MAS DE BALO 1') f.estado = 'B'
      return new Response(JSON.stringify(j))
    })
    dicho = []
    await correr(false, LOS_DOS)
    const salen = dicho.filter((l) => l.includes(' sale '))
    expect(salen).toHaveLength(1)
    expect(salen[0]).toMatch(
      /PARQUE · fase 2025, .* sale «MAS DE BALO 1» .*: ya no se declara en mal estado en esa fase: consta como «Bueno»$/,
    )
  })
})
