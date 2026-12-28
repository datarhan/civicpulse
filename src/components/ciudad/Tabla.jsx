import { useT } from '../../i18n'
import { entero, euros } from '../../lib/formatters'

/**
 * Las cuentas enteras: cada fila, un concepto; cada columna, un año. Los años van
 * agrupados por tramo, porque los servicios sólo se comparan dentro de uno.
 */
export default function Tabla({ vistas, tramos }) {
  const t = useT()
  const falta = t('ciudad.sinImporte')
  const primera = vistas[0]
  const codigosFuera = [
    ...new Map(vistas.flatMap((v) => v.fuera.map((p) => [p.codigo, p.nombre]))).entries(),
  ].sort(([a], [b]) => a.localeCompare(b))

  const grupos = [
    {
      titulo: t('ciudad.tabla.totales'),
      filas: [
        fila('poblacion', t('ciudad.habitantes'), (v) => entero(v.poblacion)),
        fila('entro', t('ciudad.entro'), (v) => euros(v.entro)),
        fila('prestamos', t('ciudad.tabla.prestamos'), (v) =>
          v.prestamos ? euros(v.prestamos) : t('ciudad.tabla.noConsta'),
        ),
        fila('salio', t('ciudad.salio'), (v) => euros(v.salio)),
      ],
    },
    {
      titulo: t('ciudad.tabla.servicios'),
      filas: primera.servicios.map((s, i) =>
        fila(s.id, s.nombre, (v) => euros(v.servicios[i].importe) || falta),
      ),
    },
    {
      titulo: t('ciudad.fuera'),
      filas: codigosFuera.map(([codigo, nombre]) =>
        fila(
          codigo,
          nombre,
          (v) => euros(v.fuera.find((p) => p.codigo === codigo)?.importe) || falta,
        ),
      ),
    },
    {
      titulo: t('ciudad.tabla.remanente'),
      filas: primera.remanente.map((r, i) =>
        fila(r.clave, r.nombre, (v) => euros(v.remanente[i].importe) || falta),
      ),
    },
  ]
  const nota = vistas.find((v) => v.notaRemanente)?.notaRemanente

  return (
    <>
      <div
        className="cp-ciudad-tabla"
        role="region"
        aria-label={t('ciudad.tabla.region')}
        tabIndex={0}
      >
        <table>
          <caption>{t('ciudad.tabla.pie')}</caption>
          <thead>
            <tr>
              <td />
              {tramos.map((x) => (
                <th key={x.desde} scope="colgroup" colSpan={x.hasta - x.desde + 1}>
                  {x.desde === x.hasta ? x.desde : `${x.desde}–${x.hasta}`}
                </th>
              ))}
            </tr>
            <tr>
              <th scope="col">{t('ciudad.tabla.concepto')}</th>
              {vistas.map((v) => (
                <th key={v.anio} scope="col" data-corte={v.anio === v.tramo.desde}>
                  {v.anio}
                  {v.provisional && <small>{t('ciudad.provisional.corto')}</small>}
                </th>
              ))}
            </tr>
          </thead>
          {grupos.map((g) => (
            <tbody key={g.titulo}>
              <tr>
                <th scope="rowgroup" colSpan={vistas.length + 1}>
                  <span>{g.titulo}</span>
                </th>
              </tr>
              {g.filas.map((f) => (
                <tr key={f.clave} data-fila={f.clave}>
                  <th scope="row">{f.nombre}</th>
                  {vistas.map((v) => (
                    <td
                      key={v.anio}
                      className="mono"
                      data-anio={v.anio}
                      data-corte={v.anio === v.tramo.desde}
                      data-falta={f.celda(v) === falta}
                    >
                      {f.celda(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      {nota && <p className="cp-ciudad-nota">{nota}</p>}
    </>
  )
}

const fila = (clave, nombre, celda) => ({ clave, nombre, celda })
