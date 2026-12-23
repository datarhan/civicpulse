/**
 * El avance de la EIEL que lee respuestas guardadas a mano (`--de-carpeta`), para
 * cuando el ministerio no admita que un programa consulte el sitio y sí que se
 * reutilicen los datos. Mismo montaje que `eiel-orden.test.ts`, sin red: el `pedir`
 * que se le da apunta y lanza.
 *
 * El reloj está parado: la red pide hasta el año en curso, y en 2027 pediría una
 * fase más que la carpeta de esta prueba.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { formatManifest } from '../src/scraper/run-manifest'
import { TABLAS_EIEL, type TablaEiel } from '../src/scraper/eiel'
import {
  MODOS_DE_DESCARGA,
  huellaDeSnapshot,
  rechazoDeDescarga,
  rechazoDeDescargaFirmada,
  resultadosEiel,
  type EielSnapshot,
} from '../src/scraper/eiel-resultados'
import {
  DIAS_DE_DESCARGA,
  exigirSinBanderasDeNpm,
  leerArgumentos,
  listarCarpeta,
  type PeticionAMano,
} from '../scripts/lib/eiel-a-mano'
import { ficheroEiel, peticionEiel } from '../scripts/lib/eiel-fetch'
import {
  DONDE_QUEDA_QUIEN,
  SIN_LICENCIA,
  correrEiel,
  empezarPasada,
  type PermisosEiel,
} from '../scripts/lib/eiel-orden'

const AHORA = new Date('2026-12-23T10:00:00Z')
const EL = '2026-12-22'
const FASES = Array.from({ length: 11 }, (_, i) => 2016 + i)
const TODOS = TABLAS_EIEL.flatMap((t) => FASES.map((f) => ficheroEiel(t, f)))

const RESPUESTA = { donde: 'prueba', texto: 'texto de prueba', fecha: '2026-12-22' }
const FUENTE: EielSnapshot['fuente'] = {
  nombre: 'EIEL (prueba)',
  url: 'https://ejemplo.test/eiel',
  atribucion: 'Ministerio de prueba',
  licencia: 'licencia de prueba',
  licenciaComprobada: RESPUESTA,
}
/** La respuesta que hace falta este camino: reutilizar sí, programas no. */
const SOLO_REUTILIZAR: PermisosEiel = { fuente: FUENTE, consulta: null }
const NINGUNO: PermisosEiel = {
  fuente: { ...FUENTE, atribucion: null, licencia: null, licenciaComprobada: null },
  consulta: null,
}

/** La respuesta real de esa tabla y fase; las que no hay de fixture, vacías como la de 2026. */
const cuerpo = (tabla: string, fase: number | string) => {
  const ruta = (t: string, f: number | string) =>
    join(__dirname, 'fixtures', `eiel_${t}-${f}_2026-12-22.json`)
  const suya = ruta(tabla, fase)
  return readFileSync(existsSync(suya) ? suya : ruta('PARQUE', 2026), 'utf8')
}

/** Las que esa carpeta trae vacías: salen de los fixtures, no de una lista a mano. */
const VACIAS = TABLAS_EIEL.flatMap((t) =>
  FASES.filter((f) => !JSON.parse(cuerpo(t, f)).content.length).map((f) => `${t}-${f}`),
)
const VACIA = cuerpo('PARQUE', 2026)

let dir: string
let dicho: string[]
const red = vi.fn()
const recalcular = vi.fn()
const cache = () => join(dir, 'cache')
const out = () => join(dir, 'eiel.json')
const avance = () => join(cache(), 'avance.json')
const raiz = () => join(dir, 'repo')
const carpeta = () => join(dir, 'descargas')
const enCarpeta = (nombre: string) => join(carpeta(), nombre)
const veda = (frozenUntil: string | null) =>
  writeFileSync(join(dir, 'promises.json'), JSON.stringify({ frozenUntil }))

const llenarCarpeta = () => {
  for (const t of TABLAS_EIEL)
    for (const f of FASES) writeFileSync(enCarpeta(ficheroEiel(t, f)), cuerpo(t, f))
}

const peticion = (cambios: Partial<PeticionAMano> = {}): PeticionAMano => ({
  carpeta: carpeta(),
  por: 'Ana Pérez',
  el: EL,
  vacias: VACIAS,
  sinFase: [],
  ...cambios,
})
let ultima: ReturnType<typeof empezarPasada>
const correr = async (
  a: { confirmar?: boolean; aMano?: PeticionAMano | null; pedir?: unknown },
  permisos = SOLO_REUTILIZAR,
) => {
  const { confirmar = false, aMano = null } = a
  ultima = empezarPasada(confirmar, !!aMano)
  await correrEiel({
    confirmar,
    aMano,
    permisos,
    rec: ultima,
    entorno: {
      raiz: raiz(),
      cache: cache(),
      out: out(),
      promesas: join(dir, 'promises.json'),
      pausaMs: 0,
      pedir: (a.pedir ?? red) as typeof fetch,
      recalcular,
    },
  })
  return ultima.finish({ write: false })
}
const aMano = (cambios: Partial<PeticionAMano> = {}, permisos = SOLO_REUTILIZAR) =>
  correr({ aMano: peticion(cambios) }, permisos)
const escrito = (): EielSnapshot => JSON.parse(readFileSync(out(), 'utf8'))

/** Se niega por ese motivo, y no deja nada que confirmar. */
const seNiega = async (motivo: RegExp, cambios: Partial<PeticionAMano> = {}) => {
  await expect(aMano(cambios)).rejects.toThrow(motivo)
  expect(existsSync(cache())).toBe(false)
  expect(existsSync(out())).toBe(false)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: AHORA })
  dir = mkdtempSync(join(tmpdir(), 'eiel-a-mano-'))
  mkdirSync(carpeta())
  mkdirSync(raiz())
  veda(null)
  dicho = []
  recalcular.mockReset()
  red.mockReset().mockImplementation(async () => {
    throw new Error('no debía salir a la red')
  })
  vi.spyOn(console, 'log').mockImplementation((l) => void dicho.push(String(l)))
})
afterEach(() => {
  // Ninguna prueba de este fichero sale a la red, tampoco las que se niegan.
  expect(red).not.toHaveBeenCalled()
  vi.useRealTimers()
  vi.restoreAllMocks()
  rmSync(dir, { recursive: true, force: true })
})

describe('la carpeta entera', () => {
  it('prepara lo mismo que la red con las mismas respuestas, salvo cómo y cuándo', async () => {
    llenarCarpeta()
    const m = await aMano()
    const guardado = (f: string) => readFileSync(join(cache(), f), 'utf8')
    const deLaCarpeta = new Map(TODOS.map((f) => [f, guardado(f)]))
    expect(readdirSync(cache()).sort()).toEqual([...TODOS, 'avance.json'].sort())
    expect(existsSync(out())).toBe(false)
    await correr({ confirmar: true })
    const deCarpeta = escrito()

    rmSync(out())
    rmSync(cache(), { recursive: true })
    const servida = vi.fn(async (url: string, init: RequestInit) => {
      const tabla = /\/([A-Z_]+)\?/.exec(url)![1]
      return new Response(cuerpo(tabla, (init.headers as Record<string, string>).fase))
    })
    const r = await correr({ pedir: servida }, { fuente: FUENTE, consulta: RESPUESTA })
    expect(servida).toHaveBeenCalledTimes(TODOS.length)
    for (const f of TODOS) expect(guardado(f), f).toBe(deLaCarpeta.get(f))
    await correr({ confirmar: true })
    const deRed = escrito()

    // Cómo y cuándo, nunca quién: el fichero se sirve.
    expect(deCarpeta.fuente.descarga).toEqual({
      modo: MODOS_DE_DESCARGA[0],
      el: EL,
      vacias: VACIAS,
      sinFase: [],
    })
    expect(JSON.stringify(deCarpeta)).not.toContain('Pérez')
    expect(deRed.fuente).not.toHaveProperty('descarga')
    const { descarga: _d, ...fuente } = deCarpeta.fuente
    expect({ ...deCarpeta, fuente }).toEqual(deRed)
    expect(resultadosEiel(deCarpeta)).toEqual(resultadosEiel(deRed))

    // Las cuentas de la pasada son las de la red; sólo cambia el modo.
    const { mode, attempted, judged, skipped, outcome } = m.manifest
    expect(mode).toBe('a-mano')
    expect(attempted).toBe(TODOS.length)
    expect({ attempted, judged, skipped, outcome }).toEqual({
      attempted: r.manifest.attempted,
      judged: r.manifest.judged,
      skipped: r.manifest.skipped,
      outcome: r.manifest.outcome,
    })
    expect(m.findings).toEqual([])
  })

  it('el nombre queda en el manifiesto de los dos pasos, y al escribir se dice dónde está', async () => {
    llenarCarpeta()
    const uno = await aMano()
    expect(uno.manifest.por).toBe('Ana Pérez')
    expect(uno.manifest.declarado).toEqual({ el: EL, vacias: VACIAS, sinFase: [] })
    // Lo que imprime check:runs acaba en el parte de salud.
    expect(formatManifest(uno.manifest)).not.toContain('Pérez')
    dicho = []
    const dos = await correr({ confirmar: true })
    expect(dicho[0]).toMatch(
      /^\[eiel\] se confirma el avance del 2026-12-23T10:00:00\.000Z, descargado a mano el 2026-12-22$/,
    )
    expect(dos.manifest.por).toBe('Ana Pérez')
    expect(recalcular).toHaveBeenCalledTimes(1)
    expect(dos.manifest.declarado).toEqual(uno.manifest.declarado)
    expect(dicho.at(-1)).toBe(`[eiel] ${DONDE_QUEDA_QUIEN}`)
    expect(DONDE_QUEDA_QUIEN).toMatch(
      /manifiesto.*avance\.json.*historial del repositorio.*público/,
    )
    expect(DONDE_QUEDA_QUIEN).not.toContain('Pérez')
  })

  it('por la red no hay nombre ni recordatorio', async () => {
    const servida = async (url: string, init: RequestInit) =>
      new Response(
        cuerpo(/\/([A-Z_]+)\?/.exec(url)![1], (init.headers as Record<string, string>).fase),
      )
    const uno = await correr({ pedir: servida }, { fuente: FUENTE, consulta: RESPUESTA })
    const dos = await correr({ confirmar: true })
    expect(existsSync(out())).toBe(true)
    for (const { manifest } of [uno, dos]) expect(manifest.por).toBeUndefined()
    expect(dicho).not.toContain(`[eiel] ${DONDE_QUEDA_QUIEN}`)
  })

  it('el avance guarda quién y cuándo, los dice, y avisa de que una vacía no se identifica', async () => {
    llenarCarpeta()
    await aMano({ por: '  Ana   Pérez ' })
    expect(JSON.parse(readFileSync(avance(), 'utf8'))).toMatchObject({
      consultadoEl: AHORA.toISOString(),
      descarga: {
        modo: MODOS_DE_DESCARGA[0],
        por: 'Ana Pérez',
        el: EL,
        vacias: VACIAS,
        sinFase: [],
      },
    })
    expect(dicho).toContain(`[eiel] descargado a mano por Ana Pérez el ${EL}`)
    const vacias = VACIAS.length
    expect(vacias).toBeGreaterThan(0)
    expect(dicho.join('\n')).toMatch(
      new RegExp(`${vacias} respuestas vacías .* sólo lo dice el nombre`),
    )
  })

  it('hace falta hasta la fase del año en que se descargó, no la de hoy', async () => {
    llenarCarpeta()
    vi.setSystemTime(new Date('2027-01-05T10:00:00Z'))
    await aMano()
    await correr({ confirmar: true })
    expect(escrito().fases.at(-1)?.fase).toBe(2026)
    expect(escrito().generatedAt).toBe('2027-01-05T10:00:00.000Z')
  })

  it('los ficheros ocultos del sistema no estorban', async () => {
    llenarCarpeta()
    writeFileSync(enCarpeta('.DS_Store'), 'x')
    await expect(aMano()).resolves.toBeDefined()
  })
})

describe('los permisos y la veda, como en el camino de la red', () => {
  it('sin licencia el avance se lee, no se escribe, y confirmar se para', async () => {
    llenarCarpeta()
    await aMano({}, NINGUNO)
    expect(dicho.at(-1)).toBe(`[eiel] ${SIN_LICENCIA}`)
    expect(existsSync(avance())).toBe(true)
    await correr({ confirmar: true }, NINGUNO)
    expect(dicho.at(-1)).toBe(`[eiel] ${SIN_LICENCIA}`)
    expect(existsSync(out())).toBe(false)
    expect(recalcular).not.toHaveBeenCalled()
  })

  it('en veda, confirmar no escribe', async () => {
    llenarCarpeta()
    veda('2999-01-01')
    await aMano()
    const r = await correr({ confirmar: true })
    expect(r.manifest.outcome.veda).toBe(1)
    expect(dicho).not.toContain(`[eiel] ${DONDE_QUEDA_QUIEN}`)
    expect(existsSync(out())).toBe(false)
    expect(recalcular).not.toHaveBeenCalled()
  })

  it('un recálculo que falla deja su marca, y confirmar lo repite', async () => {
    llenarCarpeta()
    await aMano()
    recalcular.mockImplementationOnce(() => {
      throw new Error('compute:indicadores salió con 1')
    })
    await expect(correr({ confirmar: true })).rejects.toThrow(/compute:indicadores ha fallado/)
    expect(existsSync(join(cache(), 'recalculo-pendiente'))).toBe(true)
    await correr({ confirmar: true })
    expect(existsSync(join(cache(), 'recalculo-pendiente'))).toBe(false)
    expect(recalcular).toHaveBeenCalledTimes(2)
  })

  it('el día no se cambia entre un paso y el otro, y quién sigue siendo una persona', async () => {
    llenarCarpeta()
    await aMano()
    const a = JSON.parse(readFileSync(avance(), 'utf8'))
    const con = (descarga: unknown) => writeFileSync(avance(), JSON.stringify({ ...a, descarga }))
    con({ ...a.descarga, el: '2026-12-21' })
    await expect(correr({ confirmar: true })).rejects.toThrow(/ya no es ese avance/)
    con({ ...a.descarga, por: 'civicpulse-curator' })
    await expect(correr({ confirmar: true })).rejects.toThrow(/no se confirma: .*civicpulse/)
    expect(existsSync(out())).toBe(false)
  })
})

describe('una carpeta vacía o a medias', () => {
  const lineas = () => dicho.filter((l) => /^ {2}\S+\.json/.test(l))

  it('vacía: dice cada respuesta que hay que guardar, con su nombre, y no lee nada', async () => {
    await seNiega(new RegExp(`faltan ${TODOS.length} de ${TODOS.length} respuestas`))
    expect(lineas()).toHaveLength(TODOS.length)
    for (const t of TABLAS_EIEL)
      for (const f of FASES) {
        const linea = lineas().find((l) => l.startsWith(`  ${ficheroEiel(t, f)} `))
        expect(linea, `${t} ${f}`).toContain(peticionEiel(t, f).url)
        expect(linea).toContain(`fase: ${f}`)
      }
    // La dirección sola no identifica la respuesta: municipio y fase van en cabeceras.
    expect(dicho.join('\n')).toMatch(/ineCode: 46 · municipio: 214/)
    expect(ultima.finish({ write: false }).manifest).toMatchObject({
      attempted: 0,
      judged: 0,
      outcome: { 'carpeta-incompleta': 1 },
    })
  })

  it('a medias: sólo dice las que faltan, y no lee las que están', async () => {
    llenarCarpeta()
    rmSync(enCarpeta('PARQUE-2025.json'))
    writeFileSync(enCarpeta('PARQUE-2024.json'), 'esto no es JSON')
    await seNiega(/faltan 1 de \d+ respuestas/)
    expect(lineas()).toHaveLength(1)
    expect(lineas()[0]).toContain('PARQUE-2025.json')
  })
})

describe('lo que no vale para la salida con 1 sin preparar nada', () => {
  const conFila = (tabla: TablaEiel, fase: number, cambio: object) => {
    const j = JSON.parse(cuerpo(tabla, fase))
    Object.assign(j.content[0], cambio)
    return JSON.stringify(j)
  }
  it.each<[string, string, string, RegExp]>([
    [
      'de otro municipio',
      'PARQUE-2025.json',
      conFila('PARQUE', 2025, { mun: '215' }),
      /otro municipio/,
    ],
    [
      'de otra provincia',
      'PARQUE-2025.json',
      conFila('PARQUE', 2025, { prov: '12' }),
      /otro municipio/,
    ],
    ['de otra fase', 'PARQUE-2025.json', cuerpo('PARQUE', 2024), /es de otra fase/],
    ['de otra tabla', 'PARQUE-2025.json', cuerpo('INSTAL_DEPORTIVA', 2025), /orden_parq/],
    ['una página HTML', 'ALUMBRADO-2025.json', '<!doctype html><html></html>', /HTML/],
    ['algo que no es JSON', 'ALUMBRADO-2025.json', '{"content":[', /no es JSON/],
    ['un fichero vacío', 'ALUMBRADO-2025.json', '', /no es JSON/],
    [
      'una página a medias',
      'PARQUE-2026.json',
      VACIA.replace('"last":true', '"last":false'),
      /faltan filas.*respuesta completa.*PARQUE\?operacion=I.*fase: 2026.*página/,
    ],
    [
      'una página que cuenta más filas de las que trae',
      'PARQUE-2025.json',
      cuerpo('PARQUE', 2025).replace(/"totalElements":\d+/, '"totalElements":999'),
      /totalElements «999».*respuesta completa/,
    ],
  ])('%s', async (_caso, nombre, texto, motivo) => {
    llenarCarpeta()
    writeFileSync(enCarpeta(nombre), texto)
    await seNiega(motivo)
    await expect(aMano()).rejects.toThrow(nombre)
  })

  it.each([
    ['una tabla que no se conoce', 'PISCINA-2025.json', /«PISCINA-2025\.json».*PISCINA.*tabla/],
    ['una fase que no se pide', 'PARQUE-2015.json', /«PARQUE-2015\.json».*2015.*2016.*2026/],
    ['la fase del año siguiente', 'PARQUE-2027.json', /«PARQUE-2027\.json».*2027/],
    [
      'la copia del navegador',
      'PARQUE-2025 (1).json',
      /«PARQUE-2025 \(1\)\.json».*repet.*PARQUE-2025\.json/,
    ],
    ['la copia del Finder', 'PARQUE-2025 copia.json', /«PARQUE-2025 copia\.json».*repet/],
    ['cualquier otro fichero', 'notas.txt', /«notas\.txt»/],
  ])('%s', async (_caso, nombre, motivo) => {
    llenarCarpeta()
    writeFileSync(enCarpeta(nombre), cuerpo('PARQUE', 2025))
    await seNiega(motivo)
  })

  it('todas vacías es una lectura rota', async () => {
    for (const f of TODOS) writeFileSync(enCarpeta(f), VACIA)
    await seNiega(/vacía en todas las fases/, {
      vacias: TODOS.map((f) => f.replace('.json', '')),
    })
  })

  it('una carpeta que no existe, o que es la caché de la orden', async () => {
    await seNiega(/no existe la carpeta/, { carpeta: join(dir, 'otra') })
    llenarCarpeta()
    cpSync(carpeta(), cache(), { recursive: true })
    await expect(aMano({ carpeta: cache() })).rejects.toThrow(/caché/)
    expect(existsSync(avance())).toBe(false)
  })

  it.each([
    ['una cuenta de rol', { por: 'civicpulse-curator' }, /--descargado-por: .*no una persona/],
    ['un nombre sin apellido', { por: 'Ana' }, /--descargado-por: .*apellido/],
    ['el hueco sin rellenar', { por: '<Nombre Apellido>' }, /--descargado-por: /],
    ['un día que no existe', { el: '2026-02-30' }, /--el: .*2026-02-30/],
    ['otro formato', { el: '22/12/2026' }, /--el: /],
    ['una fecha futura', { el: '2026-12-24' }, /--el: .*futur/],
    ['una fecha vieja', { el: '2026-11-22' }, /--el: .*2026-11-22.*30 días/],
  ])('%s, antes de mirar la carpeta', async (_caso, cambios, motivo) => {
    await seNiega(motivo, cambios)
    expect(dicho).toEqual([])
  })

  it(`una descarga vale ${DIAS_DE_DESCARGA} días, el último incluido`, async () => {
    llenarCarpeta()
    // De AHORA, 23-12, al 23-11 van treinta.
    expect(DIAS_DE_DESCARGA).toBe(30)
    await expect(aMano({ el: '2026-11-23' })).resolves.toBeDefined()
  })

  it('una carpeta dentro del repositorio, también por un enlace', async () => {
    const dentro = join(raiz(), 'descargas')
    mkdirSync(dentro)
    symlinkSync(dentro, join(dir, 'enlace'))
    for (const c of [dentro, raiz(), join(dir, 'enlace')])
      await seNiega(/dentro del repositorio.*licencia/, { carpeta: c })
    // Un nombre que empieza igual no está dentro.
    cpSync(carpeta(), join(dir, 'repo-descargas'), { recursive: true })
    await seNiega(/faltan/, { carpeta: join(dir, 'repo-descargas') })
  })

  it('una marca BOM no cambia nada: la red también la quita', async () => {
    llenarCarpeta()
    writeFileSync(enCarpeta('PARQUE-2025.json'), '\uFEFF' + cuerpo('PARQUE', 2025))
    await aMano()
    expect(readFileSync(join(cache(), 'PARQUE-2025.json'), 'utf8')).toBe(cuerpo('PARQUE', 2025))
  })

  it.each([
    ['promises.json ilegible', () => writeFileSync(join(dir, 'promises.json'), '{'), /veda/],
    ['un eiel.json ilegible', () => writeFileSync(out(), '{'), /JSON/],
    ['un eiel.json de otro esquema', () => writeFileSync(out(), '{"tablas":{}}'), /./],
  ])('%s: ni la caché ni el avance de antes se tocan', async (_caso, estropear, motivo) => {
    llenarCarpeta()
    await aMano()
    const foto = () => readdirSync(cache()).map((f) => [f, readFileSync(join(cache(), f), 'utf8')])
    const antes = foto()
    const j = JSON.parse(cuerpo('PARQUE', 2025))
    j.content[0].estado = 'B'
    writeFileSync(enCarpeta('PARQUE-2025.json'), JSON.stringify(j))
    estropear()
    await expect(aMano()).rejects.toThrow(motivo)
    expect(foto()).toEqual(antes)
  })

  it('un fallo no estropea el avance que ya había', async () => {
    llenarCarpeta()
    await aMano()
    const antes = readFileSync(avance(), 'utf8')
    writeFileSync(enCarpeta('PARQUE-2025.json'), '<html>')
    await expect(aMano()).rejects.toThrow(/HTML/)
    expect(readFileSync(avance(), 'utf8')).toBe(antes)
    await correr({ confirmar: true })
    expect(existsSync(out())).toBe(true)
  })

  it('--confirmar con carpeta no corre, tampoco llamado desde dentro', async () => {
    llenarCarpeta()
    await expect(correr({ confirmar: true, aMano: peticion() })).rejects.toThrow(/--confirmar/)
    expect(existsSync(cache())).toBe(false)
  })
})

describe('la procedencia en el snapshot', () => {
  const buena = {
    modo: MODOS_DE_DESCARGA[0],
    por: 'Ana Pérez',
    el: EL,
    vacias: ['PARQUE-2016', 'ALUMBRADO-2026'],
    sinFase: [2017],
  }

  it('la que se publica no admite un nombre, ni nada más que cómo y cuándo', () => {
    const { por: _p, ...publica } = buena
    expect(rechazoDeDescarga(publica, EL)).toBeNull()
    expect(rechazoDeDescarga(buena, EL)).toMatch(/«por»/)
    expect(rechazoDeDescarga({ ...publica, nota: 'x' }, EL)).toMatch(/«nota»/)
    for (const vacias of [
      undefined,
      'PARQUE-2016',
      ['PISCINA-2016'],
      ['PARQUE-16'],
      ['PARQUE-2015'],
      ['PARQUE-2027'],
      ['PARQUE-2017'], // su fase está declarada ausente
      ['PARQUE-2016', 'PARQUE-2016'],
      [2016],
    ])
      expect(rechazoDeDescarga({ ...publica, vacias }, EL), String(vacias)).toMatch(/--vacias/)
    for (const sinFase of [undefined, 2017, ['2017'], [2015], [2027], [2017, 2017]])
      expect(rechazoDeDescarga({ ...publica, sinFase }, EL), String(sinFase)).toMatch(/--sin-fase/)
  })

  it('el validador del avance la conoce, con su nombre', () => {
    expect(rechazoDeDescargaFirmada(buena, EL)).toBeNull()
    for (const [mala, motivo] of [
      [null, /objeto/],
      [{ ...buena, modo: 'otro' }, /modo/],
      [{ ...buena, por: 'claude-opus' }, /--descargado-por/],
      [{ ...buena, el: '2026-12-23' }, /futur/],
      [{ ...buena, nota: 'x' }, /«nota»/],
    ] as const)
      expect(rechazoDeDescargaFirmada(mala, EL)).toMatch(motivo)
  })

  it('un snapshot con una procedencia rota no da resultados', async () => {
    llenarCarpeta()
    await aMano()
    await correr({ confirmar: true })
    const s = escrito()
    expect(resultadosEiel(s).items.length).toBeGreaterThan(0)
    const con = (descarga: object) =>
      ({ ...s, fuente: { ...s.fuente, descarga } }) as unknown as EielSnapshot
    // Ni un nombre válido: el fichero se sirve, y quien lo descargó no se publica.
    expect(() => resultadosEiel(con(buena))).toThrow(/fuente\.descarga: .*«por»/)
    expect(() => resultadosEiel(con({ ...s.fuente.descarga, modo: 'otro' }))).toThrow(
      /fuente\.descarga/,
    )
    // El día es parte de lo que se publica: cambiarlo es un cambio.
    const otra = con({ ...s.fuente.descarga, el: '2026-12-21' })
    expect(huellaDeSnapshot(otra)).not.toBe(huellaDeSnapshot(s))
  })
})

describe('los argumentos de la orden', () => {
  const BIEN = ['--de-carpeta', 'x', '--descargado-por', 'Ana Pérez', '--el', EL]

  it('las formas que admite', () => {
    const nada = { confirmar: false, aMano: null, listar: null }
    expect(leerArgumentos([])).toEqual(nada)
    expect(leerArgumentos(['--confirmar'])).toEqual({ ...nada, confirmar: true })
    expect(leerArgumentos(BIEN)).toEqual({
      ...nada,
      aMano: { carpeta: 'x', por: 'Ana Pérez', el: EL, vacias: [], sinFase: [] },
    })
    // En el orden de las tablas y de las fases, no en el que se teclean.
    expect(
      leerArgumentos([
        ...BIEN,
        '--vacias',
        'ALUMBRADO-2016, PARQUE-2018,PARQUE-2017',
        '--sin-fase',
        '2026,2025',
      ]).aMano,
    ).toMatchObject({
      vacias: ['PARQUE-2017', 'PARQUE-2018', 'ALUMBRADO-2016'],
      sinFase: [2025, 2026],
    })
    expect(leerArgumentos(['--de-carpeta', 'x', '--listar'])).toEqual({
      ...nada,
      listar: { carpeta: 'x', sinFase: [] },
    })
    expect(leerArgumentos(['--listar', '--de-carpeta', 'x', '--sin-fase', '2026']).listar).toEqual({
      carpeta: 'x',
      sinFase: [2026],
    })
  })

  it.each<[string, string[], RegExp]>([
    ['una errata', ['--confirmr'], /no entiendo «--confirmr»/],
    ['una errata en la carpeta', ['--de-carpet', 'x'], /no entiendo «--de-carpet»/],
    ['la forma con igual', [`--el=${EL}`], /no entiendo/],
    ['un valor suelto', [...BIEN, 'y'], /no entiendo «y»/],
    ['sin su valor, al final', BIEN.slice(0, -1), /a --el le falta su valor/],
    [
      'sin su valor, con otra detrás',
      ['--de-carpeta', ...BIEN.slice(2)],
      /a --de-carpeta le falta/,
    ],
    ['con el valor vacío', ['--de-carpeta', '', ...BIEN.slice(2)], /a --de-carpeta le falta/],
    ['sin decir quién', ['--de-carpeta', 'x', '--el', EL], /falta --descargado-por/],
    ['sin decir cuándo', BIEN.slice(0, 4), /falta --el/],
    ['quién y cuándo sin carpeta', BIEN.slice(2), /falta --de-carpeta/],
    ['repetida', [...BIEN, '--el', EL], /--el está dos veces/],
    ['una vacía sin fase', [...BIEN, '--vacias', 'PARQUE'], /--vacias: «PARQUE»/],
    ['una vacía de otra tabla', [...BIEN, '--vacias', 'PISCINA-2016'], /--vacias: «PISCINA-2016»/],
    ['una vacía dos veces', [...BIEN, '--vacias', 'PARQUE-2016,PARQUE-2016'], /dos veces/],
    ['una coma de más', [...BIEN, '--vacias', 'PARQUE-2016,'], /--vacias: «»/],
    ['una fase que no es un año', [...BIEN, '--sin-fase', '26'], /--sin-fase: «26»/],
    ['--listar sola', ['--listar'], /falta --de-carpeta/],
    ['--listar con el nombre', [...BIEN, '--listar'], /--listar/],
    [
      '--listar dos veces',
      ['--listar', '--listar', '--de-carpeta', 'x'],
      /--listar está dos veces/,
    ],
    ['--listar con --confirmar', ['--listar', '--confirmar', '--de-carpeta', 'x'], /--confirmar/],
    ['con --confirmar', [...BIEN, '--confirmar'], /--confirmar.*--de-carpeta.*dos pasos/],
    ['con --confirmar y a medias', ['--confirmar', '--el', EL], /--confirmar.*dos pasos/],
  ])('se niega: %s', (_caso, argv, motivo) => {
    expect(() => leerArgumentos(argv)).toThrow(motivo)
  })
})

describe('lo que la persona declara: respuestas vacías y fases que la página no ofrece', () => {
  const vaciar = (...nombres: string[]) => {
    for (const n of nombres) writeFileSync(enCarpeta(`${n}.json`), VACIA)
  }
  const deParque = FASES.map((f) => `PARQUE-${f}`)

  it('la carpeta de la prueba trae vacías de verdad', () => {
    expect(VACIAS.length).toBeGreaterThan(0)
    expect(VACIAS.length).toBeLessThan(TODOS.length)
    expect(VACIAS).not.toContain('PARQUE-2025')
  })

  it('PARQUE-2025 guardada vacía no convierte un 22 % en un 0 %, ni declarándola', async () => {
    llenarCarpeta()
    vaciar('PARQUE-2025')
    const motivo = /PARQUE.*fase 2025.*otras tablas.*fase 2024.*red.*revis/s
    await seNiega(motivo)
    await seNiega(motivo, { vacias: [...VACIAS, 'PARQUE-2025'] })
    await expect(correr({ confirmar: true })).rejects.toThrow(/no hay ningún avance/)
  })

  it('una tabla vacía en todas las fases se niega, declarada o no', async () => {
    llenarCarpeta()
    vaciar(...deParque)
    const motivo = /PARQUE.*vacía en todas las fases.*ninguna cifra/s
    await seNiega(motivo)
    await seNiega(motivo, { vacias: [...new Set([...VACIAS, ...deParque])] })
  })

  it('una vacía que no se declaró se niega por su nombre, también tecleada a mano', async () => {
    llenarCarpeta()
    for (const texto of [VACIA, '{"content":[],"last":true,"totalElements":0}']) {
      writeFileSync(enCarpeta('PARQUE-2023.json'), texto)
      await seNiega(/PARQUE-2023\.json.*vacía.*--vacias/s)
    }
    writeFileSync(enCarpeta('PARQUE-2023.json'), cuerpo('PARQUE', 2023))
    await seNiega(new RegExp(VACIAS[0]), { vacias: [] })
  })

  it('declarar una que trae datos, o una que no se pide, se niega', async () => {
    llenarCarpeta()
    await seNiega(/PARQUE-2025.*trae datos/, { vacias: [...VACIAS, 'PARQUE-2025'] })
    await seNiega(/--vacias: .*PARQUE-2027/, { vacias: [...VACIAS, 'PARQUE-2027'] })
  })

  it('una vacía de una fase anterior, declarada, se lee y queda dicha y publicada', async () => {
    llenarCarpeta()
    vaciar('PARQUE-2023')
    await aMano({ vacias: [...VACIAS, 'PARQUE-2023'] })
    // Una línea por fichero, debajo de su tabla.
    const i = dicho.indexOf('  PARQUE')
    expect(i).toBeGreaterThan(0)
    expect(dicho.slice(i + 1)).toContain('    PARQUE-2023.json')
    expect(dicho.filter((l) => /^ {4}\S+\.json$/.test(l))).toHaveLength(VACIAS.length + 1)
    await correr({ confirmar: true })
    expect(escrito().fuente.descarga?.vacias).toContain('PARQUE-2023')
  })

  it('una fase que la página no ofrece se declara, y entonces no se pide ni se admite', async () => {
    llenarCarpeta()
    const sin2026 = VACIAS.filter((v) => !v.endsWith('-2026'))
    await seNiega(/«ALUMBRADO-2026\.json».*--sin-fase/, { sinFase: [2026], vacias: sin2026 })
    for (const t of TABLAS_EIEL) rmSync(enCarpeta(`${t}-2026.json`))
    await seNiega(/faltan 4 de/, { vacias: sin2026 })
    await seNiega(/--vacias: .*2026/, { sinFase: [2026] })

    await aMano({ sinFase: [2026], vacias: sin2026 })
    expect(dicho.join('\n')).toMatch(/no ofrece.*2026/)
    const m = await correr({ confirmar: true })
    expect(m.manifest.declarado?.sinFase).toEqual([2026])
    expect(escrito().fuente.descarga?.sinFase).toEqual([2026])
    // Ausente no es vacía: el snapshot no dice haber consultado esa fase.
    expect(escrito().fases.at(-1)?.fase).toBe(2025)
  })

  it('--sin-fase fuera de lo que se pide', async () => {
    llenarCarpeta()
    for (const f of [2015, 2027]) await seNiega(/--sin-fase: /, { sinFase: [f] })
  })
})

describe('--listar', () => {
  const listar = (sinFase: number[] = [], c = carpeta()) =>
    listarCarpeta({
      carpeta: c,
      raiz: raiz(),
      cache: cache(),
      sinFase,
      hasta: 2026,
      pagina: FUENTE.url,
    })
  const ficheros = () => dicho.filter((l) => /^ {2}\S+\.json ←/.test(l))

  it('dice lo que falta y cómo se escribe la orden, sin leer nada ni fallar', async () => {
    await listar()
    expect(ficheros()).toHaveLength(TODOS.length)
    const todo = dicho.join('\n')
    for (const o of ['--descargado-por', '--el', '--vacias', '--sin-fase'])
      expect(todo).toContain(o)
    dicho = []
    await listar([2026])
    expect(ficheros()).toHaveLength(TODOS.length - 4)
    dicho = []
    llenarCarpeta()
    writeFileSync(enCarpeta('PARQUE-2025.json'), 'esto no es JSON')
    writeFileSync(enCarpeta('notas.txt'), 'x')
    await listar()
    expect(ficheros()).toHaveLength(0)
    expect(dicho.join('\n')).toMatch(/«notas\.txt»/)
    expect(dicho.join('\n')).toMatch(/no falta ninguna/)
    expect(existsSync(cache())).toBe(false)
  })

  it('tampoco manda a guardar dentro del repositorio', async () => {
    await expect(listar([], raiz())).rejects.toThrow(/dentro del repositorio/)
  })
})

describe('sin el «--» de npm, las opciones no llegan y la orden se niega', () => {
  it.each<[string, NodeJS.ProcessEnv, RegExp]>([
    ['--confirmar', { npm_config_confirmar: 'true' }, /npm run scrape:eiel -- --confirmar$/],
    [
      'la carpeta',
      {
        npm_config_de_carpeta: '/x y',
        npm_config_descargado_por: 'Ana Pérez',
        npm_config_el: EL,
        npm_config_vacias: 'PARQUE-2016',
        npm_config_sin_fase: '2026',
      },
      /-- --de-carpeta '\/x y' --descargado-por 'Ana Pérez' --el 2026-12-22 --vacias PARQUE-2016 --sin-fase 2026$/,
    ],
    [
      'un valor que npm soltó',
      { npm_config_de_carpeta: 'true', npm_config_listar: 'true' },
      /-- --de-carpeta <carpeta> --listar$/,
    ],
  ])('%s', (_caso, env, motivo) => {
    expect(() => exigirSinBanderasDeNpm(env)).toThrow(motivo)
    expect(() => exigirSinBanderasDeNpm(env)).toThrow(/npm se queda/)
  })

  it('con el entorno de una llamada bien hecha no dice nada', () => {
    expect(() =>
      exigirSinBanderasDeNpm({ npm_config_cache: '/x', npm_config_user_agent: 'npm', PATH: '/' }),
    ).not.toThrow()
  })
})
