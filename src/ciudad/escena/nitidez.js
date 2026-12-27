const ESCALONES = [1.5, 1.25, 1]
const LENTO_MS = 34.5
const PAUSA_MS = 250

/**
 * La nitidez que aguanta el teléfono a 30 imágenes por segundo.
 *
 * Baja un escalón tras dos segundos malos seguidos. Sube uno sólo si durante 15 s
 * ha sobrado tiempo para los píxeles de más: con la pantalla limitada a 30, 33 ms
 * no prueban nada. Si al subir vuelve a ir mal, baja y no insiste. Una pausa larga
 * (el teléfono en el bolsillo) no cuenta, pero tampoco borra lo contado.
 *
 * @returns {(ms: number) => number} la nitidez nueva, o 0 si no cambia
 */
export function regula(inicial, { minimo }) {
  const pasos = [inicial, ...ESCALONES.filter((e) => e < inicial && e >= minimo)]
  let i = 0
  let techo = 0 // el escalón más alto al que se puede volver
  let subio = false
  let asienta = 500
  let suma = 0
  let n = 0
  let malos = 0
  let sumaLarga = 0
  let nLarga = 0

  const cambia = (a) => {
    if (a > i && subio) techo = a
    subio = a < i
    i = a
    asienta = 500
    suma = n = malos = sumaLarga = nLarga = 0
    return pasos[i]
  }

  return (ms) => {
    if (ms > PAUSA_MS || pasos.length === 1) return 0
    if (asienta > 0) {
      asienta -= ms
      return 0
    }
    sumaLarga += ms
    nLarga++
    suma += ms
    n++
    if (suma < 1000) return 0
    malos = suma / n > LENTO_MS ? malos + 1 : 0
    suma = n = 0
    if (malos >= 2 && i < pasos.length - 1) return cambia(i + 1)
    if (sumaLarga < 15000) return 0
    const media = sumaLarga / nLarga
    sumaLarga = nLarga = 0
    if (i > techo && media <= LENTO_MS * (pasos[i] / pasos[i - 1]) ** 2) return cambia(i - 1)
    return 0
  }
}
