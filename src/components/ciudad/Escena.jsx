import { useEffect } from 'react'

/** Dónde va la ciudad en 3D. Todavía no se dibuja nada. */
export default function Escena({ alCambiarFase }) {
  useEffect(() => alCambiarFase('sin3D'), [alCambiarFase])
  return <div data-escena="" className="cp-ciudad__escena" />
}
