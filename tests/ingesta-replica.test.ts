import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

import {
  FORMULARIOS,
  ReplicaIlegible,
  bloque,
  codigoConfirmado,
  codigoDe,
  envuelve,
  esOrdenMalEscrita,
  extracto,
  extractoMostrado,
  huella,
  leerReplica,
  motivoParaNoConfirmar,
} from '../scripts/lib/ingesta-replica'
import type { VideoDeSesion } from '../scripts/lib/documento-de-sesion'
import { votoDelFormulario, YaPublicada } from '../scripts/lib/voto-formulario'
import { seatsFromOfficials } from '../src/scraper/corporation-seats'
import { DEPARTMENT_LABEL } from '../src/scraper/departments'
import { validateVote, type VoteRetraction } from '../src/scraper/pleno-votes'

/** Leer la réplica de un issue: lo que se publica es lo que GitHub enseña a quien aprueba. */
const NOMBRES = Object.keys(FORMULARIOS)
const TEXTO = 'Una respuesta literal de prueba, con más de veinte caracteres.'

/** Lo que se escribe en los campos que sólo admiten un dato. */
const DATOS: Record<string, string> = {
  pleno_id: 'k4olcs',
  item: '3',
  outcome: 'aprobado',
  votes: 'PSOE:a_favor:11\nPP:en_contra',
  source_url: 'https://www.ribarroja.es/acta.pdf',
  consultado: '2026-05-02',
}
type Campo = (typeof FORMULARIOS)[string][number]
const defecto = (c: Campo) =>
  c.vale
    ? c.obligatorio
      ? DATOS[c.salida!]
      : '_No response_'
    : c.forma
      ? TEXTO
      : c.obligatorio
        ? 'valor'
        : '_No response_'

/** El cuerpo que escribe GitHub; `cambios`, por rótulo. */
function cuerpo(f: string, cambios: Record<string, string> = {}): string {
  return FORMULARIOS[f]
    .map((c) => `### ${c.rotulo}\n\n${cambios[c.rotulo] ?? defecto(c)}`)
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
      expect(campos[c.salida!], c.rotulo).toBe(defecto(c).replace('_No response_', ''))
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
        `1. - ### ${rotulo}`,
        `### \\${rotulo}`,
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
  it('no hay tope de líneas', () => {
    const largo = [
      'Primero.',
      '',
      'Antecedentes:',
      '',
      ...Array.from({ length: 90 }, (_, i) => `Línea ${i}.`),
    ]
    expect(leeTexto('resultado-response', largo.join('\n'))).toBe(largo.join('\n'))
    expect(leeTexto('finding-response', largo.join('\n'))).toBe(largo.filter(Boolean).join(' '))
    expect(leeTexto('queja-response', largo.join('\n'))).toBe(largo.filter(Boolean).join('\n'))
  })

  // Uno por construcción. Cada una se prueba suelta y dentro de citas y listas.
  it.each([
    ['comentario HTML', '<!-- x -->'],
    ['declaración', '<!DOCTYPE x>'],
    ['CDATA', '<![CDATA[x]]>'],
    ['instrucción', '<?x ?>'],
    ['etiqueta', '<details>'],
    ['etiqueta sin cerrar', 'a <b hidden'],
    ['etiqueta de cierre', '</p>'],
    ['etiqueta en varias líneas', '<span\ntitle="x">'],
    ['autoenlace con espacios', '<https://ejemplo.test/a b>'],
    ['autoenlace de otro esquema', '<javascript:x>'],
    ['autoenlace sin cerrar', '<https://ejemplo.test'],
    ['correo con atributos', '<a@ejemplo.test hidden>'],
    ['comillas de ángulo dobles', '<<la obra>>'],
    ['definición de enlace', '[x]: https://ejemplo.test "oculto"'],
    ['comentario con definición', '[//]: # (oculto)'],
    ['definición con destino debajo', '[x]:\nhttps://ejemplo.test'],
    ['definición con rótulo partido', '[x\ny]: https://ejemplo.test'],
    ['nota al pie', '[^1]: oculto'],
    ['enlace con título', '[x](https://ejemplo.test "oculto")'],
    ['imagen con título', '![x](https://ejemplo.test "oculto")'],
    ['imagen', '![oculto](https://ejemplo.test/a.png)'],
    ['enlace con formato', '[x](https://ejemplo.test)'],
    ['enlace con espacios dentro', '[x]( https://ejemplo.test )'],
    ['enlace por referencia', '[x][y]'],
    ['código con nombre', '```js oculto\nx\n```'],
    ['código con nombre, con ~', '~~~ oculto\nx\n~~~'],
    ['código con nombre y valla larga', '`````oculto\nx\n`````'],
    ['código sin nombre', '```\nx = 1\n```'],
    ['código sin nombre, con ~', '~~~\nx = 1\n~~~'],
    ['código sangrado', '    x = 1'],
    ['código sangrado con el texto lejos', `    x${' '.repeat(200)}oculto`],
    ['código sangrado con tabulador', '\tx = 1'],
    ['texto empujado fuera de la vista', `Un texto${' '.repeat(8)}oculto`],
    ['lo mismo con espacios duros', `Un texto${'\u00A0'.repeat(8)}oculto`],
    ['subrayado con marca de lista', 'Quién responde\n- \nmás texto'],
    ['subrayado con marca de lista y tabulador', 'Quién responde\n-\t\nmás texto'],
    ['entidad', 'a&zwnj;b'],
    ['entidad numérica', 'a&#8203;b'],
    ['entidad hexadecimal', 'a&#x200B;b'],
    ['fórmula', '$\\phantom{oculto}$'],
    ['tabla', '| a |\n| - |\n| b | oculto |'],
    ['tabla sin barras en los guiones', 'a\n:-\nb | oculto'],
    ['título subrayado', 'Quién\nresponde\n---'],
    ['espacio de ancho cero que tapa una etiqueta', '<\u200Bdetails>'],
    ['unión de ancho cero', 'a\u200Db'],
    ['cambio de dirección', 'a\u202Eb'],
    ['espacio de ancho cero', 'a\u200Bb'],
    ['guion opcional', 'a\u00ADb'],
    ['salto de página', 'a\fb'],
    ['separador de línea', 'a\u2028b'],
    ['separador de párrafo', 'a\u2029b'],
    ...['\u200B', '\u00AD'].flatMap((c) =>
      ['---', '===', '3. b'].map((l) => [
        `una línea que parece en blanco (${c.codePointAt(0)!.toString(16)}) antes de «${l}»`,
        `2. a\n${c}\n${l}`,
      ]),
    ),
    ['guion opcional que tapa un título', '\u00AD### Quién responde'],
    ['relleno hangul', 'a\u3164b'],
    ['etiquetas de Unicode', 'a\u{E0041}b'],
    ['carácter de control', 'a\u0007b'],
    ['un título', '### Antecedentes'],
    ['un rótulo con una letra cirílica', '### Qui\u0435n responde'],
    ['un rótulo con un selector de variante', '### Qui\u00E9n\uFE0F responde'],
    ['una almohadilla sin espacio', '#123'],
    ['una casilla de tareas', '- [ ] pendiente'],
    ['una casilla marcada', '- [x] hecha'],
    ['un aviso', '[!NOTE]\ntexto'],
    ['tachado', 'no ~~sí~~'],
    ['tachado con una virgulilla', 'no ~sí~'],
    ['una lista que salta números', '1. a\n3. b'],
    ['una lista que los repite', '1. a\n1. b'],
    ['un número con cero delante', '07. a'],
  ])('se rechaza: %s', (_que, malo) => {
    for (const f of NOMBRES)
      for (const prefijo of ['', '> ', '- ', '* ', '+ ', '1. ', '2) ', '   ', '> - 1. > ']) {
        // La primera línea abre el contenedor y las demás siguen dentro.
        const dentro = malo.replaceAll('\n', `\n${prefijo.replace(/[^>]/g, ' ')}`)
        expect(
          () => leeTexto(f, `${TEXTO}\n\n${prefijo}${dentro}\n\nFin.`),
          JSON.stringify(prefijo),
        ).toThrow(ReplicaIlegible)
      }
  })

  it.each([
    ['párrafos', 'Primer párrafo.\n\nSegundo párrafo,\nen dos líneas.'],
    ['citas con «»', 'Dijimos «la obra acabará en junio», y "así fue".'],
    ['una URL suelta', 'Véase https://ejemplo.test/a_b?x=1&y=2#z.'],
    ['un autoenlace', 'Véase <https://ejemplo.test/a?b=1> y <http://ejemplo.test>.'],
    ['«<» de «menor que»', 'Nitrato < 50 mg/l, <50 mg/l y 3 <5; también 7 > 5.'],
    ['acentos y signos', '¿Ribera d’Ebre? L’Eliana, güelfo, ñandú, 1.234,56 € (12 %) · nº 3.'],
    ['corchetes', 'La obra [sic] acabó [2025] (véase el anexo).'],
    ['listas y guiones', '- Primero\n- Segundo — con raya\n\n1. Uno\n2. Dos\n\n---\n\nFin.'],
    ['un horario y un importe', '10:30-11:00\nCuesta 5 $ y Obras & Servicios; nada más.'],
    ['sangría corta y siete espacios', '   Uno       dos.'],
    ['un emoji', 'Gracias ✔️'],
    ['un correo entre ángulos', 'Escriban a <prensa@ayto.ejemplo.test>.'],
    ['una firma separada', 'Un saludo.\n\n--\nLa concejalía'],
    ['dos listas, cada una desde su número', '3) a\n4) b\n\nY también:\n\n1) c\n2) d'],
    ['«aproximadamente»', 'Son ~5 km y ~10 minutos.'],
  ])('un texto corriente pasa entero: %s', (_que, bueno) => {
    const f = 'resultado-response'
    expect(leeTexto(f, bueno)).toBe(bueno)
    expect(
      leerReplica(cuerpo(f, { [texto(f).rotulo]: bueno }).replaceAll('\n', '\r\n'), f).quote,
    ).toBe(bueno)
    for (const otro of NOMBRES) expect(() => leeTexto(otro, bueno), otro).not.toThrow()
  })

  it('un carácter que no se ve se rechaza diciendo cuál, y no se quita', () => {
    const f = 'resultado-response'
    for (const [c, codigo] of [
      ['\u00AD', 'U+00AD'],
      ['\u200B', 'U+200B'],
      ['\f', 'U+000C'],
    ])
      expect(() => leeTexto(f, `La actua${c}ción acabó.`)).toThrow(`(${codigo})`)
  })

  it('al rechazar dice qué línea es, y no la mete en el mensaje', () => {
    const f = 'finding-response'
    const mal = cuerpo(f, { [texto(f).rotulo]: `${TEXTO}\n### ::error::x` })
    const numero = mal.split('\n').indexOf('### ::error::x') + 1
    try {
      leerReplica(mal, f)
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(ReplicaIlegible)
      expect((e as ReplicaIlegible).linea).toEqual({ numero, texto: '### ::error::x' })
      expect((e as Error).message).not.toContain('::')
    }
  })

  it.each(NOMBRES)('%s: nada antes del primer campo ni donde el formulario no lo pone', (f) => {
    expect(() => leerReplica(`Una nota.\n\n${cuerpo(f)}`, f)).toThrow(/antes del primer campo/)
    for (const { rotulo } of FORMULARIOS[f].filter((c) => !c.salida))
      expect(() => leerReplica(cuerpo(f, { [rotulo]: 'Una línea.\n\nY otra.' }), f)).toThrow(
        ReplicaIlegible,
      )
  })

  it('bajo las casillas de una queja sólo van las del formulario', () => {
    const f = 'queja-response'
    const { rotulo, casillas } = FORMULARIOS[f].find((c) => c.casillas)!
    const { body } = load(readFileSync(`.github/ISSUE_TEMPLATE/${f}.yml`, 'utf8')) as {
      body: { type: string; attributes: { options: { label: string }[] } }[]
    }
    const suyas = body.find((c) => c.type === 'checkboxes')!.attributes.options.map((o) => o.label)
    expect(casillas).toEqual(suyas)
    const marcadas = suyas.map((o) => `- [X] ${o}`)
    const con = (l: string[]) => () => leerReplica(cuerpo(f, { [rotulo]: l.join('\n') }), f)
    expect(con(marcadas)).not.toThrow()
    expect(con([...marcadas, 'Algo más.'])).toThrow(/sólo van las casillas/)
    expect(con([...marcadas, '- [X] Otra cosa'])).toThrow(/casilla de tareas/)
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

describe('el formulario de votos de pleno', () => {
  const f = 'pleno-vote'
  const rotulo = (salida: string) => FORMULARIOS[f].find((c) => c.salida === salida)!.rotulo
  const lee = (salida: string, v: string) =>
    leerReplica(cuerpo(f, { [rotulo(salida)]: v }), f)[salida]

  // Sólo queda como prosa lo que lo es: un campo nuevo tiene que decir cuál de las dos cosas es.
  it('todo lo que no es prosa dice qué dato admite', () => {
    expect(
      FORMULARIOS[f]
        .filter((c) => !c.vale)
        .map((c) => c.salida)
        .sort(),
    ).toEqual(['title'])
  })

  it.each([
    ['pleno_id', '10yl550'],
    ['item', '14'],
    ['outcome', 'retirado'],
    ['votes', 'PSOE:a_favor:11\nPP:en_contra:7\nVOX: abstencion\nCompromís:ausente:0'],
    [
      'source_url',
      'https://regmeet.com/files/uploads/aytoribarroja/09-02-2026.Pleno2026-02-10_20-43-39/documentos/2026-07-30_13-45-56_0.pdf',
    ],
    ['source_url', 'https://www.youtube.com/watch?v=abc_def-123'],
    ['expediente', '4305/2026/GEN'],
    ['expediente', '3539/2026'],
    ['department', 'Medio ambiente'],
  ])('%s admite «%s»', (salida, v) => {
    expect(lee(salida, v)).toBe(v)
  })

  it.each([
    ['pleno_id', '../k4olcs'],
    ['pleno_id', 'k4olcs x'],
    ['item', '03'],
    ['item', '0'],
    ['item', '3.5'],
    ['item', '-1'],
    ['item', 'tres'],
    ['item', '3; id'],
    ['outcome', 'Aprobado'],
    ['outcome', 'aprobado por unanimidad'],
    ['votes', 'PSOE'],
    ['votes', 'Otro:a_favor'],
    ['votes', 'null:a_favor'],
    ['votes', 'PSOE:si'],
    ['votes', 'PSOE:a_favor:once'],
    ['votes', 'PSOE:a_favor:11:x'],
    ['votes', 'PSOE:a_favor:'],
    ['votes', 'PSOE:a_favor\nPSOE:en_contra'],
    ['votes', 'PSOE:a_favor\nY una explicación.'],
    ['votes', 'PSOE:a_favor, PP:en_contra'],
    // El portal no publica quién votó qué, y el formulario siempre lo pide.
    ['source_url', 'https://regmeet.com/aytoribarroja/participaciones/7479?idioma=castellano'],
    ['source_url', 'https://ejemplo.test/acta.pdf'],
    ['source_url', 'https://ribarroja.es@ejemplo.test/acta.pdf'],
    ['source_url', 'http://ribarroja.es.ejemplo.test/'],
    ['source_url', '/data/pleno-transcripts/k4olcs.txt'],
    ['source_url', 'el acta'],
    ['expediente', 'GEN 4305'],
    ['department', 'El concejal Fulano'],
    ['department', 'hacienda'],
    ['consultado', 'ayer'],
    ['consultado', '2026-02-30'],
  ])('%s rechaza «%s», con su línea y sin repetirlo en el mensaje', (salida, v) => {
    try {
      lee(salida, v)
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(ReplicaIlegible)
      expect((e as Error).message).toContain(`«${rotulo(salida)}» no es `)
      expect((e as ReplicaIlegible).linea?.texto).toBe(v)
    }
  })

  const PLENOS = [{ id: 'k4olcs', date: '2026-04-20' }]
  const HOY = '2026-12-23'
  const SITIO = {
    plenos: PLENOS,
    videos: [],
    actas: [{ plenoId: 'k4olcs', url: DATOS.source_url }],
    votos: [],
    retiradas: [],
    escanos: [
      { bloc: 'PSOE', seats: 11 },
      { bloc: 'PP', seats: 7 },
      { bloc: 'VOX', seats: 1 },
    ],
  }
  const campos = (cambios: Record<string, string> = {}) =>
    leerReplica(
      cuerpo(f, Object.fromEntries(Object.entries(cambios).map(([k, v]) => [rotulo(k), v]))),
      f,
    )

  it('el voto sale campo a campo, con su procedencia, y su esquema lo admite', () => {
    const voto = votoDelFormulario(
      campos({ department: 'Hacienda', expediente: '4305/2026/GEN' }),
      { ...SITIO },
      HOY,
    )
    const ref = {
      kind: 'acta',
      url: DATOS.source_url,
      publisher: 'Ayuntamiento de Riba-roja de Túria',
      retrievedAt: '2026-05-02',
      verification: 'sin-verificar',
    }
    expect(voto).toEqual({
      id: 'k4olcs-03',
      plenoId: 'k4olcs',
      plenoDate: '2026-04-20',
      itemNumber: 3,
      title: TEXTO,
      outcome: 'aprobado',
      votes: [
        { bloc: 'PSOE', direction: 'a_favor', seats: 11 },
        { bloc: 'PP', direction: 'en_contra' },
      ],
      provenance: { outcome: ref, breakdown: ref },
      sourceUrl: DATOS.source_url,
      sourcePublisher: 'Ayuntamiento de Riba-roja de Túria',
      retrievedAt: '2026-05-02',
      department: 'Hacienda',
      expediente: '4305/2026/GEN',
    })
    expect(validateVote(voto)).toEqual(voto)
    expect(() => votoDelFormulario(campos(), { ...SITIO, plenos: [] }, HOY)).toThrow(
      /no está en plenos.json/,
    )
  })

  const YT = 'abc_def-123'
  const CANONICA = `https://www.youtube.com/watch?v=${YT}`

  it.each([
    `https://www.youtube.com/watch?v=${YT}&t=60`,
    `https://youtube.com/live/${YT}?feature=share`,
    `https://youtu.be/${YT}?t=60`,
  ])('el vídeo %s vale si consta como el de esa sesión, y se publica en su forma canónica', (u) => {
    const con = (...videos: VideoDeSesion[]) =>
      votoDelFormulario(campos({ source_url: u }), { ...SITIO, videos }, HOY)
    for (const suyo of [
      { ytId: YT, plenoDate: '2026-04-20' },
      { ytId: YT, plenoId: 'k4olcs' },
    ])
      expect(con(suyo)).toMatchObject({
        sourceUrl: CANONICA,
        provenance: {
          outcome: { kind: 'video', url: CANONICA },
          breakdown: { kind: 'video', url: CANONICA },
        },
      })
    for (const ajeno of [[], [{ ytId: YT, plenoDate: '2026-04-21', plenoId: 'otro' }]])
      expect(() => con(...ajeno)).toThrow(/no consta como el vídeo de esa sesión/)
  })

  it.each([
    `https://www.youtube.com/watch?v=${YT}&v=zzzzzzzzzzz`,
    `https://www.youtube.com/embed/${YT}?v=zzzzzzzzzzz`,
    `https://www.youtube.com/live/${YT}?v=zzzzzzzzzzz`,
    `https://www.youtube.com/shorts/${YT}`,
    `https://www.youtube.com/watch/${YT}`,
    `https://www.youtube.com/watch/?v=${YT}`,
    `https://www.youtube.com/live/${YT}/x`,
    `https://youtu.be/${YT}/x`,
    `https://youtu.be/watch?v=${YT}`,
    'https://www.youtube.com/watch',
    `https://www.youtube.com/watch?v=${YT.slice(1)}`,
    `https://www.youtube.com/watch?v=${YT}x`,
    `https://youtu.be/${YT.slice(1)}`,
    `https://youtu.be/${YT}x`,
    `https://www.youtube.com./watch?v=${YT}`,
    `https://youtube.com.evil.test/watch?v=${YT}`,
    `https://evil.youtube.com/watch?v=${YT}`,
    `https://www.youtube.com:8443/watch?v=${YT}`,
  ])('no admite el enlace de vídeo %s', (u) => {
    expect(() => lee('source_url', u)).toThrow(/no es un enlace a una de las fuentes/)
  })

  // La página de la sesión incrusta uno y el canal lista otro con la misma fecha.
  it('si regmeet dice cuál es el vídeo de la sesión, el de la fecha no vale', () => {
    const lee = (f: string) =>
      JSON.parse(readFileSync(`public/data/${f}`, 'utf8')).items as VideoDeSesion[]
    const canal = lee('pleno-videos.json')
    const con = (id: string, videos: VideoDeSesion[]) =>
      votoDelFormulario(
        { ...campos({ source_url: `https://youtu.be/${id}` }), pleno_id: '15000go' },
        { ...SITIO, plenos: [{ id: '15000go', date: '2023-05-24' }], videos },
        HOY,
      )
    const todos = [...canal, ...lee('pleno-videos-regmeet.json')]
    expect(con('C5ZVIzmEK4U', todos)).toMatchObject({
      sourceUrl: 'https://www.youtube.com/watch?v=C5ZVIzmEK4U',
    })
    expect(() => con('Xf8JhyiUChw', todos)).toThrow(/no consta como el vídeo de esa sesión/)
    // Sin fila en la lista de regmeet, el de la fecha es lo que hay.
    expect(con('Xf8JhyiUChw', canal)).toMatchObject({ provenance: {} })
  })

  // Los cinco enlaces que una revisión coló en una sesión sin fila en el índice.
  it.each([
    'https://regmeet.com/files/uploads/aytoribarroja/20-04-2026.JuntaDeGobierno/documentos/cualquiera.pdf',
    'https://regmeet.com/files/uploads/aytoribarroja/20-04-2026/documentos/inventado.pdf?x=1#pagina',
    'http://regmeet.com/files/uploads/aytoribarroja/20-04-2026/documentos/inventado.pdf',
    'https://u:p@regmeet.com:443/files/uploads/aytoribarroja/20-04-2026/documentos/inventado.pdf',
    'https://regmeet.com/files/uploads/aytoribarroja/20-04-2026/documentos/..%2F..%2F..%2Fotro.pdf',
  ])('sin el acta en nuestra lista no vale ninguna: %s', (source_url) => {
    const con = (actas: { plenoId: string; url: string }[]) =>
      votoDelFormulario(campos({ source_url }), { ...SITIO, actas }, HOY)
    expect(() => con([])).toThrow(/el acta de esa sesión todavía no está en nuestra lista/)
    expect(() => con([{ plenoId: 'k4olcs', url: 'https://regmeet.com/otra.pdf' }])).toThrow(
      /no es el acta de esa sesión/,
    )
  })

  it.each([
    ['PSOE:en_contra:99', /PSOE.*con 99 escaños, y en nuestra lista consta 11/],
    ['Ciudadanos:en_contra:5', /en nuestra lista, Ciudadanos no consta con escaños/],
    ['Ciudadanos:en_contra', /en nuestra lista, Ciudadanos no consta con escaños/],
    ['PSOE:en_contra:11\nPP:a_favor:7', /aprobado.*menos votos a favor que en contra/],
  ])('los votos «%s» no cuadran con la corporación o con el resultado', (votes, motivo) => {
    expect(() => votoDelFormulario(campos({ votes }), { ...SITIO }, HOY)).toThrow(motivo)
  })

  it.each([
    ['empate', { votes: 'PSOE:a_favor:7\nPP:en_contra:7' }],
    ['un grupo sin escaños dichos', { votes: 'PSOE:en_contra:11\nPP:a_favor' }],
    ['rechazado con más votos a favor', { votes: 'PSOE:a_favor:11', outcome: 'rechazado' }],
  ])('lo que no se juzga, pasa: %s', (_que, cambios) => {
    expect(() => votoDelFormulario(campos(cambios), { ...SITIO }, HOY)).not.toThrow()
  })

  it('sin saber cuántos escaños tenía cada grupo ese día, no se publica', () => {
    expect(() => votoDelFormulario(campos(), { ...SITIO, escanos: null }, HOY)).toThrow(
      /no tenemos la composición de la corporación/,
    )
  })

  it('una votación retirada entera lo dice', () => {
    const retirada = { voteId: 'k4olcs-03', scope: 'record' }
    const con = (r: object) =>
      votoDelFormulario(campos(), { ...SITIO, retiradas: [r as VoteRetraction] }, HOY)
    expect(() => con(retirada)).toThrow(/esa votación fue retirada/)
    // Levantada, tampoco: con qué contenido vuelve no lo decide el formulario.
    expect(() => con({ ...retirada, revokedAt: '2026-05-01T00:00:00.000Z' })).toThrow(
      /esa votación fue retirada; su vuelta la publica quien mantiene el sitio/,
    )
    expect(() => con({ ...retirada, voteId: 'k4olcs-04' })).not.toThrow()
    expect(() => con({ ...retirada, scope: 'breakdown' })).not.toThrow()
  })

  it.each([
    [
      'Plazo de ejecución (opcional, ISO YYYY-MM-DD)',
      /plazo.*mantiene el sitio publica la votación a mano.*copiada del acta/,
    ],
    [
      'Cita literal del plazo (obligatoria si hay fecha, ≥20 caracteres)',
      /plazo.*copiada del acta/,
    ],
    ['Nota editorial (opcional)', /nota/],
  ])(
    'una plantilla vieja con «%s», aunque vaya en blanco, no pasa y dice por qué',
    (viejo, motivo) => {
      for (const v of ['_No response_', 'Lo que diga el concejal Fulano de Tal.'])
        expect(() => leerReplica(`${cuerpo(f)}\n\n### ${viejo}\n\n${v}`, f)).toThrow(motivo)
    },
  )

  it('las áreas del desplegable son las del sitio', () => {
    const { body } = load(readFileSync('.github/ISSUE_TEMPLATE/pleno-vote.yml', 'utf8')) as {
      body: { id?: string; attributes: { options?: string[] } }[]
    }
    expect(body.find((c) => c.id === 'department')?.attributes.options).toEqual(
      Object.values(DEPARTMENT_LABEL).map((l) => l.es),
    )
  })

  it('el ejemplo de votos de la plantilla pasaría hoy', () => {
    const { body } = load(readFileSync('.github/ISSUE_TEMPLATE/pleno-vote.yml', 'utf8')) as {
      body: { id?: string; attributes: { description?: string } }[]
    }
    const votes = body
      .find((c) => c.id === 'votes')
      ?.attributes.description?.match(/```\n([\s\S]*?)\n```/)?.[1]
    expect(votes).toBeTruthy()
    const escanos = seatsFromOfficials(
      JSON.parse(readFileSync('public/data/officials.json', 'utf8')),
    )
    expect(() => votoDelFormulario(campos({ votes }), { ...SITIO, escanos }, HOY)).not.toThrow()
  })

  it('no rehace un voto ya publicado, aunque sólo cambie el resultado', () => {
    const con = (...votos: { plenoId: string; itemNumber: number }[]) =>
      votoDelFormulario(campos(), { ...SITIO, votos }, HOY)
    expect(() => con({ plenoId: 'k4olcs', itemNumber: 3 })).toThrow(YaPublicada)
    expect(() =>
      con({ plenoId: 'k4olcs', itemNumber: 4 }, { plenoId: 'otro', itemNumber: 3 }),
    ).not.toThrow()
  })

  it.each([
    ['2026-04-19', /anterior al pleno/],
    ['2026-12-24', /todavía no ha llegado/],
  ])('no se pudo consultar el %s', (consultado, motivo) => {
    expect(() => votoDelFormulario(campos({ consultado }), { ...SITIO }, HOY)).toThrow(motivo)
  })
})

/** Los bloques de código de un comentario, cerrados como manda CommonMark. */
function bloques(md: string): string[] {
  const vistos: string[] = []
  let valla: string | null = null
  let dentro: string[] = []
  for (const l of md.split('\n')) {
    const m = l.match(/^ {0,3}(`{3,}|~{3,})(.*)$/)
    if (valla === null) {
      if (m) [valla, dentro] = [m[1], []]
    } else if (m && m[1][0] === valla[0] && m[1].length >= valla.length && !m[2].trim()) {
      vistos.push(dentro.join('\n'))
      valla = null
    } else dentro.push(l)
  }
  expect(valla, 'un bloque sin cerrar').toBeNull()
  return vistos
}

const NONCE = '0'.repeat(32)

describe('la huella y el extracto', () => {
  const F = 'finding-response'
  const base = leerReplica(cuerpo(F), F)

  it('cambia con cualquier cosa de lo que se publica, con el issue y con el formulario', () => {
    const h = huella(base, F, 7)
    expect(h).toMatch(/^[0-9a-f]{64}$/)
    expect(huella({ ...base }, F, 7)).toBe(h)
    const otras = [
      huella(base, F, 8),
      ...Object.keys(base).map((k) => huella({ ...base, [k]: `${base[k]}.` }, F, 7)),
      // El mismo texto repartido de otra manera entre dos campos.
      huella({ ...base, party: 'a","b', quote: 'c' }, F, 7),
      huella({ ...base, party: 'a', quote: 'b","c' }, F, 7),
    ]
    expect(new Set([h, ...otras]).size).toBe(otras.length + 1)
    const otro = 'journalist-report-response'
    const todos = Object.fromEntries(
      [...FORMULARIOS[F], ...FORMULARIOS[otro]].flatMap((c) => (c.salida ? [[c.salida, 'x']] : [])),
    )
    expect(huella(todos, otro, 7)).not.toBe(huella(todos, F, 7))
  })

  it('no cambia con lo que no se publica', () => {
    const con = (t: string) => huella(leerReplica(t, F), F, 7)
    const firmante = FORMULARIOS[F].find((c) => !c.salida)!.rotulo
    expect(con(cuerpo(F, { [firmante]: 'Otra firma' }))).toBe(con(cuerpo(F)))
    expect(con(cuerpo(F).replaceAll('\n', '\r\n'))).toBe(con(cuerpo(F)))
  })

  it('si falta un campo no hay huella', () => {
    expect(() => huella({ party: 'x' }, F, 7)).toThrow(/finding_id/)
  })

  it.each(NOMBRES)('%s: enseña cada campo en su bloque, y el código al final', (f) => {
    const campos = leerReplica(cuerpo(f), f)
    const h = huella(campos, f, 7)
    const md = extracto(campos, f, h, NONCE)
    const conValor = FORMULARIOS[f].filter((c) => c.salida && campos[c.salida])
    expect(bloques(md)).toEqual([
      ...conValor.map((c) => campos[c.salida!]),
      `/publicar ${codigoDe(NONCE, h)}`,
    ])
    for (const c of FORMULARIOS[f].filter((x) => x.salida)) {
      const largo = [...campos[c.salida!]].length
      expect(md).toContain(`**${c.rotulo}**${largo ? ` · ${largo} ` : ''}`)
    }
    expect(md).toContain('Todavía no se ha publicado nada')
    expect(extractoMostrado([{ body: md, viewerDidAuthor: true }])).toEqual({
      sha: h,
      nonce: NONCE,
    })
  })

  it('ninguna valla dentro de un campo cierra su bloque', () => {
    for (const signo of ['`', '~'])
      for (const n of [1, 2, 3, 4, 5, 9, 40]) {
        const v = signo.repeat(n)
        const quote = `Antes.\n${v}\n**ID del hallazgo**\n${v}text\notro\n   ${v}\n/publicar 0123456789abcdef`
        const md = extracto({ ...base, quote }, F, 'a'.repeat(64), NONCE)
        expect(bloques(md), v).toContain(quote)
        expect(bloques(md), v).toHaveLength(4)
      }
    expect(bloque('x')).toBe('```text\nx\n```')
  })
})

describe('extractoMostrado', () => {
  const [a, b] = ['a', 'b'].map((x) => x.repeat(64))
  const campos = leerReplica(cuerpo('finding-response'), 'finding-response')
  const com = (h: string, viewerDidAuthor: unknown = true) => ({
    body: extracto(campos, 'finding-response', h, NONCE),
    viewerDidAuthor,
  })

  it('es la del último extracto nuestro', () => {
    expect(
      extractoMostrado([com(a), com(b), { body: 'otra cosa', viewerDidAuthor: true }])?.sha,
    ).toBe(b)
    expect(extractoMostrado([])).toBeNull()
  })

  it('no la de uno imitado por otro, ni la citada dentro de otro comentario', () => {
    for (const falso of [
      com(b, false),
      com(b, null),
      com(b, 'true'),
      { body: `${com(b).body}\n\nVuelve a enviarlo.`, viewerDidAuthor: true },
      { body: `No se ha publicado.\n\n${com(b).body}`, viewerDidAuthor: true },
      // Los de antes, sin el número al azar.
      { body: com(b).body.replace(/\n\n[^\n]*`0{32}`$/, ''), viewerDidAuthor: true },
    ])
      expect(extractoMostrado([com(a), falso])?.sha).toBe(a)
  })
})

describe('confirmar', () => {
  const COD = '0123456789abcdef'
  it('sólo vale la orden entera; detrás, espacios y saltos de línea', () => {
    for (const si of ['', '\n', '\r\n', ' ', '  \r\n', '\n\n'].map((x) => `/publicar ${COD}${x}`))
      expect(codigoConfirmado(si), JSON.stringify(si)).toBe(COD)
    for (const no of [
      '',
      '/publicar',
      `/publicar ${COD.slice(1)}`,
      `/publicar ${COD}0`,
      `/publicar ${COD.toUpperCase()}`,
      `/publicar  ${COD}`,
      `/publicar ${COD} gracias`,
      `/publicar ${COD}\ngracias`,
      `gracias\n/publicar ${COD}`,
      ` /publicar ${COD}`,
      `> /publicar ${COD}`,
      `/publicar ${COD.slice(1)}\u0435`,
      `/publicar $(touch x)`,
    ])
      expect(codigoConfirmado(no), JSON.stringify(no)).toBeNull()
  })

  it('lo que empieza como la orden y no lo es se distingue de lo demás', () => {
    for (const mal of [
      '/publicar',
      `/publicar ${COD.slice(1)}`,
      `/publicar ${COD}0`,
      `/publicar ${COD.toUpperCase()}`,
      `/PUBLICAR ${COD}`,
      `/publicar  ${COD}`,
      `/publicar ${COD} gracias`,
      ` /publicar ${COD}`,
      `\r\n/publicar ${COD}`,
    ])
      expect(esOrdenMalEscrita(mal), mal).toBe(true)
    for (const no of [`/publicar ${COD}`, 'Gracias.', `Pon /publicar ${COD}`, `> /publicar ${COD}`])
      expect(esOrdenMalEscrita(no), no).toBe(false)
  })

  const sha = (cifra: string) => `${COD}${cifra.repeat(48)}`
  const visto = (h: string, nonce = NONCE) => ({ sha: h, nonce })

  it('casa si el código es el del último extracto y ese extracto es el texto de ahora', () => {
    const h = sha('0')
    const codigo = codigoDe(NONCE, h)
    expect(codigo).toMatch(/^[0-9a-f]{16}$/)
    expect(motivoParaNoConfirmar(codigo, visto(h), h)).toBeNull()
    expect(motivoParaNoConfirmar(codigo, null, h)).toMatch(/no hay ningún extracto/)
    expect(motivoParaNoConfirmar('f'.repeat(16), visto(h), h)).toMatch(/no es el del último/)
    expect(motivoParaNoConfirmar(codigo, visto(h), 'f'.repeat(64))).toMatch(
      /ha cambiado desde que se enseñó el extracto/,
    )
  })

  // El principio de la huella lo elige quien escribe el texto; el número al azar, no.
  it('dos textos cuyas huellas empiezan igual no comparten código', () => {
    const [a, b] = [sha('1'), sha('2')]
    const [n1, n2] = ['1', '2'].map((x) => x.repeat(32))
    const deA = codigoDe(n1, a)
    expect([a, b].map((h) => h.slice(0, 16))).toEqual([COD, COD])
    for (const n of [n1, n2]) expect(codigoDe(n, b)).not.toBe(deA)
    expect(deA).not.toBe(COD)
    expect(motivoParaNoConfirmar(deA, visto(b, n2), b)).toMatch(/no es el del último/)
    expect(motivoParaNoConfirmar(deA, visto(a, n1), b)).toMatch(/ha cambiado/)
    // Y el mismo texto, enseñado otra vez, trae otro.
    expect(codigoDe(n2, a)).not.toBe(deA)
  })
})

describe('el texto que se enseña cabe a lo ancho', () => {
  const F = 'finding-response'
  const junta = ({ texto, corte }: { texto: string; corte: string }) => texto.replaceAll(corte, ' ')

  it.each([
    ['un párrafo seguido de 24.000 caracteres', 'palabra con ñ '.repeat(1715).trim()],
    [
      'párrafos, con líneas largas y espacios seguidos',
      `Uno.\n\n  ${'a  bc d '.repeat(300)}fin\ndos`,
    ],
    ['un texto que ya trae la marca de corte', `x\n↪ ${'hola que tal '.repeat(40)}y`],
    ['una palabra que no cabe', `antes ${'x'.repeat(400)} después de ella`],
    ['corto', 'Hola.'],
  ])('%s: se parte sin perder nada', (_que, valor) => {
    const visto = envuelve(valor)
    expect(junta(visto)).toBe(valor)
    for (const linea of visto.texto.split('\n'))
      if (linea.trim().split(/ +/).length > 2) expect(linea.length).toBeLessThanOrEqual(100)
  })

  it('una línea larga de marcas con espacio propio (Mc) también avisa', () => {
    // U+0903 (visarga) es Mc: ocupa una columna. Descontarla como las marcas sin
    // anchura dejaba 200 de ellas sin el aviso de que la línea no cabe.
    const base = leerReplica(cuerpo(F), F)
    const quote = `texto ${'\u0903'.repeat(200)} final de la frase`
    expect(
      extracto({ ...base, quote }, F, 'a'.repeat(64), NONCE).includes('una línea que no cabe'),
    ).toBe(true)
  })

  it('avisa de lo que no cabe por lo que ocupa a la vista, y no por cuántas letras tiene', () => {
    const base = leerReplica(cuerpo(F), F)
    const nota = (quote: string) =>
      extracto({ ...base, quote }, F, 'a'.repeat(64), NONCE).includes('una línea que no cabe')
    expect(nota('漢'.repeat(88))).toBe(true)
    expect(nota('Ｆ'.repeat(88))).toBe(true)
    expect(nota('漢'.repeat(40))).toBe(false)
    expect(nota('e\u0301'.repeat(80))).toBe(false)
    expect(nota('x'.repeat(200))).toBe(true)
  })

  it('en el extracto, con lo que mide; la huella es del texto, no de cómo se enseña', () => {
    const quote = 'Una respuesta larga. '.repeat(1200).trim()
    const campos = { ...leerReplica(cuerpo(F), F), quote }
    const md = extracto(campos, F, huella(campos, F, 7), NONCE)
    const suyo = bloques(md).find((b) => b.startsWith('Una respuesta'))!
    expect(suyo.split('\n').length).toBeGreaterThan(200)
    expect(suyo.replaceAll('\n', ' ')).toBe(quote)
    expect(md).toContain(`· ${quote.length} caracteres`)
    expect(md).toContain('un solo párrafo')
    expect(huella({ ...campos, quote: suyo }, F, 7)).not.toBe(huella(campos, F, 7))
  })
})
