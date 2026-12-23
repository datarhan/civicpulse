/**
 * El paso «Extract fields» de todas las ingestas (`ingest-*.yml`): las cinco de
 * réplicas y la de votos de pleno.
 *
 *   npm run --silent ingesta:replica -- <plantilla>
 *
 * Comprueba que el texto es el que se aprobó, lo lee, deja en el issue la
 * constancia de lo leído y pasa los campos al paso siguiente por
 * `$GITHUB_OUTPUT`. Si algo no cuadra o no se puede comprobar, lo dice en el
 * issue, sale con 1 y no se publica nada. Las reglas están en
 * `scripts/lib/ingesta-replica.ts`.
 *
 * Lee del entorno GITHUB_EVENT_NAME, GITHUB_REPOSITORY, GITHUB_OUTPUT,
 * ISSUE_NUMBER, GH_TOKEN (para `gh`) y BODY_EVENTO, el cuerpo que trae el evento.
 */
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync } from 'node:fs'

import {
  FORMULARIOS,
  MARCA_CAMBIO,
  ReplicaIlegible,
  bloque,
  constancia,
  leerReplica,
  motivoParaNoFiarse,
  type EstadoDelIssue,
} from './lib/ingesta-replica'
import { renglones } from './lib/ordenes-replica'

const CONSULTA = `query($owner: String!, $repo: String!, $numero: Int!) {
  repository(owner: $owner, name: $repo) {
    issue(number: $numero) {
      body createdAt lastEditedAt
      labels(first: 100) { nodes { name } }
      timelineItems(first: 100, itemTypes: [LABELED_EVENT]) {
        pageInfo { hasNextPage }
        nodes { ... on LabeledEvent { createdAt label { name } } }
      }
      comments(last: 100) { nodes { createdAt body viewerDidAuthor } }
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

function consulta(numero: string): EstadoDelIssue & { abierto: string } {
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
  // `lastEditedAt` null es «nunca editado»; ausente es que no lo sabemos.
  if (typeof issue?.body !== 'string' || issue.lastEditedAt === undefined)
    throw new Error('la API no ha devuelto el issue entero')
  const [etiquetas, puestas, comentarios] = [issue.labels, issue.timelineItems, issue.comments].map(
    (x) => x?.nodes,
  )
  if (![etiquetas, puestas, comentarios].every(Array.isArray))
    throw new Error('la API no ha devuelto las etiquetas o los comentarios')
  // La primera vez que se aprobó importa tanto como la última: han de verse todas.
  if (issue.timelineItems.pageInfo?.hasNextPage !== false)
    throw new Error('el issue tiene más cambios de etiqueta de los que se leen')
  return {
    cuerpo: issue.body,
    editado: issue.lastEditedAt,
    aprobaciones: puestas
      .filter((n: any) => n?.label?.name === 'publicar')
      .map((n: any) => String(n.createdAt)),
    etiquetado: etiquetas.some((n: any) => n?.name === 'publicar'),
    // Sólo los nuestros, y con la marca al final: quien abrió el issue podría
    // escribirla él, o hacer que se la citemos al rechazarle una línea.
    avisos: comentarios
      .filter(
        (n: any) => n?.viewerDidAuthor === true && String(n.body).trimEnd().endsWith(MARCA_CAMBIO),
      )
      .map((n: any) => String(n.createdAt)),
    abierto: issue.createdAt,
  }
}

const OTRA_VEZ =
  'Quien mantiene el sitio tiene que leer el texto como está ahora y, si procede, quitar la etiqueta «publicar» y volver a ponerla.'

function main(): void {
  const plantilla = process.argv[2] ?? ''
  if (!Object.hasOwn(FORMULARIOS, plantilla))
    throw new Error(`uso: ingesta:replica -- <${Object.keys(FORMULARIOS).join('|')}>`)
  const numero = entorno('ISSUE_NUMBER')
  const salida = entorno('GITHUB_OUTPUT')

  let estado: ReturnType<typeof consulta>
  try {
    estado = consulta(numero)
  } catch (e) {
    comenta(
      numero,
      `:warning: No se ha publicado: no se ha podido comprobar si el texto cambió después de aprobarlo. ${OTRA_VEZ}`,
    )
    throw e
  }
  // Con la etiqueta, el texto es la foto del evento; a mano no hay foto, y vale
  // el de la API, que `motivoParaNoFiarse` exige anterior a la aprobación.
  const foto = entorno('GITHUB_EVENT_NAME') === 'issues' ? (process.env.BODY_EVENTO ?? '') : null
  const motivo = motivoParaNoFiarse(estado, foto)
  if (motivo) {
    comenta(
      numero,
      `:warning: No se ha publicado: ${motivo.motivo}. ${OTRA_VEZ}${motivo.cambiado ? `\n\n${MARCA_CAMBIO}` : ''}`,
    )
    throw new Error(motivo.motivo)
  }

  let campos: Record<string, string>
  try {
    campos = leerReplica(foto ?? estado.cuerpo, plantilla)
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
      new Date(estado.abierto),
    )

  // Antes de publicar: si la constancia no se puede dejar, no se publica.
  comenta(numero, constancia(campos, plantilla))
  // Delimitador al azar: con uno fijo, una línea del texto podría cerrarlo.
  const fin = `FIN_${randomUUID()}`
  appendFileSync(
    salida,
    Object.entries(campos)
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
