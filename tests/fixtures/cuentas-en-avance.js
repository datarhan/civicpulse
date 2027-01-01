/**
 * Las cuentas publicadas con un solo ejercicio en avance: el que se diga.
 *
 * Que un año sea provisional depende del día: el Ministerio publicó la
 * liquidación definitiva de 2025 el 30-12-2026 y no quedó ninguno. El aviso hay que
 * probarlo igual, así que el avance se pone aquí y no se espera del fichero.
 */
export const conAvance = (cuentas, anio) => ({
  ...cuentas,
  ejercicios: cuentas.ejercicios.map((e) => ({
    ...e,
    estado: e.anio === anio ? 'avance' : 'definitiva',
  })),
})
