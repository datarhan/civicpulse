import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { load } from 'js-yaml'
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
 * LA REGLA: publica la etiqueta `publicar`, que NINGUNA plantilla pone y que
 * sólo puede aplicar quien tiene permiso de escritura; y el workflow lo
 * comprueba antes de empujar, porque «sólo un mantenedor puede etiquetar» es
 * una propiedad de la configuración de GitHub que nadie de aquí controla.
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

/** Los `types:` del disparador `issues:`. */
const tiposDeIssue = (texto) => {
  const m = texto.match(/^ {2}issues:\s*\n {4}types:\s*\[([^\]]*)\]/m)
  return m ? m[1].split(',').map((s) => s.trim()) : null
}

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
  [
    ...ifDeTrabajo(texto).matchAll(
      /contains\(github\.event\.issue\.labels\.\*\.name, '([^']+)'\)/g,
    ),
  ].map((m) => m[1])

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

  it('sólo se disparan al etiquetar, nunca al editar ni al abrir', () => {
    const mal = todas
      .filter((w) => JSON.stringify(tiposDeIssue(w.texto)) !== JSON.stringify(['labeled']))
      .map((w) => `${w.fichero}: ${JSON.stringify(tiposDeIssue(w.texto))}`)
    expect(mal, 'una edición del issue no puede volver a publicar').toEqual([])
  })

  it(`el trabajo exige que la etiqueta que llega sea «${APROBACION}»`, () => {
    const mal = todas
      .filter((w) => !ifDeTrabajo(w.texto).includes(`github.event.label.name == '${APROBACION}'`))
      .map((w) => w.fichero)
    expect(mal, 'publican con una etiqueta que pone la propia plantilla').toEqual([])
  })

  it('comprueba el permiso de quien etiqueta ANTES de empujar', () => {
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
   * Lo que se aprobó es lo que se publica. EL FALLO, visto el 2026-12-22: tras la
   * aprobación, el workflow volvía a pedir el cuerpo del issue, y quien lo abrió
   * podía cambiarlo entre medias; y lo cortaba con un `awk` que no leía lo mismo
   * que GitHub pinta. Las reglas viven en un solo guion; aquí se fija que
   * todas pasan por él, y `ingesta-flujos.test.js` ejecuta los pasos de cada una.
   */
  describe('publican el texto aprobado', () => {
    const guion = readFileSync('scripts/ingesta-replica.ts', 'utf8')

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

    it.each(todas.map((w) => [w.fichero, w.texto]))(
      '%s toma el cuerpo del evento, por el entorno, y no lo vuelve a pedir',
      (_f, texto) => {
        expect(texto).toMatch(/^ {10}BODY_EVENTO: \$\{\{ github\.event\.issue\.body \}\}$/m)
        expect(texto.match(/github\.event\.issue\.body/g)).toHaveLength(1)
        expect(texto).not.toMatch(/gh issue view|gh api [^\n]*issues/)
        // Leer, y con ello negarse, va antes de la orden que escribe.
        expect(texto.indexOf('ingesta:replica')).toBeGreaterThan(0)
        expect(texto.indexOf('ingesta:replica')).toBeLessThan(texto.search(APLICA))
        expect(texto).not.toMatch(/continue-on-error|if: always/)
      },
    )

    it('y el guion llama a las dos comprobaciones antes de escribir la salida', () => {
      const orden = [
        'motivoParaNoFiarse(estado',
        'leerReplica(foto',
        'constancia(campos',
        'appendFileSync(\n',
      ].map((x) => guion.indexOf(x))
      expect(Math.min(...orden)).toBeGreaterThan(0)
      expect(orden).toEqual([...orden].sort((a, b) => a - b))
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
        .filter((c) => !c.startsWith(':white_check_mark:'))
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

  it('el formulario de votos avisa de lo que se rechaza', () => {
    const [intro] = load(readFileSync(join(PLANTILLAS, 'pleno-vote.yml'), 'utf8')).body
    expect(intro.attributes.value).toContain('en texto corriente')
    expect(intro.attributes.value).toContain('hay que volver a aprobarlo')
    // Nadie promete un cotejo que el sitio no exige ni registra.
    expect(intro.attributes.value.replace(/\s+/g, ' ')).toContain(
      'cuando quien mantiene el sitio lo lee y lo aprueba',
    )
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
