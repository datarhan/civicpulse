/**
 * En periodo electoral no se publica ninguna réplica: /aviso-legal lo dice
 * («Todo el proceso se detiene durante el periodo electoral»), y hasta el
 * 22-12-2026 ninguna orden de réplica miraba `frozenUntil`.
 *
 * Las órdenes salen del registro (`ORDENES_DE_REPLICA`), y el registro se coteja
 * con lo que hay: quién para por la veda a través de él, qué guion escribe una
 * réplica y qué orden de package.json habla de réplicas. Una nueva que no esté
 * rompe la prueba. Cada una se lanza de verdad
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
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import {
  NO_PUBLICAN_REPLICA,
  ORDENES_DE_REPLICA,
  diaDeReplica,
  enlaceDeFuente,
  enLinea,
  renglones,
} from '../scripts/lib/ordenes-replica'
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

/** Las que son una opción de otra orden: sus argumentos y qué fichero echan en falta. */
const OPCIONES: Record<string, { argv: string[]; sinFichero: string }> = {
  'opinion replica': {
    argv: ['replica', 'una-opinion', '--autor', 'Alguien', '--texto-de', 'texto.txt'],
    sinFichero: 'no existe opiniones-editor.json',
  },
  'roster-correction --reply': {
    argv: ['--reply', '--from-file', 'texto.txt'],
    sinFichero: 'no hay fichero de correcciones',
  },
}

describe('el registro de órdenes de réplica', () => {
  const registro = Object.entries(ORDENES_DE_REPLICA)
  const guiones = readdirSync(join(RAIZ, 'scripts'), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|mjs|js)$/.test(f))
    .map((f) => ({ f: `scripts/${f}`, texto: readFileSync(join(RAIZ, 'scripts', f), 'utf8') }))
  const registrados = [...new Set(registro.map(([, o]) => o.guion as string))].sort()

  it('se prueban todas: las que son opción de otra orden, en su propio bloque', () => {
    expect([...Object.keys(TABLA), ...Object.keys(OPCIONES)].sort()).toEqual(
      registro.map(([k]) => k).sort(),
    )
    for (const [k, caso] of Object.entries(TABLA))
      expect(caso.escribe).toBe(ORDENES_DE_REPLICA[k as keyof typeof ORDENES_DE_REPLICA].escribe)
  })

  it('cada guion que para por la veda está, y cada uno del registro para', () => {
    const paran = guiones
      .filter((g) => /^\s*pararReplicaEnVeda\(/m.test(g.texto))
      .map((g) => g.f)
      .sort()
    expect(paran).toEqual(registrados)
    for (const [orden, { guion }] of registro)
      expect(guiones.find((g) => g.f === guion)!.texto).toContain(`pararReplicaEnVeda('${orden}'`)
  })

  it('cada guion que escribe una réplica está', () => {
    // Por lo que hace: escribe un fichero y pone en él una `response`, una réplica
    // de competencias o de opinión, o una respuesta a una queja.
    const PONE =
      /\bresponse(?::| =|: [^=\n]+ =) \{|\breplicas: \[|replicarOpinion\(|addReplica\(|incorporarReplica\(|QuejaResponseItem = \{/
    const escriben = guiones
      .filter((g) => /\b(writeFile|writeFileSync|writeSnapshot|escribir)\(/.test(g.texto))
      .filter((g) => PONE.test(g.texto))
      .map((g) => g.f)
      .sort()
    expect(escriben).toEqual(registrados)
  })

  it('cada orden de package.json que habla de réplicas está, o dice por qué no publica', () => {
    const hablan = Object.keys(SCRIPTS).filter((s) => /repl(y|ica)/i.test(s))
    const conocidas = [...Object.keys(TABLA), ...Object.keys(NO_PUBLICAN_REPLICA)]
    expect(hablan.sort()).toEqual(conocidas.sort())
    for (const orden of Object.keys(TABLA))
      expect(guionDe(orden)).toBe(
        ORDENES_DE_REPLICA[orden as keyof typeof ORDENES_DE_REPLICA].guion,
      )
  })
})

describe('lo que leen igual todas', () => {
  it('el día es el de Madrid, también cuando en UTC es todavía ayer', () => {
    expect(diaDeReplica(undefined, new Date('2026-12-22T23:30:00Z'))).toBe('2026-12-23')
    expect(diaDeReplica('2026-04-20')).toBe('2026-04-20')
    for (const malo of ['ayer', '2026-02-30', 'https://ejemplo.test'])
      expect(() => diaDeReplica(malo), malo).toThrow(/no es una fecha/)
    for (const { guion } of Object.values(ORDENES_DE_REPLICA))
      expect(readFileSync(join(RAIZ, guion), 'utf8')).not.toMatch(/respondedAt.*toISOString/)
  })

  it('un enlace es un enlace http(s), o nada', () => {
    expect(enlaceDeFuente('')).toBeUndefined()
    expect(enlaceDeFuente(' https://ejemplo.test/a ')).toBe('https://ejemplo.test/a')
    for (const malo of ['2026-04-20', 'ftp://x', 'https://a b', 'javascript:x'])
      expect(() => enlaceDeFuente(malo), malo).toThrow(/no es un enlace/)
  })

  it('ningún texto ajeno deja en la salida una orden de Actions', () => {
    for (const salto of ['\n', '\r', '\r\n', '\u2028'])
      expect(renglones(`a${salto}::error::x ##[error]y`)).toBe('| a\n| : :error: :x ## [error]y')
    expect(enLinea('a\n::error::x\u2029##[error]y')).toBe('a : :error: :x ## [error]y')
  })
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
    'una cita con órdenes para Actions no deja ninguna en la salida',
    () => {
      const hostil = `${CITA}\n::error file=x::falso\r  ::warning::falso\n##[error]falso\u2028::stop-commands::x`
      for (const cita of [hostil, '::error::corta']) {
        const d = monta(caso, null)
        writeFileSync(join(d, 'texto.txt'), cita)
        const { salida } = lanza(
          guionDe(orden),
          d,
          caso.argv.map((a) => (a === CITA ? cita : a)),
        )
        expect(salida).not.toMatch(/::|##\[/)
      }
    },
    T,
  )

  it(
    'una fecha en el sitio del enlace se rechaza, y no se publica nada',
    () => {
      const d = monta(caso, null)
      const antes = contenido(d, caso.escribe)
      const enlace = orden === 'competencia-reply' ? ['--url', '2020-01-01'] : ['2020-01-01']
      const { codigo, salida } = lanza(guionDe(orden), d, [...caso.argv, ...enlace])
      expect(salida).toContain('«2020-01-01» no es un enlace http(s)')
      expect(codigo).toBe(2)
      expect(contenido(d, caso.escribe)).toBe(antes)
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

describe.each(Object.entries(OPCIONES))('%s', (orden, { argv, sinFichero }) => {
  it.each([
    ['en veda se niega antes de leer su fichero', HASTA, SALIDA_VEDA, 'periodo electoral'],
    // Sin veda llega a leerlo, y aquí no existe.
    ['sin veda sigue adelante', null, 1, sinFichero],
  ])(
    '%s',
    (_que, frozenUntil, codigo, mensaje) => {
      const d = monta({ escribe: 'no-esta.json', argv: [] }, frozenUntil)
      const { guion } = ORDENES_DE_REPLICA[orden as keyof typeof ORDENES_DE_REPLICA]
      const r = lanza(guion, d, argv)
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
      .filter((p) => /npm run --silent \S*reply --/.test(p.guion))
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
    writeFileSync(join(bin, 'npm'), `#!/bin/sh\necho ::error::de la orden\nexit ${codigo}\n`, {
      mode: 0o755,
    })
    writeFileSync(join(bin, 'gh'), `#!/bin/sh\necho "$@" >> "${log}"\n`, { mode: 0o755 })
    const r = spawnSync('bash', ['-c', guion], {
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
        QID: 'Q-ABC12301',
        ROLE: 'Rol',
        FIRMANTE: 'Firma',
        TEXT: CITA,
        URL: url,
        QUOTE: CITA,
        SOURCE_URL: url,
      },
    })
    return {
      codigo: r.status,
      salida: r.stdout,
      comentarios: existsSync(log) ? readFileSync(log, 'utf8') : '',
    }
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

        // Actions deja de obedecer antes de la salida de la orden y vuelve después.
        const [, marca] = rechazo.salida.match(/^::stop-commands::(\S+)$/m)!
        expect(rechazo.salida.trim().split('\n')).toEqual([
          `::stop-commands::${marca}`,
          '::error::de la orden',
          `::${marca}::`,
        ])
        expect(veda.salida).not.toContain(marca)

        const bien = ejecuta(guion, 0, url)
        expect(bien).toMatchObject({ codigo: 0, comentarios: '' })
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
