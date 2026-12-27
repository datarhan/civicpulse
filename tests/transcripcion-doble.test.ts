import { describe, it, expect } from 'vitest'
import {
  TIPOS_DE_DISPUTA,
  unirTrozo,
  type PalabraCronometrada,
} from '../src/scraper/transcripcion-doble'
import { parseDiarizedTranscript } from '../src/scraper/voice-id'
import { elegirCortes } from '../src/scraper/cortes-audio'

/** Una palabra por segundo, con la voz que se diga. */
function cronometra(texto: string, voz: string | null = 'spk:0', desde = 0): PalabraCronometrada[] {
  return texto
    .split(/\s+/)
    .filter(Boolean)
    .map((t, i) => ({ texto: t, inicio: desde + i, fin: desde + i + 0.8, voz }))
}
const une = (texto: string, palabras: PalabraCronometrada[], duracion = 600, extra = {}) => {
  const r = unirTrozo({ texto, palabras, duracion }, { desplazamiento: 0, indice: 0, ...extra })
  if (r.ok === false) throw new Error(r.motivo)
  return r
}
const tipos = (r: ReturnType<typeof une>) => r.lineas.flatMap((l) => l.disputas.map((d) => d.tipo))

describe('unirTrozo · las palabras de un modelo, los tiempos y las voces del otro', () => {
  it('publica el texto del modelo de palabras, no el del que cronometra', () => {
    // Medido: gemini-transcribe-1 pasa al valenciano a quien habla castellano.
    const r = une(
      'Vamos a dar el apoyo a esta moción que consideramos positiva.',
      cronometra('Vamos a donar el apoyo a esta moció que considerem positiva.'),
    )
    expect(r.lineas).toHaveLength(1)
    expect(r.lineas[0].texto).toBe('Vamos a dar el apoyo a esta moción que consideramos positiva.')
    expect(r.lineas[0].inicio).toBe(0)
    expect(r.lineas[0].fin).toBeCloseTo(10.8)
  })

  it('da a cada frase su tiempo aunque uno de los dos se salte palabras', () => {
    const r = une(
      'Gràcies. Té la paraula el portaveu. Bona vesprada a tots.',
      cronometra('Té la paraula el portaveu. Bona vesprada a tots.', 'spk:0', 10),
    )
    const bona = r.lineas.find((l) => l.texto.startsWith('Bona'))!
    expect(bona.inicio).toBe(15)
  })

  it('parte la línea donde cambia la voz', () => {
    const r = une('Més paraules? Gràcies. Jo volia compartir una cosa.', [
      ...cronometra('Més paraules?', 'spk:0', 0),
      ...cronometra('Gràcies. Jo volia compartir una cosa.', 'spk:1', 5),
    ])
    expect(r.lineas.map((l) => l.voz)).toEqual(['SPEAKER_00', 'SPEAKER_01', 'SPEAKER_01'])
  })

  it('numera las voces por trozo y desplaza los tiempos, en el formato que se lee', () => {
    const r = unirTrozo(
      { texto: 'Bona vesprada.', palabras: cronometra('Bona vesprada.'), duracion: 600 },
      { desplazamiento: 1200, indice: 2 },
    )
    if (r.ok === false) throw new Error(r.motivo)
    const [s] = parseDiarizedTranscript(r.texto)
    expect(r.texto).toBe('[1200.0 → 1201.8] (SPEAKER_40) Bona vesprada.')
    expect(s).toBeTruthy()
  })

  it('una palabra sin voz queda UNKNOWN: no se le supone ninguna', () => {
    expect(une('Bona vesprada.', cronometra('Bona vesprada.', null)).lineas[0].voz).toBe('UNKNOWN')
  })
})

describe('unirTrozo · las disputas', () => {
  it('sin desacuerdo no hay disputa (el control)', () => {
    const t = 'El punt dos de la moció parla de Compromís i de 4 milions.'
    expect(tipos(une(t, cronometra(t)))).toEqual([])
  })

  it('una cifra distinta es una disputa, con las dos versiones', () => {
    const r = une(
      'Tenim 10.440.000 euros propis hui.',
      cronometra('Tenim 1.440.000 euros propis hui.'),
    )
    expect(r.lineas[0].disputas).toEqual([
      { tipo: 'cifra', palabras: '10.440.000', tiempos: '1.440.000' },
    ])
  })

  it('«dos» y «2» son la misma cifra', () => {
    expect(tipos(une('En el punt dos votem.', cronometra('En el punt 2 votem.')))).toEqual([])
  })

  it.each([
    // Vistas en `1sk3q3c`, las tres, como disputas de cifra que no lo eran.
    ['Se adeudan 115 000 euros en total.', 'Se adeudan 115.000 euros en total.'],
    ['En el lote número 1 van los residuos.', 'En el lote número uno van los residuos.'],
    ['Passem al punt 5é de hui.', 'Passem al punt cinquè de hui.'],
  ])('«%s» y «%s» dicen la misma cifra', (x, y) => {
    expect(tipos(une(x, cronometra(y)))).toEqual([])
    expect(tipos(une(y, cronometra(x)))).toEqual([])
  })

  it('juntar los millares no cambia el texto que se publica', () => {
    const r = une(
      'Se adeudan 115 000 euros en total.',
      cronometra('Se adeudan 115.000 euros en total.'),
    )
    expect(r.texto).toContain('115 000 euros')
  })

  it('no se pierde ni un signo suelto: «48 500 €» sale con su €', () => {
    // La unión tiraba lo que no llevaba letras ni cifras: 44 signos en `1sk3q3c`.
    const t = '— Hay 48 500 € , el 20 % del total. — Vale.'
    const r = une(t, cronometra('Hay 48.500 euros, el 20 por ciento del total. Vale.'))
    expect(r.lineas.map((l) => l.texto).join(' ')).toBe(t)
  })

  it('un año y el número que lo sigue no se juntan', () => {
    const r = une('Del 2004 100 euros van bien.', cronometra('Del 2004 200 euros van bien.'))
    expect(r.lineas[0].disputas).toEqual([{ tipo: 'cifra', palabras: '100', tiempos: '200' }])
  })

  it('un nombre propio distinto es una disputa', () => {
    const r = une(
      'Més paraules? Eh, Esquerra Unida Podem.',
      cronometra('Més paraules? Eh, es que Compromís.'),
    )
    expect(tipos(r)).toContain('nombre')
  })

  it('la mayúscula que sólo abre la frase no es un nombre', () => {
    expect(tipos(une('Pensem que sí votem.', cronometra('Creiem que sí votem.')))).toEqual([])
  })

  it('una frase en castellano que el otro oye en valenciano es una disputa de lengua', () => {
    const r = une(
      'Pero han actuado porque los vecinos nos han enseñado vídeos y no se quejaron más de esto.',
      cronometra(
        'Però han actuat perquè els veïns ens han ensenyat vídeos i no es van queixar més d’això.',
      ),
    )
    expect(tipos(r)).toContain('lengua')
  })

  it('un tramo que sólo oyó uno es una disputa: omisión o invento', () => {
    const r = une(
      'Bona vesprada a tots. Esta frase llarga no la va sentir ningú més en tota la sala.',
      cronometra('Bona vesprada a tots.'),
    )
    expect(r.lineas[0].disputas).toEqual([])
    expect(tipos(r)).toContain('solo-uno')
  })

  it('lo que oyó sólo el que cronometra no se pierde en silencio', () => {
    const r = une(
      "Bona vesprada a tots els presents en esta sala de plens. Passem al punt següent de l'ordre.",
      cronometra(
        "Bona vesprada a tots els presents en esta sala de plens. Retirem este punt perquè falta un informe jurídic. Passem al punt següent de l'ordre.",
      ),
    )
    expect(tipos(r)).toContain('solo-uno')
  })

  it('una frase corta que nadie más oyó no hereda la voz anterior, y se marca', () => {
    // Visto en `1sk3q3c`: «Vale. Vox.» salía con la voz de quien acababa de hablar.
    const r = une('Continuaré després del debat. Vale. Vox.', [
      ...cronometra('Continuaré després del debat.', 'spk:0'),
    ])
    expect(r.lineas.map((l) => l.voz)).toEqual(['SPEAKER_00', 'UNKNOWN', 'UNKNOWN'])
    expect(r.lineas.slice(1).map((l) => l.disputas.map((d) => d.tipo))).toEqual([
      ['solo-uno'],
      ['solo-uno'],
    ])
  })

  it('todo tipo que emite está en la lista exportada', () => {
    const r = une('Tenim 10 euros, Vox.', cronometra('Tenim 11 euros, Compromís.'))
    expect(tipos(r).length).toBeGreaterThan(0)
    for (const t of tipos(r)) expect(TIPOS_DE_DISPUTA).toContain(t)
  })
})

describe('unirTrozo · cuando el que cronometra se salta un tramo', () => {
  const largo = Array.from({ length: 60 }, (_, i) => `paraula${'abcdefghij'[i % 10]}${i % 7}x`)
  const anchura = (l: { inicio: number; fin: number }) => l.fin - l.inicio

  it('una palabra estirada deja sitio a lo que tapa', () => {
    // `1sk3q3c`, 12124 s: «favor.» duraba 13 s y «Falta un vot.» caía dentro.
    const r = une('Votem per favor. Falta un vot encara ací. Passem al següent.', [
      ...cronometra('Votem per', 'spk:0', 0),
      { texto: 'favor.', inicio: 2, fin: 14, voz: 'spk:0' },
      ...cronometra('Passem al següent.', 'spk:0', 14),
    ])
    const [votem, falta, passem] = r.lineas
    expect(votem.fin).toBeLessThanOrEqual(4)
    expect(anchura(falta)).toBeGreaterThan(1)
    expect(falta.inicio).toBeGreaterThanOrEqual(votem.fin)
    expect(falta.fin).toBeLessThanOrEqual(14)
    expect(passem.inicio).toBe(14)
  })

  it('una cifra larga sí puede durar: no se recorta', () => {
    const r = une('Són 114.873,62.', [
      { texto: 'Són', inicio: 0, fin: 0.5, voz: 'spk:0' },
      { texto: '114.873,62.', inicio: 0.6, fin: 5, voz: 'spk:0' },
    ])
    expect(r.lineas[0].fin).toBe(5)
  })

  it('si lo saltado no cabe donde cae, se reparte por el hueco de al lado y se dice', () => {
    // `1sk3q3c`, 8907 s: 39 s de silencio y, detrás, 127 palabras en 0,4 s.
    const r = une(
      `És lamentable tot açò. Vale, a nivell mundial. ${largo.join(' ')}. I ja per a acabar simplement esta moció.`,
      [
        ...cronometra('És lamentable tot açò.', 'spk:0', 0),
        ...cronometra('Vale, a nivell mundial.', 'spk:1', 40),
        ...cronometra('I ja per a acabar simplement esta moció.', 'spk:0', 44),
      ],
    )
    const vale = r.lineas.find((l) => l.texto.startsWith('Vale'))!
    const saltada = r.lineas.find((l) => l.texto.startsWith('paraula'))!
    const ultima = r.lineas.at(-1)!
    expect(vale.inicio).toBeLessThan(12)
    expect(vale.horaEstimada).toBe(true)
    expect(anchura(saltada)).toBeGreaterThan(25)
    expect(saltada.horaEstimada).toBe(true)
    expect(ultima.inicio).toBe(44)
    expect(ultima.horaEstimada).toBe(false)
    expect(r.lineas[0].inicio).toBe(0)
  })

  it('los tiempos nunca van hacia atrás', () => {
    const r = une(`Hola a tots. ${largo.join(' ')}. Adéu a tots.`, [
      ...cronometra('Hola a tots.', 'spk:0', 30),
      ...cronometra('Adéu a tots.', 'spk:0', 33),
    ])
    r.lineas.forEach((l, i) => {
      expect(l.fin).toBeGreaterThanOrEqual(l.inicio)
      if (i) expect(l.inicio).toBeGreaterThanOrEqual(r.lineas[i - 1].inicio)
    })
  })

  it('con las palabras bien cronometradas no estima nada (el control)', () => {
    const t = 'Bona vesprada a tots. Comencem el ple ordinari de juliol.'
    const r = une(t, cronometra(t))
    expect(r.lineas.map((l) => l.horaEstimada)).toEqual([false, false])
    expect(r.lineas.map((l) => l.inicio)).toEqual([0, 4])
  })
})

describe('unirTrozo · lo que no se publica', () => {
  const base = cronometra('Bona vesprada a tots els presents en este ple ordinari')
  it.each([
    ['sin texto', '', base],
    ['sin palabras cronometradas', 'Bona vesprada a tots.', []],
    ['con la mitad de las palabras', 'Bona vesprada.', base],
  ])('%s se niega, con motivo', (_n, texto, palabras) => {
    const r = unirTrozo({ texto, palabras, duracion: 600 }, { desplazamiento: 0, indice: 3 })
    expect(r.ok).toBe(false)
    if (r.ok === false) expect(r.motivo).toContain('trozo 3')
  })
})

describe('elegirCortes con trozos de diez minutos', () => {
  it('ningún trozo pasa de los 15 min que admite la separación de voces', () => {
    const { cortes } = elegirCortes(16187, [], { trozo: 600, umbral: 780 })
    const b = [0, ...cortes, 16187]
    const largos = b.slice(1).map((x, i) => x - b[i])
    expect(largos.length).toBeGreaterThan(20)
    expect(Math.max(...largos)).toBeLessThanOrEqual(900)
  })
  it('sin opciones corta como siempre', () => {
    expect(elegirCortes(3000, []).cortes).toEqual([1200, 2400])
  })
})
