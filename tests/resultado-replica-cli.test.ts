import { execFileSync, spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { INJECTIONS } from '../scripts/check-guards'
import { CLAVES_MINISTERIO, MINISTERIOS, RESPONDENTES } from '../src/scraper/eficiencia-finding'
import { MARCA_NADA_TODAVIA, clasificarGuarda } from '../src/scraper/health-monitor'
import { validarReplicas } from '../src/scraper/resultado-replica'
import { empaqueta } from './setup/guion-empaquetado'

/**
 * `resultado-reply` y `check:resultados-replicas`, lanzados de verdad sobre una
 * carpeta temporal con una copia del panel PUBLICADO. Ninguna prueba toca el
 * `public/data/` del repositorio.
 */
const PANEL = readFileSync(resolve('public/data/indicadores.json'), 'utf8')
const RESULTADO = (
  JSON.parse(PANEL) as {
    resultados: {
      items: {
        id: string
        servicioRelacionado: string
        periodo: string
        serie: { anio: number }[]
      }[]
    }
  }
).resultados.items[0]
const CITA = 'La cifra de este periodo no recoge todavía la última actuación.'
const ORDEN = [RESULTADO.servicioRelacionado, RESULTADO.id, RESPONDENTES[0], CITA]
const PERIODO = ['--periodo', RESULTADO.periodo]
const T = 60_000

const temporales: string[] = []
afterEach(() => {
  for (const d of temporales.splice(0)) rmSync(d, { recursive: true, force: true })
})

function carpeta(ficheros: Record<string, string> = { 'indicadores.json': PANEL }) {
  const d = mkdtempSync(join(tmpdir(), 'resultado-replica-'))
  temporales.push(d)
  mkdirSync(join(d, 'public/data'), { recursive: true })
  // La orden mira antes si hay veda; aquí no la hay (tests/replicas-en-veda.test.ts).
  writeFileSync(join(d, 'public/data/promises.json'), '{ "frozenUntil": null }')
  for (const [n, v] of Object.entries(ficheros)) writeFileSync(join(d, 'public/data', n), v)
  return d
}
const fichero = (d: string) => join(d, 'public/data/resultados-replicas.json')
const leer = (d: string) => validarReplicas(JSON.parse(readFileSync(fichero(d), 'utf8')))
const paquete = empaqueta(['scripts/reply-resultado.ts', 'scripts/check-resultados-replicas.ts'])
function lanza(guion: string, cwd: string, argv: string[] = []) {
  const r = spawnSync(process.execPath, [paquete(`scripts/${guion}`), ...argv], {
    cwd,
    encoding: 'utf8',
  })
  return { codigo: r.status, salida: `${r.stdout}${r.stderr}` }
}
const replica = (d: string, ...argv: string[]) => lanza('reply-resultado.ts', d, argv)
const comprueba = (d: string, ...argv: string[]) => lanza('check-resultados-replicas.ts', d, argv)

describe('resultado-reply', () => {
  it(
    'crea el fichero, dice lo que escribió y la siguiente sustituye',
    () => {
      const d = carpeta()
      const antiguo = String(RESULTADO.serie[0].anio)
      expect(antiguo).not.toBe(RESULTADO.periodo)
      const uno = replica(
        d,
        ...ORDEN,
        'https://ejemplo.test/nota',
        '--recibida',
        '2026-12-01',
        '--periodo',
        antiguo,
      )
      expect(uno.salida).toContain(RESULTADO.id)
      expect(uno.salida).toContain(CITA)
      expect(uno.salida).toContain('2026-12-01')
      expect(uno.codigo).toBe(0)
      expect(leer(d).items).toEqual([
        {
          servicioId: RESULTADO.servicioRelacionado,
          resultadoId: RESULTADO.id,
          from: RESPONDENTES[0],
          quote: CITA,
          sourceUrl: 'https://ejemplo.test/nota',
          receivedAt: '2026-12-01',
          periodo: antiguo,
        },
      ])

      const otra = `${CITA} Segunda versión.`
      const dos = replica(d, ...ORDEN.slice(0, 3), otra, ...PERIODO)
      expect(dos.codigo).toBe(0)
      expect(dos.salida).toContain('sustituye')
      const items = leer(d).items
      expect(items).toHaveLength(1)
      expect(items[0].quote).toBe(otra)
      // Sin --recibida es hoy, y la salida lo avisa.
      expect(dos.salida).toContain('--recibida')
      expect(comprueba(d).codigo).toBe(0)
    },
    T,
  )

  it.each([
    ['sin argumentos', [], 2, /[Uu]so/],
    ['sin cita', ORDEN.slice(0, 3), 2, /[Uu]so/],
    ['con una cita sin comillas', [...ORDEN.slice(0, 3), ...CITA.split(' ')], 2, /comillas/],
    ['con una opción desconocida', [...ORDEN, '--dry-run'], 2, /--dry-run/],
    ['con un respondente de fuera', [ORDEN[0], ORDEN[1], 'alcaldia', CITA], 2, /instituciones/],
    ['con un enlace que no lo es', [...ORDEN, 'nota.pdf', ...PERIODO], 2, /http/],
    [
      'con un ministerio sin decir cuál',
      [ORDEN[0], ORDEN[1], 'ministerio', CITA, ...PERIODO],
      2,
      new RegExp(`--ministerio.*${CLAVES_MINISTERIO.join(', ')}`),
    ],
    [
      'con un ministerio de fuera de la lista',
      [ORDEN[0], ORDEN[1], 'ministerio', CITA, ...PERIODO, '--ministerio', 'defensa'],
      2,
      /«defensa» no está/,
    ],
    [
      'con --ministerio y otro respondente',
      [...ORDEN, ...PERIODO, '--ministerio', CLAVES_MINISTERIO[0]],
      2,
      /sólo la réplica de un ministerio/,
    ],
    ['sin --periodo', ORDEN, 2, new RegExp(`--periodo.*${RESULTADO.periodo}`)],
    ['con un periodo que no tiene', [...ORDEN, '--periodo', '1999'], 2, /1999/],
    ['con un servicio que no existe', ['no-existe', ...ORDEN.slice(1)], 1, /no-existe/],
    ['con un resultado que no existe', [ORDEN[0], 'no-existe', ...ORDEN.slice(2)], 1, /no-existe/],
  ])(
    '%s no escribe nada',
    (_que, argv, codigo, motivo) => {
      const d = carpeta()
      const r = replica(d, ...argv)
      expect(r.salida).toMatch(motivo)
      expect(r.codigo).toBe(codigo)
      expect(readdirSync(join(d, 'public/data'))).not.toContain('resultados-replicas.json')
    },
    T,
  )

  it(
    'la de un ministerio se publica con cuál, y corrige una que no lo decía',
    () => {
      const clave = CLAVES_MINISTERIO[2]
      // A mano, sin su ministerio: no valida, y la orden que nombra el error la arregla.
      const coja = JSON.stringify({
        schemaVersion: 1,
        updatedAt: '2026-12-01',
        items: [
          {
            servicioId: ORDEN[0],
            resultadoId: ORDEN[1],
            from: 'ministerio',
            quote: CITA,
            receivedAt: '2026-12-01',
          },
        ],
      })
      const d = carpeta({ 'indicadores.json': PANEL, 'resultados-replicas.json': coja })
      const antes = comprueba(d)
      expect(antes.codigo).toBe(1)
      expect(antes.salida).toContain(`npm run resultado-reply -- ${ORDEN[0]} ${ORDEN[1]}`)

      const r = replica(
        d,
        ORDEN[0],
        ORDEN[1],
        'ministerio',
        CITA,
        ...PERIODO,
        '--ministerio',
        clave,
      )
      expect(r.salida).toContain(MINISTERIOS[clave])
      expect(r.codigo).toBe(0)
      expect(leer(d).items).toHaveLength(1)
      expect(leer(d).items[0].ministerio).toBe(clave)
      const despues = comprueba(d)
      expect(despues.codigo).toBe(0)
      expect(despues.salida).toContain(MINISTERIOS[clave])
    },
    T,
  )

  it(
    'con el fichero que ya había mal formado se niega y no lo pisa',
    () => {
      const roto = JSON.stringify({ schemaVersion: 1, updatedAt: '2026-12-01', items: [{}] })
      const d = carpeta({ 'indicadores.json': PANEL, 'resultados-replicas.json': roto })
      const r = replica(d, ...ORDEN)
      expect(r.codigo).toBe(1)
      expect(r.salida).toContain('items[0]')
      expect(readFileSync(fichero(d), 'utf8')).toBe(roto)
    },
    T,
  )

  it.each(['indicadores.json', 'resultados-replicas.json'])(
    'con %s roto, dice cuál es y no escribe',
    (roto) => {
      const d = carpeta({ 'indicadores.json': PANEL, [roto]: '{ roto' })
      const r = replica(d, ...ORDEN, ...PERIODO)
      expect(r.codigo).toBe(1)
      expect(r.salida).toContain(roto)
      expect(r.salida).toContain('JSON')
      expect(existsSync(fichero(d))).toBe(roto === 'resultados-replicas.json')
    },
    T,
  )

  it(
    'sin panel se niega',
    () => {
      const d = carpeta({})
      const r = replica(d, ...ORDEN)
      expect(r.codigo).toBe(1)
      expect(r.salida).toContain('indicadores.json')
      expect(existsSync(fichero(d))).toBe(false)
    },
    T,
  )
})

describe('check:resultados-replicas', () => {
  const con = (items: unknown[], panel = PANEL) =>
    carpeta({
      'indicadores.json': panel,
      'resultados-replicas.json': JSON.stringify({
        schemaVersion: 1,
        updatedAt: '2026-12-01T00:00:00.000Z',
        items,
      }),
    })
  const item = (extra = {}) => ({
    servicioId: RESULTADO.servicioRelacionado,
    resultadoId: RESULTADO.id,
    from: RESPONDENTES[0],
    quote: CITA,
    receivedAt: '2026-12-01',
    periodo: RESULTADO.periodo,
    ...extra,
  })

  /** Una carpeta que es un repositorio con un commit, y su git sin la configuración ajena. */
  function repositorio() {
    const d = carpeta()
    const env: NodeJS.ProcessEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' }
    for (const k of ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE']) delete env[k]
    const git = (...a: string[]) =>
      execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@x', ...a], { cwd: d, env })
    git('init', '-q')
    git('commit', '-q', '--allow-empty', '-m', 'x')
    return { d, git }
  }

  it(
    'sin fichero, y sin haberlo tenido nunca: «sin réplicas todavía», ni limpia ni sin comprobar',
    () => {
      const { codigo, salida } = comprueba(repositorio().d)
      expect(codigo).toBe(0)
      expect(salida).toContain(MARCA_NADA_TODAVIA)
      expect(clasificarGuarda(codigo, salida).desenlace).toBe('nada-todavia')
    },
    T,
  )

  it(
    'sin fichero pero con git que lo conoce: rojo, se haya comiteado el borrado o no',
    () => {
      const { d, git } = repositorio()
      writeFileSync(fichero(d), '{}')
      git('add', '.')
      git('commit', '-q', '-m', 'réplica')
      rmSync(fichero(d))
      const sinComitear = comprueba(d)
      git('commit', '-q', '-a', '-m', 'borrada')
      for (const { codigo, salida } of [sinComitear, comprueba(d)]) {
        expect(salida).toContain('había réplicas publicadas')
        expect(clasificarGuarda(codigo, salida).desenlace).toBe('fallo')
      }
    },
    T,
  )

  it(
    'sin fichero y sin historia de git que mirar: sin comprobar, no «todavía»',
    () => {
      const { d } = repositorio()
      const somero = carpeta()
      execFileSync('git', ['clone', '-q', '--depth', '1', `file://${d}`, join(somero, 'clon')])
      for (const donde of [carpeta(), join(somero, 'clon')]) {
        const { codigo, salida } = comprueba(donde)
        expect(codigo).toBe(0)
        expect(clasificarGuarda(codigo, salida).desenlace).toBe('sin-comprobar')
      }
    },
    T,
  )

  it(
    'con el fichero vacío de réplicas, sin comprobar',
    () => {
      const { codigo, salida } = comprueba(con([]))
      expect(codigo).toBe(0)
      expect(clasificarGuarda(codigo, salida).desenlace).toBe('sin-comprobar')
    },
    T,
  )

  it(
    'una que casa y una huérfana se dicen por separado, y sale 1',
    () => {
      const { codigo, salida } = comprueba(con([item(), item({ resultadoId: 'ya-no-existe' })]))
      expect(codigo).toBe(1)
      expect(salida).toContain('1 con su resultado')
      expect(salida).toContain('1 sin resultado')
      expect(salida).toContain('ya-no-existe')
    },
    T,
  )

  it(
    'todas casan: sale 0; con la cifra ya en otro periodo, lo avisa',
    () => {
      const { codigo, salida } = comprueba(con([item({ periodo: '1999' })]))
      expect(codigo).toBe(0)
      expect(clasificarGuarda(codigo, salida).desenlace).toBe('limpia')
      expect(salida).toContain('1999')
      expect(salida).toContain(RESULTADO.periodo)
    },
    T,
  )

  it.each([
    ['un fichero que no valida', () => con([item({ from: 'alcaldia' })]), /from/],
    ['un panel sin resultados que cotejar', () => con([item()], '{}'), /no pude leer/],
    [
      'un JSON roto',
      () => carpeta({ 'indicadores.json': PANEL, 'resultados-replicas.json': '{' }),
      /resultados-replicas\.json.*JSON/,
    ],
  ])(
    '%s sale 1',
    (_que, monta, motivo) => {
      const { codigo, salida } = comprueba(monta())
      expect(codigo).toBe(1)
      expect(salida).toMatch(motivo)
    },
    T,
  )

  it(
    'la inyección de check:guards la hace saltar, y sin ella estaba en verde',
    () => {
      const inj = INJECTIONS.find((i) => i.guard === 'check:resultados-replicas')!
      const d = con([item()])
      expect(comprueba(d).codigo).toBe(0)
      const ruta = join(d, inj.file)
      writeFileSync(ruta, inj.corrupt(readFileSync(ruta, 'utf8')))
      const { codigo, salida } = comprueba(d)
      expect(codigo).toBe(1)
      expect(salida).toContain('1 sin resultado')
    },
    T,
  )

  it('corre en la nocturna y en el parte de salud', () => {
    for (const f of ['scripts/scrape-all.sh', 'scripts/monitor-health.ts'])
      expect(readFileSync(resolve(f), 'utf8'), f).toMatch(
        /^\s*(if ! npm run |')check:resultados-replicas/m,
      )
  })

  it(
    'una opción desconocida se rechaza',
    () => {
      expect(comprueba(carpeta(), '--jsn').codigo).toBe(2)
    },
    T,
  )
})
