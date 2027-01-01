import { useEffect, useRef, useState } from 'react'

/**
 * Unos pasos, uno detrás de otro, en las torres y en la ficha a la vez. Los usan la ficha de un
 * servicio y la lista de todos.
 *
 * @param {object} o
 * @param {string} o.clave de qué se cuenta: si cambia (otro año, otra torre, otro idioma), se deja
 * @param {number[]} o.dura lo que dura cada paso en milisegundos, desde el 1
 * @param {(paso: number) => void} o.alContar en cada paso, y con 0 al acabar
 * @param {boolean} [o.sueltaAlIrse] si hay que avisar también al quitar la ficha a medias
 * @param {boolean} [o.seQueda] si el último paso no se va solo en ninguna pantalla
 * @returns {{ paso: number, cuenta: (e: Event) => void, estrecho: boolean }} por cuál va (0 si no
 *   se cuenta), lo que hace el botón y si la ficha está sobre la ciudad
 */
export function useCuento({ clave, dura, alContar, sueltaAlIrse = false, seQueda = false }) {
  const [paso, setPaso] = useState(0)
  const [estrecho, setEstrecho] = useState(false)
  const pide = useRef(null)
  pide.current = alContar
  const ultimo = dura.length - 1
  const tarda = dura[paso]
  // La escena ya ha vuelto a poner las suyas.
  const de = useRef(clave)
  useEffect(() => {
    if (de.current !== clave) setPaso(0)
    de.current = clave
  }, [clave])
  const contaba = useRef(false)
  useEffect(() => {
    if (!paso && !contaba.current) return undefined
    contaba.current = paso > 0
    pide.current(paso)
    // Donde la ficha tapa las torres, entera la abre quien lee.
    if (!paso || (paso === ultimo && (estrecho || seQueda))) return undefined
    const id = setTimeout(() => setPaso(paso === ultimo ? 0 : paso + 1), tarda)
    return () => clearTimeout(id)
  }, [paso, estrecho, seQueda, ultimo, tarda])
  useEffect(
    () => () => {
      if (sueltaAlIrse && contaba.current) pide.current(0)
      contaba.current = false
    },
    [sueltaAlIrse],
  )
  const cuenta = (e) => {
    // Un doble clic lo empezaría y lo pararía.
    if (e.detail > 1) return
    const ancho = e.currentTarget.closest('.cp-ciudad__marco')?.clientWidth
    setEstrecho(ancho > 0 && ancho < 820)
    setPaso(paso ? 0 : 1)
  }
  return { paso, cuenta, estrecho }
}
