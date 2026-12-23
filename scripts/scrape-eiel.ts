#!/usr/bin/env tsx
/**
 * Construye public/data/eiel.json — el estado que la Encuesta de Infraestructura
 * y Equipamientos Locales (EIEL) declara para calles, zonas verdes, instalaciones
 * deportivas y alumbrado de Riba-roja, fase a fase.
 *
 * Son DOS pasos, y el segundo sólo puede confirmar el primero:
 *
 *   npm run scrape:eiel                  el avance: pregunta a la fuente, dice qué
 *                                        cambiaría y no escribe nada en public/
 *   npm run scrape:eiel -- --confirmar   escribe ESE avance, leyendo sólo la
 *                                        caché, y rehace indicadores.json
 *
 * El avance tiene otra forma, sin red, para cuando el ministerio no admita que un
 * programa consulte el sitio y sí que se reutilicen los datos:
 *
 *   npm run scrape:eiel -- --de-carpeta <carpeta> \
 *     --descargado-por "<Nombre Apellido>" --el AAAA-MM-DD
 *
 * Lee las respuestas que una persona consultó en el navegador y guardó enteras, una
 * por tabla y fase, con el nombre que les da la caché (`PARQUE-2025.json`). Con la
 * carpeta vacía o a medias dice cuáles faltan, qué hay que pedir y cómo se llama
 * cada una, y sale con 1 sin leer ninguna. Las comprobaciones son las de la red, y
 * todo o nada: si una no vale, no se prepara el avance. Se confirma igual. Una
 * respuesta vacía no dice de qué fase ni de qué municipio es: eso sólo lo asegura
 * quien la guardó.
 *
 * eiel.json se publica y dice que se descargaron a mano y qué día
 * (`fuente.descarga`), no quién: su validador rechaza un nombre. El nombre queda en
 * `.cache/eiel/avance.json` y en el manifiesto de la pasada, que no se versionan, y
 * por eso al confirmar se recuerda decirlo en el mensaje del commit.
 *
 * Un ministerio puede volver a entregar una fase cerrada, y aquí eso movería
 * cifras ya publicadas: una persona lee el avance antes. Cuándo se escribe y
 * cuándo no lo decide `decidirEscritura` (`src/scraper/eiel-resultados.ts`); en
 * veda electoral, nada que cambie.
 *
 * **Hoy no escribe nada, ni pregunta.** Preguntar y publicar son dos permisos, y los
 * dos esperan la respuesta del ministerio (`consultaAutomatizadaAdmitida` y
 * `licenciaComprobada`): sin el primero el avance de la red dice el motivo y sale
 * con 0 antes de cualquier petición; sin el segundo no se escribe, venga de donde
 * venga el avance.
 *
 * Fallar antes que publicar a medias: una respuesta que no es 200, un plazo
 * agotado, una página que el parser no entiende o todas vacías salen con 1 y
 * `eiel.json` sigue como estaba. Si lo que falla es `compute:indicadores`, con
 * `eiel.json` ya escrito, queda una marca en `.cache/eiel/`: la pasada siguiente lo
 * dice, y volver a confirmar lo repite.
 *
 * Cortés: User-Agent del proyecto, un GET por tabla y fase con pausa entre
 * ellos, y lo respondido se guarda en `.cache/eiel/`.
 *
 * Aquí sólo están los argumentos, las rutas y el manifiesto; la pasada es
 * `correrEiel` (`scripts/lib/eiel-orden.ts`), que las pruebas corren entera.
 */
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { leerArgumentos } from './lib/eiel-a-mano'
import { conCausas } from './lib/eiel-fetch'
import { correrEiel, empezarPasada } from './lib/eiel-orden'
import { PROMESAS } from './lib/veda'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')

async function main() {
  // Un «--confirmr» no puede acabar lanzando el avance, que es el que pregunta fuera.
  const { confirmar, aMano } = leerArgumentos(process.argv.slice(2))
  const rec = empezarPasada(confirmar, aMano !== null)
  try {
    await correrEiel({
      confirmar,
      aMano,
      rec,
      entorno: {
        cache: join(ROOT, '.cache/eiel'),
        out: join(ROOT, 'public/data/eiel.json'),
        promesas: join(ROOT, PROMESAS),
        pausaMs: 3000,
        pedir: fetch,
        recalcular: () =>
          execFileSync('npm', ['run', 'compute:indicadores'], { cwd: ROOT, stdio: 'inherit' }),
      },
    })
  } catch (err) {
    rec.finish({ exitCode: 1 })
    throw err
  }
  rec.finish()
}

main().catch((err) => {
  console.error(conCausas(err))
  process.exit(1)
})
