/**
 * Con `frozenUntil` puesto no se publica ninguna réplica. Desde el 29-12-2026 el
 * interruptor no se usa y /aviso-legal ya no lo promete; hasta entonces lo decía
 * («Todo el proceso se detiene durante el periodo electoral»), y hasta el
 * 22-12-2026 ninguna orden de réplica miraba `frozenUntil`.
 *
 * Las órdenes salen del registro (`ORDENES_DE_REPLICA`), y el registro se coteja
 * con lo que hay: quién para por la veda a través de él, qué ficheros curados
 * admiten una réplica, qué guion se ve que escribe en uno de ellos y qué orden de
 * package.json habla de réplicas. Una nueva que no esté
 * rompe la prueba, dentro de lo que el barrido ve: no ve lo que se escribe desde
 * un programa lanzado con `child_process` o desde Python, ni una ruta montada a
 * trozos que no nombre el fichero. `bot/` no se barre. Cada una se lanza de verdad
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
import { basename, dirname, join, resolve } from 'node:path'
import { afterAll, afterEach, describe, expect, it } from 'vitest'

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
import { Barrido, CAMPO_DE_REPLICA, clavesQueCasan } from './setup/escritores-curados'
import { NODE_DE_LOS_PASOS, empaqueta } from './setup/guion-empaquetado'
import { ficheros, leer } from './setup/workflows.js'
import { CURATED } from '../.claude/hooks/curated-paths.mjs'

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

const paquete = empaqueta(Object.values(ORDENES_DE_REPLICA).map((o) => o.guion))

/**
 * Lanza una copia del guion, ya compilado, desde la carpeta: `reply` lee sus datos
 * desde la carpeta del script y no desde la de trabajo.
 */
function lanza(guion: string, d: string, argv: string[]) {
  mkdirSync(join(d, 'scripts'))
  const copia = join(d, 'scripts', basename(paquete(guion)))
  copyFileSync(paquete(guion), copia)
  symlinkSync(join(RAIZ, 'node_modules'), join(d, 'node_modules'), 'dir')
  const r = spawnSync(process.execPath, [copia, ...argv], {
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

/**
 * Los ficheros curados que admiten una réplica y no la tienen por una orden del
 * registro. Los demás salen de `escribe`.
 */
const REPLICA_SIN_ORDEN: Record<string, string> = {
  'press-findings.json':
    'su esquema admite `response`, pero ninguna orden la escribe: llega por correo',
}
/** Los que nombran un campo así y no guardan la réplica de nadie. */
const NO_ES_REPLICA: Record<string, string> = {
  'area-fit.json': 'la `response` de su módulo es la del modelo que propone la fila',
  'solicitudes-acceso.json':
    'su `respuesta` es la de la administración a una solicitud de acceso, no una réplica',
}
const CON_REPLICA = [
  ...new Set<string>([
    ...Object.values(ORDENES_DE_REPLICA).map((o) => o.escribe),
    ...Object.keys(REPLICA_SIN_ORDEN),
  ]),
].sort()

/**
 * Pueden escribir un fichero con réplicas y no publican ninguna; cada uno, con
 * por qué. Los primeros lo escriben de verdad. Los segundos sólo lo nombran, y el
 * barrido no puede seguir el destino de alguna de sus escrituras.
 */
const NO_ESCRIBEN_REPLICA: Record<string, string> = {
  'scripts/apply-curation.ts':
    'publica los borradores que aprobó una persona en el bot, y quita la réplica que traigan',
  'scripts/apply-promise-draft.ts': 'publica, rechaza o retira una promesa; en veda se niega',
  'scripts/auto-curate-findings.ts': 'publica hallazgos informativos; en veda no escribe',
  'scripts/auto-curate-press.ts': 'publica hallazgos de prensa informativos; en veda no escribe',
  'scripts/auto-curate-promises.ts': 'publica promesas y sus avances; en veda no escribe',
  'scripts/backfill-self-declared.ts': 'sólo marca `selfDeclared` en las fuentes de un informe',
  'scripts/correct-indicador.ts': 'corrige nuestra ficha, con motivo y firma',
  'scripts/correct-journalist-report.ts': 'corrige nuestro informe, con motivo y firma',
  'scripts/correct-pleno-finding.ts': 'corrige nuestro hallazgo, con motivo y firma',
  'scripts/correct-press-finding.ts': 'corrige nuestro hallazgo de prensa, con motivo y firma',
  'scripts/correct-promise.ts': 'corrige una promesa, con motivo y firma',
  'scripts/journalist-archive-sources.ts': 'sólo añade la copia de Wayback de las fuentes',
  'scripts/journalist-archive.ts': 'retira un informe que otro sustituye',
  'scripts/migrate-finding-crosschecked.ts': 'migración: cambia el nombre de un campo',
  'scripts/promote-claim.ts': 'publica un hallazgo nuevo, con `response: null`',
  'scripts/promote-indicador.ts': 'publica una ficha nueva, con `response: null`',
  'scripts/promote-report.ts': 'publica un informe nuevo, con `response: null`',
  'scripts/repoint-finding-claims.ts': 'sólo cambia a qué declaración apunta una cita',
  'scripts/repoint-source-url.ts': 'sólo cambia la dirección de una fuente',
  'scripts/restamp-curated.ts': 'sólo mueve `generatedAt`',
  'scripts/retire-otro-sentinel.ts': 'migración: el centinela «Otro» pasa a null',
  'scripts/retract-indicador.ts': 'retira una ficha',
  'scripts/retract-pleno-finding.ts': 'retira un hallazgo',
  'scripts/set-promises-freeze.ts': 'pone y quita la propia veda',
  'scripts/set-promises-notice.ts': 'escribe el aviso de /promesas',
  'publication-denylist.js': 'escribe la copia de dist/, y sólo le quita literales retenidos',

  'scripts/check-guards.ts': 'estropea un fichero a propósito en un worktree y lo restaura',
  'scripts/compute-indicadores.ts': 'escribe indicadores.json; promises.json lo lee por la veda',
  'scripts/compute-press-analytics.ts': 'escribe los análisis de prensa; lee las promesas',
  'scripts/draft-indicador-candidates.ts': 'escribe la cola de editorial/; lee las fichas',
  'scripts/extract-pleno-claims.ts': 'escribe las declaraciones sugeridas; lee los hallazgos',
  'scripts/journalist-export-soul.ts': 'escribe un .md; lee los informes',
  'scripts/prerender-meta.ts': 'escribe HTML en dist/; lee los hallazgos',
  'scripts/refresh.ts': 'rehace derivados y sella `builtFrom` en ellos; lee los curados',
  'scripts/rendimiento-plenos.ts': 'escribe su comparación en .cache/; lee los hallazgos',
  'scripts/repair-queues.ts': 'copia y restaura colas de editorial/; lee los hallazgos',
  'scripts/review-surfaces.ts': 'escribe su caché; lee los hallazgos',
  'scripts/scrape-eiel.ts': 'escribe eiel.json; promises.json lo lee por la veda',
  'scripts/scrape-officials.ts': 'escribe officials.json y las fotos; lee las correcciones',
  'scripts/suggest-area-fit.ts': 'escribe la cola de editorial/; lee informes y promesas',
  'scripts/transcribe-gemini-doble.ts':
    'escribe en .cache/ y se niega bajo public/; competencias.json lo lee por el mandato',
  'src/scraper/journalist-agent.ts': 'escribe su caché; promises.json lo lee por la veda',
  'src/scraper/verifier-runner.ts': 'escribe la caché del modelo; lee las promesas',
  'vite-curator-plugin.js': 'escribe el estado de sus trabajos; publica lanzando las órdenes',
  'vite.config.js': 'monta los dos anteriores',
}
/**
 * De los de arriba, los que nombran un campo de réplica. Uno que empiece a
 * nombrarlo ha cambiado de oficio, y su motivo hay que volver a leerlo.
 */
const NOMBRAN_EL_CAMPO: Record<string, string> = {
  'scripts/apply-curation.ts': 'la quita del borrador',
  'scripts/backfill-self-declared.ts': 'la respuesta del modelo',
  'scripts/check-guards.ts': 'el `response: null` de una ficha de mentira',
  'scripts/journalist-archive-sources.ts': 'el tipo Response de fetch',
  'scripts/promote-claim.ts': '`response: null`',
  'scripts/promote-indicador.ts': '`response: null`',
  'scripts/promote-report.ts': '`response: null`',
  'scripts/suggest-area-fit.ts': 'la respuesta del modelo',
}

/** Todo lo que puede escribir, menos el bot, que guarda lo suyo en su volumen, y las pruebas. */
function delRepositorio(): Map<string, string> {
  const fuentes = new Map<string, string>()
  const lee = (carpeta: string, recursivo: boolean) => {
    for (const f of readdirSync(join(RAIZ, carpeta), { recursive: recursivo, encoding: 'utf8' })) {
      const ruta = join(carpeta, f)
      if (/\.(?:[cm]?[jt]sx?|sh|py|ya?ml)$/.test(f))
        fuentes.set(ruta, readFileSync(join(RAIZ, ruta), 'utf8'))
    }
  }
  lee('.', false)
  for (const c of ['scripts', 'src', '.claude/hooks', '.github', '.husky']) lee(c, true)
  return fuentes
}

/** La tabla de curados de docs/DATA_SOURCES.md: cada fichero y los módulos de su esquema. */
function esquemas(doc: string): Map<string, string[]> {
  const filas = doc.split('### Curated')[1].split('###')[0].split('\n')
  return new Map(
    filas
      .filter((l) => l.startsWith('| `'))
      .flatMap((l) => {
        const [, ficheros, esquema] = l.split('|')
        const modulos = [...esquema.matchAll(/`((?:src|scripts)\/[\w/-]+\.ts)`/g)].map((m) => m[1])
        return [...ficheros.matchAll(/`([a-z-]+\.json)`/g)].map(
          (m) => [m[1], modulos] as [string, string[]],
        )
      }),
  )
}

/** Los curados que admiten una réplica: por su nombre, su esquema o lo que ya guardan. */
function admitenReplica(
  barrido: Barrido,
  porFichero: ReadonlyMap<string, string[]>,
  dato: (f: string) => unknown,
): string[] {
  return [...porFichero]
    .filter(
      ([f, modulos]) =>
        f.split(/[-.]/).some((x) => CAMPO_DE_REPLICA.test(x)) ||
        modulos.some((m) => barrido.nombres(m, CAMPO_DE_REPLICA).length > 0) ||
        clavesQueCasan(dato(f), CAMPO_DE_REPLICA).length > 0,
    )
    .map(([f]) => f)
    .sort()
}

/** Los que pueden escribir uno de `curados` y nadie ha clasificado. */
const sinClasificar = (
  fuentes: Map<string, string>,
  curados: string[],
  barrido = new Barrido(fuentes),
): string[] => {
  const conocidos = new Set<string>([
    ...Object.values(ORDENES_DE_REPLICA).map((o) => o.guion),
    ...Object.keys(NO_ESCRIBEN_REPLICA),
  ])
  return [...fuentes.keys()]
    .filter((f) => !conocidos.has(f) && barrido.puedeEscribir(f, curados).length > 0)
    .sort()
}

describe('ninguna escritura de réplicas se escapa', () => {
  const fuentes = delRepositorio()
  const barrido = new Barrido(fuentes)
  const porFichero = esquemas(readFileSync(join(RAIZ, 'docs/DATA_SOURCES.md'), 'utf8'))
  const publicado = (f: string) => (existsSync(join(RAIZ, 'public/data', f)) ? datos(f) : undefined)

  it('cada fichero curado que admite una réplica está enumerado', () => {
    // La tabla es la de los curados que guarda el gancho, y cada módulo que cita existe.
    expect([...porFichero.keys()].sort()).toEqual(Object.keys(CURATED).sort())
    for (const [f, modulos] of porFichero) {
      if (f !== 'requisitos-cargo.json') expect(modulos.length, f).toBeGreaterThan(0)
      for (const m of modulos) expect(fuentes.has(m), `${f}: ${m}`).toBe(true)
    }
    expect(admitenReplica(barrido, porFichero, publicado)).toEqual(
      [...CON_REPLICA, ...Object.keys(NO_ES_REPLICA)].sort(),
    )
  })

  it(
    'cada guion que puede escribir uno de ellos para por la veda o dice por qué no',
    () => {
      expect(sinClasificar(fuentes, CON_REPLICA, barrido)).toEqual([])
      const escribe = (f: string) => barrido.puedeEscribir(f, CON_REPLICA)
      // Cada orden escribe el suyo: si el barrido no lo viera, no vería nada.
      for (const { guion, escribe: fichero } of Object.values(ORDENES_DE_REPLICA))
        expect(escribe(guion), guion).toContain(fichero)
      // Y la lista no se queda vieja.
      expect(Object.keys(NO_ESCRIBEN_REPLICA).filter((f) => escribe(f).length === 0)).toEqual([])
      expect(
        Object.keys(NO_ESCRIBEN_REPLICA)
          .filter((f) => barrido.nombres(f, CAMPO_DE_REPLICA).length > 0)
          .sort(),
      ).toEqual(Object.keys(NOMBRAN_EL_CAMPO).sort())
    },
    T,
  )

  const BASE = {
    'scripts/lib/io.ts': `import { writeFileSync } from 'node:fs'
export const HALLAZGOS = 'public/data/pleno-findings.json'
export function writeJsonFile(path: string, data: unknown) { writeFileSync(path, String(data)) }
export const guardaHallazgos = (d: unknown) => writeJsonFile(HALLAZGOS, d)`,
  }
  const FS = `import { readFileSync, writeFileSync } from 'node:fs'\n`
  const RUTA = `const R = resolve('public/data/pleno-findings.json')\n`

  it.each([
    [
      'asigna a un elemento',
      'scripts/x.ts',
      `${FS}${RUTA}s.items[i].response = r; writeFileSync(R, s)`,
    ],
    ['abreviado', 'scripts/x.ts', `${FS}${RUTA}const y = { ...x, response }; writeFileSync(R, y)`],
    ['sin nombrar ningún campo', 'scripts/x.ts', `${FS}${RUTA}writeFileSync(R, otro(s))`],
    [
      'por writeJsonFile',
      'scripts/x.ts',
      `import { writeJsonFile } from './lib/io'\n${RUTA}writeJsonFile(R, s)`,
    ],
    [
      'por un espacio de nombres',
      'scripts/x.ts',
      `import * as io from './lib/io'\n${RUTA}io.writeJsonFile(R, s)`,
    ],
    [
      'con la ruta importada',
      'scripts/x.ts',
      `${FS}import { HALLAZGOS as H } from './lib/io'\nwriteFileSync(H, s)`,
    ],
    [
      'sin tocar la ruta',
      'scripts/x.ts',
      `import { guardaHallazgos } from './lib/io'\nguardaHallazgos(s)`,
    ],
    [
      'por una función suya',
      'scripts/x.ts',
      `${FS}${RUTA}function g(p, d) { writeFileSync(p, d) }\ng(R, s)`,
    ],
    [
      'con otro nombre',
      'scripts/x.ts',
      `import { writeFile as w } from 'node:fs/promises'\n${RUTA}await w(R, s)`,
    ],
    [
      'importado al vuelo',
      'scripts/x.mjs',
      `const { writeFile } = await import('node:fs/promises')\n${RUTA}await writeFile(R, s)`,
    ],
    [
      'con fs por delante',
      'scripts/x.js',
      `import fs from 'node:fs'\n${RUTA}fs.writeFileSync(R, s)`,
    ],
    [
      'temporal y renombrar',
      'scripts/x.ts',
      `import { renameSync } from 'node:fs'\n${RUTA}renameSync(tmp, R)`,
    ],
    [
      'asignada después',
      'scripts/x.ts',
      `${FS}let p\np = 'public/data/pleno-findings.json'\nwriteFileSync(p, s)`,
    ],
    [
      'en un bucle',
      'scripts/x.ts',
      `${FS}for (const f of ['pleno-findings', 'otro']) writeFileSync(\`public/data/\${f}.json\`, s)`,
    ],
    [
      'por argumento, nombrándolo',
      'scripts/x.ts',
      `${FS}${RUTA}readFileSync(R)\nwriteFileSync(process.argv[2], s)`,
    ],
    ['fuera de scripts/', 'src/lib/x.js', `${FS}${RUTA}writeFileSync(R, s)`],
    [
      'en la shell',
      'scripts/x.sh',
      `jq '.items[0].response = $r' a.json > public/data/pleno-findings.json`,
    ],
    [
      'en un workflow',
      '.github/workflows/x.yml',
      `      - run: cp /tmp/x.json public/data/pleno-findings.json`,
    ],
  ])('un guion nuevo rompe la prueba: %s', (_que, ruta, texto) => {
    const con = new Map([...Object.entries(BASE), [ruta, texto]])
    expect(sinClasificar(con, CON_REPLICA)).toContain(ruta)
  })

  it.each([
    ['sólo lee', `${FS}${RUTA}readFileSync(R)`],
    ['escribe otro', `${FS}${RUTA}readFileSync(R)\nwriteFileSync('editorial/cola.json', s)`],
    ['lo escribe en un comentario', `${FS}// writeFileSync('public/data/pleno-findings.json')`],
    [
      'lo pasa como dato',
      `import { writeJsonFile } from './lib/io'\n${RUTA}writeJsonFile('editorial/cola.json', lee(R))`,
    ],
  ])('y uno que no lo escribe, no: %s', (_que, texto) => {
    expect(
      sinClasificar(new Map([['scripts/x.ts', texto], ...Object.entries(BASE)]), CON_REPLICA),
    ).not.toContain('scripts/x.ts')
  })

  it('un fichero curado que gana un campo de réplica rompe la prueba', () => {
    const modulo = 'src/scraper/nuevo.ts'
    const admiten = (texto: string, dato: unknown = {}, nombre = 'nuevo.json') =>
      admitenReplica(
        new Barrido(new Map([[modulo, texto]])),
        new Map([[nombre, [modulo]]]),
        () => dato,
      )
    expect(admiten('// response\nexport interface Fila { titulo: string }')).toEqual([])
    for (const texto of [
      'export interface Fila { response?: { quote: string } }',
      'export const valida = (o: any) => o.replicas ?? []',
      "export const CLAVES = ['titulo', 'respuesta']",
    ])
      expect(admiten(texto), texto).toEqual(['nuevo.json'])
    expect(admiten('', { items: [{ reply: null }] })).toEqual(['nuevo.json'])
    expect(admiten('', {}, 'nuevo-replicas.json')).toEqual(['nuevo-replicas.json'])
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

  // Uno para todos los pasos: lo que cambia de uno a otro les llega por el entorno.
  const bin = mkdtempSync(join(tmpdir(), 'replica-veda-bin-'))
  afterAll(() => rmSync(bin, { recursive: true, force: true }))
  for (const [n, t] of [
    ['npm', '#!/bin/sh\necho ::error::de la orden\nexit "$CODIGO_DE_LA_ORDEN"\n'],
    ['gh', '#!/bin/sh\necho "$@" >> "$DIARIO_DE_GH"\n'],
    ['node', NODE_DE_LOS_PASOS],
  ])
    writeFileSync(join(bin, n), t, { mode: 0o755 })

  /** Ejecuta el paso con un `npm` que sale con `codigo` y un `gh` que apunta. */
  function ejecuta(guion: string, codigo: number, url: string) {
    const d = carpeta()
    const log = join(d, 'gh.log')
    const r = spawnSync('bash', ['-c', guion], {
      cwd: RAIZ,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH}`,
        CODIGO_DE_LA_ORDEN: String(codigo),
        DIARIO_DE_GH: log,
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
