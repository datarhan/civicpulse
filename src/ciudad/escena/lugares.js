import { caja, dentro, rejilla } from './trazado'

/**
 * Qué edificios son de un servicio municipal. Se decide aquí y no al construir los
 * ficheros, para que nada de OpenStreetMap entre en el del Catastro.
 *
 * Un contorno de OpenStreetMap puede abarcar una casa o una nave vecina: dentro de él sólo
 * cuentan los edificios que el Catastro da como servicio público.
 *
 * @returns {Map<number, string>} grupo → servicio. Lo que no casa no aparece.
 */
export function asignaLugares(edificios, lugares) {
  const casas = rejilla(60)
  const centros = edificios.map((e) => {
    const p = e.contorno
    casas.pon(caja(p), e)
    let x = 0
    let y = 0
    for (let i = 0; i < p.length; i += 2) {
      x += p[i]
      y += p[i + 1]
    }
    return [x / (p.length / 2), y / (p.length / 2)]
  })
  const sale = new Map()
  for (const { servicio, punto, contorno } of lugares) {
    if (punto) {
      for (const e of casas.en(...punto))
        if (dentro(...punto, e.contorno)) sale.set(e.grupo, servicio)
      continue
    }
    const plano = contorno.flat()
    edificios.forEach((e, i) => {
      if (e.uso === 'publico' && dentro(...centros[i], plano)) sale.set(e.grupo, servicio)
    })
  }
  return sale
}
