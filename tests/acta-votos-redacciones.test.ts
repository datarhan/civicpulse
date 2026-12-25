/**
 * Redacciones de la cláusula de votación que el parser no leía y que
 * `completitudActa` sacó a la luz el 2026-12-25: casi todas, mociones.
 *
 * Cada texto es un EXTRACTO ADAPTADO de `.cache/pleno-actas/<plenoId>.txt` (pdftotext sin
 * `-layout`), tomado ese día: la cláusula va como la escribe el acta —saltos de línea
 * incluidos donde se indican—, bajo un encabezado «1.- …» puesto aquí para que tenga
 * punto. Ninguna nombra a un particular.
 */
import { describe, it, expect } from 'vitest'
import { parseVotacionesActa, completitudActa } from '../src/scraper/acta-votos'

const PUNTO = '1.- 04/2024/PGRU Moció del Grup Municipal\n'
const leer = (clausula: string) => parseVotacionesActa(PUNTO + clausula)
const reparto = (v: { blocs: { bloc: string | null; direction: string; seats?: number }[] }) =>
  v.blocs.map((b) => `${b.bloc}:${b.direction}:${b.seats}`)

describe('parseVotacionesActa — cláusulas en valenciano', () => {
  it('1ue92u4-6: «per 20 vots a favor (…) i 1 en contra (1 VOX), va acordar:»', () => {
    const v =
      leer(`El Ple, després del debat que obra en la seua integritat en el Diari de Sessions, per 20
vots a favor (11 PSOE, 7 PP, 1 EUPV – Unides Podem per Riba-roja i 1 Compromís per
Riba-roja: Acord per Guanyar) i 1 en contra (1 VOX), va acordar:
`)
    expect(v).toHaveLength(1)
    expect(v[0]).toMatchObject({ itemNumber: 1, fase: 'fondo', unanimidad: false, sinMapear: [] })
    expect(reparto(v[0])).toEqual([
      'PSOE:a_favor:11',
      'PP:a_favor:7',
      'EU-Podem:a_favor:1',
      'Compromís:a_favor:1',
      'VOX:en_contra:1',
    ])
  })

  it('1080zow-4: «(7 PP i1 VOX)», con la «i» pegada a la cifra, no funde dos grupos en uno', () => {
    const v =
      leer(`Per tot l'anteriorment exposat, el Ple, després del debat que obra en la seua integritat en el Diari de Sessions, per 13 vots a favor (11 PSOE, 1 EUPV – Unides Podem per Riba-roja i 1 Compromís per Riba-roja: Acord per Guanyar) i 8 en contra (7 PP i1 VOX), va acordar:
`)
    expect(v).toHaveLength(1)
    expect(v[0].sinMapear).toEqual([])
    expect(reparto(v[0])).toEqual([
      'PSOE:a_favor:11',
      'EU-Podem:a_favor:1',
      'Compromís:a_favor:1',
      'PP:en_contra:7',
      'VOX:en_contra:1',
    ])
  })

  it('1qisc4g-2: «va acordar desestimar la moció presentada» lleva su reparto (2 a favor, 19 en contra)', () => {
    const v =
      leer(`El Ple, després del debat que obra en la seua integritat en el Diari de Sessions, per 2 vots a favor (1 EUPV – Unides Podem per Riba-roja i 1 Compromís per Riba-roja: Acord per Guanyar) i 19 en contra (11 PSOE, 7 PP i 1 VOX), va acordar desestimar la moció presentada.
`)
    expect(v).toHaveLength(1)
    expect(reparto(v[0])).toEqual([
      'EU-Podem:a_favor:1',
      'Compromís:a_favor:1',
      'PSOE:en_contra:11',
      'PP:en_contra:7',
      'VOX:en_contra:1',
    ])
  })

  it('1wqaaog-9: el reparto seguido de «i prèvia acceptació pel proponent d’esmena…, va acordar:»', () => {
    const v =
      leer(`El Ple, després del debat que obra en la seua integritat en el Diari de Sessions, per 13
vots a favor (11 PSOE, 1 EUPV – Unides Podem per Riba-roja i 1 Compromís per Ribaroja: Acord per Guanyar), i 7 en contra (6 PP i 1 VOX), i prèvia acceptació pel proponent
d'esmena presentada pel Grup Municipal Socialista, consistent a modificar el primer
punt de la part dispositiva, i de l'esmena presentada per EUPV – Unides Podem,

consistent a ampliar els dos primers punts de la part dispositiva, no estimant l’ esmena
presentada pel Grup Popular, va acordar:
`)
    expect(v).toHaveLength(1)
    expect(v[0].sinMapear).toEqual([])
    expect(reparto(v[0])).toEqual([
      'PSOE:a_favor:11',
      'EU-Podem:a_favor:1',
      'Compromís:a_favor:1',
      'PP:en_contra:6',
      'VOX:en_contra:1',
    ])
  })

  it('1080zow-9: «per unanimitat acorda:» es unanimidad', () => {
    const v =
      leer(`Per tot l’exposat anteriorment, el Ple, després del debat que obra en la seua integritat en el Diari de Sessions, per unanimitat acorda:
`)
    expect(v).toHaveLength(1)
    expect(v[0]).toMatchObject({ fase: 'fondo', unanimidad: true, blocs: [] })
  })

  it('1qisc4g-3: «…, va acordar per unanimitat:», con el verbo delante, es unanimidad', () => {
    const v =
      leer(`El Ple, després del debat que obra en la seua integritat en el Diari de Sessions, i prèvia acceptació pel proponent de l'esmena presentada per EUPV-Unides Podem per Riba-roja , en el sentit d'afegir dos punts més a la part resolutiva, va acordar per unanimitat:
`)
    expect(v).toHaveLength(1)
    expect(v[0]).toMatchObject({ fase: 'fondo', unanimidad: true, blocs: [] })
  })
})

describe('parseVotacionesActa — rechazos y «no aprueba»', () => {
  it('otxq2c-6: «…) desestima la moción presentada.» lleva su reparto (8 a favor, 13 en contra)', () => {
    const v =
      leer(`El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por 8 votos a
favor (7 PP y 1 VOX) , y 13 votos en contra (11 PSOE, 1 EUPV – Unides Podem per Ribaroja y 1 Compromís per Riba-roja: Acord per Guanyar) desestima la moción presentada.
`)
    expect(v).toHaveLength(1)
    expect(v[0].literal).toMatch(/desestima la moción$/)
    expect(reparto(v[0])).toEqual([
      'PP:a_favor:7',
      'VOX:a_favor:1',
      'PSOE:en_contra:11',
      'EU-Podem:en_contra:1',
      'Compromís:en_contra:1',
    ])
  })

  it('1qi8axv-4: «…, no aprueba el acuerdo propuesto por no alcanzar el quorum» conserva el «no» en el literal', () => {
    const v =
      leer(`El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por 10 votos a favor (10 PSOE), 7 votos en contra (7 PP) y 3 abstenciones (1 EUPV – Unides Podem per Riba-roja ,1 Compromís per Riba-roja: Acord per Guanyar y 1 VOX), no aprueba el acuerdo propuesto por no alcanzar el quorum requerido (mayoría absoluta).
`)
    expect(v).toHaveLength(1)
    expect(v[0].literal).toMatch(/, no aprueba el acuerdo$/)
    expect(v[0].sinMapear).toEqual([])
    expect(reparto(v[0])).toEqual([
      'PSOE:a_favor:10',
      'PP:en_contra:7',
      'EU-Podem:abstencion:1',
      'Compromís:abstencion:1',
      'VOX:abstencion:1',
    ])
  })
})

describe('parseVotacionesActa — unanimidad con enmienda aceptada o con un inciso', () => {
  const casos: Array<[string, string]> = [
    [
      '1ue92u4-5',
      'Por todo ello, el Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por unanimidad, y previa aceptación por el proponente de enmienda presentada por el Grupo Municipal Socialista, consistente en ampliar el punto primero de la parte dispositiva acuerda:',
    ],
    [
      '1du4rf5-7',
      'El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por unanimidad y previa aceptación por el proponente de las enmiendas presentadas por el Grupo Municipal Socialista y el Grupo Municipal EU-Unides Podem, consistente en modificar el primer punto de la parte dispositiva y en añadir un tercer punto a la misma, acordó:',
    ],
    [
      'hp3y4s-14',
      'El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por unanimidad de los presentes y previa aceptación por el proponente de enmienda presentada por el Grupo Municipal Socialista, consistente en modificar el segundo punto de la parte dispositiva, acordó:',
    ],
    [
      '1sqj7is-6',
      'Por todo ello, el Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por unanimidad de los presentes (la Concejala Sra. Pamblanco se encontraba ausente en el momento de la votación) de los presentes, acuerda:',
    ],
  ]
  it.each(casos)('%s es una votación unánime de fondo', (_id, clausula) => {
    const v = leer(clausula + '\nPRIMERO.- Aprobar.\n')
    expect(v).toHaveLength(1)
    expect(v[0]).toMatchObject({ itemNumber: 1, fase: 'fondo', unanimidad: true, blocs: [] })
  })

  it('una unanimidad ajena, en otra frase, no se alarga hasta el «acordó» del pleno', () => {
    const v =
      leer(`El convenio fue ratificado por unanimidad en la mesa de negociación. Visto el informe y previa aceptación por el interesado.
El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por 13 votos a favor (11 PSOE, 1 EUPV – Unides Podem per Riba-roja y 1 Compromís per Riba-roja: Acord per Guanyar) y 8 abstenciones (7 PP y 1 VOX), acordó:
`)
    expect(v).toHaveLength(1)
    expect(v[0].unanimidad).toBe(false)
    expect(v[0].blocs).toHaveLength(5)
  })
})

describe('parseVotacionesActa — otras dos redacciones', () => {
  it('19xkzxw-7: «por el voto a favor de todos los presentes (…) y 1 abstención ( EUPV…)»', () => {
    const v =
      leer(`El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por el voto a
favor de todos los presentes (11 PSOE , 7 PP , 1 VOX y 1 Compromís per Riba-roja:
Acord per Guanyar) y 1 abstención ( EUPV – Unides Podem per Riba-roja) por no
encontrase presente en el momento de la votación como señalan los artículos 46.2 d)
LRBRL y 100 ROF, acordó:
`)
    expect(v).toHaveLength(1)
    expect(v[0]).toMatchObject({ fase: 'fondo', unanimidad: false, sinMapear: [] })
    // «1 abstención ( EUPV…)»: el paréntesis nombra un solo grupo sin cifra; la cifra es la del tramo.
    expect(reparto(v[0])).toEqual([
      'PSOE:a_favor:11',
      'PP:a_favor:7',
      'VOX:a_favor:1',
      'Compromís:a_favor:1',
      'EU-Podem:abstencion:1',
    ])
  })

  it('un paréntesis con DOS grupos sin cifra no reparte la del tramo: lo declara', () => {
    const v = leer(
      'El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por 19 votos a favor (11 PSOE, 7 PP y 1 VOX) y 2 abstenciones (EUPV – Unides Podem per Riba-roja y Compromís per Riba-roja), acordó:\n',
    )
    expect(v).toHaveLength(1)
    expect(v[0].sinMapear.length).toBeGreaterThan(0)
    expect(v[0].blocs.filter((b) => b.direction === 'abstencion')).toEqual([])
  })

  it('1ue92u4-8: «(11 PSOE y1 VOX)», con la «y» pegada a la cifra, no pierde a VOX', () => {
    // Antes salía PSOE 11 y VOX se perdía sin aviso: 20 escaños de 21, y `sinMapear` vacío.
    const v = leer(
      'El Pleno, por 12 votos a favor (11 PSOE y1 VOX) y 9 abstenciones (7 PP, 1 EUPV – Unides Podem per Riba-roja y 1 Compromís per Ribaroja: Acord per Guanyar), acordó:\n',
    )
    expect(reparto(v[0])).toEqual([
      'PSOE:a_favor:11',
      'VOX:a_favor:1',
      'PP:abstencion:7',
      'EU-Podem:abstencion:1',
      'Compromís:abstencion:1',
    ])
  })

  it('1sk3q3c-14: el acta escribe «miedo 13 votos a favor» donde iba «por» (errata suya)', () => {
    const v =
      leer(`Por todo esto, el Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, miedo 13 votos a favor (11 PSOE, 1 EUPV – Unides Podem per Riba-roja y 1 Compromís per Riba-roja: Acord per Guanyar), y 8 en contra (7 PP y 1 VOX), acordó:
`)
    expect(v).toHaveLength(1)
    expect(reparto(v[0])).toEqual([
      'PSOE:a_favor:11',
      'EU-Podem:a_favor:1',
      'Compromís:a_favor:1',
      'PP:en_contra:7',
      'VOX:en_contra:1',
    ])
  })
})

describe('parseVotacionesActa — límites de las redacciones nuevas (textos sintéticos)', () => {
  const CON_REPARTO = 'El Pleno, por 19 votos a favor (11 PSOE, 7 PP y 1 VOX) y 2 abstenciones'

  it.each([
    'EUPV – Unides Podem per Riba-roja y PP',
    'VOX y PP',
    'PP y VOX',
    'VOX y un concejal no adscrito',
    'Grupo Mixto y VOX',
    'EUPV, Compromís',
  ])(
    '«2 abstenciones (%s)»: más de un nombre sin cifra no recibe escaños, se declara',
    (grupos) => {
      const [v] = leer(`${CON_REPARTO} (${grupos}), acordó:\n`)
      expect(v.blocs.filter((b) => b.direction === 'abstencion')).toEqual([])
      expect(v.sinMapear.length).toBeGreaterThan(0)
    },
  )

  it('el literal de un rechazo dice que lo es, en castellano y en valenciano', () => {
    const [es] = leer(
      `${CON_REPARTO} (1 EUPV y 1 Compromís), acordó desestimar la moción presentada.\n`,
    )
    expect(es.literal).toMatch(/acordó desestimar la moción$/)
    const [va] = leer(
      'El Ple, per 2 vots a favor (1 EUPV i 1 Compromís) i 19 en contra (11 PSOE, 7 PP i 1 VOX), va acordar desestimar la moció presentada.\n',
    )
    expect(va.literal).toMatch(/va acordar desestimar la moció$/)
  })

  it('«va acordar passar a continuació al fons» es la votación previa, no la de fondo', () => {
    const [v] = leer(
      'Prèvia ratificació de la seua inclusió, per 20 vots a favor (11 PSOE, 7 PP, 1 VOX i 1 Compromís) i 1 abstenció (1 EUPV), va acordar passar a continuació al fons de l’assumpte.\n',
    )
    expect(v.fase).toBe('ratificacion')
    expect(v.sinMapear).toEqual([])
  })

  it.each([
    [
      'punto tras la unanimidad',
      'Ratificado por unanimidad de la mesa. El técnico acordó remitirlo.',
    ],
    [
      'punto tras la aceptación',
      'Ratificado por unanimidad y previa aceptación del interesado. La Mesa acordó remitirlo.',
    ],
    [
      '«aprueba» a secas',
      'Se votó por 8 votos a favor (7 PP y 1 VOX). El informe aprueba el gasto.',
    ],
    [
      '«desestima» a secas',
      'Se votó por 8 votos a favor (7 PP y 1 VOX). El juez desestima el recurso.',
    ],
    [
      '«no aprueba» otra cosa',
      'Se votó por 8 votos a favor (7 PP y 1 VOX). El informe no aprueba el gasto.',
    ],
    [
      'un «acordó» lejano',
      `Se votó por 8 votos a favor (7 PP y 1 VOX). ${'Texto del informe. '.repeat(50)}El juez acordó archivar.`,
    ],
  ])('no es una cláusula: %s', (_caso, texto) => {
    expect(leer(texto + '\n')).toEqual([])
  })
})

describe('parseVotacionesActa — el reparto leído cuadra con lo que el acta declara', () => {
  const casos: Array<[string, string, string[]]> = [
    [
      'otxq2c-4: el pie de página cae entre «13 votos» y «a favor»',
      'El Pleno, por 13 votos\n\nURL https://oficinavirtual.ribarroja.es/PortalCiudadania/verifyDocs.jsp\n\nIdentificador MicM e0JW 16Jd TtGB +j6+ g+po zBc=\n\na favor (11 PSOE, 1 EUPV – Unides Podem per Riba-roja y 1 Compromís per Riba-roja: Acord per Guanyar), y 8 abstenciones (7 PP y 1 VOX), acordó:',
      [
        'PSOE:a_favor:11',
        'EU-Podem:a_favor:1',
        'Compromís:a_favor:1',
        'PP:abstencion:7',
        'VOX:abstencion:1',
      ],
    ],
    [
      'brxx5g-11: falta la coma en «7 PP 1 Compromís»',
      'El Pleno, por 20 votos a favor (11 PSOE, 7 PP 1 Compromís per Riba-roja: Acord per Guanyar y 1 EUPV – Unides Podem per Riba-roja ) y 1 abstención (1 VOX), acordó:',
      [
        'PSOE:a_favor:11',
        'PP:a_favor:7',
        'Compromís:a_favor:1',
        'EU-Podem:a_favor:1',
        'VOX:abstencion:1',
      ],
    ],
    [
      'hp3y4s-7: una nota entre paréntesis dentro del paréntesis',
      'El Pleno, por 13 votos a favor (11 PSOE, 1 EUPV – Unides Podem per Riba-roja y 1 VOX), y 7 abstenciones (6 PP (estando ausente en el momento de la votación el Sr. Gimeno) y 1 Compromís per Ribaroja: Acord per Guanyar), acordó:',
      [
        'PSOE:a_favor:11',
        'EU-Podem:a_favor:1',
        'VOX:a_favor:1',
        'PP:abstencion:6',
        'Compromís:abstencion:1',
      ],
    ],
  ]
  it.each(casos)('%s', (_caso, texto, esperado) => {
    const v = leer(texto + '\n')
    expect(v).toHaveLength(1)
    expect(reparto(v[0])).toEqual(esperado)
    expect(v[0].sinMapear).toEqual([])
  })

  it('un recuento separado de su sentido por un texto que no se conoce se declara', () => {
    // Sintético: otro pie de página, que no se sabe quitar.
    const [v] = leer(
      'El Pleno, por 13 votos Página 4 de 96 a favor (11 PSOE, 1 EUPV y 1 Compromís) y 8 abstenciones (7 PP y 1 VOX), acordó:\n',
    )
    expect(v.sinMapear).toEqual(['(13 votos sin sentido legible)'])
  })

  it('si los escaños leídos no suman lo que el acta declara, lo dice, y el punto pide revisión', () => {
    // Sintético: el acta declara 13 a favor y su paréntesis sólo reparte 12.
    const texto =
      'El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por 13 votos a favor (11 PSOE y 1 Compromís) y 8 abstenciones (7 PP y 1 VOX), acordó:\n'
    expect(leer(texto)[0].sinMapear).toEqual(['(a favor: el acta declara 13 y se leen 12)'])
    const c = completitudActa(PUNTO + texto)
    expect(c.puntos[0]).toMatchObject({ desenlace: 'votado', indicios: 0, repartosIncompletos: 1 })
    expect(c.aRevisar).toBe(true)
  })
})

describe('completitudActa — lo que sigue sin leerse se sigue diciendo', () => {
  it('of2npg-5: un empate decidido por el voto de calidad no se lee; queda «sin-leer» con indicios', () => {
    const c =
      completitudActa(`1.- 01/2025/PGRU Moción del Grupo Municipal VOX Riba-roja de Túria de reconocimiento
El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones y durante el cual se formuló enmienda por parte del Portavoz del Grupo Popular que fue aceptada por el proponente, procedió a la votación siendo el resultado de empate por 10 votos a favor (7 PP, 1 VOX, 1 EUPV – Unides Podem per Riba-roja y 1 Compromís per Riba-roja: Acord per Guanyar) y 10 en contra (10 PSOE), por ello, en virtud de lo dispuesto en el artículo 46.2 d) LRBRL se efectúo una nueva votación persistiendo el empate por 10 votos a favor (7 PP, 1 VOX, 1 EUPV – Unides Podem per Riba-roja y 1 Compromís per Riba-roja: Acord per Guanyar) y 10 en contra (10 PSOE), por lo que decidió el voto de calidad de la Presidenta en sentido desfavorable desestimándose la moción presentada.
`)
    expect(c.puntos[0].desenlace).toBe('sin-leer')
    expect(c.puntos[0].indicios).toBeGreaterThan(0)
    expect(c.aRevisar).toBe(true)
  })
})
