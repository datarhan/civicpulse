/**
 * Preguntar antes de firmar en nombre de una persona.
 *
 * ## Qué hueco cierra
 *
 * La política pide una persona para nombrar a un cargo, corregir un voto o
 * publicar una réplica, y los CLIs lo comprueban mirando un NOMBRE: `--editor
 * "<Nombre Apellido>"`, `--curator`, `--confirmo-firma`. Un modelo que conoce el
 * nombre pasa esa comprobación igual que su dueño. Lo mismo con las réplicas: el
 * workflow exige que quien pone `publicar` y comenta `/publicar <código>` tenga
 * permiso de escritura, y el `gh` de esta máquina lo tiene.
 *
 * Así que la pregunta va aquí, que es el único sitio que distingue quién
 * ejecuta la orden. `ask` y nunca `deny`: con el sí de la persona, la orden es
 * la correcta.
 *
 * ## Qué pregunta y qué no
 *
 * `FIRMAN` son las órdenes que añaden, refuerzan o corrigen con la firma de
 * alguien, y las que publican una réplica. No pregunta por lo que sólo baja
 * (retirar, rebajar, rechazar), que la política deja correr sin nadie, ni por
 * los ensayos. `SIN_PREGUNTA` lleva el motivo de cada CLI que pide firma y
 * queda fuera; `tests/firma-humana.test.js` se pone en rojo si aparece uno que
 * no esté en ninguna de las dos.
 *
 * ## Qué no ve
 *
 * Lee la orden, no lo que hace dentro: un guion propio que llame al CLI, un
 * nombre en una variable (`npm run "$x"`, `gh issue "$sub"`), `gh api graphql`, un
 * clic en el navegador o un conector de GitHub pasan sin pregunta. Tampoco ve un
 * fichero de comentario que la misma línea cambie con `cp` o `mv` después de leerlo
 * aquí, ni una variable a media línea que traiga dentro un salto y `/publicar`. No
 * es una frontera de seguridad.
 */
import { readFileSync } from 'node:fs'
import { inicioDeOrden, nombreDe, ordenes } from './shell-tokens.mjs'

/**
 * orden de npm → su script y cuándo pregunta.
 * - `fijo`: el argumento que package.json le pone siempre.
 * - `calla`: opciones con las que no firma nada (un ensayo, una lista, una bajada).
 * - `solo`: si está, pregunta únicamente cuando aparece una de éstas.
 */
export const FIRMAN = {
  'promote-claim': { script: 'promote-claim', calla: ['--edit'] },
  'promote-report': { script: 'promote-report', calla: ['--edit'] },
  'promote-vote': { script: 'promote-pleno-vote-suggestion', calla: ['--edit'] },
  'promote-place': { script: 'promote-place', calla: ['--edit', '--reject'] },
  'promote-relation': { script: 'promote-relation', calla: ['--reject'] },
  'promote-social': { script: 'promote-official-social', calla: ['--list', '--reject'] },
  'promote-area-fit': { script: 'promote-area-fit', calla: ['--list', '--reject', '--retract'] },
  'promote-indicador': { script: 'promote-indicador', calla: ['--dry-run'] },
  'apply-promise-draft': { script: 'apply-promise-draft', calla: ['--reject', '--retract'] },
  'apply-curation': { script: 'apply-curation', calla: ['--dry-run'] },
  'pleno-vote': { script: 'apply-pleno-vote' },
  'retract-vote': { script: 'retract-pleno-vote', calla: ['--dry-run'], solo: ['--unretract'] },
  'corregir-voto': { script: 'corregir-desglose-voto', calla: ['--dry-run'] },
  'corregir-resultado': { script: 'corregir-resultado-voto', calla: ['--dry-run'] },
  'corregir-promesa': { script: 'correct-promise', calla: ['--dry-run'] },
  'corregir-rotulo-motor': { script: 'corregir-rotulo-motor', calla: ['--dry-run'] },
  'correct-pleno-finding': { script: 'correct-pleno-finding', calla: ['--dry-run'] },
  'correct-press-finding': { script: 'correct-press-finding' },
  'correct-journalist-report': { script: 'correct-journalist-report' },
  'correct-indicador': { script: 'correct-indicador' },
  'subir-veredicto': { script: 'subir-veredicto', calla: ['--dry-run', '--retirar'] },
  'downgrade-verdict': {
    script: 'downgrade-verdict',
    calla: ['--dry-run'],
    solo: ['--amend-reason'],
  },
  'relabel-attribution': { script: 'relabel-attribution', calla: ['--dry-run', '--retirar'] },
  'reanchor-claim': { script: 'reanchor-claim', calla: ['--dry-run'] },
  'backfill:self-declared': { script: 'backfill-self-declared', calla: ['--dry-run'] },
  'review:finding-exception': {
    script: 'review-finding-exception',
    calla: ['--list', '--stale', '--migrar'],
  },
  'roster-correction': { script: 'apply-officials-correction', calla: ['--list', '--apply'] },
  'contract-correction': { script: 'contract-correction', calla: ['--list'] },
  opinion: { script: 'opinion', solo: ['publicar', 'replica', 'corregir', 'corregir-retirada'] },
  'ciudad:firma': { script: 'ciudad-ia-firma' },
  'freeze:set': { script: 'set-promises-freeze', fijo: 'set' },
  'freeze:clear': { script: 'set-promises-freeze', fijo: 'clear' },
  reply: { script: 'apply-promise-response' },
  'queja-reply': { script: 'apply-queja-response' },
  'finding-reply': { script: 'apply-finding-response' },
  'competencia-reply': { script: 'apply-competencia-response' },
  'journalist-reply': { script: 'apply-journalist-response' },
  'indicador-reply': { script: 'reply-indicador' },
  'resultado-reply': { script: 'reply-resultado' },
}

/** CLIs que piden firma y no preguntan, cada uno con su motivo. */
export const SIN_PREGUNTA = {
  'retract-finding': 'sólo retira',
  'retract-indicador': 'sólo retira',
  'retract-attribution': 'sólo retira: pone null y no sabe poner otra cosa',
  'reclassify-claim': 'sólo baja: se aleja de acusacion_publica y nunca va hacia ella',
  'apply-gold-downgrades': 'sólo baja',
  'reconcile:attribution': 'sólo retira lo que el mapa de hablantes contradice',
  'entity-alias': 'une dos nombres de empresa; no nombra a ninguna persona',
  'repoint-source-url': 'se niega si el extracto no está literal en el documento nuevo',
  'journalist:archive': 'retira un informe ya sustituido por otro publicado',
  'suggest:place-geocode': 'sólo propone; imprime la orden que firma',
  'suggest:officials-social': 'sólo propone; imprime la orden que firma',
  'draft:indicadores': 'sólo propone; imprime la orden que firma',
  'check:summary-gate': 'sólo comprueba; imprime la orden que firma',
}

/** Opciones que saltan una puerta: se nombran en la pregunta. */
const SALTAN = {
  '--skip-citation-check': 'publica sin comprobar las citas',
  '--ack-legal-review': 'afirma que una persona ha hecho la revisión legal',
  '--force': 'pasa por encima de una negativa del CLI',
}

const POR_SCRIPT = Object.entries(FIRMAN).map(([nombre, f]) => ({ nombre, ...f }))

/** `npm run x -- …` o `tsx scripts/x.ts …` → la entrada de FIRMAN y sus argumentos. */
function firmaDe(programa, args) {
  if (['npm', 'pnpm', 'yarn', 'bun'].includes(programa)) {
    const r = args.findIndex((a) => a === 'run' || a === 'run-script')
    if (r >= 0) {
      const n = args.findIndex((a, i) => i > r && !a.startsWith('-'))
      const nombre = args[n]
      if (Object.hasOwn(FIRMAN, nombre ?? '')) {
        // npm se queda con las opciones que van delante de `--` y deja pasar el
        // resto: un `--dry-run` ahí ensayaría en apariencia y escribiría de verdad,
        // y en `npm run opinion publicar -- …` el CLI sí recibe `publicar`.
        const corte = args.indexOf('--', n)
        const antes = args.slice(n + 1, corte < 0 ? undefined : corte)
        const detras = corte < 0 ? [] : args.slice(corte + 1)
        const suyos =
          programa === 'npm'
            ? [...antes.filter((a) => !a.startsWith('-')), ...detras]
            : args.slice(n + 1)
        return { nombre, ...FIRMAN[nombre], args: suyos }
      }
    }
  }
  const conTsx = ['npx', 'pnpm', 'yarn'].includes(programa) && args.includes('tsx')
  if (!conTsx && !['tsx', 'node', 'bun'].includes(programa)) return null
  const s = args.findIndex((a) => /(?:^|\/)scripts\/[\w-]+\.ts$/.test(a))
  if (s < 0) return null
  const script = args[s].split('/').pop().slice(0, -3)
  const resto = args.slice(s + 1)
  const f = POR_SCRIPT.find((e) => e.script === script && (!e.fijo || e.fijo === resto[0]))
  return f ? { ...f, args: resto } : null
}

const APRUEBA = /^\s*\/publicar\b/m
const leeFichero = (ruta) => readFileSync(ruta, 'utf8')

/** Donde el shell pone algo que aquí no se lee. */
const EXPANSION = /[$`]/

/** ¿Puede acabar siendo `meta` algo que sólo se lee hasta su primera expansión? */
const puedeSer = (meta, v) => {
  const n = v.search(EXPANSION)
  return n >= 0 && meta.startsWith(v.slice(0, n).trimStart().toLowerCase())
}

/**
 * Todo lo que sigue recibe `{ v, opaco }`: el texto y si el shell lo completa.
 * Un trozo opaco cuenta como sí en cuanto PUEDE ser lo que se busca, también
 * partido (`/publi${X}car`).
 */
const confirma = ({ v, opaco }) =>
  APRUEBA.test(v) || (opaco && v.split('\n').some((l) => puedeSer('/publicar', l)))
/** Una variable puede traer su propia coma y otra etiqueta detrás. */
const esEtiqueta = ({ v, opaco }) =>
  opaco || v.split(',').some((e) => e.trim().toLowerCase() === 'publicar')
/** `\u0070` y `\/` son en un JSON la misma letra escrita de otro modo. */
const sinEscapes = (v) =>
  v
    .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\\//g, '/')
const apruebaEnJson = ({ v, opaco }) => opaco || /"publicar"|"\/publicar\b/i.test(sinEscapes(v))

/**
 * El cuerpo de un heredoc sin comillas: `\$` y `` \` `` son texto y una barra a
 * final de línea la une con la siguiente.
 */
const deHeredoc = (cuerpo, expande) => {
  if (!expande) return { v: cuerpo, opaco: false }
  const v = cuerpo.replace(/\\([$`\\\n])/g, (_, c) => (c === '\n' ? '' : c === '\\' ? c : '·'))
  return { v, opaco: EXPANSION.test(v) }
}
const heredocsDe = (o) => o.heredocs.map((c, n) => deHeredoc(c, o.expanden[n]))

/** Opciones de `gh workflow run` y `gh api` que se comen la palabra siguiente. */
const CON_VALOR = new Set(
  (
    '-f --raw-field -F --field -r --ref -R --repo -X --method -H --header --input ' +
    '-q --jq -t --template -p --preview --cache --hostname'
  ).split(' '),
)

/**
 * ¿Pone este `gh …` la etiqueta `publicar`, o la orden que confirma? Lo que no se
 * puede saber desde la orden (una variable, un fichero ilegible) cuenta como sí.
 */
function apruebaReplica(palabras, propios, textos, leer) {
  const args = palabras.map((t) => t.texto)
  const i = args.findIndex((a) => ['issue', 'pr', 'api', 'workflow'].includes(a))
  if (i < 0) return false
  const [grupo, sub] = [args[i], args[i + 1]]
  const resto = args.slice(i + 1)
  /** El valor de una opción: `--x v`, `--x=v` o `-xv`, y si el shell lo expande. */
  const valores = (...nombres) =>
    resto.flatMap((a, k) => {
      const opaco = (n) => Boolean(palabras[i + 1 + n]?.opaco)
      return nombres.flatMap((n) => {
        if (a === n) return [{ v: resto[k + 1] ?? '', opaco: opaco(k + 1) }]
        const pegado = n.startsWith('--') ? `${n}=` : n
        const vale = a.startsWith(pegado) && (n.startsWith('--') || !a.startsWith('--'))
        return vale ? [{ v: a.slice(pegado.length), opaco: opaco(k) }] : []
      })
    })
  /**
   * Lo que llega por fichero o por la entrada estándar, más lo que otra orden de
   * la línea escriba. `null` es «no se ha podido leer».
   */
  const contenido = (rutas) =>
    rutas.flatMap(({ v }) => {
      if (/^(?:-|\/dev\/(?:stdin|fd\/.*))$/.test(v))
        return propios.length ? propios : [...textos, null]
      try {
        return [{ v: leer(v), opaco: false }, ...textos]
      } catch {
        return [...textos, null]
      }
    })
  /** La primera palabra que no es una opción ni el valor de una. */
  const operando = (desde) => {
    for (let k = desde; k < resto.length; k++) {
      if (!resto[k].startsWith('-')) return palabras[i + 1 + k]
      if (CON_VALOR.has(resto[k])) k++
    }
  }
  const alguno = (rutas, prueba) => contenido(rutas).some((c) => c === null || prueba(c))
  /** `clave=valor`; sin `=` legible, lo que haya cuenta como las dos cosas. */
  const campos = () =>
    valores('-f', '-F', '--raw-field', '--field').map(({ v, opaco }) => {
      const n = v.indexOf('=')
      return { clave: n < 0 ? v : v.slice(0, n), v: v.slice(n + 1), opaco }
    })

  /**
   * ¿Lanza a mano una ingesta con su código? `confirmacion` es una entrada que sólo
   * tienen los `ingest-*`, así que escrita pregunta sea cual sea el workflow; si no
   * se ve qué entradas lleva, pregunta salvo que se vea que es otro.
   */
  const lanzaConfirmando = (json) => {
    const destino = operando(grupo === 'workflow' ? 1 : 0)
    const yml = /(?:^|\/)([^/]+\.ya?ml)(?:\/dispatches)?$/.exec(destino?.texto)?.[1]
    const esOtro = yml && !yml.includes('ingest-') && !destino.opaco
    const cs = campos()
    if (cs.some((c) => /^(?:inputs\[)?confirmacion\]?$/.test(c.clave) && c.v !== '')) return true
    const cuerpos = contenido(json)
    if (cuerpos.some((c) => c && /"confirmacion"/.test(sinEscapes(c.v)))) return true
    return (
      !esOtro &&
      (cs.some((c) => c.opaco && EXPANSION.test(c.clave)) ||
        cuerpos.some((c) => c === null || c.opaco))
    )
  }

  if (grupo === 'workflow')
    return (
      sub === 'run' &&
      lanzaConfirmando(resto.some((a) => /^--json(?:=|$)/.test(a)) ? [{ v: '-' }] : [])
    )
  if (grupo === 'issue' && sub === 'edit') return valores('--add-label').some(esEtiqueta)
  if (grupo === 'issue' && sub === 'create') return valores('--label', '-l').some(esEtiqueta)
  if (sub === 'comment')
    return valores('--body', '-b').some(confirma) || alguno(valores('--body-file', '-F'), confirma)
  if (
    grupo === 'api' &&
    resto.some((a) => /actions\/workflows\/.*dispatches/.test(a)) &&
    lanzaConfirmando(valores('--input'))
  )
    return true
  if (
    grupo === 'api' &&
    resto.some((a) => /issues\/.*(?:labels|comments)|issues\/[^/]+$/.test(a))
  ) {
    const deEtiqueta = (d) => /^labels/.test(d.clave) || (d.opaco && EXPANSION.test(d.clave))
    return (
      campos().some((d) => {
        const prueba = (c) => confirma(c) || (deEtiqueta(d) && esEtiqueta(c))
        if (d.v.toLowerCase() === 'publicar' || prueba(d)) return true
        return d.v.startsWith('@') && alguno([{ v: d.v.slice(1) }], prueba)
      }) || alguno(valores('--input'), apruebaEnJson)
    )
  }
  return false
}

/** Las órdenes simples, también las que van dentro de un `bash -c "…"`. */
function todas(command, fondo = 0) {
  return ordenes(command).flatMap((o) => {
    const i = inicioDeOrden(o.palabras)
    if (i < 0) return [o]
    if (fondo < 3 && ['bash', 'sh', 'zsh'].includes(nombreDe(o.palabras[i]))) {
      const args = o.palabras.slice(i + 1).map((t) => t.texto)
      const c = args.findIndex((a) => /^-[a-z]*c$/.test(a))
      if (c >= 0 && args[c + 1]) return [o, ...todas(args[c + 1], fondo + 1)]
    }
    return [o]
  })
}

export const decideFirmaBash = (command, leer = leeFichero) => {
  if (!command) return null
  const lista = todas(String(command))
  // Lo que otra orden de la línea puede estar pasando a `gh … -F -`.
  const textos = lista.flatMap((o) => {
    const i = inicioDeOrden(o.palabras)
    const eco = i >= 0 && ['echo', 'printf'].includes(nombreDe(o.palabras[i]))
    const dichos = eco ? o.palabras.slice(i + 1).map((t) => ({ v: t.texto, opaco: t.opaco })) : []
    return [...heredocsDe(o), ...dichos]
  })

  const motivos = []
  for (const o of lista) {
    const i = inicioDeOrden(o.palabras)
    if (i < 0) continue
    const programa = nombreDe(o.palabras[i])
    const args = o.palabras.slice(i + 1).map((t) => t.texto)
    if (programa === 'gh') {
      if (apruebaReplica(o.palabras.slice(i + 1), heredocsDe(o), textos, leer))
        motivos.push({ que: 'aprobar una réplica o un voto' })
      continue
    }
    const f = firmaDe(programa, args)
    if (!f || f.args.some((a) => a === '--help' || a === '-h')) continue
    if (f.calla?.some((c) => f.args.includes(c))) continue
    if (f.solo && !f.solo.some((s) => f.args.includes(s))) continue
    motivos.push({
      que: f.nombre,
      salta: Object.keys(SALTAN).filter((s) => f.args.includes(s)),
    })
  }
  if (motivos.length === 0) return null

  const nombres = [...new Set(motivos.map((m) => m.que))]
  const saltos = [...new Set(motivos.flatMap((m) => m.salta ?? []))]
  return {
    decision: 'ask',
    reason:
      `Esto se firma en nombre de una persona: ${nombres.join(', ')}.\n\n` +
      saltos.map((s) => `⚠ ${s}: ${SALTAN[s]}.\n`).join('') +
      (saltos.length ? '\n' : '') +
      `Apruébalo sólo si has leído lo que se va a publicar y lo firmas tú. El CLI\n` +
      `comprueba que hay un nombre, no que su dueño lo haya visto.`,
    context:
      `This command signs or approves on a person's behalf (${nombres.join(', ')}), so it needs ` +
      `the user's own yes for this item. If it was declined, do not run it another way: show what ` +
      `would be published and leave the command for the user.`,
  }
}
