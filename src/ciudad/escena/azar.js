/** Azar que se repite: la misma semilla da siempre la misma ciudad. */
export function dado(semilla) {
  let s = semilla
  const tira = () => (s = (s * 16807) % 2147483647) / 2147483647
  tira.siembra = (n) => {
    s = n
  }
  return tira
}
