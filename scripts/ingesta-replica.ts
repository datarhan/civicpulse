/**
 * El paso «Extract fields» de todas las ingestas (`ingest-*.yml`): las cinco de
 * réplicas y la de votos de pleno.
 *
 *   npm run --silent ingesta:replica -- <plantilla>
 *
 * Publicar son dos pasadas, y las dos leen el issue como está en ese momento:
 *
 *   1. Con la etiqueta «publicar»: deja en RUNNER_TEMP/extracto.md el comentario
 *      que enseña lo que se publicaría y su código, y dice `paso=mostrar`. No se
 *      publica nada. El comentario lo pone el workflow después de probar la orden,
 *      para no pedir que se confirme algo que se va a rechazar.
 *   2. Con un comentario que es «/publicar <código>» y nada más: si el código es el
 *      del último extracto que enseñó el workflow, y ese extracto es, entero, el
 *      texto de ahora, dice `paso=publicar`.
 *
 * A mano (`workflow_dispatch`) es lo mismo, con el código en `inputs.confirmacion`.
 * Si algo no cuadra o no se puede comprobar, lo dice en el issue, sale con 1 y no se
 * publica nada. Un comentario que no es la orden se deja pasar sin contestar, y sin
 * `paso` el workflow no hace nada más. Las reglas están en
 * `scripts/lib/ingesta-replica.ts`.
 *
 * Lee del entorno GITHUB_EVENT_NAME, GITHUB_REPOSITORY, GITHUB_OUTPUT, RUNNER_TEMP,
 * ISSUE_NUMBER, GH_TOKEN (para `gh`) y CONFIRMACION, el comentario o el código.
 */
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  FORMULARIOS,
  ReplicaIlegible,
  bloque,
  codigoConfirmado,
  extracto,
  huella,
  huellaMostrada,
  leerReplica,
  motivoParaNoConfirmar,
} from './lib/ingesta-replica'
import { renglones } from './lib/ordenes-replica'

const CONSULTA = `query($owner: String!, $repo: String!, $numero: Int!) {
  repository(owner: $owner, name: $repo) {
    issue(number: $numero) {
      body createdAt
      labels(first: 100) { nodes { name } }
      comments(last: 100) { nodes { body viewerDidAuthor } }
    }
  }
}`

function entorno(nombre: string): string {
  const v = process.env[nombre]
  if (!v) throw new Error(`falta ${nombre} en el entorno`)
  return v
}
/**
 * `gh`, sin que nada de lo que lee o escribe llegue a la consola: el error de
 * `execFileSync` trae la orden entera, y la salida de Actions se obedece.
 */
function gh(args: string[], input?: string): string {
  const r = spawnSync('gh', args, { input, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
  if (r.status !== 0)
    throw new Error(`gh ${args[0]} ${args[1]} ha salido con ${r.status ?? 'una señal'}`)
  return r.stdout
}
const comenta = (numero: string, texto: string) =>
  gh(['issue', 'comment', numero, '--body-file', '-'], texto)

interface Issue {
  cuerpo: string
  abierto: string
  /** ¿Lleva ahora la etiqueta «publicar»? */
  etiquetado: boolean
  /** La huella del último extracto que enseñamos. */
  mostrada: string | null
}

function consulta(numero: string): Issue {
  const [owner, repo] = entorno('GITHUB_REPOSITORY').split('/')
  const respuesta = gh([
    ...['api', 'graphql', '-f', `query=${CONSULTA}`],
    ...['-f', `owner=${owner}`, '-f', `repo=${repo}`, '-F', `numero=${numero}`],
  ])
  let r: any
  try {
    r = JSON.parse(respuesta)
  } catch {
    // El mensaje de JSON.parse cita un trozo de lo que leyó.
    throw new Error('la API no ha devuelto JSON')
  }
  const issue = r?.data?.repository?.issue
  if (typeof issue?.body !== 'string') throw new Error('la API no ha devuelto el issue')
  const [etiquetas, comentarios] = [issue.labels, issue.comments].map((x) => x?.nodes)
  if (![etiquetas, comentarios].every(Array.isArray))
    throw new Error('la API no ha devuelto las etiquetas o los comentarios')
  return {
    cuerpo: issue.body,
    abierto: issue.createdAt,
    etiquetado: etiquetas.some((n: any) => n?.name === 'publicar'),
    mostrada: huellaMostrada(comentarios.filter((n: any) => typeof n?.body === 'string')),
  }
}

/**
 * ¿Hay en la rama un commit que publicó este mismo extracto? El paso que comitea
 * escribe la huella en el mensaje: es lo que queda aunque falle el comentario final.
 */
function yaPublicado(sha: string): boolean {
  const args = ['log', '-1', '--format=%H', '--fixed-strings', `--grep=Extracto-SHA256: ${sha}`]
  const r = spawnSync('git', args, { encoding: 'utf8' })
  if (r.status !== 0) throw new Error('no se ha podido leer el historial')
  return r.stdout.trim() !== ''
}

/** El código que se confirma, `null` si toca enseñar, o `undefined` si no es para nosotros. */
function queSeConfirma(): string | null | undefined {
  const evento = entorno('GITHUB_EVENT_NAME')
  const confirmacion = process.env.CONFIRMACION ?? ''
  if (evento === 'issues') return null
  if (evento === 'issue_comment') return codigoConfirmado(confirmacion) ?? undefined
  if (evento !== 'workflow_dispatch') throw new Error('no se sabe qué ha lanzado esta pasada')
  if (confirmacion === '') return null
  const codigo = codigoConfirmado(`/publicar ${confirmacion}`)
  if (!codigo) throw new Error('la confirmación no es un código de 16 cifras hexadecimales')
  return codigo
}

const OTRA_VEZ =
  'Para volver a intentarlo, quien mantiene el sitio tiene que quitar la etiqueta «publicar» y volver a ponerla: este workflow enseñará otro extracto, y hay que leerlo entero.'

function main(): void {
  const plantilla = process.argv[2] ?? ''
  if (!Object.hasOwn(FORMULARIOS, plantilla))
    throw new Error(`uso: ingesta:replica -- <${Object.keys(FORMULARIOS).join('|')}>`)
  const numero = entorno('ISSUE_NUMBER')
  // Entra en la huella: «07» y «7» son el mismo issue.
  if (!/^[1-9]\d*$/.test(numero)) throw new Error('ISSUE_NUMBER no es un número de issue')
  const salida = entorno('GITHUB_OUTPUT')

  const codigo = queSeConfirma()
  if (codigo === undefined) {
    // Sin comentario de vuelta: contestar a cada mención de la orden sería ruido.
    console.log(`[ingesta-replica] #${numero}: el comentario no es la orden de publicar`)
    return
  }
  const seNiega = (motivo: string): never => {
    comenta(numero, `:warning: No se ha publicado: ${motivo}. ${OTRA_VEZ}`)
    throw new Error(motivo)
  }
  const comprueba = <T>(que: string, f: () => T): T => {
    try {
      return f()
    } catch (e) {
      comenta(numero, `:warning: No se ha publicado: no se ha podido comprobar ${que}. ${OTRA_VEZ}`)
      throw e
    }
  }

  const issue = comprueba('cómo está este issue', () => consulta(numero))
  if (!issue.etiquetado) seNiega('el issue ya no lleva la etiqueta «publicar»')

  let campos: Record<string, string>
  try {
    campos = leerReplica(issue.cuerpo, plantilla)
  } catch (e) {
    if (e instanceof ReplicaIlegible) {
      const donde = e.linea
        ? `\n\nEs la línea ${e.linea.numero} del issue:\n\n${bloque(e.linea.texto.slice(0, 500))}`
        : ''
      comenta(
        numero,
        `:warning: No se ha publicado: ${e.message}.${donde}\n\nVuelve a enviar el formulario en texto corriente: sin formato, sin HTML, con los enlaces escritos tal cual (https://…) y sin tocar los rótulos.`,
      )
    }
    throw e
  }
  // En blanco, el día en que se abrió el issue, que es cuando llegó: sin decirlo,
  // la orden pondría el día en que se aprueba.
  if (campos.recibida === '')
    campos.recibida = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(
      new Date(issue.abierto),
    )

  const sha = huella(campos, plantilla, Number(numero))
  if (comprueba('si ya está publicado', () => yaPublicado(sha))) {
    comenta(
      numero,
      'Ya está publicada: este mismo texto se publicó desde este issue. No se ha hecho nada más.',
    )
    console.log(`[ingesta-replica] #${numero}: ya está publicada`)
    return
  }
  if (codigo === null)
    writeFileSync(join(entorno('RUNNER_TEMP'), 'extracto.md'), extracto(campos, plantilla, sha))
  else {
    const motivo = motivoParaNoConfirmar(codigo, issue.mostrada, sha)
    if (motivo) seNiega(motivo)
  }

  // Delimitador al azar: con uno fijo, una línea del texto podría cerrarlo.
  const fin = `FIN_${randomUUID()}`
  appendFileSync(
    salida,
    Object.entries({ ...campos, huella: sha, paso: codigo === null ? 'mostrar' : 'publicar' })
      .map(([k, v]) => `${k}<<${fin}\n${v}\n${fin}\n`)
      .join(''),
  )
  console.log(`[ingesta-replica] #${numero}: ${Object.keys(campos).join(', ')}`)
}

try {
  main()
} catch (e) {
  // Sin `::error::`: el workflow calla las órdenes en este paso y lo dice él.
  console.error(`[ingesta-replica]\n${renglones((e as Error).message)}`)
  process.exit(1)
}
