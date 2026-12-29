import { ORIGEN } from './formato'

/** WGS84 → EPSG:25830, serie de Krüger de orden 4 sobre GRS80 (error < 1 mm). */
export function aUtm30(lat: number, lon: number): [number, number] {
  const a = 6378137
  const f = 1 / 298.257222101
  const n = f / (2 - f)
  const A = (a / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64)
  const alfa = [
    n / 2 - (2 / 3) * n ** 2 + (5 / 16) * n ** 3 + (41 / 180) * n ** 4,
    (13 / 48) * n ** 2 - (3 / 5) * n ** 3 + (557 / 1440) * n ** 4,
    (61 / 240) * n ** 3 - (103 / 140) * n ** 4,
    (49561 / 161280) * n ** 4,
  ]
  const e = (2 * Math.sqrt(n)) / (1 + n)
  const fi = (lat * Math.PI) / 180
  const dl = ((lon + 3) * Math.PI) / 180
  const t = Math.sinh(Math.atanh(Math.sin(fi)) - e * Math.atanh(e * Math.sin(fi)))
  const xi = Math.atan2(t, Math.cos(dl))
  const eta = Math.atanh(Math.sin(dl) / Math.hypot(1, t))
  let x = eta
  let y = xi
  alfa.forEach((v, i) => {
    const k = 2 * (i + 1)
    x += v * Math.cos(k * xi) * Math.sinh(k * eta)
    y += v * Math.sin(k * xi) * Math.cosh(k * eta)
  })
  return [500000 + 0.9996 * A * x, 0.9996 * A * y]
}

export const enCiudad = ({ lat, lon }: { lat: number; lon: number }): [number, number] => {
  const [x, y] = aUtm30(lat, lon)
  return [x - ORIGEN.x, y - ORIGEN.y]
}
