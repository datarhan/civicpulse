export default function Icono({ trazo, lleno = false }) {
  return (
    <svg viewBox="0 0 24 24" className="cp-ciudad__icono" data-lleno={lleno} aria-hidden="true">
      <path d={trazo} />
    </svg>
  )
}
