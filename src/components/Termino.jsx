import { Fragment, useId, useRef, useState } from 'react'
import { useT } from '../i18n'
import { GLOSARIO, partesConTerminos } from '../glosario'
import { rellena } from '../lib/formatters'
import { useGlosario } from '../hooks/useGlosario'

/*
 * Los términos del glosario en una frase nuestra, y la definición que abren.
 *
 * Nacieron dentro de «En breve» (`EnBreve.jsx`); viven aquí para que cualquier
 * frase del catálogo con `[[clave|texto]]` pueda abrir su entrada sin montar una
 * tarjeta entera —la etiqueta de correcciones de los reportajes es la primera—.
 * Sólo prosa nuestra lleva la marca: un literal de una fuente nunca.
 *
 * Quien los usa guarda qué término está abierto (`abierto`) y pinta la
 * definición donde le quepa: debajo de la frase, o en la fila siguiente.
 */

/**
 * Una frase con sus términos del glosario como botones. El botón dice si su
 * definición está abierta (`aria-expanded`) y a qué panel apunta.
 */
export function FraseConTerminos({ frase, abierto, onAbrir, idPanel }) {
  const partes = partesConTerminos(frase)
  const out = []
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i]
    if (typeof p === 'string') {
      out.push(<Fragment key={i}>{p}</Fragment>)
      continue
    }
    const boton = (
      <button
        type="button"
        className="cp-termino"
        aria-expanded={abierto === p.clave}
        // Sólo mientras el panel existe: un `aria-controls` hacia un id que no
        // está en el DOM es un atributo inválido.
        aria-controls={abierto === p.clave ? idPanel : undefined}
        onClick={() => onAbrir(abierto === p.clave ? null : p.clave)}
      >
        {p.texto}
      </button>
    )
    // La puntuación que sigue al término va pegada a él. Un <button> se maqueta
    // como una caja aunque sea `inline`, así que la línea podía partirse entre el
    // término y su coma: «tope del presupuesto» al final de una línea y «, no un
    // gasto» al principio de la siguiente.
    const siguiente = partes[i + 1]
    const pegada = typeof siguiente === 'string' ? siguiente.match(/^[,.;:)»?!]+/) : null
    if (pegada) {
      out.push(
        <span key={i} style={{ whiteSpace: 'nowrap' }}>
          {boton}
          {pegada[0]}
        </span>,
      )
      partes[i + 1] = siguiente.slice(pegada[0].length)
    } else {
      out.push(<Fragment key={i}>{boton}</Fragment>)
    }
  }
  return out
}

/**
 * La definición abierta, del glosario (`useGlosario`). Una entrada `propio` es
 * una palabra nuestra —«corrección»—, no una magnitud oficial con otro nombre, y
 * no lleva la línea «Nombre oficial: …», que repetiría la palabra. Tampoco la
 * lleva una `mismoNombre`, que se pinta ya con el nombre de la sede («moción»).
 *
 * `enLinea` la pinta con `<span>`s: dentro de un párrafo (`TerminoEnLinea`) un
 * `<div>` o un `<p>` es HTML inválido. Se ve igual: `.cp-en-breve-def` ya es
 * flex, y cada línea lleva `display: block`.
 */
export function DefinicionGlosario({ clave, id, onCerrar, className, enLinea = false }) {
  const t = useT()
  const entrada = useGlosario().find((g) => g.clave === clave)
  const Caja = enLinea ? 'span' : 'div'
  const Linea = enLinea ? 'span' : 'p'
  const bloque = enLinea ? { display: 'block' } : {}
  return (
    <Caja
      id={id}
      className={className ? `cp-en-breve-def ${className}` : 'cp-en-breve-def'}
      aria-live="polite"
    >
      {entrada && (
        <>
          <Caja style={{ ...bloque, flex: 1, minWidth: 0 }}>
            <Caja className="cp-en-breve-def-rotulo" style={bloque}>
              {t('glosario.rotulo')}
            </Caja>
            <Linea
              style={{ ...bloque, margin: '4px 0 0', fontSize: 'var(--fs-aux)', lineHeight: 1.5 }}
            >
              {entrada.def}
            </Linea>
            {!entrada.propio && !entrada.mismoNombre && (
              <Linea
                style={{
                  ...bloque,
                  margin: '4px 0 0',
                  fontSize: 'var(--fs-micro)',
                  color: 'var(--ink50)',
                }}
              >
                {rellena(t('glosario.oficial'), { nombre: entrada.termino })}
              </Linea>
            )}
          </Caja>
          <button
            type="button"
            className="cp-en-breve-cerrar"
            aria-label={t('glosario.cerrar')}
            onClick={onCerrar}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" fill="none" />
            </svg>
          </button>
        </>
      )}
    </Caja>
  )
}

/**
 * Un término del glosario dentro de la prosa de una pieza: la palabra, tal cual
 * está escrita, se vuelve el botón que abre su definición, y la definición se
 * abre debajo de ella, dentro del mismo párrafo.
 *
 * Las frases del catálogo marcan sus términos con `[[clave|texto]]`; el cuerpo
 * de un reportaje es JSX escrito a mano, así que lo marca este componente.
 * Envuelve y no reescribe: el texto que lee el lector es `children`, letra por
 * letra, y luego `pegada` (tests/reportajes-lectura.test.jsx lo comprueba, y
 * que cada pieza ata cada término una sola vez). Se ata en la primera prosa
 * escrita en la página que lo usa; antes puede salir en texto de la
 * instantánea o en un título, que no llevan marca. Sólo prosa nuestra: nunca
 * dentro de una cita.
 *
 * `pegada` es la puntuación que sigue al término («», «,»): va en la misma caja
 * sin partir que el botón, como en `FraseConTerminos`, y la definición se abre
 * después de ella. Si no, la línea podía partirse entre «coste efectivo» y su
 * «»», y con la definición abierta el «»» caía debajo de la caja.
 *
 * Al cerrar, el foco vuelve a la palabra: el botón de cerrar desaparece con la
 * definición, y el foco caía al <body>, lejos del sitio donde se leía. Escape
 * cierra también, desde la palabra o desde la definición.
 *
 * Una clave que no está en `GLOSARIO` deja el texto llano, como
 * `partesConTerminos`: un término sin definición no se pinta como si la tuviera.
 *
 * @param {{ clave: string, children: string, pegada?: string }} props
 */
export function TerminoEnLinea({ clave, children, pegada = '' }) {
  const [abierto, setAbierto] = useState(false)
  const idPanel = `${useId()}-def`
  const boton = useRef(/** @type {HTMLButtonElement | null} */ (null))
  if (!GLOSARIO.includes(clave)) return `${children}${pegada}`
  const cierra = () => {
    setAbierto(false)
    boton.current?.focus()
  }
  const alTeclear = (/** @type {import('react').KeyboardEvent} */ e) => {
    if (e.key === 'Escape' && abierto) {
      e.stopPropagation()
      cierra()
    }
  }
  const palabra = (
    <button
      ref={boton}
      type="button"
      className="cp-termino"
      data-termino={clave}
      aria-expanded={abierto}
      aria-controls={abierto ? idPanel : undefined}
      onClick={() => setAbierto(!abierto)}
      onKeyDown={alTeclear}
    >
      {children}
    </button>
  )
  return (
    <>
      {pegada ? (
        <span style={{ whiteSpace: 'nowrap' }}>
          {palabra}
          {pegada}
        </span>
      ) : (
        palabra
      )}
      {abierto && (
        // El Escape de dentro (con el foco en «cerrar») sube hasta aquí.
        <span onKeyDown={alTeclear}>
          <DefinicionGlosario
            clave={clave}
            id={idPanel}
            onCerrar={cierra}
            className="cp-definicion-en-linea"
            enLinea
          />
        </span>
      )}
    </>
  )
}
