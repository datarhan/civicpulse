import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { esMocion, MANDATO_DESDE, puntosDeCargo } from '../src/lib/puntos-de-cargo'

/**
 * Qué puntos del orden del día salen junto al nombre de un cargo. La cabecera de
 * `src/lib/puntos-de-cargo.js` cuenta el caso que lo obligó.
 */
const lee = (f) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'))
const pleno = (date, ...agenda) => ({
  plenos: [{ id: `p-${date}`, date, title: 'Sesión', agenda }],
})
const punto = (title, departmentSlug, number = 1) => ({ number, title, departmentSlug })
const titulos = (agendas, areas) => puntosDeCargo(agendas, areas).map((p) => p.title)

describe('esMocion', () => {
  it('reconoce las mociones en las dos lenguas, también tras un preámbulo', () => {
    for (const t of [
      'Moción del Grupo Municipal Popular de Riba-roja de Túria sobre la tasa',
      'Moció conjunta dels Grups Municipals EU-Podem i Compromís',
      "Assumptes d'Urgència. 21/2025/PGRU, Moció conjunta del Grup Polític Compromís",
      'Despatx d’Urgència. 11.1. 35/2023/PGRU Moción PSPV-PSOE',
      "Despatx d'urgència. 8.1. Mocio",
      'MOCIÒ que presenta el grup',
    ])
      expect(esMocion(t), t).toBe(true)
  })

  it('no confunde «promoció» ni la cabecera «Mocions» que se cuela al final', () => {
    for (const t of [
      'Acord marc per a impuls de la promoció de vivendes de protecció pública',
      "Acord relatiu a l'aprovació de l'I Pla abolicionista Mocions",
      'Promoción de la Salud',
      null,
    ])
      expect(esMocion(t), String(t)).toBe(false)
  })
})

describe('puntosDeCargo', () => {
  it('lista los puntos de sus áreas, del más reciente al más antiguo', () => {
    const agendas = {
      plenos: [
        ...pleno('2024-01-15', punto('URBANISMO, uno', 'urbanismo')).plenos,
        ...pleno('2025-01-15', punto('URBANISMO, dos', 'urbanismo'), punto('Otra', 'cultura', 2))
          .plenos,
      ],
    }
    expect(titulos(agendas, ['Urbanismo'])).toEqual(['URBANISMO, dos', 'URBANISMO, uno'])
  })

  it('deja fuera las mociones: las presenta un grupo, no una concejalía', () => {
    const agendas = pleno(
      '2026-12-14',
      punto('Moción del Grupo Municipal Popular sobre vivienda', 'vivienda'),
      punto('VIVIENDA, Plan municipal', 'vivienda', 2),
    )
    expect(titulos(agendas, ['Vivienda'])).toEqual(['VIVIENDA, Plan municipal'])
  })

  it('deja fuera las sesiones anteriores a esta corporación, y no la de su constitución', () => {
    const agendas = {
      plenos: [
        ...pleno('2023-06-16', punto('antes', 'urbanismo')).plenos,
        ...pleno('2023-06-17', punto('el día', 'urbanismo')).plenos,
      ],
    }
    expect(titulos(agendas, ['Urbanismo'])).toEqual(['el día'])
  })

  it('no lleva la recogida de residuos a quien tiene Emergencia climática', () => {
    const residuos = 'Expediente para el servicio público de recogida de residuos sólidos urbanos'
    const agendas = pleno(
      '2025-04-07',
      punto(residuos, 'medio-ambiente'),
      punto('MEDI AMBIENT, emissions', 'medio-ambiente', 2),
      punto('CONTRATACIÓN, servicio de recogida de residuos', 'contratacion', 3),
    )
    expect(titulos(agendas, ['Emergencia climática'])).toEqual(['MEDI AMBIENT, emissions'])
    // Sí a quien la tenga delegada por su nombre, y a Contratación lo que es de Contratación.
    expect(titulos(agendas, ['Medio ambiente y residuos'])).toContain(residuos)
    expect(titulos(agendas, ['Contratación'])).toHaveLength(1)
  })

  it('sin instantánea o sin áreas no inventa nada', () => {
    expect(puntosDeCargo(null, ['Urbanismo'])).toEqual([])
    expect(puntosDeCargo(pleno('2025-01-01', punto('x', 'urbanismo')), [])).toEqual([])
    expect(puntosDeCargo(pleno('2025-01-01', punto('x', null)), ['Urbanismo'])).toEqual([])
  })
})

describe('sobre los datos publicados', () => {
  const agendas = lee('plenos-agendas.json')
  const cargos = lee('officials.json').officials.filter((o) => o.portfolios?.length)
  const listas = cargos.map((o) => [o.slug, puntosDeCargo(agendas, o.portfolios)])

  it('la fecha de la corporación es la del decreto que publica competencias.json', () => {
    expect(MANDATO_DESDE).toBe(lee('competencias.json').mandato.desde)
  })

  it('ninguna ficha lista una moción ni una sesión anterior, y las listas no están vacías', () => {
    // Que haya algo que filtrar: sin esto, unos datos vacíos darían verde.
    const todos = agendas.plenos.flatMap((p) => p.agenda.map((a) => ({ ...a, date: p.date })))
    expect(todos.filter((i) => i.departmentSlug && esMocion(i.title)).length).toBeGreaterThan(10)
    expect(todos.filter((i) => i.departmentSlug && i.date < MANDATO_DESDE).length).toBeGreaterThan(
      40,
    )
    expect(listas.reduce((n, [, l]) => n + l.length, 0)).toBeGreaterThan(100)
    for (const [slug, lista] of listas)
      for (const p of lista) {
        // Sonda aparte de `esMocion`: comprobarlo sólo con ella sería circular.
        expect(p.title, slug).not.toMatch(/gru(p|po|ps|pos) (municipal|pol[ií]tic)[^]*sobre/i)
        expect(p.title, slug).not.toMatch(/^\s*moci/i)
        expect(esMocion(p.title), `${slug}: ${p.title}`).toBe(false)
        expect(p.plenoDate >= MANDATO_DESDE, `${slug}: ${p.plenoDate}`).toBe(true)
      }
  })

  it('ningún punto de residuos sale como medio ambiente, y los hay en los datos', () => {
    const esResiduos = (p) =>
      p.departmentSlug === 'medio-ambiente' &&
      /residus? s[oò]lids|residuos s[oó]lidos/i.test(p.title)
    expect(agendas.plenos.flatMap((p) => p.agenda).filter(esResiduos).length).toBeGreaterThan(2)
    for (const [slug, lista] of listas) expect(lista.filter(esResiduos), slug).toEqual([])
  })
})
