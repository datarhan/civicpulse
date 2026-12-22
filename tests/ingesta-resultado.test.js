import { afterEach, describe, expect, it } from 'vitest'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { load } from 'js-yaml'

import { CLAVES_MINISTERIO, RESPONDENTES } from '../src/scraper/eficiencia-finding'
import { validarReplicas } from '../src/scraper/resultado-replica'
import { TSX_DIRECTO } from './setup/tsx-directo'
import { leer } from './setup/workflows.js'

/**
 * Del formulario a la réplica publicada, con los pasos DEL WORKFLOW ejecutados.
 *
 * El cuerpo del issue se monta con los rótulos de la propia plantilla: si uno
 * cambia y el workflow no, el campo llega vacío y esto lo ve. `gh` es de mentira
 * y `npm` lanza la orden de verdad en una carpeta temporal, sobre una copia del
 * panel publicado.
 */
const PANEL = readFileSync(resolve('public/data/indicadores.json'), 'utf8')
const RESULTADO = JSON.parse(PANEL).resultados.items[0]
const FICHA = JSON.parse(readFileSync(resolve('public/data/eficiencia-findings.json'), 'utf8'))
const PLANTILLA = '.github/ISSUE_TEMPLATE/resultado-response.yml'
const FICHERO = 'public/data/resultados-replicas.json'
const pasos = (f) => load(leer(f)).jobs.ingest.steps
const paso = (f, nombre) => {
  const p = pasos(f).find((x) => x.name?.startsWith(nombre))
  expect(p, `${f}: no encuentro el paso «${nombre}»`).toBeTruthy()
  return p.run
}

/** El cuerpo que escribe GitHub: rótulo, línea en blanco y valor, campo a campo. */
function cuerpo(plantilla, valores) {
  const campos = load(readFileSync(plantilla, 'utf8')).body.filter((c) => c.id)
  for (const id of Object.keys(valores)) expect(campos.map((c) => c.id)).toContain(id)
  return campos
    .map((c) => `### ${c.attributes.label}\n\n${valores[c.id] ?? '_No response_'}`)
    .join('\n\n')
}

const temporales = []
afterEach(() => {
  for (const d of temporales.splice(0)) rmSync(d, { recursive: true, force: true })
})

/** Lo que `$GITHUB_OUTPUT` le pasa al paso siguiente. */
function salidas(texto) {
  const out = {}
  const lineas = texto.split('\n')
  for (let i = 0; i < lineas.length; i++) {
    const varias = lineas[i].match(/^(\w+)<<(.+)$/)
    if (varias) {
      const fin = lineas.indexOf(varias[2], i + 1)
      out[varias[1]] = lineas.slice(i + 1, fin).join('\n')
      i = fin
    } else if (lineas[i]) {
      const j = lineas[i].indexOf('=')
      out[lineas[i].slice(0, j)] = lineas[i].slice(j + 1)
    }
  }
  return out
}

/** Pasa `body` por los pasos de extraer y aplicar de `workflow`. */
function ingesta(workflow, body, { frozenUntil = null } = {}) {
  const d = mkdtempSync(join(tmpdir(), 'ingesta-'))
  temporales.push(d)
  mkdirSync(join(d, 'bin'))
  mkdirSync(join(d, 'public/data'), { recursive: true })
  writeFileSync(join(d, 'public/data/indicadores.json'), PANEL)
  writeFileSync(join(d, 'public/data/eficiencia-findings.json'), JSON.stringify(FICHA))
  writeFileSync(join(d, 'public/data/promises.json'), JSON.stringify({ frozenUntil }))
  writeFileSync(join(d, 'cuerpo'), body)
  writeFileSync(join(d, 'salida'), '')
  writeFileSync(join(d, 'gh.log'), '')
  const guion = (n, s) => writeFileSync(join(d, 'bin', n), s, { mode: 0o755 })
  guion(
    'gh',
    `#!/bin/bash
case "$*" in
  *"--json body"*) cat "${d}/cuerpo" ;;
  *"--json createdAt"*) echo 2026-11-30T23:30:00Z ;;
  *) echo "$@" >> "${d}/gh.log" ;;
esac
`,
  )
  // npm run <orden> -- <args…>
  guion(
    'npm',
    `#!/bin/bash
case "$2" in
  resultado-reply) g=reply-resultado.ts ;;
  indicador-reply) g=reply-indicador.ts ;;
esac
exec "${process.execPath}" ${TSX_DIRECTO.map((a) => `"${a}"`).join(' ')} "${resolve('scripts')}/$g" "\${@:4}"
`,
  )
  const corre = (run, extra) => {
    const r = spawnSync('bash', ['-c', run], {
      cwd: d,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${join(d, 'bin')}:${dirname(process.execPath)}:${process.env.PATH}`,
        ISSUE_NUMBER: '7',
        GITHUB_OUTPUT: join(d, 'salida'),
        ...extra,
      },
    })
    return { codigo: r.status, salida: `${r.stdout}${r.stderr}` }
  }
  const extraer = corre(paso(workflow, 'Extract fields'), {})
  const campos = salidas(readFileSync(join(d, 'salida'), 'utf8'))
  // Lo que el paso declara en `env:`, con los campos extraídos en su sitio.
  const env = Object.fromEntries(
    Object.entries(pasos(workflow).find((p) => p.name?.startsWith('Apply')).env).flatMap(
      ([k, v]) => {
        const m = String(v).match(/steps\.parse\.outputs\.(\w+)/)
        return m ? [[k, campos[m[1]] ?? '']] : []
      },
    ),
  )
  const aplicar = extraer.codigo === 0 ? corre(paso(workflow, 'Apply'), env) : null
  return { d, extraer, campos, aplicar, comentarios: readFileSync(join(d, 'gh.log'), 'utf8') }
}

const WF = 'ingest-resultado-responses.yml'
const BASE = {
  'servicio-id': RESULTADO.servicioRelacionado,
  'resultado-id': RESULTADO.id,
  periodo: RESULTADO.periodo,
  respondente: 'ayuntamiento',
  ministerio: 'no aplica',
  quote: 'La cifra de este periodo no recoge todavía la última actuación.',
}
const publicada = (d) =>
  validarReplicas(JSON.parse(readFileSync(join(d, FICHERO), 'utf8'))).items[0]
const T = 60_000

describe('ingest-resultado-responses', () => {
  it(
    'publica el texto entero y literal, aunque imite al formulario o a la shell',
    () => {
      const quote = [
        'Primer párrafo de la respuesta, con «comillas», "dobles" y \'simples\'.',
        '',
        '### Quién responde',
        '',
        'ministerio',
        '  Una línea   sangrada; $(touch colado) `touch colado` ${HOME} && exit 1',
        '_No response_',
        'EOFQUOTE',
        'servicio_id=otro',
        ...Array.from({ length: 80 }, (_, i) => `Línea ${i} de un texto largo.`),
      ].join('\n')
      const r = ingesta(
        WF,
        cuerpo(PLANTILLA, { ...BASE, quote, 'source-url': 'https://ejemplo.test/a?b=1&c=$x' }),
      )
      expect(r.aplicar?.codigo, r.extraer.salida + r.aplicar?.salida).toBe(0)
      expect(publicada(r.d)).toEqual({
        servicioId: RESULTADO.servicioRelacionado,
        resultadoId: RESULTADO.id,
        from: 'ayuntamiento',
        quote,
        sourceUrl: 'https://ejemplo.test/a?b=1&c=$x',
        // El día en que se abrió el issue, en Madrid, y no el de la aprobación.
        receivedAt: '2026-12-01',
        periodo: RESULTADO.periodo,
      })
      expect(() => readFileSync(join(r.d, 'colado'))).toThrow()
      expect(r.comentarios).toBe('')
    },
    T,
  )

  it(
    'con saltos de línea de Windows, un ministerio y la fecha escrita',
    () => {
      const [clave] = CLAVES_MINISTERIO
      const r = ingesta(
        WF,
        cuerpo(PLANTILLA, {
          ...BASE,
          respondente: 'ministerio',
          ministerio: clave,
          recibida: '2026-11-15',
        }).replaceAll('\n', '\r\n'),
      )
      expect(r.aplicar?.codigo, r.extraer.salida + r.aplicar?.salida).toBe(0)
      expect(publicada(r.d)).toMatchObject({
        from: 'ministerio',
        ministerio: clave,
        receivedAt: '2026-11-15',
        quote: BASE.quote,
      })
      expect(publicada(r.d)).not.toHaveProperty('sourceUrl')
    },
    T,
  )

  it.each([
    ['un ministerio sin decir cuál', { respondente: 'ministerio' }],
    ['un ayuntamiento con ministerio', { ministerio: CLAVES_MINISTERIO[0] }],
    ['un periodo que no es de esa cifra', { periodo: '1999' }],
    ['una opción colada en un campo', { periodo: '--recibida' }],
  ])(
    '%s: se rechaza, se dice en el issue y no se escribe nada',
    (_que, extra) => {
      const r = ingesta(WF, cuerpo(PLANTILLA, { ...BASE, ...extra }))
      expect(r.extraer.codigo).toBe(0)
      expect(r.aplicar.codigo).not.toBe(0)
      expect(r.comentarios).toContain(':x:')
      expect(() => publicada(r.d)).toThrow()
    },
    T,
  )

  it.each(['servicio-id', 'resultado-id', 'periodo', 'respondente', 'quote'])(
    'sin %s se para antes de llamar a la orden',
    (id) => {
      const r = ingesta(WF, cuerpo(PLANTILLA, { ...BASE, [id]: undefined }))
      // El texto es literal: un «_No response_» suyo lo para la longitud mínima.
      if (id === 'quote') expect(r.aplicar.codigo).not.toBe(0)
      else expect(r.aplicar).toBeNull()
      expect(r.comentarios).toContain('issue comment 7')
      expect(() => publicada(r.d)).toThrow()
    },
    T,
  )

  it(
    'en veda dice que espera, con palabras, y no escribe',
    () => {
      const r = ingesta(WF, cuerpo(PLANTILLA, BASE), { frozenUntil: '2999-06-06' })
      expect(r.aplicar.codigo).not.toBe(0)
      expect(r.comentarios).toContain('periodo electoral')
      expect(r.comentarios).not.toContain(':x:')
      expect(() => publicada(r.d)).toThrow()
    },
    T,
  )

  it(
    'la primera réplica se comitea, aunque el fichero no existiera',
    () => {
      const r = ingesta(WF, cuerpo(PLANTILLA, BASE))
      const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', ISSUE_NUMBER: '7' }
      for (const k of Object.keys(env))
        if (/^GIT_(DIR|INDEX_FILE|WORK_TREE)$/.test(k)) delete env[k]
      const git = (...a) => execFileSync('git', a, { cwd: r.d, env, encoding: 'utf8' })
      const remoto = join(r.d, 'remoto.git')
      git('init', '-q', '--bare', remoto)
      git('init', '-q', '-b', 'main')
      git('remote', 'add', 'origin', remoto)
      git('-c', 'user.name=x', '-c', 'user.email=x@x', 'commit', '-q', '--allow-empty', '-m', 'x')
      git('push', '-q', '-u', 'origin', 'main')
      execFileSync('bash', ['-c', paso(WF, 'Commit')], { cwd: r.d, env, stdio: 'pipe' })
      const subidos = git('--git-dir', remoto, 'show', '--name-only', '--format=%s', 'main')
      expect(subidos).toContain('from #7')
      expect(subidos.trim().split('\n').slice(1).filter(Boolean)).toEqual([FICHERO])
    },
    T,
  )
})

describe('ingest-eficiencia-responses · el ministerio de una ficha', () => {
  const plantilla = '.github/ISSUE_TEMPLATE/eficiencia-finding-response.yml'
  const wf = 'ingest-eficiencia-responses.yml'
  const base = { 'finding-id': FICHA.items[0].id, quote: BASE.quote }
  const respuesta = (d) =>
    JSON.parse(readFileSync(join(d, 'public/data/eficiencia-findings.json'), 'utf8')).items[0]
      .response

  it(
    'llega a la orden, y «no aplica» o un issue de antes del campo no lo llevan',
    () => {
      const [clave] = CLAVES_MINISTERIO
      const con = ingesta(
        wf,
        cuerpo(plantilla, { ...base, respondente: 'ministerio', ministerio: clave }),
      )
      expect(con.aplicar?.codigo, con.aplicar?.salida).toBe(0)
      expect(respuesta(con.d)).toMatchObject({ from: 'ministerio', ministerio: clave })

      for (const ministerio of ['no aplica', undefined]) {
        const sin = ingesta(
          wf,
          cuerpo(plantilla, { ...base, respondente: RESPONDENTES[0], ministerio }),
        )
        expect(sin.aplicar?.codigo, sin.aplicar?.salida).toBe(0)
        expect(respuesta(sin.d)).not.toHaveProperty('ministerio')
      }
    },
    T,
  )
})
