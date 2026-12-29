/**
 * Lo que queda en la bitácora de una biografía en lugar de un texto redactado
 * (`correct-journalist-report --redact`).
 *
 * Una marca fija y no una huella: con un texto corto, o con todo lo demás a la
 * vista, un sha256 sin sal confirma el nombre a quien lo pruebe.
 *
 * SIN IMPORTS: la leen la página, el validador y el exportador del soul.md.
 */
export const TEXTO_RETIRADO = 'texto · no se reproduce'

/** ¿Es este lado de una fila la marca, y no el texto? */
export const esTextoRetirado = (texto) => texto === TEXTO_RETIRADO
