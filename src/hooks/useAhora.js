// @ts-check
import { useEffect, useState } from 'react'
import { ahora } from '../ciudad/ahora'

/** El día y la hora de Madrid, al minuto. Una pestaña que vuelve del fondo se pone en hora al volver. */
export function useAhora() {
  const [a, setA] = useState(() => ahora(Date.now()))
  useEffect(() => {
    const mira = () =>
      setA((v) => {
        const n = ahora(Date.now())
        return n.fecha === v.fecha && Math.floor(n.min) === Math.floor(v.min) ? v : n
      })
    const id = setInterval(mira, 2000)
    document.addEventListener('visibilitychange', mira)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', mira)
    }
  }, [])
  return a
}
