/**
 * En periodo electoral no se publica ninguna réplica: /aviso-legal lo dice
 * («Todo el proceso se detiene durante el periodo electoral»), y hasta el
 * 22-12-2026 ninguna orden de réplica miraba `frozenUntil`.
 *
 * Las órdenes salen de package.json (`reply` y todo lo que acaba en `-reply`):
 * una nueva que no esté en la tabla rompe la prueba. Cada una se lanza de verdad
 * en una carpeta temporal con una copia de los datos publicados, nunca sobre el
 * `public/data/` del repositorio. Y cada una lleva su control: la misma orden,
 * sin veda, publica. Sin él, una negativa por otra causa pasaría por la veda.
 *
 * Al final, los workflows que las llaman: quien envió la réplica tiene que leer
 * que espera al fin del periodo, no que «el validador la rechazó».
 */
import { execFileSync, spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { SALIDA_VEDA } from '../scripts/lib/veda'
import { RESPONDENTES } from '../src/scraper/eficiencia-finding'
import { SPEAKER_GROUPS } from '../src/scraper/pleno-votes'
import { ALLOWED_PARTIES } from '../src/scraper/promises'
import { RESPONSE_BLOCS } from '../src/scraper/journalist'
import { TSX_DIRECTO } from './setup/tsx-directo'
import { ficheros, leer } from './setup/workflows.js'

const RAIZ = resolve(__dirname, '..')
const SCRIPTS = (
  JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')) as {
    scripts: Record<string, string>
  }
).scripts
const datos = (f: string): any => JSON.parse(readFileSync(join(RAIZ, 'public/data', f), 'utf8'))

const CITA = 'Una respuesta literal de prueba, con más de veinte caracteres.'
const HASTA = '2999-06-06'
const RESULTADO = datos('indicadores.json').resultados.items[0]

interface Caso {
  /** El fichero que la orden escribe. */
  escribe: string
  /** Lo demás que lee. */
  lee?: string[]
  argv: string[]
}

const TABLA: Record<string, Caso> = {
  reply: {
    escribe: 'promises.json',
    argv: [datos('promises.json').items[0].id, ALLOWED_PARTIES[0], CITA],
  },
  'queja-reply': {
    escribe: 'quejas-responses.json',
    argv: ['Q-ABC12301', 'Concejalía de prueba', 'Firmante de prueba', CITA],
  },
  'finding-reply': {
    escribe: 'pleno-findings.json',
    argv: [datos('pleno-findings.json').items[0].id, SPEAKER_GROUPS[0], CITA],
  },
  'competencia-reply': {
    escribe: 'competencias.json',
    argv: [
      '--oficial',
      datos('competencias.json').asignaciones.find((a: { oficial?: string }) => a.oficial).oficial,
      '--fecha',
      '2026-09-01',
      '--texto',
      'texto.txt',
    ],
  },
  'journalist-reply': {
    escribe: 'journalist-reports.json',
    argv: [datos('journalist-reports.json').items[0].id, RESPONSE_BLOCS[0], CITA],
  },
  'indicador-reply': {
    escribe: 'eficiencia-findings.json',
    argv: [datos('eficiencia-findings.json').items[0].id, RESPONDENTES[0], CITA],
  },
  'resultado-reply': {
    escribe: 'resultados-replicas.json',
    lee: ['indicadores.json'],
    argv: [
      RESULTADO.servicioRelacionado,
      RESULTADO.id,
      RESPONDENTES[0],
      CITA,
      '--periodo',
      RESULTADO.periodo,
    ],
  },
}

const guionDe = (orden: string) => SCRIPTS[orden].match(/scripts\/\S+\.ts/)![0]
const temporales: string[] = []
afterEach(() => {
  for (const d of temporales.splice(0)) rmSync(d, { recursive: true, force: true })
})

function carpeta(): string {
  // La ruta real: en macOS tmpdir() es un enlace, y `journalist-reply` sólo se
  // ejecuta si la ruta con que se lanza es la del módulo.
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'replica-veda-')))
  temporales.push(d)
  mkdirSync(join(d, 'public/data'), { recursive: true })
  writeFileSync(join(d, 'texto.txt'), CITA)
  return d
}

/** `frozenUntil` undefined: promises.json ilegible. */
function monta(caso: Caso, frozenUntil: string | null | undefined): string {
  const d = carpeta()
  for (const f of [caso.escribe, ...(caso.lee ?? [])]) {
    const de = join(RAIZ, 'public/data', f)
    if (existsSync(de)) copyFileSync(de, join(d, 'public/data', f))
  }
  writeFileSync(
    join(d, 'public/data/promises.json'),
    frozenUntil === undefined
      ? '{ ilegible'
      : JSON.stringify({ ...datos('promises.json'), frozenUntil }),
  )
  return d
}

/**
 * Lanza una copia del guion desde la carpeta: `reply` lee sus datos desde la
 * carpeta del script y no desde la de trabajo.
 */
function lanza(guion: string, d: string, argv: string[]) {
  mkdirSync(join(d, 'scripts'))
  copyFileSync(join(RAIZ, guion), join(d, guion))
  symlinkSync(join(RAIZ, 'scripts/lib'), join(d, 'scripts/lib'), 'dir')
  symlinkSync(join(RAIZ, 'src'), join(d, 'src'), 'dir')
  copyFileSync(join(RAIZ, 'package.json'), join(d, 'package.json'))
  const r = spawnSync(process.execPath, [...TSX_DIRECTO, join(d, guion), ...argv], {
    cwd: d,
    encoding: 'utf8',
  })
  return { codigo: r.status, salida: `${r.stdout}${r.stderr}` }
}

const contenido = (d: string, f: string) => {
  const p = join(d, 'public/data', f)
  return existsSync(p) ? readFileSync(p, 'utf8') : null
}
const T = 60_000

it('la tabla tiene todas las órdenes de réplica de package.json', () => {
  const ordenes = Object.keys(SCRIPTS).filter((s) => /(^|-)reply$/.test(s))
  expect(ordenes.length).toBeGreaterThanOrEqual(7)
  expect(Object.keys(TABLA).sort()).toEqual(ordenes.sort())
})

describe.each(Object.entries(TABLA))('%s', (orden, caso) => {
  const con = (frozenUntil: string | null | undefined) => {
    const d = monta(caso, frozenUntil)
    const antes = contenido(d, caso.escribe)
    const r = lanza(guionDe(orden), d, caso.argv)
    return { ...r, antes, despues: contenido(d, caso.escribe) }
  }

  it(
    'en veda se niega, dice hasta cuándo y no toca su fichero',
    () => {
      const { codigo, salida, antes, despues } = con(HASTA)
      expect(salida).toContain(`periodo electoral (LOREG) hasta ${HASTA}`)
      expect(salida).toContain(`[${orden}]`)
      expect(codigo).toBe(SALIDA_VEDA)
      expect(despues).toBe(antes)
    },
    T,
  )

  it(
    'sin poder leer si hay veda, tampoco publica',
    () => {
      const { codigo, salida, antes, despues } = con(undefined)
      expect(salida).toContain('para saber si hay veda electoral')
      expect(codigo).toBe(1)
      expect(despues).toBe(antes)
    },
    T,
  )

  it(
    'sin veda publica, como siempre',
    () => {
      const { codigo, salida, antes, despues } = con(null)
      expect(codigo, salida).toBe(0)
      expect(despues).not.toBe(antes)
      expect(despues).toContain(CITA)
    },
    T,
  )
})

describe('opinion replica', () => {
  // La octava vía de réplica no es una orden propia, sino una de `opinion`.
  it.each([
    ['en veda se niega antes de leer las opiniones', HASTA, SALIDA_VEDA, 'periodo electoral'],
    // Sin veda llega a leer su fichero, que aquí no existe.
    ['sin veda sigue adelante', null, 1, 'no existe opiniones-editor.json'],
  ])(
    '%s',
    (_que, frozenUntil, codigo, mensaje) => {
      const d = monta({ escribe: 'no-esta.json', argv: [] }, frozenUntil)
      const r = lanza('scripts/opinion.ts', d, [
        'replica',
        'una-opinion',
        '--autor',
        'Alguien',
        '--texto-de',
        'texto.txt',
      ])
      expect(r.salida).toContain(mensaje)
      expect(r.codigo).toBe(codigo)
    },
    T,
  )
})

describe('los workflows que publican réplicas', () => {
  /** El `run:` de cada paso que llama a una orden de réplica. */
  const pasos = ficheros().flatMap((f: string) => {
    const texto = leer(f)
    return [...texto.matchAll(/^( +)run: \|\n((?:\1 +.*\n|\s*\n)+)/gm)]
      .map((m) => ({ fichero: f, guion: m[2] }))
      .filter((p) => /npm run \S*reply --/.test(p.guion))
  })

  it('encuentra los cinco', () => {
    expect(pasos.map((p: { fichero: string }) => p.fichero).sort()).toEqual([
      'ingest-eficiencia-responses.yml',
      'ingest-finding-responses.yml',
      'ingest-journalist-responses.yml',
      'ingest-queja-responses.yml',
      'ingest-resultado-responses.yml',
    ])
  })

  /** Ejecuta el paso con un `npm` que sale con `codigo` y un `gh` que apunta. */
  function ejecuta(guion: string, codigo: number, url: string) {
    const d = carpeta()
    const bin = join(d, 'bin')
    mkdirSync(bin)
    const log = join(d, 'gh.log')
    writeFileSync(join(bin, 'npm'), `#!/bin/sh\nexit ${codigo}\n`, { mode: 0o755 })
    writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho "$@" >> "${log}"\n`, { mode: 0o755 })
    const campos = join(d, 'fields')
    writeFileSync(campos, ['Q-ABC12301', 'Rol', 'Firma', CITA, url].map((c) => `${c}\0`).join(''))
    const r = spawnSync('bash', ['-c', guion.replaceAll('/tmp/fields', campos)], {
      cwd: RAIZ,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`,
        ISSUE_NUMBER: '7',
        FINDING_ID: 'x',
        REPORT_ID: 'x',
        PARTY: 'x',
        FROM: 'x',
        RESPONDENTE: 'x',
        MINISTERIO: '',
        SERVICIO_ID: 'x',
        RESULTADO_ID: 'x',
        PERIODO: 'x',
        RECIBIDA: '2026-12-01',
        NOMBRE: '',
        QUOTE: CITA,
        SOURCE_URL: url,
      },
    })
    return { codigo: r.status, comentarios: existsSync(log) ? readFileSync(log, 'utf8') : '' }
  }

  describe.each(pasos.map((p: { fichero: string; guion: string }) => [p.fichero, p.guion]))(
    '%s',
    (_fichero, guion) => {
      // Con enlace y sin él: dos de los cinco llaman a la orden en dos ramas.
      it.each(['https://ejemplo.test/nota', ''])('enlace «%s»', (url) => {
        const veda = ejecuta(guion, SALIDA_VEDA, url)
        expect(veda.comentarios).toContain('issue comment 7')
        expect(veda.comentarios).toContain('periodo electoral')
        expect(veda.comentarios).not.toContain(':x:')
        // Tiene que parar el workflow: el paso siguiente cierra el issue y dice
        // «Réplica publicada».
        expect(veda.codigo).not.toBe(0)

        const rechazo = ejecuta(guion, 1, url)
        expect(rechazo.comentarios).toContain(':x:')
        expect(rechazo.comentarios).not.toContain('periodo electoral')
        expect(rechazo.codigo).not.toBe(0)

        const bien = ejecuta(guion, 0, url)
        expect(bien).toEqual({ codigo: 0, comentarios: '' })
      })
    },
  )

  it('npm run conserva el código de salida de la orden', () => {
    const d = carpeta()
    writeFileSync(
      join(d, 'package.json'),
      JSON.stringify({ scripts: { x: `exit ${SALIDA_VEDA}` } }),
    )
    let codigo = 0
    try {
      execFileSync('npm', ['run', 'x'], { cwd: d, stdio: 'ignore' })
    } catch (e) {
      codigo = (e as { status: number }).status
    }
    expect(codigo).toBe(SALIDA_VEDA)
  })
})
