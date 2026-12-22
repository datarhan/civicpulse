import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

import {
  FORMULARIOS,
  ReplicaIlegible,
  bloque,
  constancia,
  leerReplica,
  motivoParaNoFiarse,
} from '../scripts/lib/ingesta-replica'

/** Leer la réplica de un issue: lo que se publica es lo que GitHub enseña a quien aprueba. */
const NOMBRES = Object.keys(FORMULARIOS)
const TEXTO = 'Una respuesta literal de prueba, con más de veinte caracteres.'

/** El cuerpo que escribe GitHub; `cambios`, por rótulo. */
function cuerpo(f: string, cambios: Record<string, string> = {}): string {
  return FORMULARIOS[f]
    .map((c) => {
      const defecto = c.forma ? TEXTO : c.obligatorio ? 'valor' : '_No response_'
      return `### ${c.rotulo}\n\n${cambios[c.rotulo] ?? defecto}`
    })
    .join('\n\n')
}
const texto = (f: string) => FORMULARIOS[f].find((c) => c.forma)!
const leeTexto = (f: string, t: string) =>
  leerReplica(cuerpo(f, { [texto(f).rotulo]: t }), f)[texto(f).salida!]

describe.each(NOMBRES)('%s', (f) => {
  const plantilla = load(readFileSync(`.github/ISSUE_TEMPLATE/${f}.yml`, 'utf8')) as {
    body: {
      type: string
      id?: string
      attributes: { label: string }
      validations?: { required?: boolean }
    }[]
  }
  const suyos = plantilla.body.filter((c) => c.id)

  it('los rótulos son los de la plantilla, en su orden', () => {
    expect(FORMULARIOS[f].map((c) => c.rotulo)).toEqual(suyos.map((c) => c.attributes.label))
    FORMULARIOS[f].forEach((c, i) => {
      expect(Boolean(c.forma), c.rotulo).toBe(suyos[i].type === 'textarea')
      if (c.obligatorio) expect(suyos[i].validations?.required, c.rotulo).toBe(true)
    })
  })

  it('lee un cuerpo normal, igual con saltos de Windows, y los blancos salen vacíos', () => {
    const campos = leerReplica(cuerpo(f), f)
    for (const c of FORMULARIOS[f].filter((x) => x.salida))
      expect(campos[c.salida!], c.rotulo).toBe(c.forma ? TEXTO : c.obligatorio ? 'valor' : '')
    expect(leerReplica(cuerpo(f).replaceAll('\n', '\r\n'), f)).toEqual(campos)
  })

  it('un obligatorio en blanco se nombra', () => {
    for (const c of FORMULARIOS[f].filter((x) => x.obligatorio))
      expect(() => leerReplica(cuerpo(f, { [c.rotulo]: '_No response_' }), f)).toThrow(
        `faltan campos obligatorios: «${c.rotulo}»`,
      )
  })

  // Un comentario que GitHub no pinta y que cambiaba de sitio la réplica.
  it('un comentario HTML, donde esté, no se publica', () => {
    const t = `### ${texto(f).rotulo}\n`
    for (const malo of [
      cuerpo(f).replace(t, `<!--\n${t}\nOtro texto que nadie ve, largo de sobra.\n-->\n${t}`),
      cuerpo(f, { [texto(f).rotulo]: `${TEXTO} <!-- y algo más -->` }),
      `<!-- x -->${cuerpo(f)}`,
      `${cuerpo(f)}\n<!--`,
    ])
      expect(() => leerReplica(malo, f)).toThrow(/comentario HTML/)
  })

  it('ningún rótulo del formulario puede repetirse ni ir dentro de la réplica', () => {
    for (const { rotulo } of FORMULARIOS[f])
      for (const falso of [
        `### ${rotulo}`,
        `## ${rotulo}`,
        `  ###   ${rotulo} ###`,
        `> ### **${rotulo}**`,
        `### ${rotulo.toUpperCase()}`,
        `${rotulo}\n---`,
      ])
        expect(() => leeTexto(f, `${TEXTO}\n\n${falso}\n\notro valor`), falso).toThrow(
          ReplicaIlegible,
        )
  })

  it('un rótulo sacado de su sitio, aunque salga una vez, tampoco', () => {
    const primero = FORMULARIOS[f][0].rotulo
    const [cabeza, ...resto] = cuerpo(f).split('\n\n### ')
    const movido = `### ${resto.join('\n\n### ')}\n\n${cabeza}`
    expect(() => leerReplica(movido, f)).toThrow(`«${primero}» no está donde`)
  })
})

describe('leerReplica', () => {
  it('un título que no es del formulario no corta la réplica, ni hay tope de líneas', () => {
    const largo = [
      'Primero.',
      '',
      '### Antecedentes',
      '',
      ...Array.from({ length: 90 }, (_, i) => `Línea ${i}.`),
    ]
    expect(leeTexto('resultado-response', largo.join('\n'))).toBe(largo.join('\n'))
    expect(leeTexto('finding-response', largo.join('\n'))).toBe(largo.filter(Boolean).join(' '))
    expect(leeTexto('queja-response', largo.join('\n'))).toBe(largo.filter(Boolean).join('\n'))
  })

  it('lo demás que GitHub no enseña tampoco pasa; un «<» o un enlace corrientes, sí', () => {
    for (const malo of [
      '<details><summary>Nota</summary>',
      'a <b hidden>b',
      '[//]: # (oculto)',
      '> [x]: https://ejemplo.test',
    ])
      expect(() => leeTexto('resultado-response', `${TEXTO}\n\n${malo}`), malo).toThrow(
        ReplicaIlegible,
      )
    const bueno = `${TEXTO} Nitrato < 50 mg/l, <https://ejemplo.test/a> y [nota](https://b.test).`
    expect(leeTexto('resultado-response', bueno)).toBe(bueno)
  })

  it('un campo de una línea con dos no se recorta: se rechaza', () => {
    expect(() =>
      leerReplica(
        cuerpo('finding-response', { 'Grupo que responde': 'PP\n\nPSOE' }),
        'finding-response',
      ),
    ).toThrow(/«Grupo que responde» tiene más de una línea/)
  })

  it('«no aplica» y un issue de antes del campo dejan el ministerio vacío', () => {
    const f = 'eficiencia-finding-response'
    expect(leerReplica(cuerpo(f, { 'Qué ministerio': 'no aplica' }), f).ministerio).toBe('')
    const antiguo = cuerpo(f).replace('### Qué ministerio\n\n_No response_\n\n', '')
    expect(antiguo).not.toContain('Qué ministerio')
    expect(leerReplica(antiguo, f)).toMatchObject({ ministerio: '', quote: TEXTO })
  })

  it('un formulario que no existe es un error nuestro, no de quien envía', () => {
    for (const f of ['otro', 'toString']) {
      expect(() => leerReplica('', f)).toThrow(/formulario desconocido/)
      expect(() => leerReplica('', f)).not.toThrow(ReplicaIlegible)
    }
  })
})

describe('motivoParaNoFiarse', () => {
  const aprobado = '2026-12-22T10:00:00Z'
  const estado = { cuerpo: 'a\nb', editado: null, aprobado }

  it('sin ediciones, o con la última antes de aprobar, se publica', () => {
    expect(motivoParaNoFiarse(estado, 'a\r\nb\r\n')).toBeNull()
    expect(motivoParaNoFiarse({ ...estado, editado: '2026-12-22T09:59:59Z' }, 'a\nb')).toBeNull()
    expect(motivoParaNoFiarse(estado, null)).toBeNull()
  })

  it('editado después, o en el mismo segundo, no: ni con evento ni a mano', () => {
    for (const editado of ['2026-12-22T10:00:01Z', aprobado])
      for (const foto of ['a\nb', null])
        expect(motivoParaNoFiarse({ ...estado, editado }, foto)).toMatch(/se editó después/)
  })

  it('si no se puede saber, tampoco', () => {
    expect(motivoParaNoFiarse({ ...estado, aprobado: null }, null)).toMatch(/no consta/)
    expect(motivoParaNoFiarse({ ...estado, aprobado: 'x' }, null)).toMatch(/no consta/)
    expect(motivoParaNoFiarse({ ...estado, editado: 'x' }, null)).toMatch(/no se ha podido/)
  })

  // Editar y volver a etiquetar mientras corre la primera pasada: las fechas
  // cuadran, pero la foto de esta pasada es la de antes.
  it('si la foto del evento no es el texto actual, tampoco', () => {
    expect(motivoParaNoFiarse(estado, 'otro')).toMatch(/ya no es el que había/)
  })
})

it('la constancia lleva cada campo y ninguna línea suya cierra el bloque', () => {
  const quote = 'Con ``` y ````` dentro.'
  const campos = { ...leerReplica(cuerpo('finding-response'), 'finding-response'), quote }
  const c = constancia(campos, 'finding-response')
  expect(c).toContain(`(verbatim, ≥20 caracteres):\n${quote}\n`)
  expect(c).toContain('ID del hallazgo:\nvalor')
  expect(c).toContain('URL de la fuente (opcional):\n(en blanco)')
  expect(c.match(/`{6}/g)).toHaveLength(2)
  expect(bloque('x')).toBe('```text\nx\n```')
})
