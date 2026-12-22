/**
 * El orden de la pasada de la EIEL, aparte del CLI para que una prueba pueda
 * fijar lo que importa: sin licencia comprobada no se lee nada, ni de la red ni
 * de la caché. Quien llama pone las lecturas; aquí sólo se decide si tocan.
 */
import { faltaLaLicencia, type EielSnapshot } from '../../src/scraper/eiel-resultados'

export const SIN_LICENCIA =
  'no se pregunta ni se escribe: falta comprobar la licencia y su atribución (la respuesta del ministerio)'

export async function pasada(a: {
  fuente: EielSnapshot['fuente']
  confirmar: boolean
  /** Primer paso: pregunta a la fuente. */
  avanzar: () => Promise<EielSnapshot>
  /** Segundo paso: rehace el avance de la caché. */
  rehacer: () => Promise<EielSnapshot>
  /** Lo que se hace con lo leído: contarlo y, si toca, escribirlo. */
  resolver: (nuevo: EielSnapshot) => Promise<void>
}): Promise<void> {
  if (faltaLaLicencia(a.fuente)) {
    console.log(`[eiel] ${SIN_LICENCIA}`)
    return
  }
  await a.resolver(a.confirmar ? await a.rehacer() : await a.avanzar())
}
