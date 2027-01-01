/**
 * Contrato del plazo de solicitudes de los procesos selectivos (4a.6).
 *
 * Las fixtures son descargas reales: el XML de dos convocatorias del BOE
 * (sección II.B) y el PDF del BOP núm. 141 de 25-7-2025 que enlaza la página
 * de la bolsa de ayudante de auditorio. El plazo no lo publica nadie como
 * «abierto» o «cerrado»: se publica una fecha y una regla literal («veinte días
 * naturales a contar desde el siguiente al de la publicación…»), y la cuenta la
 * hace este módulo con el calendario de días inhábiles de la sede.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { describe, it, expect, beforeAll } from 'vitest'
import {
  UNIDADES_PLAZO,
  BOLETINES,
  TECHO_SIN_REGLA,
  parseAnuncioBoe,
  parseAnuncioBop,
  leeReglaDelPlazo,
  citasDelBop,
  cuentaDelPlazo,
  exigeTechoSinRegla,
  casaPlazos,
  leeReapertura,
  prestaAnterior,
  MOTIVOS_SIN_PLAZO,
  SIN_LEER,
  type AnuncioBoe,
  type AnuncioBop,
  type ProcesoParaCasar,
} from '../src/scraper/plazo-solicitudes'
import { FESTIVOS_DE_LA_SEDE } from '../src/scraper/queja-router'

const FIX = join(__dirname, 'fixtures')
const boe16060 = () =>
  parseAnuncioBoe(readFileSync(join(FIX, 'boe_BOE-A-2026-16060_2026-07-23.xml'), 'utf8'))
const boe15077 = () =>
  parseAnuncioBoe(readFileSync(join(FIX, 'boe_BOE-A-2026-15077_2026-07-10.xml'), 'utf8'))

// El texto del PDF se saca como en producción: con pdf-parse.
let textoBop141 = ''
beforeAll(async () => {
  const pdf = createRequire(import.meta.url)('pdf-parse') as (
    b: Buffer,
  ) => Promise<{ text: string }>
  textoBop141 = (await pdf(readFileSync(join(FIX, 'bop_141_2025-07-25.pdf')))).text
})

describe('BOE — anuncio de convocatoria (sección II.B)', () => {
  it('BOE-A-2026-16060: fecha, regla literal y BOP de las bases', () => {
    const a = boe16060()
    expect(a.id).toBe('BOE-A-2026-16060')
    expect(a.fechaPublicacion).toBe('2026-07-23')
    expect(a.seccion).toBe('II.B')
    expect(a.url).toBe('https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-16060')
    expect(a.titulo).toMatch(/^Resolución de 17 de julio de 2026, del Ayuntamiento de Riba-roja/)
    expect(a.regla).toEqual({
      dias: 20,
      unidad: 'naturales',
      boletin: 'boe',
      literal:
        'El plazo de presentación de solicitudes será de veinte días naturales a contar desde el siguiente al de la publicación de esta resolución en el «Boletín Oficial del Estado».',
    })
    expect(a.basesBop).toEqual({ numero: 135, fecha: '2026-07-17' })
  })

  it('BOE-A-2026-15077: cuatro plazas, una regla, el BOP núm. 123', () => {
    const a = boe15077()
    expect(a.fechaPublicacion).toBe('2026-07-10')
    expect(a.regla?.dias).toBe(20)
    expect(a.regla?.unidad).toBe('naturales')
    expect(a.regla?.boletin).toBe('boe')
    expect(a.basesBop).toEqual({ numero: 123, fecha: '2026-07-01' })
  })

  it('un BOP de bases posterior al propio anuncio es una errata: no se casa con él', () => {
    const xml = readFileSync(join(FIX, 'boe_BOE-A-2026-16060_2026-07-23.xml'), 'utf8').replace(
      'número 135, de 17 de julio de 2026',
      'número 135, de 17 de julio de 2027',
    )
    expect(parseAnuncioBoe(xml).basesBop).toBeNull()
  })

  it('las unidades salen del enum exportado, no de una copia', () => {
    for (const a of [boe16060(), boe15077()]) {
      expect(UNIDADES_PLAZO).toContain(a.regla!.unidad)
      expect(BOLETINES).toContain(a.regla!.boletin)
    }
  })
})

describe('BOP de València — el anuncio enlazado desde la página del proceso', () => {
  it('BOP núm. 141, 25-7-2025: número, fecha, registro y regla en días hábiles', () => {
    const a = parseAnuncioBop(textoBop141)
    expect(a).not.toBeNull()
    expect(a!.numero).toBe(141)
    expect(a!.fecha).toBe('2025-07-25')
    expect(a!.registro).toBe('2025/08757')
    expect(a!.url).toBe('https://bop.dival.es/bop/downloads?anuncioNumReg=2025%2F08757')
    expect(a!.regla).toMatchObject({ dias: 10, unidad: 'habiles', boletin: 'bop-valencia' })
    // El trozo que dice el plazo, no el epígrafe «4.1.- Urgencia: …» que lo precede.
    expect(a!.regla!.literal).toMatch(/^las solicitudes para tomar parte en el proceso selectivo/)
    expect(a!.regla!.literal).toMatch(
      /durante el plazo de 10 días hábiles, contados a partir del siguiente al de la publicación del anuncio de la convocatoria en el Boletín Oficial de la Provincia de Valencia\.$/,
    )
  })

  it('un texto que no es un anuncio del BOP de Riba-roja no es un anuncio', () => {
    expect(parseAnuncioBop('ANUNCIO\nEl plazo de presentación de instancias será de 20 días')).toBe(
      null,
    )
  })
})

describe('la regla literal', () => {
  it('en valenciano (BOP núm. 218 de 13-11-2025, literal)', () => {
    const r = leeReglaDelPlazo(
      "Les sol·licituds per a prendre part en el procés selectiu es dirigiran a l'Alcalde-president de la Corporació, segons el model de sol·licitud de la present convocatòria (Annex lI), i es presentaran en el Registre General d'entrada de l'Ajuntament o en qualsevol de les formes establides en l'article 16.4 de la Llei 39/2015, d'1 d'octubre, del Procediment Administratiu Comú de les Administracions Públiques, durant el termini de 10 dies hàbils, comptats a partir del següent al de la publicació de l'anunci de la convocatòria en el Butlletí Oficial de la Província de València.",
    )
    expect(r).toMatchObject({ dias: 10, unidad: 'habiles', boletin: 'bop-valencia' })
  })

  it('remite al BOE aunque la frase esté en la página municipal (4 plazas de Conserje)', () => {
    const r = leeReglaDelPlazo(
      'Las Instancias para participar en este proceso se presentaran durante el plazo de 10 días hábiles, contados a partir del siguiente al de la publicación del anuncio de la convocatoria en el Boletín Oficial del Estado .',
    )
    expect(r).toMatchObject({ dias: 10, unidad: 'habiles', boletin: 'boe' })
  })

  it('un plazo de subsanación o de méritos no es el de solicitudes', () => {
    expect(
      leeReglaDelPlazo(
        'Se concede un plazo de diez días hábiles, contados a partir del siguiente al de la publicación en el Boletín Oficial de la Provincia, para la subsanación de las solicitudes.',
      ),
    ).toBeNull()
    expect(
      leeReglaDelPlazo(
        'Las personas aspirantes presentarán la documentación acreditativa de los méritos en el plazo de 5 días hábiles contados a partir del día siguiente al de la publicación de este anuncio en la pagina web de este Ayuntamiento.',
      ),
    ).toBeNull()
  })

  it('sin boletín de referencia no hay regla: «desde la publicación» en la web no se cuenta', () => {
    expect(
      leeReglaDelPlazo(
        'El plazo de presentación de instancias será de 20 días naturales, contados a partir del día siguiente de la publicación del presente anuncio.',
      ),
    ).toBeNull()
  })

  it('un número compuesto no se lee por su cola: «treinta y un» no es «un»', () => {
    for (const n of ['treinta y un', 'veinte y cinco', 'trenta-un', 'vint-i-cinc']) {
      expect(
        leeReglaDelPlazo(
          `El plazo de presentación de solicitudes será de ${n} días naturales a contar desde el siguiente al de la publicación de esta resolución en el «Boletín Oficial del Estado».`,
        ),
      ).toBeNull()
    }
  })

  it('dos frases que dicen plazos distintos: no se elige una', () => {
    expect(
      leeReglaDelPlazo(
        'El plazo de presentación de solicitudes será de veinte días naturales a contar desde el siguiente al de la publicación en el «Boletín Oficial del Estado». El plazo de presentación de solicitudes será de diez días hábiles a contar desde el siguiente al de la publicación en el «Boletín Oficial del Estado».',
      ),
    ).toBeNull()
  })
})

describe('las citas del BOP en los documentos del proceso', () => {
  // Frases copiadas de los PDF que enlazan las páginas de los procesos.
  it('lee las formas que usa el Ayuntamiento', () => {
    expect(
      citasDelBop(
        'publicadas en el Boletín Oficial de la Provincia de Valencia n.º 135, de fecha 17 de julio de 2026. Tras la publicación',
      ),
    ).toEqual([{ numero: 135, fecha: '2026-07-17' }])
    expect(
      citasDelBop(
        'Boletín Oficial de la Provincia de Valencia n.º40 , de fecha 27 de febrero de 2026.',
      ),
    ).toEqual([{ numero: 40, fecha: '2026-02-27' }])
    expect(
      citasDelBop('BOP de Valencia, nº 36, de fecha 23 de febrero de 2026, y del cual'),
    ).toEqual([{ numero: 36, fecha: '2026-02-23' }])
    expect(citasDelBop('BOP nº 250 de 30 de diciembre de 2022. BASE 5ª')).toEqual([
      { numero: 250, fecha: '2022-12-30' },
    ])
  })

  it('una cita rota no se completa, y el BOE no es el BOP', () => {
    expect(citasDelBop('BOP de Valencia número , de fecha 31 de 14 de febrero de 2023.')).toEqual(
      [],
    )
    expect(
      citasDelBop('Boletín Oficial de la Provincia nº 31, de fecha 14 de febrero de,'),
    ).toEqual([])
    expect(citasDelBop('BOE nº 153 de 28 de junio de 2021.')).toEqual([])
  })

  it('una fecha imposible no es una cita', () => {
    expect(citasDelBop('BOP nº 12 de 31 de febrero de 2026.')).toEqual([])
  })
})

describe('la cuenta del plazo (arts. 30.2 y 30.5 LPACAP, calendario de la sede)', () => {
  it('BOE-A-2026-16060: veinte naturales, del 24-07 al 12-08-2026', () => {
    const a = boe16060()
    expect(cuentaDelPlazo(a.fechaPublicacion, a.regla!)).toEqual({
      cuenta: 'calculada',
      desde: '2026-07-24',
      hasta: '2026-08-12',
    })
  })

  it('BOE-A-2026-15077: del 11-07 al 30-07-2026', () => {
    const a = boe15077()
    expect(cuentaDelPlazo(a.fechaPublicacion, a.regla!)).toMatchObject({
      desde: '2026-07-11',
      hasta: '2026-07-30',
    })
  })

  it('naturales que acaban en festivo se prorrogan al primer hábil (9-10 → 13-10-2026)', () => {
    // 19-09 + 20 = viernes 9-10 (Día de la Comunitat Valenciana); sábado,
    // domingo y el lunes 12-10 (Fiesta Nacional) son inhábiles.
    expect(
      cuentaDelPlazo('2026-09-19', { dias: 20, unidad: 'naturales', boletin: 'boe', literal: '' }),
    ).toEqual({ cuenta: 'calculada', desde: '2026-09-20', hasta: '2026-10-13' })
  })

  it('naturales que acaban en sábado pasan al lunes', () => {
    // 1-07-2026 + 10 = sábado 11-07 → lunes 13-07.
    expect(
      cuentaDelPlazo('2026-07-01', { dias: 10, unidad: 'naturales', boletin: 'boe', literal: '' }),
    ).toMatchObject({ hasta: '2026-07-13' })
  })

  it('hábiles: se saltan sábados, domingos y festivos (el 8-12-2026)', () => {
    expect(
      cuentaDelPlazo('2026-12-03', {
        dias: 10,
        unidad: 'habiles',
        boletin: 'bop-valencia',
        literal: '',
      }),
    ).toEqual({ cuenta: 'calculada', desde: '2026-12-04', hasta: '2026-12-18' })
  })

  it('sin el calendario del año no hay último día, sólo una cota que no adelanta', () => {
    // Diez hábiles desde el 21-12-2026 entran en 2027. Se pasa sólo 2026 para
    // que la prueba no dependa de qué años tenga la tabla.
    const solo2026 = { 2026: FESTIVOS_DE_LA_SEDE[2026] }
    expect(
      cuentaDelPlazo(
        '2026-12-20',
        { dias: 10, unidad: 'habiles', boletin: 'bop-valencia', literal: '' },
        solo2026,
      ),
    ).toEqual({
      cuenta: 'sin-calendario',
      desde: '2026-12-21',
      anio: 2027,
      hastaNoAntesDe: '2027-01-04',
      // Quince hábiles más, como mucho (art. 37.2 ET: catorce y la recuperable).
      hastaNoDespuesDe: '2027-01-25',
    })
    // Naturales que acaban en un día laborable de 2027: tampoco se sabe.
    expect(
      cuentaDelPlazo(
        '2026-12-20',
        { dias: 20, unidad: 'naturales', boletin: 'boe', literal: '' },
        solo2026,
      ),
    ).toEqual({
      cuenta: 'sin-calendario',
      desde: '2026-12-21',
      anio: 2027,
      hastaNoAntesDe: '2027-01-11',
      hastaNoDespuesDe: '2027-02-01',
    })
  })

  it('un plazo que entra en 2027 se cuenta con su calendario', () => {
    // Ocho hábiles de diciembre (el 25 no lo es), el 4 y el 5 de enero.
    expect(
      cuentaDelPlazo('2026-12-20', {
        dias: 10,
        unidad: 'habiles',
        boletin: 'bop-valencia',
        literal: '',
      }),
    ).toEqual({ cuenta: 'calculada', desde: '2026-12-21', hasta: '2027-01-05' })
    // Veinte naturales: el sábado 9-01-2027, que pasa al lunes 11.
    expect(
      cuentaDelPlazo('2026-12-20', { dias: 20, unidad: 'naturales', boletin: 'boe', literal: '' }),
    ).toEqual({ cuenta: 'calculada', desde: '2026-12-21', hasta: '2027-01-11' })
  })

  it('el BOP núm. 141 de 2025 cae en un año sin calendario: no se supone', () => {
    const a = parseAnuncioBop(textoBop141)!
    expect(cuentaDelPlazo(a.fecha, a.regla!)).toEqual({
      cuenta: 'sin-calendario',
      desde: '2025-07-26',
      anio: 2025,
      hastaNoAntesDe: '2025-08-08',
      hastaNoDespuesDe: '2025-08-29',
    })
  })

  it('una fecha de publicación que no existe no se cuenta', () => {
    const r = { dias: 10, unidad: 'naturales' as const, boletin: 'boe' as const, literal: '' }
    expect(() => cuentaDelPlazo('2026-02-31', r)).toThrow(TypeError)
  })

  it('la cota alta nunca queda antes de la cuenta real', () => {
    // Con el calendario de 2026 quitado, la cuenta de 2026 tiene que caer entre
    // las dos cotas, para cualquier día de publicación del año.
    const regla = (dias: number, unidad: 'naturales' | 'habiles') => ({
      dias,
      unidad,
      boletin: 'boe' as const,
      literal: '',
    })
    for (let t = Date.parse('2026-01-01'); t < Date.parse('2026-11-01'); t += 3 * 86_400_000) {
      const dia = new Date(t).toISOString().slice(0, 10)
      for (const r of [regla(20, 'naturales'), regla(10, 'habiles'), regla(20, 'habiles')]) {
        const real = cuentaDelPlazo(dia, r)
        const sin = cuentaDelPlazo(dia, r, {})
        if (real.cuenta !== 'calculada' || sin.cuenta !== 'sin-calendario') throw new Error(dia)
        expect(sin.hastaNoAntesDe <= real.hasta).toBe(true)
        expect(real.hasta <= sin.hastaNoDespuesDe).toBe(true)
      }
    }
  })
})

describe('techo de «sin regla»', () => {
  it('las fixtures reales tienen regla todas', () => {
    expect(() => exigeTechoSinRegla([boe16060(), boe15077()])).not.toThrow()
  })

  it('si demasiados anuncios salen sin regla, el parser se ha quedado ciego: falla', () => {
    const sinRegla = { ...boe16060(), regla: null }
    const n = Math.ceil(1 / TECHO_SIN_REGLA) + 1
    expect(() => exigeTechoSinRegla(Array(n).fill(sinRegla))).toThrow(/sin regla/)
    expect(TECHO_SIN_REGLA).toBeGreaterThan(0)
    expect(TECHO_SIN_REGLA).toBeLessThan(0.5)
  })
})

describe('casar plazos con procesos (por número y fecha del BOP de las bases)', () => {
  const adm = {
    id: 'administrativo',
    citasBop: [{ numero: 135, fecha: '2026-07-17' }],
    anunciosBop: [],
  }
  const tec = { id: 'tecnicos', citasBop: [{ numero: 123, fecha: '2026-07-01' }], anunciosBop: [] }

  it('cada BOE va al proceso que cita su BOP de bases', () => {
    const r = casaPlazos([adm, tec], [boe16060(), boe15077()])
    expect(r.get('administrativo')?.plazo).toMatchObject({
      desde: '2026-07-24',
      hasta: '2026-08-12',
      regla: boe16060().regla!.literal,
      fuente: {
        boletin: 'boe',
        id: 'BOE-A-2026-16060',
        fecha: '2026-07-23',
        url: 'https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-16060',
      },
    })
    expect(r.get('tecnicos')?.plazo?.hasta).toBe('2026-07-30')
  })

  it('el mismo número con otra fecha no casa', () => {
    const otro = { ...adm, citasBop: [{ numero: 135, fecha: '2025-07-17' }] }
    expect(casaPlazos([otro], [boe16060()]).get('administrativo')).toEqual({
      plazo: null,
      motivo: 'sin-anuncio',
    })
  })

  it('dos procesos que citan el mismo BOP: ninguno se lo queda', () => {
    const r = casaPlazos(
      [adm, { ...tec, citasBop: [...tec.citasBop, ...adm.citasBop] }],
      [boe16060()],
    )
    expect(r.get('administrativo')).toEqual({ plazo: null, motivo: 'ambiguo' })
  })

  it('el BOP enlazado por la página da su plazo si su regla remite al propio BOP', async () => {
    const bop = parseAnuncioBop(textoBop141) as AnuncioBop
    const r = casaPlazos([{ id: 'auditorio', citasBop: [], anunciosBop: [bop] }], [])
    expect(r.get('auditorio')?.plazo).toMatchObject({
      desde: '2025-07-26',
      hasta: null,
      sinCalendario: 2025,
      hastaNoAntesDe: '2025-08-08',
      hastaNoDespuesDe: '2025-08-29',
      fuente: { boletin: 'bop-valencia', id: '2025/08757', numero: 141, fecha: '2025-07-25' },
    })
  })

  it('un BOP cuya regla remite al BOE no da plazo por sí mismo', () => {
    const bop: AnuncioBop = {
      ...(parseAnuncioBop(textoBop141) as AnuncioBop),
      regla: { dias: 20, unidad: 'naturales', boletin: 'boe', literal: 'x' },
    }
    expect(casaPlazos([{ id: 'p', citasBop: [], anunciosBop: [bop] }], []).get('p')).toEqual({
      plazo: null,
      motivo: 'sin-anuncio',
    })
  })

  it('dos plazos distintos para el mismo proceso: no se elige uno', () => {
    const doble = { ...adm, citasBop: [...adm.citasBop, ...tec.citasBop] }
    expect(casaPlazos([doble], [boe16060(), boe15077()]).get('administrativo')).toEqual({
      plazo: null,
      motivo: 'varios-plazos',
    })
  })

  it('si un proceso no se leyó entero, nadie se queda un BOE por exclusión', () => {
    // El otro proceso cita el mismo BOP, pero su PDF falló y la cita se perdió:
    // sin la regla, «administrativo» se quedaría un plazo que es ambiguo.
    const caido = { ...tec, citasBop: [], incompleto: true }
    const r = casaPlazos([adm, caido], [boe16060()])
    expect(r.get('administrativo')).toEqual({ plazo: null, motivo: SIN_LEER })
    expect(r.get('tecnicos')).toEqual({ plazo: null, motivo: SIN_LEER })
  })

  it('un proceso incompleto no impide el plazo de un BOP propio a los demás', () => {
    const bop = parseAnuncioBop(textoBop141) as AnuncioBop
    const caido = { ...tec, citasBop: [], incompleto: true }
    const r = casaPlazos(
      [{ id: 'auditorio', citasBop: [], anunciosBop: [bop] }, caido],
      [boe16060()],
    )
    expect(r.get('auditorio')?.plazo?.fuente.id).toBe('2025/08757')
  })

  it('«sin leer» no es un motivo de «sin plazo»', () => {
    expect(MOTIVOS_SIN_PLAZO).not.toContain(SIN_LEER)
  })

  it('un BOE sin regla no da plazo', () => {
    const sin: AnuncioBoe = { ...boe16060(), regla: null }
    expect(casaPlazos([adm], [sin]).get('administrativo')).toEqual({
      plazo: null,
      motivo: 'sin-regla',
    })
  })
})

// «Resolución de la Alcaldía nº 1021/2026», texto del PDF que enlaza la página
// del proceso (sin el bloque de firmas). Reabre el plazo de 18 plazas de
// educación infantil: cualquier plazo contado desde el primer anuncio es falso.
describe('un plazo reabierto no se da, ni el viejo ni el nuevo', () => {
  const RESOLUCION = readFileSync(
    join(FIX, 'ribarroja_resolucion-1021-2026_2026-03-17.txt'),
    'utf8',
  )
  // Anuncio de rectificación de bases de Danza (expte. 6185/2023), literal.
  const DANZA =
    'Lo que se hace público para el general conocimiento de las personas interesadas, informando que se abre un nuevo plazo de presentación de solicitudes que será de 20 días hábiles, contados a partir del siguiente al de la publicación de este anuncio en el Boletín Oficial de la Provincia de Valencia.'
  const reapertura = { url: 'https://www.ribarroja.es/r.pdf', literal: 'Disponer la reapertura' }
  const unPlazo = (id: string): ProcesoParaCasar => ({
    id,
    citasBop: [],
    anunciosBop: [
      {
        numero: 36,
        fecha: '2026-02-23',
        registro: '2026/01658',
        url: 'https://bop.dival.es/x',
        regla: { dias: 20, unidad: 'naturales', boletin: 'bop-valencia', literal: 'x' },
      },
    ],
  })

  it('la resolución 1021/2026 y el anuncio de Danza lo reabren', () => {
    expect(leeReapertura(RESOLUCION)).toMatch(/reapertura del plazo de presentación de/)
    expect(leeReapertura(DANZA)).toContain('se abre un nuevo plazo de presentación de solicitudes')
  })

  it('una palabra partida al final de la línea se lee igual', () => {
    expect(
      leeReapertura('Disponer la reaper-\ntura del plazo de presenta- \n ción de instancias.'),
    ).toBe('Disponer la reapertura del plazo de presentación de instancias.')
  })

  // Frases inventadas: ningún documento leído las trae todavía.
  it('otras redacciones que también lo reabren', () => {
    for (const f of [
      'Por Resolución de Alcaldía No 1021/2026 se dispone la reapertura del plazo de solicitudes.',
      'Si no presentó la suya, ahora puede: se abre un nuevo plazo de presentación de solicitudes.',
      'Se concede un nuevo plazo de veinte días hábiles para la presentación de instancias.',
      'Se acuerda reabrir el plazo para presentar solicitudes.',
      "S'obri un nou termini per a presentar sol·licituds.",
    ])
      expect(leeReapertura(f), f).not.toBeNull()
  })

  it('en valenciano (frases inventadas)', () => {
    expect(
      leeReapertura('Segon. Disposar la reobertura del termini de presentació de sol·licituds.'),
    ).not.toBeNull()
    expect(
      leeReapertura("S'obri un nou termini de presentació d'instàncies de 20 dies hàbils."),
    ).not.toBeNull()
  })

  it('otros plazos, una negación o una hipótesis no reabren nada', () => {
    for (const f of [
      'Se acuerda la apertura de un plazo de 5 días hábiles para la presentación de reclamaciones.',
      'Se concederá un nuevo plazo de dos días para la formulación de alegaciones.',
      'Se abre un nuevo plazo de presentación de alegaciones a las solicitudes excluidas.',
      'La corrección no supone la reapertura del plazo de presentación de solicitudes.',
      'Se corrigen las bases sin reapertura del plazo de presentación de instancias.',
      'Desestimar la solicitud de reapertura del plazo de presentación de instancias.',
      'El sindicato solicitó la reapertura del plazo de presentación de instancias, lo que se desestima.',
      'Se informa sobre un nuevo plazo de presentación de solicitudes de ayudas.',
      'Se abre un nuevo plazo de presentación de solicitudes de subsanación.',
      'En caso de modificarse las bases, se procederá a la reapertura del plazo de presentación de solicitudes.',
      'Esta publicación determinará la apertura del plazo de presentación de solicitudes, que será de veinte días naturales.',
    ])
      expect(leeReapertura(f), f).toBeNull()
  })

  it('con un solo plazo localizado y una reapertura: sin plazo, motivo «reabierto» y el documento', () => {
    expect(casaPlazos([unPlazo('a')], []).get('a')!.plazo).not.toBeNull()
    expect(casaPlazos([{ ...unPlazo('a'), reapertura }], []).get('a')).toEqual({
      plazo: null,
      motivo: 'reabierto',
      reapertura,
    })
    expect(MOTIVOS_SIN_PLAZO).toContain('reabierto')
  })

  it('una página con varios plazos distintos sigue diciendo eso: no se sabe cuál se reabrió', () => {
    const p = unPlazo('a')
    p.anunciosBop.push({ ...p.anunciosBop[0], fecha: '2026-05-04', registro: '2026/05000' })
    expect(casaPlazos([{ ...p, reapertura }], []).get('a')).toEqual({
      plazo: null,
      motivo: 'varios-plazos',
    })
  })

  it('un día de lectura incompleta no presta el plazo viejo si ya se leyó la reapertura', () => {
    const sinLeer = casaPlazos([{ ...unPlazo('a'), incompleto: true, reapertura }], []).get('a')!
    const viejo = casaPlazos([unPlazo('a')], []).get('a')!.plazo!
    expect(prestaAnterior(sinLeer, { plazo: viejo })).toEqual({
      plazo: null,
      motivo: 'reabierto',
      reapertura,
    })
    // Sin reapertura leída, lo de ayer: plazo, motivo, y el documento si lo había.
    const nada = { plazo: null, motivo: SIN_LEER }
    expect(prestaAnterior(nada, { plazo: viejo })).toEqual({ plazo: viejo })
    expect(prestaAnterior(nada, { plazo: null, motivo: 'reabierto', reapertura })).toEqual({
      plazo: null,
      motivo: 'reabierto',
      reapertura,
    })
    expect(prestaAnterior(nada, { plazo: null, motivo: 'varios-plazos' })).toEqual({
      plazo: null,
      motivo: 'varios-plazos',
    })
    expect(prestaAnterior(sinLeer, { plazo: null, motivo: 'varios-plazos' })).toEqual({
      plazo: null,
      motivo: 'varios-plazos',
    })
    // Sin saber si ayer tenía uno o varios plazos, no se dice que se reabrió «el» plazo.
    expect(prestaAnterior(sinLeer, undefined)).toEqual({ plazo: null, motivo: SIN_LEER })
    expect(prestaAnterior(sinLeer, { plazo: null, motivo: SIN_LEER })).toEqual({
      plazo: null,
      motivo: SIN_LEER,
    })
    expect(prestaAnterior(nada, undefined)).toEqual({ plazo: null, motivo: SIN_LEER })
  })
})
