/**
 * Un coste unitario cuyo denominador nadie vuelve a medir.
 *
 * Riba-roja declara 11.059,41 toneladas de residuos en 2019, en 2021, en 2022,
 * en 2023 y en 2024 —el mismo número hasta el céntimo de tonelada— mientras
 * actualiza el coste en cada entrega. El €/t que publica `/eficiencia` es
 * entonces un cociente con el numerador de este año y el denominador de hace
 * seis: sigue al coste, sube y baja con él, y no puede decir si cambió lo que
 * cuesta cada tonelada o cuántas hubo.
 *
 * (Decía que el coste «sube un 64 %» y que el cociente «sube porque nadie
 * volvió a pesar la basura». El 64 % era de tres servicios juntos, y el €/t de
 * la basura BAJA, de 78,22 a 66,94, con las toneladas quietas. Verificación del
 * barrido lector del 28-09-2026.)
 *
 * Esto no lo caza ninguna guarda de datos: la cifra publicada resuelve
 * perfectamente a la celda que cita, y la celda dice justo eso. Lo que falla es
 * lo que la tarjeta DEJA ENTENDER, y por eso la salvedad tiene que salir del
 * dato y no de una frase escrita a mano que se quedará atrás.
 */
import { describe, it, expect } from 'vitest'
import { construirIndicadores, DIVERGENCIA_EXTREMA } from '../src/scraper/indicadores'
import {
  SALVEDAD_DENOMINADOR_CONGELADO,
  paresDeclaracionCongelada,
} from '../src/scraper/indicador-lectura'
import { cruzaMediana } from '../src/scraper/indicador-areas'
import { SERVICIOS } from '../src/scraper/indicador-registry'
import { MIN_ENTREGAS_CONGELADA } from '../src/scraper/declaracion-congelada'
import { detectarDesviaciones, RECHAZOS } from '../src/scraper/indicador-desviacion'
import type { OrigenEntrega } from '../src/scraper/cesel-procedencia'

/** Un documento de origen para cada año que construyen estas pruebas. */
const ORIGENES: Record<number, OrigenEntrega> = Object.fromEntries(
  Array.from({ length: 30 }, (_, k) => 2010 + k).map((a) => [
    a,
    { documento: 'informe-ccaa', url: 'https://www.hacienda.gob.es/', ccaa: 17 },
  ]),
)
import type { CesteRow } from '../src/scraper/coste-efectivo'

const ANIOS = [2019, 2020, 2021, 2022, 2023, 2024]
const DEN = SERVICIOS['a1621'].denominador

function fila(ine: string, anio: number, coste: number, unidad: number): CesteRow {
  return {
    anio,
    ine,
    ente: `17-46-${ine.slice(2)}-AA-000`,
    nombre: `Municipio ${ine}`,
    programa: 'a1621',
    modoGestion: 'directa',
    codGestionRaw: 'Gestión directa por la entidad local',
    costeTotal: coste,
    unidades: [{ atributo: DEN, valor: unidad }],
  }
}

/**
 * La forma de Riba-roja —coste actualizado cada entrega, unidad clavada—, no su
 * dirección: aquí el coste sube siempre por simplificar, y en la basura de
 * verdad baja (ver abajo).
 */
const propias = ANIOS.map((a, i) => fila('46214', a, 800000 + i * 90000, 11059.41))

/** Pares: la mitad congela su denominador, la otra mitad lo actualiza. */
const paresFilas = [
  ...Array.from({ length: 8 }, (_, k) =>
    ANIOS.map((a, i) => fila(`4600${k}`, a, 700000 + i * 20000, 9000)),
  ).flat(),
  ...Array.from({ length: 8 }, (_, k) =>
    ANIOS.map((a, i) => fila(`4610${k}`, a, 700000 + i * 20000, 9000 + i * 137)),
  ).flat(),
]

function construir(municipioFilas: CesteRow[]) {
  return construirIndicadores({
    municipio: { ine: '46214', nombre: 'Riba-roja de Túria', filas: municipioFilas },
    pares: {
      conjunto: 'cv-15k-40k',
      miembros: [...new Set(paresFilas.map((f) => f.ine))].map((ine) => ({
        ine,
        nombre: `Municipio ${ine}`,
        poblacion: 20000,
      })),
      filas: paresFilas,
    },
    origenes: ORIGENES,
  })
}

const byId = (s: ReturnType<typeof construir>, id: string) =>
  s.indicadores.find((i) => i.id === id)!

describe('scraper/indicadores — declaración congelada', () => {
  const snap = construir(propias)
  const residuos = byId(snap, 'a1621-coste-unitario')

  it('mide la declaración de las dos magnitudes por separado', () => {
    // La comparación entre ellas ES la evidencia: un ayuntamiento que congelara
    // las dos no rellena el modelo; uno que congela sólo el denominador dice
    // qué mitad del formulario se rellena de verdad.
    expect(residuos.declaracion).not.toBeNull()
    expect(residuos.declaracion!.denominador.congelada).toBe(true)
    expect(residuos.declaracion!.denominador.repeticionesFinales).toBe(ANIOS.length)
    expect(residuos.declaracion!.denominador.desde).toBe(2019)
    expect(residuos.declaracion!.numerador.congelada).toBe(false)
  })

  it('con la casilla a cero en la última entrega ya no dice que la cifra se repite', () => {
    // Los parques: 740.046 m² de 2019 a 2024 y 0 en 2025. La serie salta el
    // cero, y la ficha seguía diciendo «declara la misma cifra» en presente.
    const conCero = [...propias.slice(0, -1), fila('46214', 2024, 1250000, 0)]
    const i = byId(construir(conCero), 'a1621-coste-unitario')
    expect(i.denominador.estado).toBe('no-declarado')
    expect(i.declaracion!.denominador.congelada).toBe(false)
    expect(i.declaracion!.denominador.desde).toBeNull()
    expect(i.caveats.join(' ')).not.toMatch(/declara la misma cifra/)
  })

  it('cuenta cuántos comparables hacen lo mismo, para no señalar a uno solo', () => {
    // Sin esto la salvedad se lee como «este ayuntamiento es especialmente
    // descuidado», cuando la mitad de la banda hace exactamente igual. La
    // diferencia entre un defecto local y uno de la fuente es la noticia.
    expect(residuos.declaracion!.paresMedibles).toBe(16)
    expect(residuos.declaracion!.paresCongelados).toBe(8)
  })

  it('añade una salvedad que dice qué le pasa al cociente', () => {
    const texto = residuos.caveats.join(' ')
    expect(texto).toMatch(/2019/)
    expect(texto).toMatch(/mism[ao]/i)
    // Lo que un lector necesita concluir: el cociente puede moverse sin que el
    // servicio cambie.
    expect(texto).toMatch(/sin que|aunque no/i)
  })

  it('no le pone dirección al cociente: con el coste a la baja tampoco dice que sube', () => {
    // El caso de Riba-roja: 78,22 €/t en 2019 y 66,94 en 2024 con las mismas
    // 11.059,41 t. «El cociente puede subir» encima de una serie que baja deja
    // entender lo contrario de lo que la tarjeta enseña.
    const aLaBaja = ANIOS.map((a, i) => fila('46214', a, 865000 - i * 25000, 11059.41))
    const i = byId(construir(aLaBaja), 'a1621-coste-unitario')
    expect(i.declaracion!.denominador.congelada).toBe(true)
    expect(i.declaracion!.numerador.congelada).toBe(false)
    const texto = i.caveats.join(' ')
    // Midió algo: la salvedad del denominador congelado está.
    expect(texto).toMatch(/misma cifra/)
    expect(texto).not.toMatch(/puede subir/i)
    expect(texto).toContain(SALVEDAD_DENOMINADOR_CONGELADO)
  })

  it('no inventa la salvedad cuando el denominador SÍ se actualiza', () => {
    const vivas = ANIOS.map((a, i) => fila('46214', a, 800000 + i * 90000, 11059.41 + i * 53))
    const otro = byId(construir(vivas), 'a1621-coste-unitario')
    expect(otro.declaracion!.denominador.congelada).toBe(false)
    expect(otro.caveats.join(' ')).not.toMatch(/misma cifra/i)
  })

  it('se calla cuando no hay entregas suficientes para afirmar nada', () => {
    // Repetir cifra dos años es normal. Una guarda que grita ahí es una guarda
    // que se apaga.
    const pocas = [2023, 2024].map((a, i) => fila('46214', a, 800000 + i * 90000, 11059.41))
    const corto = byId(construir(pocas), 'a1621-coste-unitario')
    expect(corto.declaracion).toBeNull()
    expect(corto.caveats.join(' ')).not.toMatch(/misma cifra/i)
    expect(MIN_ENTREGAS_CONGELADA).toBeGreaterThan(2)
  })

  it('distingue congelar el denominador de congelarlo todo', () => {
    // Si las dos magnitudes están clavadas, el cociente no puede «moverse sin
    // que cambie el servicio»: no se mueve, sencillamente es viejo. Decir lo
    // primero sería una acusación que el dato no sostiene.
    const todo = ANIOS.map((a) => fila('46214', a, 800000, 11059.41))
    const i = byId(construir(todo), 'a1621-coste-unitario')
    expect(i.declaracion!.numerador.congelada).toBe(true)
    expect(i.declaracion!.denominador.congelada).toBe(true)
    const texto = i.caveats.join(' ')
    expect(texto).toMatch(/ninguna de las dos|ni el coste|sin actualizar/i)
    expect(texto).not.toMatch(/sólo puede subir/i)
    expect(texto).not.toContain(SALVEDAD_DENOMINADOR_CONGELADO)
  })
})

describe('scraper/indicador-desviacion — techo por denominador congelado', () => {
  it('nunca firma como fiable una desviación que descansa en una cifra sin remedir', () => {
    // El candidato puede salir impecable contra sus pares y seguir siendo débil:
    // se está comparando un coste de este año con una cantidad de hace seis. La
    // rebaja es un TECHO, no un criterio más — no puede subir nada.
    const snap = construir(propias)
    const i = byId(snap, 'a1621-coste-unitario')
    expect(i.declaracion!.denominador.congelada).toBe(true)

    const { candidatos } = detectarDesviaciones({
      indicadores: snap.indicadores,
      municipales: [],
      anioBase: 2024,
    })
    const mio = candidatos.filter((c) => c.indicadorId === 'a1621-coste-unitario')
    for (const c of mio) expect(c.fiabilidad).toBe('debil')

    // Y que la prueba haya evaluado algo: con estos datos el servicio SÍ genera
    // candidato, así que un cero aquí significaría que no se comprobó nada.
    expect(mio.length).toBeGreaterThan(0)
  })

  it('deja la fiabilidad intacta cuando el denominador se actualiza', () => {
    // El control: si con la unidad viva saliera igual de débil, el techo no
    // estaría midiendo nada.
    const vivas = ANIOS.map((a, i) => fila('46214', a, 800000 + i * 90000, 11059.41 + i * 53))
    const snap = construir(vivas)
    expect(byId(snap, 'a1621-coste-unitario').declaracion!.denominador.congelada).toBe(false)
    const { candidatos } = detectarDesviaciones({
      indicadores: snap.indicadores,
      municipales: [],
      anioBase: 2024,
    })
    const mio = candidatos.filter((c) => c.indicadorId === 'a1621-coste-unitario')
    expect(mio.length).toBeGreaterThan(0)
    expect(mio.some((c) => c.fiabilidad === 'alta')).toBe(true)
  })
})

describe('scraper/indicador-desviacion — el movimiento necesita un denominador que pueda moverse', () => {
  /** Un servicio que se aleja de sus pares con fuerza, año a año. */
  const paresQuietos = Array.from({ length: 16 }, (_, k) =>
    ANIOS.map((a) => fila(`462${String(k).padStart(2, '0')}`, a, 700000, 9000)),
  ).flat()

  function conMovimiento(unidadPorAnio: (i: number) => number) {
    // El coste se multiplica por seis a lo largo de la ventana: contra unos
    // pares quietos, eso es un movimiento enorme y la regla lo emitiría.
    const propiasMov = ANIOS.map((a, i) => fila('46214', a, 300000 + i * 340000, unidadPorAnio(i)))
    return construirIndicadores({
      municipio: { ine: '46214', nombre: 'Riba-roja de Túria', filas: propiasMov },
      pares: {
        conjunto: 'cv-15k-40k',
        miembros: [...new Set(paresQuietos.map((f) => f.ine))].map((ine) => ({
          ine,
          nombre: `Municipio ${ine}`,
          poblacion: 20000,
        })),
        filas: paresQuietos,
      },
      origenes: ORIGENES,
    })
  }

  it('con el denominador vivo, el movimiento sí genera candidato', () => {
    // EL CONTROL. Sin él, una regla que rechazara todo pasaría la prueba de
    // abajo, y la guarda no estaría midiendo nada.
    const snap = conMovimiento((i) => 9000 + i * 220)
    expect(byId(snap, 'a1621-coste-unitario').declaracion!.denominador.congelada).toBe(false)
    const { candidatos } = detectarDesviaciones({
      indicadores: snap.indicadores,
      municipales: [],
      anioBase: 2024,
    })
    const mio = candidatos.find((c) => c.indicadorId === 'a1621-coste-unitario')
    expect(mio?.desviaciones.some((d) => d.motivo === 'movimiento')).toBe(true)
  })

  it('con el denominador congelado, deja de generarlo', () => {
    // Es el caso de urbanismo y de centros docentes: «la distancia a sus pares
    // se multiplica por 4,9» con el punto final dividiendo un coste de hoy
    // entre una cantidad de 2019. El movimiento es del numerador; atribuirlo a
    // la gestión sería publicar como hallazgo la falta de medición.
    const snap = conMovimiento(() => 9000)
    expect(byId(snap, 'a1621-coste-unitario').declaracion!.denominador.congelada).toBe(true)
    const det = detectarDesviaciones({
      indicadores: snap.indicadores,
      municipales: [],
      anioBase: 2024,
    })
    const mio = det.candidatos.find((c) => c.indicadorId === 'a1621-coste-unitario')
    expect(mio?.desviaciones.some((d) => d.motivo === 'movimiento') ?? false).toBe(false)
    // Y el rechazo se CUENTA con su motivo: una regla que se calla es
    // indistinguible de una que no corrió.
    expect(RECHAZOS).toContain('denominador-congelado')
    expect(det.rechazos['denominador-congelado']).toBeGreaterThan(0)
  })
})

describe('scraper/indicadores — el grupo de cada cifra, y la salvedad del ×2', () => {
  it('la salvedad de la regla 8 dice de qué grupo es su «X de Y»', () => {
    // «38 de 57 comparables» al lado de un «n=43» eran dos universos con el
    // mismo nombre (revisión lectora del 05-10-2026). La frase dice el suyo.
    const residuos = byId(construir(propias), 'a1621-coste-unitario')
    const d = residuos.declaracion!
    expect(d.paresMedibles).toBeGreaterThan(0)
    expect(d.minEntregas).toBe(MIN_ENTREGAS_CONGELADA)
    const texto = residuos.caveats.join(' ')
    expect(texto).toContain(paresDeclaracionCongelada(d, residuos.pares?.n ?? null))
    expect(texto).toContain(`${d.paresCongelados} de los ${d.paresMedibles} municipios`)
    expect(texto).toContain(`en al menos ${MIN_ENTREGAS_CONGELADA} entregas`)
  })

  it('nombra la diferencia con los comparables de coste sólo cuando la hay', () => {
    const d = { paresCongelados: 38, paresMedibles: 57, minEntregas: 4 }
    expect(paresDeclaracionCongelada(d, 43)).toMatch(/cualquier modo de gestión.*43 comparables/)
    expect(paresDeclaracionCongelada(d, 57)).not.toMatch(/cualquier modo/)
    expect(paresDeclaracionCongelada(d, null)).not.toMatch(/cualquier modo/)
  })

  /** Pares con un cociente dado el último año; la unidad, fija en 1.000. */
  function conPares(valores: number[], propio: number) {
    const filas = valores.flatMap((v, k) =>
      ANIOS.map((a) => fila(`46${String(500 + k)}`, a, v * 1000, 1000)),
    )
    const s = construirIndicadores({
      municipio: {
        ine: '46214',
        nombre: 'Riba-roja de Túria',
        filas: ANIOS.map((a) => fila('46214', a, propio * 1000, 1000)),
      },
      pares: {
        conjunto: 'cv-15k-40k',
        miembros: [...new Set(filas.map((f) => f.ine))].map((ine) => ({
          ine,
          nombre: `Municipio ${ine}`,
          poblacion: 20000,
        })),
        filas,
      },
      origenes: ORIGENES,
    })
    return byId(s, 'a1621-coste-unitario')
  }

  it('calla «muy por debajo» cuando la banda del percentil cruza la mediana', () => {
    // Dispersión ancha: la mitad de la mediana cae en mitad del grupo, como en
    // pavimentación (×0,5, percentil 44, banda 30–58).
    const anchos = Array.from({ length: 20 }, (_, k) => 0.05 * 1.35 ** k)
    const orden = [...anchos].sort((a, b) => a - b)
    const mediana = (orden[9] + orden[10]) / 2
    const i = conPares(anchos, mediana * 0.45)
    // Midió algo: hay pares, el cociente está bajo la mitad y la banda cruza.
    expect(i.pares).toBeTruthy()
    expect(i.valor! / i.pares!.mediana).toBeLessThan(1 / DIVERGENCIA_EXTREMA)
    expect(cruzaMediana(i.pares)).toBe(true)
    expect(i.caveats.some((c) => /mediana de sus pares/.test(c))).toBe(false)
  })

  it('la mantiene cuando la posición sí se aparta del grupo', () => {
    const juntos = Array.from({ length: 20 }, (_, k) => 1 + k * 0.01)
    const i = conPares(juntos, 0.3)
    expect(i.valor! / i.pares!.mediana).toBeLessThan(1 / DIVERGENCIA_EXTREMA)
    expect(cruzaMediana(i.pares)).toBe(false)
    expect(i.caveats.some((c) => /muy por debajo de la mediana de sus pares/.test(c))).toBe(true)
  })
})
