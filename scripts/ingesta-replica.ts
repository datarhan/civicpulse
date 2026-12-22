/**
 * El paso «Extract fields» de las cinco ingestas de réplicas (`ingest-*.yml`).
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
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync } from 'node:fs'

import {
  FORMULARIOS,
  ReplicaIlegible,
  constancia,
  leerReplica,
  motivoParaNoFiarse,
  type EstadoDelIssue,
} from './lib/ingesta-replica'

const CONSULTA = `query($owner: String!, $repo: String!, $numero: Int!) {
  repository(owner: $owner, name: $repo) {
    issue(number: $numero) {
      body createdAt lastEditedAt
      timelineItems(last: 100, itemTypes: [LABELED_EVENT]) {
        nodes { ... on LabeledEvent { createdAt label { name } } }
      }
    }
  }
}`

function entorno(nombre: string): string {
  const v = process.env[nombre]
  if (!v) throw new Error(`falta ${nombre} en el entorno`)
  return v
}
const gh = (...args: string[]) =>
  execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
const comenta = (numero: string, texto: string) => gh('issue', 'comment', numero, '--body', texto)

function consulta(numero: string): EstadoDelIssue & { abierto: string } {
  const [owner, repo] = entorno('GITHUB_REPOSITORY').split('/')
  const r = JSON.parse(
    gh(
      'api',
      'graphql',
      ...['-f', `query=${CONSULTA}`, '-f', `owner=${owner}`, '-f', `repo=${repo}`],
      ...['-F', `numero=${numero}`],
    ),
  )
  const issue = r?.data?.repository?.issue
  // `lastEditedAt` null es «nunca editado»; ausente es que no lo sabemos.
  if (typeof issue?.body !== 'string' || issue.lastEditedAt === undefined)
    throw new Error('la API no ha devuelto el issue entero')
  const aprobaciones = (issue.timelineItems?.nodes ?? [])
    .filter((n: any) => n?.label?.name === 'publicar')
    .map((n: any) => String(n.createdAt))
    .sort()
  return {
    cuerpo: issue.body,
    editado: issue.lastEditedAt,
    aprobado: aprobaciones.at(-1) ?? null,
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
    comenta(numero, `:warning: No se ha publicado: ${motivo}. ${OTRA_VEZ}`)
    throw new Error(motivo)
  }

  let campos: Record<string, string>
  try {
    campos = leerReplica(foto ?? estado.cuerpo, plantilla)
  } catch (e) {
    if (e instanceof ReplicaIlegible)
      comenta(
        numero,
        `:warning: No se ha publicado: ${e.message}. Vuelve a enviar el formulario con la réplica en texto corriente: sin formato, sin HTML, con los enlaces escritos tal cual (https://…) y sin tocar los rótulos.`,
      )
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
  console.error(`::error::${(e as Error).message}`)
  process.exit(1)
}
