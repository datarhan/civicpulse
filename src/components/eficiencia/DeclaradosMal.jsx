import { useEiel } from '../../hooks/useEiel'
import { listaDeclarada, puedeTenerLista } from '../../scraper/eiel-servicios'
import { entero, rellena } from '../../lib/formatters'
import { useT } from '../../i18n'

const estiloNota = {
  margin: '10px 0 0',
  fontSize: 'var(--fs-aux)',
  color: 'var(--ink70)',
  lineHeight: 1.6,
}

/**
 * Los sitios que la encuesta de infraestructuras (EIEL) declara en mal estado,
 * por su nombre, detrás del resultado de su misma fase y nunca sin él: es el
 * resultado quien dice cómo se lee la cifra y qué salvedades lleva.
 *
 * Nombra sitios, no personas: aquí no entra quién tiene la competencia. El
 * nombre va como lo escribe la fuente, y la entidad con su código, porque la
 * encuesta no trae el nombre de ninguna.
 *
 * El fichero sólo se pide si el servicio tiene lista y resultado publicado; por
 * eso son dos componentes, que un hook no puede ir detrás de un `if`.
 *
 * @param {{ servicioId: string, resultados?: any[] | null }} props
 */
export function DeclaradosMal({ servicioId, resultados }) {
  if (!puedeTenerLista(servicioId, resultados)) return null
  return <Lista servicioId={servicioId} resultados={resultados} />
}

function Lista({ servicioId, resultados }) {
  const t = useT()
  const { loading, error, data } = useEiel()
  const lista = loading || error ? null : listaDeclarada(servicioId, resultados, data)
  if (!lista) return null
  const { clave, fase, filas } = lista
  const una = {
    zonasVerdes: t('eficiencia.eiel.cosa.zonasVerdes.una'),
    deportivas: t('eficiencia.eiel.cosa.deportivas.una'),
  }[clave]
  const varias = {
    zonasVerdes: t('eficiencia.eiel.cosa.zonasVerdes'),
    deportivas: t('eficiencia.eiel.cosa.deportivas'),
  }[clave]
  // Atribución y licencia pueden no saberse todavía: lo que falta no se pinta.
  const fuente = data.fuente ?? {}
  const creditos = [fuente.atribucion, fuente.licencia].filter(Boolean)

  return (
    <section
      data-declarados-mal=""
      aria-labelledby="declarados-mal"
      style={{ marginTop: 22, maxWidth: 820 }}
    >
      <h3
        id="declarados-mal"
        style={{ margin: 0, fontSize: 'var(--fs-card)', fontWeight: 600, lineHeight: 1.3 }}
      >
        {t('eficiencia.eiel.titulo')}
      </h3>
      {filas.length === 0 ? (
        <p style={estiloNota}>{rellena(t('eficiencia.eiel.ninguna'), { fase, cosa: una })}</p>
      ) : (
        <>
          <p style={estiloNota}>
            {filas.length === 1
              ? rellena(t('eficiencia.eiel.intro.una'), { fase, cosa: una })
              : rellena(t('eficiencia.eiel.intro'), { fase, cosa: varias })}
          </p>
          <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0 }}>
            {filas.map((f, i) => (
              // Sin clave propia en la fuente: dos sitios pueden llamarse igual.
              <li
                key={i}
                style={{
                  display: 'flex',
                  gap: 12,
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  padding: '7px 0',
                  borderTop: '1px solid var(--border2)',
                  fontSize: 'var(--fs-aux)',
                }}
              >
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  {f.nombre ?? <em>{t('eficiencia.eiel.sinNombre')}</em>}{' '}
                  <span style={{ fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}>
                    · {t('eficiencia.eiel.entidad')} <span className="mono">{f.entidad}</span>
                  </span>
                </span>
                <span className="mono" data-superficie="" style={{ whiteSpace: 'nowrap' }}>
                  {entero(f.m2Propia)} m²
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p style={estiloNota}>
        <a href="/aviso-legal#rectificacion" style={{ color: 'var(--civic)' }}>
          {t('eficiencia.eiel.replica')}
        </a>
      </p>
      {fuente.url && fuente.nombre && (
        <p
          className="mono"
          data-fuente=""
          style={{ margin: '8px 0 0', fontSize: 'var(--fs-micro)', color: 'var(--ink50)' }}
        >
          {creditos.map((c) => `${c} · `).join('')}
          <a
            href={fuente.url}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'var(--civic)' }}
          >
            {fuente.nombre} ↗
          </a>
        </p>
      )}
    </section>
  )
}
