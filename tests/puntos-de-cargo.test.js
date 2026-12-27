import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import {
  DEPARTAMENTOS,
  departamentosDelTitulo,
  esMocion,
  MANDATO_DESDE,
  puntosDeCargo,
} from '../src/lib/puntos-de-cargo'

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

describe('departamentosDelTitulo', () => {
  it('lee la cabecera en las dos lenguas, también tras el preámbulo de urgencia', () => {
    for (const [t, d] of [
      ['FOMENTO ECONÓMICO, Acuerdo relativo al Día del comercio', ['fomento']],
      ['Foment Econòmic , Expedient 4147/2024/GEN – Acord', ['fomento']],
      ['PARTICIPACION CIUTADANA Expedient: 5363/2023/GEN Nomenament', ['participacion']],
      ['PARTICIPACIÓ CIUTADANA: 5530/2023/GEN, Nomenament', ['participacion']],
      ['Urgencia 8.1.RRHH, Aumento cantidades de la Policía Local', ['recursos-humanos']],
      ['ASUNTO DE URGENCIA RECURSOS HUMANOS, Acuerdo', ['recursos-humanos']],
      ['Asuntos de Urgencia 7.1. URBANISMO, Modificación', ['urbanismo']],
      ["ASSUMPTE D'URGÈNCIA JOVENTUT, Expedient: 5160/2023/GEN", ['juventud']],
      ["Assumptes d'urgència. INTERVENCIÓ, Expedient 295/2025/GEN", ['finanzas']],
      ['SECRETARÍA (RECURSOS HUMANOS), Aprobación', ['recursos-humanos', 'secretaria']],
      ['SECRETARIA Y SERVEI JURÍDIC, Dació compta', ['secretaria', 'servicios-juridicos']],
      ['Educació, Cultura i Joventut, Conveni', ['cultura', 'educacion', 'juventud']],
      ['GESTIÓ TRIBUTÀRIA I INTERVENCIÓ, Ordenança', ['finanzas']],
      ['CULTURA E IGUALDAD, Convenio', ['cultura', 'igualdad']],
      ['URBANISMO - Plan parcial', ['urbanismo']],
      ['ASUNTOS URGENTES. RR.HH., Plantilla', ['recursos-humanos']],
      ['Urgència: SERVEIS SOCIALS, Ordenança', ['servicios-sociales']],
    ])
      expect(departamentosDelTitulo(t).sort(), t).toEqual(d)
  })

  it('no toma por cabecera una frase que empieza con la misma palabra', () => {
    for (const t of [
      'Contratación del servicio de deportes, lote 1',
      'Adecuación al Esquema Nacional de Seguridad',
      "Expedient: 6549/2023/GEN, Dació compta de l'informe d'intervenció",
      '',
      null,
    ])
      expect(departamentosDelTitulo(t), String(t)).toEqual([])
  })
})

describe('puntosDeCargo · el departamento que nombra el título', () => {
  const agendas = pleno(
    '2026-07-27',
    punto('FOMENTO ECONÓMICO, Calendario laboral', 'empleo-economia'),
    punto('Expedient: 1/2026/GEN, Programa de fondos', 'empleo-economia', 2),
  )

  it('no sale en la ficha de quien no lo lleva, aunque comparta el tema', () => {
    expect(titulos(agendas, ['Fondos Europeos'])).toEqual([
      'Expedient: 1/2026/GEN, Programa de fondos',
    ])
    expect(titulos(agendas, ['Fomento económico'])).toHaveLength(2)
  })

  it('una comisión de infancia de Servicios Sociales sigue en la de Infancia y Adolescencia', () => {
    const inf = pleno(
      '2025-10-06',
      punto("SERVICIS SOCIALS, Comissió Tècnica d'Infància i Adolescència", 'servicios-sociales'),
      punto('SERVICIS SOCIALS, Prestacions', 'servicios-sociales', 2),
    )
    expect(titulos(inf, ['Infancia y Adolescencia y Memoria Histórica'])).toHaveLength(1)
    expect(titulos(inf, ['Acción social y políticas inclusivas'])).toHaveLength(2)
  })

  it('Secretaría no llega a «Servicios públicos municipales», tampoco sin cabecera', () => {
    const sec = pleno(
      '2025-12-01',
      punto('SECRETARÍA, Sorteo de miembros de mesa', 'servicios-generales'),
      punto('Expedient: 307/2025/GEN, Memòria de Secretaria', 'servicios-generales', 2),
      punto('Expedient: 680/2025/GEN, Reglament dels servicis jurídics', 'servicios-generales', 3),
    )
    expect(titulos(sec, ['Servicios públicos municipales'])).toEqual([])
    expect(titulos(sec, ['Administración y Servicios Generales'])).toHaveLength(2)
    expect(titulos(sec, ['Juventud y Servicios Jurídicos'])).toHaveLength(1)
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

  it('cada departamento de la tabla lo lleva alguien por la delegación de hoy', () => {
    // Si una delegación cambia de nombre, sus puntos desaparecerían de todas las
    // fichas sin que nada lo dijera. Esto lo dice, y pide releer la tabla.
    const areas = cargos.flatMap((o) => o.portfolios)
    for (const d of DEPARTAMENTOS)
      expect(
        areas.some((a) => d.areas.test(a.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase())),
        d.id,
      ).toBe(true)
  })

  it('ninguna ficha lista el departamento de otra: los casos medidos', () => {
    // Por área y no por nombre: quien la lleve puede cambiar.
    const de = (area) =>
      cargos
        .filter((o) => o.portfolios.some((a) => area.test(a)))
        .flatMap((o) => puntosDeCargo(agendas, o.portfolios).map((p) => p.title))
    expect(de(/fondos europeos/i).join('\n')).not.toMatch(
      /^(fomento? econ|participaci[oó]n? ciu|transpar[eè]ncia,)/im,
    )
    expect(de(/fondos europeos/i).join('\n')).toMatch(/^medi ambient/im)
    expect(de(/^servicios públicos/i).join('\n')).not.toMatch(
      /^(secretar[ií]a|servicis jur[ií]dics),/im,
    )
    expect(de(/^educación/i).join('\n')).not.toMatch(/^servicis socials.*habitatges/im)
    // Y siguen en la de quien sí lo lleva.
    expect(de(/^fomento econ/i).join('\n')).toMatch(/^fomento? econ/im)
    expect(de(/^participación/i).join('\n')).toMatch(/^participaci/im)
    expect(de(/^acción social/i).join('\n')).toMatch(/^servicis socials/im)
  })
})
