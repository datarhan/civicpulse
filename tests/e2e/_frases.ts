/**
 * Cómo se parte y se cuenta una frase, en un solo sitio.
 *
 * Es la regla del guion de la auditoría de las dos lecturas: cada línea, y
 * cada punto, interrogación o exclamación seguidos de espacio, abren frase; y
 * sólo cuentan las de seis palabras o más. La usan `en-breve-frases.spec.ts`
 * (las frases de «En breve») y `laboratorio-frases.spec.ts` (las páginas del
 * laboratorio). Dos copias de la regla medirían dos cosas distintas con el
 * mismo nombre.
 */

/** Las frases de un texto, partidas como en el guion de la auditoría. */
export function frases(texto: string): string[] {
  return texto
    .replace(/\n+/g, '. ')
    .split(/[.!?]\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 6)
}

/** Palabras con letra o cifra: un «·» o una raya no son palabra. */
export const palabras = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length
