import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { load } from 'js-yaml'
import { ETIQUETAS } from '../scripts/lib/ingesta-replica'
import { EMPUJA_REPLICA, ficheros, leer, sinComentarios, empujaAMain } from './setup/workflows.js'

/**
 * Una réplica —o un voto de pleno— no se publica sin que un mantenedor lo
 * apruebe.
 *
 * EL FALLO, medido el 2026-09-25: las plantillas de issue ponen ELLAS MISMAS la
 * etiqueta que dispara la ingesta (`labels: [derecho-replica, hallazgo]`), y la
 * ingesta comiteaba en `main` y desplegaba sin mirar quién había abierto el
 * issue. Cualquiera con cuenta de GitHub podía elegir «PSOE» en el desplegable
 * y publicar en el sitio un texto como «Réplica del grupo PSOE». Las plantillas
 * prometían lo contrario —«Plazo de revisión: 24 h hábiles», «se publica tras
 * revisión humana»— y ningún paso lo cumplía. Y como la ingesta también
 * escuchaba `edited`, cada edición volvía a publicar.
 *
 * LA REGLA: aprobar son dos pasos de un mantenedor. La etiqueta `publicar`, que
 * NINGUNA plantilla pone, hace que el workflow enseñe en un comentario lo que
 * publicaría; y lo publica el comentario `/publicar <código>`, con el código de
 * ese texto. En los dos el workflow comprueba el permiso de quien lo hace antes
 * de tocar nada, porque «sólo un mantenedor puede etiquetar» es una propiedad de
 * la configuración de GitHub que nadie de aquí controla.
 *
 * Aquí se lee la forma de los workflows; `ingesta-flujos.test.js` los ejecuta.
 *
 * La lista de ingestas se DERIVA del disco —los `ingest-*.yml`, que son también
 * los que escuchan issues y empujan a main—, no se escribe a mano: una nueva
 * tiene que cumplir todo lo de abajo.
 */

const APROBACION = 'publicar'
const PLANTILLAS = resolve('.github/ISSUE_TEMPLATE')

/** ¿Lo dispara un issue? Un bloque `issues:` bajo `on:`. */
const escuchaIssues = (texto) => /^ {2}issues:\s*$/m.test(texto)

const ingestas = () =>
  ficheros()
    .filter((f) => /^ingest-.*\.yml$/.test(f))
    .map((f) => ({ fichero: f, texto: sinComentarios(leer(f)) }))

/**
 * La que no ingiere una réplica sino un voto de pleno. No para por la veda —`npm
 * run pleno-vote` no la mira—, así que no tiene el comentario que lo dice, y su
 * plantilla no lleva `derecho-replica`. Todo lo demás se le exige igual.
 */
const SIN_VEDA = 'ingest-pleno-votes.yml'

/** La orden que escribe el fichero publicado: `…-reply` o `pleno-vote`. */
const APLICA = /npm run --silent (?:\S+-reply|pleno-vote) --/

/** El `if:` de trabajo (cuatro espacios), hasta `steps:`. */
const ifDeTrabajo = (texto) => (texto.match(/^ {4}if:([\s\S]*?)^ {4}steps:/m) ?? [])[1] ?? ''

/** Las plantillas de issue, con las etiquetas que pone cada una. */
const plantillas = () =>
  readdirSync(PLANTILLAS)
    .filter((f) => /\.ya?ml$/.test(f))
    .map((f) => {
      const m = readFileSync(join(PLANTILLAS, f), 'utf8').match(/^labels:\s*\[([^\]]*)\]/m)
      const etiquetas = m ? m[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')) : []
      return { fichero: f, etiquetas }
    })
const etiquetasDePlantillas = () => plantillas().flatMap((p) => p.etiquetas)

/** Las etiquetas que el trabajo exige en el issue, además de la aprobación. */
const exigidas = (texto) =>
  [...ifDeTrabajo(texto).matchAll(/contains\(github\.event\.issue\.labels\.\*\.name, '([^']+)'\)/g)]
    .map((m) => m[1])
    .filter((e) => e !== APROBACION)

describe('ingestas · nada se publica sin aprobación de un mantenedor', () => {
  const todas = ingestas()

  // Regla 2 de DATA_INTEGRITY: si el detector dejara de encontrar ingestas,
  // todo lo de abajo aprobaría sin haber mirado nada.
  it('encuentra las ingestas y las plantillas', () => {
    expect(todas.length).toBeGreaterThanOrEqual(6)
    expect(todas.map((w) => w.fichero)).toContain(SIN_VEDA)
    // Una con otro nombre se escaparía de todo lo de abajo.
    const porLoQueHacen = ficheros().filter((f) => {
      const texto = sinComentarios(leer(f))
      return escuchaIssues(texto) && empujaAMain(texto)
    })
    expect(porLoQueHacen).toEqual(todas.map((w) => w.fichero))
    expect(etiquetasDePlantillas().length).toBeGreaterThanOrEqual(5)
  })

  it('sólo se disparan al etiquetar, al comentar y a mano, nunca al editar ni al abrir', () => {
    // `on` lo lee js-yaml como la clave que es; en YAML 1.1 sería `true`.
    for (const { fichero } of todas) {
      const { on } = load(leer(fichero))
      expect(Object.keys(on).sort(), fichero).toEqual([
        'issue_comment',
        'issues',
        'workflow_dispatch',
      ])
      expect(on.issues, fichero).toEqual({ types: ['labeled'] })
      expect(on.issue_comment, fichero).toEqual({ types: ['created'] })
      const { issue_number, confirmacion } = on.workflow_dispatch.inputs
      expect(issue_number.required, fichero).toBe(true)
      expect(confirmacion, fichero).toMatchObject({ required: false, default: '' })
    }
  })

  // Entera, y no por trozos: con «A || (B && etiquetas)» estarían todos los trozos.
  it('el `if` del trabajo es el mismo en las seis, letra por letra, salvo sus etiquetas', () => {
    const SUYAS = /( && contains\(github\.event\.issue\.labels\.\*\.name, '(?!publicar')[^']+'\))+/g
    for (const { fichero, texto } of todas) {
      const si = load(leer(fichero)).jobs.ingest.if.replace(/\s+/g, ' ').trim()
      expect(si.replace(SUYAS, ' && <las suyas>'), fichero).toBe(
        "github.event_name == 'workflow_dispatch' || " +
          "(((github.event_name == 'issues' && github.event.label.name == 'publicar') || " +
          "(github.event_name == 'issue_comment' && !github.event.issue.pull_request && " +
          "startsWith(github.event.comment.body, '/publicar') && " +
          'contains(fromJSON(\'["OWNER","MEMBER","COLLABORATOR"]\'), github.event.comment.author_association) && ' +
          "contains(github.event.issue.labels.*.name, 'publicar'))) && <las suyas>)",
      )
      // A mano el `if` no mira ninguna: las mira el guion, y son las mismas.
      const [, plantilla] = texto.match(/ingesta:replica -- (\S+) /)
      expect(exigidas(texto), fichero).toEqual(ETIQUETAS[plantilla])
    }
  })

  it(`el trabajo exige que la etiqueta que llega sea «${APROBACION}»`, () => {
    const mal = todas
      .filter((w) => !ifDeTrabajo(w.texto).includes(`github.event.label.name == '${APROBACION}'`))
      .map((w) => w.fichero)
    expect(mal, 'publican con una etiqueta que pone la propia plantilla').toEqual([])
  })

  it('el permiso es lo primero que se mira, en las dos pasadas, y es el de quien las lanza', () => {
    for (const { fichero } of todas) {
      const [primero] = load(leer(fichero)).jobs.ingest.steps
      expect(primero.name, fichero).toBe('Sólo publica un mantenedor')
      expect(primero.if, fichero).toBeUndefined()
      expect(primero.env.QUIEN, fichero).toBe('${{ github.event.sender.login || github.actor }}')
    }
  })

  it('comprueba el permiso de quien aprueba ANTES de empujar', () => {
    const mal = todas
      .filter((w) => {
        const permiso = w.texto.search(/collaborators\/[^\n]*\/permission/)
        const empujon = w.texto.search(/\bgit push\b|empujar-replica\.sh/)
        return permiso < 0 || permiso > empujon
      })
      .map((w) => w.fichero)
    expect(mal).toEqual([])
  })

  it(`ninguna plantilla pone «${APROBACION}»: aprobar no puede ser parte de pedir`, () => {
    expect(etiquetasDePlantillas()).not.toContain(APROBACION)
  })

  // Dos ingestas sobre el mismo issue: una publica y la otra comenta un error
  // sobre una réplica válida.
  it('cada plantilla la atiende una ingesta como mucho, y la de resultados la suya', () => {
    const atienden = Object.fromEntries(
      plantillas().map((p) => [
        p.fichero,
        todas
          .filter((w) => exigidas(w.texto).length > 0)
          .filter((w) => exigidas(w.texto).every((e) => p.etiquetas.includes(e)))
          .map((w) => w.fichero),
      ]),
    )
    expect(Object.entries(atienden).filter(([, ws]) => ws.length > 1)).toEqual([])
    expect(atienden['resultado-response.yml']).toEqual(['ingest-resultado-responses.yml'])
    expect(atienden['eficiencia-finding-response.yml']).toEqual(['ingest-eficiencia-responses.yml'])
  })

  it('la de resultados tiene la misma puerta que la de las fichas, letra por letra', () => {
    // Del disparador al primer paso que lee el issue; sólo cambia su etiqueta.
    const puerta = (f) => {
      const t = leer(f)
      return t.slice(t.indexOf('\non:\n'), t.indexOf('- name: Extract fields'))
    }
    const ficha = puerta('ingest-eficiencia-responses.yml')
    expect(ficha).toContain('Sólo publica un mantenedor')
    expect(puerta('ingest-resultado-responses.yml')).toBe(
      ficha.replace("labels.*.name, 'eficiencia')", "labels.*.name, 'resultado')"),
    )
  })

  /**
   * Lo que se aprobó es lo que se publica. Hasta el 2026-12-23 lo sostenían las
   * fechas de edición y una lista de sintaxis prohibida; ahora, la huella del
   * extracto que se enseñó. Las reglas viven en un solo guion; aquí se fija que
   * todas pasan por él, y `ingesta-flujos.test.js` ejecuta los pasos de cada una.
   */
  describe('publican el texto confirmado', () => {
    it('cada una lee la plantilla que enruta, y aplica una sola orden', () => {
      for (const { fichero, texto } of todas) {
        // `queja-reply` y otra se llaman en dos ramas, con enlace y sin él: es la misma orden.
        const ordenes = [...texto.matchAll(new RegExp(APLICA, 'g'))].map((m) => m[0])
        expect(new Set(ordenes).size, fichero).toBe(1)
        const [, plantilla] = texto.match(/^ +npm run --silent ingesta:replica -- (\S+) /m) ?? []
        const p = plantillas().find((x) => x.fichero === `${plantilla}.yml`)
        expect(p, `${fichero}: lee «${plantilla}»`).toBeTruthy()
        for (const e of exigidas(texto)) expect(p.etiquetas, fichero).toContain(e)
      }
    })

    const paso = (fichero, nombre) => {
      const p = load(leer(fichero)).jobs.ingest.steps.find((s) => s.name?.startsWith(nombre))
      expect(p, `${fichero}: ${nombre}`).toBeTruthy()
      return p
    }

    it('comitear y cerrar sólo ocurren en la pasada que confirma, y enseñar en la otra', () => {
      for (const { fichero, texto } of todas) {
        const si = (nombre) => paso(fichero, nombre).if
        expect(si('Extract fields'), fichero).toBeUndefined()
        expect(si('Apply via'), fichero).toBe("steps.parse.outputs.paso != ''")
        expect(si('Show the extract'), fichero).toBe("steps.parse.outputs.paso == 'mostrar'")
        expect(si('Commit + push'), fichero).toBe("steps.parse.outputs.paso == 'publicar'")
        expect(si('Close the issue'), fichero).toBe("steps.parse.outputs.paso == 'publicar'")
        // Ningún otro paso empuja, y ninguno corre tras un fallo.
        const empujan = load(leer(fichero)).jobs.ingest.steps.filter((s) =>
          /git push|empujar-replica/.test(s.run ?? ''),
        )
        expect(
          empujan.map((s) => s.name),
          fichero,
        ).toEqual(['Commit + push if diff'])
        expect(texto).not.toMatch(/continue-on-error|always\(\)|failure\(\)|!cancelled/)
      }
    })

    it('leer y enseñar son los mismos pasos en las seis', () => {
      const sinPlantilla = (f) =>
        JSON.stringify(
          ['Sólo publica', 'Extract fields', 'Show the extract'].map((n) => paso(f, n)),
        ).replace(/ingesta:replica -- \S+/, 'ingesta:replica -- X')
      const distintos = new Set(todas.map((w) => sinPlantilla(w.fichero)))
      expect(distintos.size).toBe(1)
    })

    it('el texto del issue lo pide el guion; el comentario llega sólo por el entorno', () => {
      for (const { fichero, texto } of todas) {
        expect(paso(fichero, 'Extract fields').env.CONFIRMACION, fichero).toBe(
          '${{ github.event.comment.body || inputs.confirmacion }}',
        )
        // Una vez en el entorno y otra en el `if:` del trabajo.
        expect(texto.match(/github\.event\.comment\.body/g), fichero).toHaveLength(2)
        expect(texto, fichero).not.toContain('github.event.issue.body')
        expect(texto, fichero).not.toMatch(/gh issue view|gh api [^\n]*issues/)
      }
    })

    // Con una copia sin historia no se vería que el extracto ya se publicó.
    it('la huella va en el commit, y el checkout trae la historia donde se busca', () => {
      for (const { fichero } of todas) {
        const { env, run } = paso(fichero, 'Commit + push')
        expect(env.HUELLA, fichero).toBe('${{ steps.parse.outputs.huella }}')
        expect(run, fichero).toMatch(/git commit -m "[^"]+" -m "Extracto-SHA256: \$\{HUELLA\}"/)
        const baja = load(leer(fichero)).jobs.ingest.steps.find((s) => s.uses?.includes('checkout'))
        expect(baja.with['fetch-depth'], fichero).toBe(0)
      }
      expect(readFileSync('scripts/ingesta-replica.ts', 'utf8')).toContain(
        '--grep=Extracto-SHA256: ${sha}',
      )
    })
  })

  it('ninguna interpola nada del issue ni de `inputs` en su guion', () => {
    for (const { fichero } of todas)
      for (const { run } of load(leer(fichero)).jobs.ingest.steps.filter((s) => s.run))
        expect(run, fichero).not.toMatch(/\$\{\{/)
  })

  it('cada issue tiene su cola: ninguna cancela a la de otro issue', () => {
    const grupo = (doc) => [doc.concurrency, ...Object.values(doc.jobs).map((j) => j.concurrency)]
    const suyos = todas.map((w) => w.fichero)
    for (const f of suyos) {
      const doc = load(leer(f))
      // En el trabajo: arriba, las pasadas que el `if` salta cancelarían la que espera.
      expect(doc.concurrency, f).toBeUndefined()
      expect(doc.jobs.ingest.concurrency, f).toEqual({
        group:
          'ingesta-${{ github.workflow }}-${{ github.event.issue.number || inputs.issue_number }}',
        'cancel-in-progress': false,
      })
      expect(sinComentarios(leer(f)), f).toMatch(EMPUJA_REPLICA)
    }
    const ajenos = ficheros()
      .filter((f) => !suyos.includes(f))
      .flatMap((f) => grupo(load(leer(f))).filter(Boolean))
      .map((c) => c.group ?? c)
    expect(ajenos).toContain('scrape')
    expect(ajenos.filter((g) => g.startsWith('ingesta-'))).toEqual([])
    // El nombre del workflow va en el grupo: tiene que haberlo, y no repetirse.
    const nombres = suyos.map((f) => load(leer(f)).name)
    expect(nombres.every(Boolean)).toBe(true)
    expect(new Set(nombres).size).toBe(suyos.length)
  })

  // Sin `ref`, volver a lanzar una pasada lee la veda del commit de aquel día.
  it('cada una se aplica sobre la rama por defecto de hoy, no sobre la del evento', () => {
    for (const { fichero } of todas) {
      const bajan = load(leer(fichero)).jobs.ingest.steps.filter((s) =>
        s.uses?.startsWith('actions/checkout@'),
      )
      expect(bajan, fichero).toHaveLength(1)
      expect(bajan[0].with.ref, fichero).toBe('${{ github.event.repository.default_branch }}')
    }
  })

  it('lo que imprimen los pasos que leen el texto no puede dar órdenes a Actions', () => {
    for (const { fichero } of todas) {
      const pasos = load(leer(fichero)).jobs.ingest.steps.filter(
        (s) => /npm run .*ingesta:replica --/.test(s.run ?? '') || APLICA.test(s.run ?? ''),
      )
      expect(pasos, fichero).toHaveLength(2)
      for (const { run } of pasos) {
        const [calla, orden, habla] = [
          'echo "::stop-commands::${MARCA}"',
          // `--silent`: sin él, npm repite la orden con el texto como argumento.
          'npm run --silent ',
          'echo "::${MARCA}::"',
        ].map((x) => run.indexOf(x))
        expect(calla, fichero).toBeGreaterThan(0)
        expect(orden, fichero).toBeGreaterThan(calla)
        expect(habla, fichero).toBeGreaterThan(orden)
        expect(run, fichero).toContain('randomUUID()')
      }
    }
  })

  it('una negativa dice que no se ha publicado y pide leer otra vez', () => {
    for (const { fichero, texto } of todas) {
      const negativas = [...texto.matchAll(/--body "([^"]*)"/g)]
        .map((m) => m[1])
        .filter((c) => !c.startsWith(':white_check_mark:') && !c.startsWith('Ya estaba publicada'))
      // El rechazo y la veda; en los votos, el de la orden, el del formulario y «ya está publicada».
      expect(negativas, fichero).toHaveLength(fichero === SIN_VEDA ? 3 : 2)
      for (const c of negativas) {
        expect(c, fichero).toContain('No se ha publicado')
        // Ésa no se vuelve a aprobar: se corrige por otra vía.
        if (fichero === SIN_VEDA && c.includes('/aviso-legal#rectificacion')) continue
        expect(c, fichero).toMatch(/leer otra vez (la réplica entera|el formulario entero)/)
      }
    }
  })

  it('cada formulario de réplica dice cómo se publica y qué pasa en periodo electoral', () => {
    const deReplica = plantillas().filter((p) => p.etiquetas.includes('derecho-replica'))
    expect(deReplica.length).toBeGreaterThanOrEqual(7)
    for (const { fichero } of deReplica) {
      const [intro] = load(readFileSync(join(PLANTILLAS, fichero), 'utf8')).body
      expect(intro.type, fichero).toBe('markdown')
      expect(intro.attributes.value, fichero).toContain('en texto corriente')
      expect(intro.attributes.value, fichero).toContain('se publica cuando termine')
      // Ningún plazo se promete sin la excepción.
      for (const [frase] of intro.attributes.value.matchAll(/(72 h|7 días naturales)[^.]*\./g))
        expect(frase, fichero).toContain('salvo en periodo electoral')
    }
  })

  it('sólo los formularios con ingesta dicen que antes se enseña el texto exacto', () => {
    const conIngesta = todas.map(
      ({ texto }) => `${texto.match(/ingesta:replica -- (\S+) /)[1]}.yml`,
    )
    expect(conIngesta).toHaveLength(6)
    for (const { fichero } of plantillas()) {
      const { value } = load(readFileSync(join(PLANTILLAS, fichero), 'utf8')).body[0].attributes
      const dice = value.replace(/\s+/g, ' ')
      const promete =
        /primero aparece en un comentario de este issue el texto exacto que se publicaría, y se publica cuando (un mantenedor|quien mantiene el sitio) confirma ese texto\./.test(
          dice,
        ) && dice.includes('hay que volver a confirmarlo')
      expect(promete, fichero).toBe(conIngesta.includes(fichero))
    }
  })

  it('el formulario de votos avisa de lo que se rechaza', () => {
    const [intro] = load(readFileSync(join(PLANTILLAS, 'pleno-vote.yml'), 'utf8')).body
    expect(intro.attributes.value).toContain('en texto corriente')
    // Nadie promete un cotejo que el sitio no exige ni registra.
    expect(intro.attributes.value).not.toContain('coteja')
  })

  it('ningún paso interpola el issue dentro de su guion', () => {
    for (const { fichero, texto } of todas)
      for (const [guion] of texto.matchAll(/^( +)run: \|\n(?:\1 +.*\n|\s*\n)+/gm))
        expect(guion, fichero).not.toMatch(/\$\{\{\s*(github\.event\.issue\.(body|title)|steps\.)/)
  })

  it('los comentarios del bot enlazan al dominio del sitio, no a un alias de Vercel', () => {
    const mal = todas.filter((w) => /vercel\.app/.test(w.texto)).map((w) => w.fichero)
    expect(mal).toEqual([])
  })
})
