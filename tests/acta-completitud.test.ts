/**
 * Completitud de un acta: de cada punto del orden del día, ¿hay votación de fondo
 * leída, o un motivo para que no la haya?
 *
 * Nace de la sesión del 31-07-2025 (rmtyr): el parser no leía «adoptó el siguiente
 * acuerdo» ni «se pronuncia a favor de la urgencia» y devolvía cero votaciones de un
 * acta con tres —entre ellas la aprobación inicial del presupuesto 2025—, y nada lo
 * decía. La cuenta de aquí no es independiente del parser: «votado» sale de lo que él
 * leyó y los puntos, de sus encabezados. Lo que añade son los indicios, que no pasan
 * por el verbo que cierra la cláusula, que es lo que al parser se le escapaba.
 *
 * Los textos en línea son EXTRACTOS ADAPTADOS de `.cache/pleno-actas/<plenoId>.txt`
 * (pdftotext sin `-layout`), tomados el 2026-12-25: las líneas son del acta, pero cada
 * punto va renumerado a «1.-», el cuerpo entre el título y la cláusula se omite y un
 * título partido en dos líneas puede ir en una.
 *   11k71c8 (10-02-2025), punto 9 — «se deja sobre la mesa»;
 *   1ue92u4 (05-02-2024), punto 6 — cláusula en valenciano (el parser la lee desde ese día);
 *   of2npg (20-01-2025), punto 5 — empate y voto de calidad, que el parser NO lee;
 *   o48cdr (04-11-2024), punto 9 — «DACIÓN CUENTA AL PLENO» (sólo el título);
 *   19xkzxw (09-09-2024), punto 7 — «por el voto a favor de todos los presentes»;
 *   rmtyr (31-07-2025), punto 1 — «Ratificar el carácter urgente de la sesión».
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { completitudActa, DESENLACES_COMPLETITUD, type PuntoActa } from '../src/scraper/acta-votos'

const ACTA_0902 = readFileSync('tests/fixtures/regmeet_acta_2026-02-09.txt', 'utf8')
const ACTA_2707 = readFileSync('tests/fixtures/regmeet_acta_2026-07-27.txt', 'utf8')
const EXTRACTO_3107 = readFileSync('tests/fixtures/regmeet_acta_2025-07-31_extracto.txt', 'utf8')
const punto = (ps: PuntoActa[], n: number) => ps.find((p) => p.itemNumber === n)!

const SOBRE_LA_MESA = `1.- 02/2025/PGRU, Moción del grupo municipal VOX Riba-roja de Túria para la creación
de un “Hall of fame” de deportistas de Riba-roja de Túria
El Sr. Alcalde manifiesta que se deja sobre la mesa el asunto para posterior estudio y
resolución.
`

const EN_VALENCIANO = `1.- 04/2024/PGRU Moció del Grup Municipal Compromís per Riba-roja per a la protecció dels cítrics valencians
El Ple, després del debat que obra en la seua integritat en el Diari de Sessions, per 20
vots a favor (11 PSOE, 7 PP, 1 EUPV – Unides Podem per Riba-roja i 1 Compromís per
Riba-roja: Acord per Guanyar) i 1 en contra (1 VOX), va acordar:
`

const DACION = `1.- TESORERIA, Expediente 5420/2024/GEN, DACIÓN CUENTA AL PLENO DE LA
INFORMACIÓN TRIMESTRAL CORRESPONDIENTE AL TERCER TRIMESTRE DE 2024:
CÁLCULO DEL PERÍODO MEDIO DE PAGO A PROVEEDORES E INFORME TRIMESTRAL
DE SEGUIMIENTO DE DEUDA COMERCIAL.
`

const VOTO_DE_TODOS = `1.- Urbanismo, 2897/2023/GEN, ACUERDO
El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por el voto a
favor de todos los presentes (11 PSOE , 7 PP , 1 VOX y 1 Compromís per Riba-roja:
Acord per Guanyar) y 1 abstención ( EUPV – Unides Podem per Riba-roja) por no
encontrase presente en el momento de la votación como señalan los artículos 46.2 d)
LRBRL y 100 ROF, acordó:
`

const URGENCIA_DE_LA_SESION = `1.- Ratificar el carácter urgente de la sesión.
Se justifica la urgencia en base a lo dispuesto en los informes del Concejal de Hacienda de
fecha 29/07/2025, para la aprobación del Presupuesto General 2025 del Ayuntamiento de Ribaroja de Túria.
El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por 11 votos a favor
(11 PSOE) , 7 votos en contra (7 PP) y 3 abstenciones (1 EUPV – Unides Podem per Riba-roja,
1 Compromís per Riba-roja: Acord per Guanyar y 1 VOX), se pronuncia a favor de la urgencia
de la sesión.
`

/** of2npg-5: «procedió a la votación siendo el resultado de empate… desestimándose la moción». */
const EMPATE = `El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones y durante el cual se formuló enmienda por parte del Portavoz del Grupo Popular que fue aceptada por el proponente, procedió a la votación siendo el resultado de empate por 10 votos a favor (7 PP, 1 VOX, 1 EUPV – Unides Podem per Riba-roja y 1 Compromís per Riba-roja: Acord per Guanyar) y 10 en contra (10 PSOE), por lo que decidió el voto de calidad de la Presidenta en sentido desfavorable desestimándose la moción presentada.
`
const SIN_LEER_AUN = `1.- 01/2025/PGRU Moción del Grupo Municipal VOX Riba-roja de Túria de reconocimiento
${EMPATE}`

const LEIDA = `El Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, por unanimidad acuerda:
PRIMERO.- Aprobar la propuesta.
`

describe('completitudActa', () => {
  it('09-02-2026: el acta entera se lee sin nada que revisar, con puntos votados y puntos sin fondo', () => {
    const c = completitudActa(ACTA_0902)
    expect(c.sinEncabezados).toBe(false)
    expect(c.puntos.length).toBeGreaterThan(5)
    expect(c.puntos.filter((p) => p.desenlace === 'sin-leer' || p.indicios > 0)).toEqual([])
    expect(c.aRevisar).toBe(false)
    const vistos = new Set(c.puntos.map((p) => p.desenlace))
    expect(vistos.has('votado')).toBe(true)
    expect(vistos.has('sin-fondo-esperado')).toBe(true)
    for (const d of vistos) expect(DESENLACES_COMPLETITUD).toContain(d)
  })

  it('rmtyr, punto 3 (presupuesto 2025): votado, y sin indicios de otra votación sin leer', () => {
    const c = completitudActa(EXTRACTO_3107, { desde: 3 })
    expect(c.puntos).toHaveLength(1)
    expect(c.puntos[0]).toMatchObject({ itemNumber: 3, desenlace: 'votado', indicios: 0 })
    expect(c.puntos[0].titulo).toMatch(/^3- INTERVENCIÓN, Expediente: 5014\/2024\/GEN/)
  })

  it('09-02-2026, punto 2: «El Pleno, tras el debate…, por unanimidad, acordó» ya leída no es un indicio', () => {
    // El indicio empieza en «El Pleno» y la cláusula leída en «por»: se comparan por solape.
    expect(punto(completitudActa(ACTA_0902).puntos, 2)).toMatchObject({
      desenlace: 'votado',
      indicios: 0,
    })
  })

  it('27-07-2026, punto 6: sólo tiene la ratificación; su fondo queda «sin-leer», no «votado»', () => {
    // «Previa ratificación de su inclusión en el orden del día…, el Pleno acordó pasar a
    // continuación al fondo» y ninguna votación de fondo transcrita: lo mira una persona.
    expect(punto(completitudActa(ACTA_2707).puntos, 6).desenlace).toBe('sin-leer')
  })

  it('un desglose que el parser no lee es un indicio y el punto queda «sin-leer»', () => {
    const [p] = completitudActa(SIN_LEER_AUN).puntos
    expect(p.desenlace).toBe('sin-leer')
    expect(p.indicios).toBe(1)
  })

  it('las cláusulas que el parser ya lee (valenciano, «el voto a favor de todos los presentes») no dejan indicio', () => {
    for (const texto of [EN_VALENCIANO, VOTO_DE_TODOS]) {
      expect(completitudActa(texto).puntos[0]).toMatchObject({ desenlace: 'votado', indicios: 0 })
    }
  })

  it('un punto con una votación leída y otra sin leer es «votado» con un indicio, y pide revisión', () => {
    const texto = `1.- Asuntos de Urgencia.\n${LEIDA}${EMPATE}`
    const c = completitudActa(texto)
    expect(c.puntos[0]).toMatchObject({ desenlace: 'votado', indicios: 1 })
    expect(c.aRevisar).toBe(true)
  })

  it('una cláusula leída cuenta cero indicios aunque lleve fórmula, recuento y paréntesis', () => {
    const c = completitudActa(EXTRACTO_3107, { desde: 3 })
    expect(c.puntos[0].indicios).toBe(0)
  })

  it('«Ratificar el carácter urgente de la sesión»: su votación se lee y no deja indicio', () => {
    const c = completitudActa(URGENCIA_DE_LA_SESION)
    expect(c.puntos[0]).toMatchObject({ desenlace: 'sin-fondo-esperado', indicios: 0 })
    expect(c.aRevisar).toBe(false)
  })

  it('una mención a «dejar sobre la mesa» con una votación sin leer detrás no cierra el punto', () => {
    const texto = `1.- 02/2025/PGRU, Moción del grupo municipal VOX Riba-roja de Túria
El portavoz pide dejar sobre la mesa el asunto. El Sr. Alcalde manifiesta que se deja sobre la mesa el asunto si así se vota.
${EMPATE}`
    const c = completitudActa(texto)
    expect(c.puntos[0].desenlace).toBe('sin-leer')
    expect(c.aRevisar).toBe(true)
  })

  it('«pide dejar sobre la mesa», sin que el acta diga que se deja, no es un motivo declarado', () => {
    const texto = `1.- 02/2025/PGRU, Moción del grupo municipal VOX Riba-roja de Túria
El portavoz pide dejar sobre la mesa el asunto.
`
    expect(completitudActa(texto).puntos[0].desenlace).toBe('sin-leer')
  })

  it('«se deja sobre la mesa»: sin votación, con el motivo que da el acta', () => {
    const [p] = completitudActa(SOBRE_LA_MESA).puntos
    expect(p.desenlace).toBe('sin-votacion-declarada')
    expect(p.motivo).toMatch(/se deja sobre la mesa/)
    expect(p.indicios).toBe(0)
  })

  it('una dación de cuenta no espera votación de fondo', () => {
    const [p] = completitudActa(DACION).puntos
    expect(p.desenlace).toBe('sin-fondo-esperado')
    expect(p.motivo).toMatch(/DACIÓN CUENTA/)
  })

  it('«En el Pleno, tras el debate…, se procedió a dar cuenta» (una dación) no es la fórmula de una votación', () => {
    // umsqbk (04-03-2024), punto 12, l.3941 del texto de scrape:pleno-actas.
    const texto = `${DACION}En el Pleno, tras el debate que obra en su integridad en el Diario de Sesiones, se
procedió a dar cuenta de la siguiente información:
`
    expect(completitudActa(texto).puntos[0]).toMatchObject({
      desenlace: 'sin-fondo-esperado',
      indicios: 0,
    })
  })

  it('un texto sin ningún punto numerado no está «completo»: lo dice aparte', () => {
    const c = completitudActa('ACTA SESIÓN ORDINARIA\nEl Pleno, por unanimidad, acordó:\n')
    expect(c.sinEncabezados).toBe(true)
    expect(c.puntos).toEqual([])
    expect(c.aRevisar).toBe(true)
  })

  it('aRevisar: basta un punto «sin-leer» o un indicio; un acta sin ninguno no lo pide', () => {
    expect(completitudActa(SIN_LEER_AUN).aRevisar).toBe(true)
    expect(completitudActa(EN_VALENCIANO).aRevisar).toBe(false)
    expect(completitudActa(SOBRE_LA_MESA).aRevisar).toBe(false)
    expect(completitudActa(DACION).aRevisar).toBe(false)
    expect(completitudActa(EXTRACTO_3107, { desde: 3 }).aRevisar).toBe(false)
  })
})
