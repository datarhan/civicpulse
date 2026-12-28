/**
 * La huella que deja en la bitácora de una biografía un texto redactado
 * (`correct-journalist-report --redact`): `texto · sha256:<12 hex>`.
 *
 * SIN IMPORTS: la leen la página, el validador y el exportador del soul.md. La
 * calcula `huellaDeTexto` (src/scraper/journalist/redaccion.ts).
 */
export const HUELLA_DE_TEXTO_RE = /^texto · sha256:[0-9a-f]{12}$/

/** ¿Es este lado de una fila una huella, y no el texto? */
export const esHuellaDeTexto = (texto) => HUELLA_DE_TEXTO_RE.test(String(texto ?? ''))
