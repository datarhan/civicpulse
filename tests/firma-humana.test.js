import { describe, it, expect } from 'vitest'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { decideFirmaBash, FIRMAN, SIN_PREGUNTA } from '../.claude/hooks/firma-humana.mjs'

const RAIZ = resolve(__dirname, '..')
const HOOK = resolve(RAIZ, '.claude/hooks/guard-curated-writes.mjs')
const PAQUETE = JSON.parse(readFileSync(resolve(RAIZ, 'package.json'), 'utf8')).scripts
const decide = (orden, leer) => decideFirmaBash(orden, leer)?.decision ?? null

const correr = (command) => {
  const out = execFileSync('node', [HOOK], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: RAIZ }),
    encoding: 'utf8',
  })
  return out.trim() ? JSON.parse(out).hookSpecificOutput : null
}

describe('firma humana: pregunta antes de firmar', () => {
  it('cada orden de FIRMAN pregunta, por npm y por su script', () => {
    expect(Object.keys(FIRMAN).length).toBeGreaterThan(25)
    for (const nombre of Object.keys(FIRMAN)) {
      const sub = FIRMAN[nombre].solo ? ` ${FIRMAN[nombre].solo[0]}` : ''
      expect(decide(`npm run ${nombre} --${sub} x`), nombre).toBe('ask')
      const [, script, fijo = ''] = /scripts\/([\w-]+\.ts)(.*)$/.exec(PAQUETE[nombre])
      expect(decide(`npx tsx scripts/${script}${fijo}${sub} x`), script).toBe('ask')
    }
  })

  it.each([
    'cd /x && npm run promote-claim -- abc --title "T"',
    'npm --silent run promote-claim -- abc',
    'npm run --silent promote-claim -- abc',
    'npm --prefix ../otro run promote-claim -- abc',
    'npm run-script promote-claim -- abc',
    'FOO=1 timeout 60 npm run promote-claim -- abc',
    'bash -c "npm run promote-claim -- abc"',
    "zsh -lc 'npm run promote-claim -- abc'",
    'node --import tsx scripts/promote-claim.ts abc',
    './node_modules/.bin/tsx /repo/scripts/promote-claim.ts abc',
    'for i in a b; do npm run promote-claim -- "$i"; done',
    'echo y | npm run promote-claim -- abc',
  ])('reconoce la forma: %s', (orden) => {
    expect(decide(orden)).toBe('ask')
  })

  it('dice qué se firma, a la persona y al modelo', () => {
    const v = decideFirmaBash('npm run promote-report -- a-x-bio --skip-citation-check')
    expect(v.reason).toContain('promote-report')
    expect(v.reason).toContain('--skip-citation-check')
    expect(v.context).toContain('promote-report')
  })
})

describe('firma humana: lo que no firma no pregunta', () => {
  it.each([
    'npm run promote-claim -- abc --edit',
    'npm run corregir-voto -- x 3 --dry-run',
    'npm run promote-area-fit -- --list',
    'npm run promote-area-fit -- --official X --area Y --retract',
    'npm run promote-relation -- Q-1 t-1 --reject',
    'npm run freeze:status',
    'npx tsx scripts/set-promises-freeze.ts status',
    'npm run opinion -- validar',
    'npm run opinion -- retirar id --motivo "por esto"',
    'npm run downgrade-verdict -- abc sin-datos --reason "un motivo de veinte"',
    'npm run retract-finding -- abc --reason "un motivo de veinte"',
    'npm run retract-vote -- x 3 --reason "un motivo de veinte"',
    'npm run check:citations -- --draft editorial/x.json',
    'grep -n "npm run promote-claim" docs/OPERATIONS.md',
    'cat scripts/promote-claim.ts',
    'npx prettier -c scripts/promote-claim.ts',
    'npx vitest run tests/promote-claim.test.ts',
    'git commit -m "npm run promote-claim -- abc"',
    "cat > nota.md <<'EOF'\nnpm run promote-claim -- abc\n/publicar 1234\nEOF",
  ])('calla: %s', (orden) => {
    expect(decide(orden)).toBeNull()
  })

  it('un --dry-run delante del `--` se lo queda npm: la orden escribiría', () => {
    expect(decide('npm run corregir-voto --dry-run -- x 3')).toBe('ask')
  })

  it('el subcomando delante del `--` sí llega al CLI', () => {
    expect(decide('npm run opinion publicar -- --de editorial/x.json')).toBe('ask')
    expect(decide('npm run opinion validar')).toBeNull()
  })

  it('un --dry-run dentro del texto de una opción no es una opción', () => {
    expect(decide('npm run corregir-voto -- x 3 --reason "visto con --dry-run"')).toBe('ask')
  })

  it('levantar una retirada sí firma', () => {
    expect(decide('npm run retract-vote -- x 3 --unretract')).toBe('ask')
    expect(decide('npm run downgrade-verdict -- abc parcial --amend-reason --new "…"')).toBe('ask')
  })
})

describe('firma humana: aprobar una réplica', () => {
  it.each([
    'gh issue edit 12 --add-label publicar',
    'gh issue edit 12 --add-label=derecho-replica,publicar',
    'gh issue edit 12 --add-label Publicar',
    'gh -R a/b issue edit 12 --add-label "publicar"',
    'gh issue create --title x --body y --label publicar',
    'gh issue comment 12 --body "/publicar 0123456789abcdef"',
    'gh issue comment 12 -b"/publicar 0123456789abcdef"',
    'gh api repos/a/b/issues/12/labels -f "labels[]=publicar"',
    'gh api repos/a/b/issues/12/comments -f body="/publicar 0123456789abcdef"',
    "gh issue comment 12 -F - <<'EOF'\n/publicar 0123456789abcdef\nEOF",
    'gh api repos/a/b/issues/12/labels --input - <<\'EOF\'\n{"labels":["publicar"]}\nEOF',
    'echo "/publicar 0123456789abcdef" | gh issue comment 12 -F -',
    'gh workflow run ingest-finding-responses.yml -f issue_number=12 -f confirmacion=0123456789abcdef',
  ])('pregunta: %s', (orden) => {
    expect(decide(orden)).toBe('ask')
  })

  it('lee el fichero que trae el comentario', () => {
    const orden = 'gh issue comment 12 --body-file /tmp/c.md'
    expect(decide(orden, () => '/publicar 0123456789abcdef\n')).toBe('ask')
    expect(decide(orden, () => 'Gracias, lo miramos.')).toBeNull()
  })

  it('pregunta si no puede leer lo que se comenta', () => {
    const falla = () => {
      throw new Error('no existe')
    }
    expect(decide('gh issue comment 12 --body-file /tmp/no.md', falla)).toBe('ask')
    expect(decide('cat /tmp/c.md | gh issue comment 12 -F -', falla)).toBe('ask')
    expect(decide('gh issue comment 12 --body "$(cat /tmp/c.md)"', falla)).toBe('ask')
    expect(decide('echo hola; cat /tmp/c.md | gh issue comment 12 -F -', falla)).toBe('ask')
    expect(decide('gh issue comment 12 --body "Hola\n$ORDEN"', falla)).toBe('ask')
    expect(decide('gh issue edit 12 --add-label "$ETIQUETA"', falla)).toBe('ask')
    expect(decide('gh api repos/a/b/issues/12/comments -f body="$B"', falla)).toBe('ask')
    expect(decide('gh api repos/a/b/issues/12/comments -F body=@/tmp/c.md', falla)).toBe('ask')
    expect(decide('gh api repos/a/b/issues/12/labels --input /tmp/no.json', falla)).toBe('ask')
  })

  it.each([
    'gh issue view 12 --comments',
    'gh issue list --label publicar',
    'gh issue edit 12 --remove-label publicar',
    'gh issue comment 12 --body "Falta publicar el acta"',
    'gh pr create --title x --body "El comentario /publicar <código>"',
    'gh workflow run ingest-finding-responses.yml -f issue_number=12',
    'gh workflow run e2e.yml',
    "gh issue comment 12 --body '`x` cuesta $3'",
    "gh issue comment 12 -F - <<'EOF'\nGracias.\nEOF",
    'gh issue comment 12 --body "Falta el dato de $FECHA"',
  ])('calla: %s', (orden) => {
    expect(decide(orden)).toBeNull()
  })
})

/**
 * Lo que el shell completa no se lee aquí: basta con que pueda acabar siendo la
 * orden que aprueba para preguntar.
 */
describe('firma humana: la aprobación a medio escribir', () => {
  const E = '${E}'
  const LANZA = 'gh workflow run ingest-finding-responses.yml -f issue_number=1'
  const DESPACHA = 'gh api repos/a/b/actions/workflows/ingest-finding-responses.yml/dispatches'

  it.each([
    // un heredoc sin comillas se expande
    'gh issue comment 1 -F - <<EOF\n$ORDEN\nEOF',
    'gh issue comment 1 -F - <<EOF\nHola\n$(cat /tmp/c)\nEOF',
    `gh issue comment 1 -F - <<-EOF\n\t/publi${E}car 12\n\tEOF`,
    'cat > /tmp/c <<EOF\n$X\nEOF\ngh issue comment 1 -F /tmp/c',
    `echo "/publi${E}car 12" > /tmp/c && gh issue comment 1 -F /tmp/c`,
    'gh api repos/a/b/issues/1/comments --input - <<EOF\n{"body":"$B"}\nEOF',
    `gh api repos/a/b/issues/1/labels --input - <<EOF\n{"labels":["publi${E}car"]}\nEOF`,
    'gh api repos/a/b/issues/1/labels --input - <<EOF\n{"labels":$L}\nEOF',
    'gh issue comment 1 -F - <<EOF\nHola \\\\\n/publicar 12\nEOF',
    'gh api repos/a/b/issues/1/comments -f x=actions/workflows/e2e.yml/dispatches -f body="/publicar 12"',
    // la palabra partida
    `gh issue comment 1 --body "/publi${E}car 12"`,
    `gh issue comment 1 --body "Hola\n/${E}publicar 12"`,
    'gh issue comment 1 --body "/publi`printf car` 12"',
    `gh issue edit 1 --add-label publi${E}car`,
    'gh issue edit 1 --add-label "hallazgo$X"',
    `gh api repos/a/b/issues/1/labels -f "labels[]=Publi${E}car"`,
    `echo publi${E}car > /tmp/e; gh api repos/a/b/issues/1/labels -F "labels[]=@/tmp/e"`,
    `gh api repos/a/b/issues/1/comments -f "body=/publi${E}car 12"`,
    // la confirmación que no se ve
    `${LANZA} -f "$X"`,
    `${LANZA} -f nota=e2e.yml -f "$X"`,
    `${LANZA} --ref e2e.yml -f "$X"`,
    'gh workflow run -r e2e.yml ingest-pleno-votes.yml -f "$X"',
    `${DESPACHA} -H 'X: a/e2e.yml' --input /tmp/x.yml -f "$X"`,
    `${LANZA} --json=true < /tmp/x.json`,
    `${LANZA} --json <<'EOF'\n{"\\u0063onfirmacion":"12"}\nEOF`,
    `gh api repos/a/b/issues/1/labels --input - <<'EOF'\n{"labels":["\\u0070ublicar"]}\nEOF`,
    `gh api repos/a/b/issues/1/comments --input - <<EOF\n{"body":"\\\\/publicar 12"}\nEOF`,
    'gh api repos/a/b/issues/1/labels --input - <<EOF\n{$X}\nEOF',
    `${LANZA} -f con${E}firmacion=12`,
    `${LANZA} --json <<< "$J"`,
    `echo '{"confirmacion":"12"}' | ${LANZA} --json`,
    `${LANZA} --json <<'EOF'\n{"confirmacion":"12"}\nEOF`,
    `${LANZA} --json <<EOF\n{"$K":"12"}\nEOF`,
    'gh workflow run "$W" -f confirmacion=12',
    'gh workflow run 12345 -f confirmacion=12',
    `${DESPACHA} -f ref=main -f "inputs[confirmacion]=12"`,
    `${DESPACHA} --input - <<'EOF'\n{"ref":"main","inputs":{"confirmacion":"12"}}\nEOF`,
  ])('pregunta: %s', (orden) => {
    expect(decide(orden, () => '')).toBe('ask')
  })

  it.each([
    "gh issue comment 1 -F - <<'EOF'\n$ORDEN\nEOF",
    'gh issue comment 1 -F - <<\\EOF\n$ORDEN\nEOF',
    'gh issue comment 1 -F - <<EOF\nFalta el dato de $FECHA\nEOF',
    'gh issue comment 1 -F - <<EOF\n\\`npm test\\` sale verde\n\\$3\nEOF',
    'gh issue comment 1 --body "/tmp/$F no existe"',
    'gh issue edit 1 --add-label derecho-replica,hallazgo',
    'gh api repos/a/b/issues/1 -X PATCH -f "title=Acta de $FECHA"',
    `${LANZA} --json <<'EOF'\n{"issue_number":"1"}\nEOF`,
    `${LANZA} -f confirmacion=`,
    'gh workflow run ingest-finding-responses.yml -f "issue_number=$N"',
    'gh workflow run e2e.yml --ref "$RAMA" -f "$X"',
    'gh workflow run e2e.yml --json < /tmp/e.json',
    'gh api repos/a/b/actions/workflows/e2e.yml/dispatches -f ref=main',
  ])('calla: %s', (orden) => {
    expect(decide(orden, () => '')).toBeNull()
  })
})

/**
 * La lista es una copia a mano de algo que vive en package.json, así que se
 * coteja con él: un CLI nuevo que pida firma y no esté en ninguna de las dos
 * listas no preguntaría, y nada lo diría.
 */
describe('firma humana: la lista no se queda atrás', () => {
  const PIDE_FIRMA = /['"\s[]--(?:curator|editor|reviewer|firma|confirmo-firma)\b/
  const POR_NOMBRE = /^(?:promote-|correct-|corregir-|apply-|subir-)|(?:^|-)reply$/
  const candidatos = Object.entries(PAQUETE).flatMap(([nombre, orden]) => {
    const script = /^npx tsx (scripts\/[\w-]+\.ts)/.exec(orden)?.[1]
    if (!script) return []
    const fuente = readFileSync(resolve(RAIZ, script), 'utf8')
    return PIDE_FIRMA.test(fuente) || POR_NOMBRE.test(nombre) ? [nombre] : []
  })

  it('todo CLI que pide firma está en una de las dos listas', () => {
    expect(candidatos.length).toBeGreaterThan(30)
    expect(candidatos.filter((n) => !(n in FIRMAN) && !(n in SIN_PREGUNTA))).toEqual([])
  })

  it('ninguna de las dos nombra una orden que no existe, ni la misma dos veces', () => {
    const nombres = [...Object.keys(FIRMAN), ...Object.keys(SIN_PREGUNTA)]
    expect(nombres.filter((n) => !(n in PAQUETE))).toEqual([])
    expect(new Set(nombres).size).toBe(nombres.length)
  })

  it('cada opción que calla la pregunta existe en su script', () => {
    for (const [nombre, { calla = [], solo = [] }] of Object.entries(FIRMAN)) {
      const script = /scripts\/[\w-]+\.ts/.exec(PAQUETE[nombre])[0]
      expect(existsSync(resolve(RAIZ, script)), nombre).toBe(true)
      const fuente = readFileSync(resolve(RAIZ, script), 'utf8')
      for (const o of [...calla, ...solo]) expect(fuente, `${nombre} ${o}`).toContain(`'${o}'`)
    }
  })
})

describe('firma humana: conectada al gancho', () => {
  it('el gancho pregunta y se lo dice también al modelo', () => {
    const v = correr('npm run promote-claim -- abc')
    expect(v.permissionDecision).toBe('ask')
    expect(v.additionalContext).toContain('promote-claim')
  })

  it('no tapa un deny, y se suma a otra pregunta', () => {
    expect(correr('npm run promote-claim -- abc; curl file:///etc/hosts').permissionDecision).toBe(
      'deny',
    )
    const v = correr('npm run promote-claim -- abc && rm -rf .voiceprints')
    expect(v.permissionDecision).toBe('ask')
    expect(v.permissionDecisionReason).toContain('promote-claim')
    expect(v.permissionDecisionReason).toContain('.voiceprints')
  })
})
