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
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TABLAS_EIEL, type TablaEiel } from '../src/scraper/eiel'
import {
  MODOS_DE_DESCARGA,
  huellaDeSnapshot,
  rechazoDeDescarga,
  rechazoDeDescargaFirmada,
  resultadosEiel,
  type EielSnapshot,
} from '../src/scraper/eiel-resultados'
import { leerArgumentos, type PeticionAMano } from '../scripts/lib/eiel-a-mano'
import { ficheroEiel, peticionEiel } from '../scripts/lib/eiel-fetch'
import {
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

let dir: string
let dicho: string[]
const red = vi.fn()
const recalcular = vi.fn()
const cache = () => join(dir, 'cache')
const out = () => join(dir, 'eiel.json')
const avance = () => join(cache(), 'avance.json')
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
    expect(deCarpeta.fuente.descarga).toEqual({ modo: MODOS_DE_DESCARGA[0], el: EL })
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

  it('el nombre queda en el manifiesto de los dos pasos, y al escribir se recuerda el commit', async () => {
    llenarCarpeta()
    const uno = await aMano()
    expect(uno.manifest.por).toBe('Ana Pérez')
    expect(dicho.join('\n')).not.toMatch(/commit/)
    const dos = await correr({ confirmar: true })
    expect(dos.manifest.por).toBe('Ana Pérez')
    expect(recalcular).toHaveBeenCalledTimes(1)
    expect(dicho.at(-1)).toMatch(/mensaje del commit .*Ana Pérez.*2026-12-22/)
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
    expect(dicho.join('\n')).not.toMatch(/commit/)
  })

  it('el avance guarda quién y cuándo, los dice, y avisa de que una vacía no se identifica', async () => {
    llenarCarpeta()
    await aMano({ por: '  Ana   Pérez ' })
    expect(JSON.parse(readFileSync(avance(), 'utf8'))).toMatchObject({
      consultadoEl: AHORA.toISOString(),
      descarga: { modo: MODOS_DE_DESCARGA[0], por: 'Ana Pérez', el: EL },
    })
    expect(dicho).toContain(`[eiel] descargado a mano por Ana Pérez el ${EL}`)
    const vacias = TODOS.filter((f) => JSON.parse(readFileSync(enCarpeta(f), 'utf8')).empty).length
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
    // Sin nada escrito no hay commit del que avisar.
    expect(dicho.join('\n')).not.toMatch(/commit/)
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
  const VACIA = cuerpo('PARQUE', 2026)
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
      /faltan filas/,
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
    await seNiega(/ninguna fase de ninguna tabla trae datos/)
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
    ['una fecha anterior a la primera fase', { el: '2015-06-01' }, /--el: .*2016/],
  ])('%s, antes de mirar la carpeta', async (_caso, cambios, motivo) => {
    await seNiega(motivo, cambios)
    expect(dicho).toEqual([])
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
  const buena = { modo: MODOS_DE_DESCARGA[0], por: 'Ana Pérez', el: EL }

  it('la que se publica no admite un nombre, ni nada más que cómo y cuándo', () => {
    const { por: _p, ...publica } = buena
    expect(rechazoDeDescarga(publica, EL)).toBeNull()
    expect(rechazoDeDescarga(buena, EL)).toMatch(/«por»/)
    expect(rechazoDeDescarga({ ...publica, nota: 'x' }, EL)).toMatch(/«nota»/)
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
    expect(() => resultadosEiel(con({ modo: 'otro', el: EL }))).toThrow(/fuente\.descarga/)
    // El día es parte de lo que se publica: cambiarlo es un cambio.
    const otra = con({ modo: buena.modo, el: '2026-12-21' })
    expect(huellaDeSnapshot(otra)).not.toBe(huellaDeSnapshot(s))
  })
})

describe('los argumentos de la orden', () => {
  const BIEN = ['--de-carpeta', 'x', '--descargado-por', 'Ana Pérez', '--el', EL]

  it('las tres formas que admite', () => {
    expect(leerArgumentos([])).toEqual({ confirmar: false, aMano: null })
    expect(leerArgumentos(['--confirmar'])).toEqual({ confirmar: true, aMano: null })
    expect(leerArgumentos(BIEN)).toEqual({
      confirmar: false,
      aMano: { carpeta: 'x', por: 'Ana Pérez', el: EL },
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
    ['con --confirmar', [...BIEN, '--confirmar'], /--confirmar.*--de-carpeta.*dos pasos/],
    ['con --confirmar y a medias', ['--confirmar', '--el', EL], /--confirmar.*dos pasos/],
  ])('se niega: %s', (_caso, argv, motivo) => {
    expect(() => leerArgumentos(argv)).toThrow(motivo)
  })
})
