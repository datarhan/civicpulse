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
 * Un ministerio puede volver a entregar una fase cerrada, y aquí eso movería
 * cifras ya publicadas: una persona lee el avance antes. Cuándo se escribe y
 * cuándo no lo decide `decidirEscritura` (`src/scraper/eiel-resultados.ts`); en
 * veda electoral, nada que cambie.
 *
 * **Hoy no hace nada, ni pregunta.** Preguntar y publicar son dos permisos, y los
 * dos esperan la respuesta del ministerio (`consultaAutomatizadaAdmitida` y
 * `licenciaComprobada`): sin el primero el avance dice el motivo y sale con 0
 * antes de cualquier petición; sin el segundo no se escribe.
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
import { conCausas } from './lib/eiel-fetch'
import { correrEiel, empezarPasada } from './lib/eiel-orden'
import { PROMESAS } from './lib/veda'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')

async function main() {
  // Un «--confirmr» no puede acabar lanzando el avance, que es el que pregunta fuera.
  const sobran = process.argv.slice(2).filter((a) => a !== '--confirmar')
  if (sobran.length) throw new Error(`[eiel] no entiendo «${sobran.join(' ')}»: sólo --confirmar`)
  const confirmar = process.argv.includes('--confirmar')
  const rec = empezarPasada(confirmar)
  try {
    await correrEiel({
      confirmar,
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
