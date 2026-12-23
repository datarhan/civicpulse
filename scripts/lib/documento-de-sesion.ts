/**
 * ¿Es ese documento el de ESA sesión? Lo preguntan el formulario de votos y la orden
 * que da una votación por cotejada: con la clase no basta, porque cualquier vídeo de
 * YouTube es un «vídeo» y la portada de ribarroja.es cuenta como «acta».
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import type { VoteSourceKind } from '../../src/scraper/pleno-votes'
import { porQueNoEsSuActa, type FilaDeActa } from '../../src/scraper/regmeet-documentos'

/** Un vídeo que el sitio ya tiene por el de una sesión, por su fecha o por su id. */
export interface VideoDeSesion {
  ytId?: string | null
  plenoDate?: string
  plenoId?: string
}

/** Lo que el sitio sabe de cada sesión. */
export interface DocumentosDelSitio {
  /** `link` es la página de la sesión en el portal. */
  plenos: readonly { id: string; date: string; link?: string }[]
  videos: readonly VideoDeSesion[]
  actas: readonly FilaDeActa[]
}

export function documentosDelSitio(): DocumentosDelSitio {
  const filas = (f: string) => {
    const { items } = JSON.parse(readFileSync(resolve('public/data', f), 'utf8'))
    if (!Array.isArray(items)) throw new Error(`${f}: items no es una lista`)
    return items as never[]
  }
  return {
    plenos: filas('plenos.json'),
    videos: [...filas('pleno-videos.json'), ...filas('pleno-videos-regmeet.json')],
    actas: filas('pleno-actas.json'),
  }
}

/**
 * El id del vídeo en una dirección de YouTube, o `null`. Sólo las tres formas que
 * dicen un id y uno solo: `/watch?v=`, `/live/` y `youtu.be/`.
 */
export function idDeVideo(url: string): string | null {
  const { host, pathname, searchParams } = new URL(url)
  const v = searchParams.getAll('v')
  let id: string | undefined
  if (host === 'youtu.be' && v.length === 0) id = pathname.slice(1)
  else if (host === 'youtube.com' || host === 'www.youtube.com') {
    if (pathname === '/watch' && v.length === 1) id = v[0]
    else if (v.length === 0) id = /^\/live\/([^/]+)$/.exec(pathname)?.[1]
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null
}

/**
 * Por qué ese documento no es de ese pleno, o `null` si lo es. La fecha de la sesión es
 * la de plenos.json: la que diga una votación la escribe quien la escribe.
 */
export function deOtraSesion(
  { kind, url }: { kind: VoteSourceKind; url: string },
  plenoId: string,
  sitio: DocumentosDelSitio,
): string | null {
  const pleno = sitio.plenos.find((p) => p.id === plenoId)
  if (!pleno) return `el pleno «${plenoId}» no está en plenos.json`
  if (kind === 'video') {
    const id = idDeVideo(url)
    // Manda el que incrusta la página de esa sesión. El del canal se empareja por
    // la fecha de su título, y sólo cuenta si de la página no hay nada leído.
    const suyos = sitio.videos.filter((v) => v.plenoId === pleno.id)
    const valen =
      suyos.length > 0
        ? suyos
        : sitio.videos.filter((v) => v.plenoId === undefined && v.plenoDate === pleno.date)
    return id !== null && valen.some((v) => v.ytId === id)
      ? null
      : 'ese vídeo no consta como el vídeo de esa sesión en nuestras listas'
  }
  if (kind === 'regmeet')
    return pleno.link === url
      ? null
      : 'esa dirección no es la página de esa sesión que enlaza plenos.json'
  if (kind !== 'acta') return 'ese documento no es de los que se comprueban por sesión'
  // La fecha de la carpeta, que a `corregir-voto` le vale a falta de fila, aquí no:
  // la dirección la escribe cualquiera, y se publicaría como «Acta oficial».
  if (!sitio.actas.some((a) => a.plenoId === pleno.id))
    return 'el acta de esa sesión todavía no está en nuestra lista, así que no se puede comprobar que ese documento lo sea'
  return porQueNoEsSuActa(url, pleno, sitio.actas) === null
    ? null
    : 'ese documento no es el acta de esa sesión'
}
