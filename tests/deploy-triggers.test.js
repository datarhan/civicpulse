import { readdirSync, readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { load } from 'js-yaml'
import { ficheros as listarWorkflows, leer, nombreDe, empujaAMain } from './setup/workflows.js'

/**
 * ¿Se despliega lo que los bots empujan a main?
 *
 * GitHub no dispara workflows encadenados para los push hechos con el
 * GITHUB_TOKEN por defecto —protección antibucle—, así que un workflow que
 * comitea datos a main no provoca despliegue por sí solo. `deploy-vercel.yml`
 * lo arregla con un `workflow_run`, y esa lista se mantenía a mano.
 *
 * Hasta el 2026-08-12 tenía UNA entrada de seis. Las consecuencias no eran
 * teóricas: los cuatro ingestores de derecho de réplica comiteaban a main y no
 * desplegaban nada, de modo que un grupo ejercía su derecho, el bot comentaba
 * «✅ Réplica publicada · visible en …» y no era visible. La trampa ya estaba
 * escrita en el comentario del propio fichero; sólo se había arreglado para uno.
 *
 * Una lista de workflows escrita a mano dentro del control que evita ese fallo
 * es la broma que este repositorio ya se ha gastado dos veces, así que aquí se
 * vuelve a derivar del directorio.
 */
// El detector de empujones vive en `tests/setup/workflows.js`: lo comparte con
// `tests/ingesta-aprobacion.test.js`, que hace la misma pregunta por otro
// motivo, y dos copias acabarían contestando cosas distintas.
const DEPLOY = 'deploy-vercel.yml'
const ficheros = listarWorkflows()

describe('workflows — todo lo que empuja a main dispara despliegue', () => {
  const deploy = leer(DEPLOY)
  const declarados = [...deploy.matchAll(/^\s+- '([^']+)'$/gm)].map((m) => m[1])

  it('el disparador declara alguna lista (si no, no está midiendo nada)', () => {
    expect(declarados.length).toBeGreaterThan(1)
  })

  it('distingue empujar main de empujar la rama de una PR', () => {
    // Sin esto, afinar el detector para dejar pasar `cesel-entrega.yml` podría
    // haberlo dejado devolviendo `false` para TODO — y el control seguiría
    // verde sin mirar nada, que es el defecto que persigue.
    expect(empujaAMain('        run: git push')).toBe(true)
    expect(empujaAMain('          if git push origin HEAD; then')).toBe(true)
    expect(empujaAMain('          git push origin HEAD:refs/heads/main')).toBe(true)
    expect(empujaAMain('          bash scripts/empujar-replica.sh')).toBe(true)
    expect(empujaAMain('          # bash scripts/empujar-replica.sh')).toBe(false)
    expect(empujaAMain('          git push origin "$RAMA"')).toBe(false)
    expect(empujaAMain('          git push -u origin cesel-entrega-2025')).toBe(false)
    // Un `git push` citado dentro de un comentario no es un empujón.
    expect(empujaAMain('          # A bare `git push` loses the night data')).toBe(false)
  })

  it('cada workflow que hace git push está en la lista de workflow_run', () => {
    const pusheadores = ficheros
      .filter((f) => f !== DEPLOY)
      .filter((f) => empujaAMain(leer(f)))
      .map((f) => ({ fichero: f, nombre: nombreDe(leer(f)) }))

    // Anti-hueco: si el detector deja de encontrar pusheadores, este test
    // pasaría sin comprobar nada — que es justo el fallo que persigue.
    expect(pusheadores.length).toBeGreaterThan(3)

    const faltan = pusheadores.filter((p) => !declarados.includes(p.nombre))
    expect(
      faltan.map((p) => `${p.fichero} («${p.nombre}»)`),
      'empujan a main y no disparan despliegue',
    ).toEqual([])
  })

  // Cada comentario en un issue deja saltadas las ingestas, y cada una, un
  // `workflow_run`. Con la cola arriba, ésos echarían al despliegue que espera.
  it('la cola del despliegue es del trabajo, que un `if` puede saltar, y no del workflow', () => {
    const doc = load(deploy)
    expect(doc.concurrency).toBeUndefined()
    expect(doc.jobs.deploy.if).toContain("workflow_run.conclusion == 'success'")
    expect(doc.jobs.deploy.concurrency).toEqual({
      group: 'vercel-production',
      'cancel-in-progress': false,
    })
  })

  it('la lista no nombra workflows que no existen', () => {
    const nombres = ficheros.map((f) => nombreDe(leer(f)))
    for (const d of declarados) expect(nombres, `«${d}» no es ningún workflow`).toContain(d)
  })
})

/**
 * Las banderas de lanzamiento viven a mano en DOS ficheros, y tienen que decir
 * lo mismo.
 *
 * `e2e.yml` las pone «por paridad con producción»: sin la bandera, la ruta no
 * se monta, su spec se SALTA sola —seis pruebas y una pasada de axe— y la
 * página llega a producción sin que nada la haya ejercitado en CI. Una suite
 * que se pone verde por no ejecutarse es exactamente el defecto que este
 * repositorio lleva pagando desde que se auditó, y la paridad que lo evita
 * estaba confiada a que alguien se acordara de editar los dos sitios.
 */
describe('workflows — las banderas de producción se prueban en CI', () => {
  const banderas = (texto) =>
    new Set([...texto.matchAll(/^\s+(VITE_ENABLE_[A-Z_]+):\s*'true'$/gm)].map((m) => m[1]))

  const enDeploy = banderas(leer(DEPLOY))
  const enE2e = banderas(leer('e2e.yml'))

  it('mide algo: el despliegue enciende alguna bandera', () => {
    expect(enDeploy.size).toBeGreaterThan(0)
  })

  it('y al revés: ninguna se enciende sólo en e2e', () => {
    expect([...enE2e].filter((b) => !enDeploy.has(b))).toEqual([])
  })

  it('toda bandera encendida en producción lo está también en e2e', () => {
    const soloProd = [...enDeploy].filter((b) => !enE2e.has(b))
    expect(
      soloProd,
      'se despliegan en producción y su spec se salta en CI — la ruta llega al público sin que nada la ejercite',
    ).toEqual([])
  })

  // Playwright corre en otro paso que la build. Una spec que pregunta por la bandera con
  // `process.env` creería que está quitada y mediría lo contrario de lo que se sirve.
  it('las que una spec lee con `process.env` están también en el paso que la corre', () => {
    const dir = 'tests/e2e'
    const leidas = new Set(
      readdirSync(dir)
        .filter((f) => f.endsWith('.ts'))
        .flatMap((f) => [
          ...readFileSync(`${dir}/${f}`, 'utf8').matchAll(/process\.env\.(VITE_ENABLE_[A-Z_]+)/g),
        ])
        .map((m) => m[1]),
    )
    expect(leidas.size).toBeGreaterThan(0)
    const paso = load(leer('e2e.yml')).jobs.playwright.steps.find(
      (s) => s.run === 'npm run test:e2e',
    )
    expect([...leidas].filter((b) => enDeploy.has(b) && paso.env[b] !== 'true')).toEqual([])
  })

  // Las dos lecturas locales compilan por su cuenta. Sin una bandera leen una página que no
  // es la que se sirve. La ciudad con IA entera sólo la abre el barrido (`[ia]`).
  it.each(['.husky/pre-push', 'scripts/review-sweep.sh'])('%s compila con todas', (f) => {
    const orden = readFileSync(f, 'utf8')
      .replace(/\\\n\s*/g, '')
      .match(/^if ! (VITE_.*)npm run build/m)
    const puestas = new Set(
      [...(orden?.[1] ?? '').matchAll(/(VITE_ENABLE_[A-Z_]+)=true/g)].map((m) => m[1]),
    )
    expect([...enDeploy].filter((b) => !puestas.has(b))).toEqual([])
  })
})
