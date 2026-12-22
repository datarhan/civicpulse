import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  leerIndicador,
  leerIndicadorMunicipal,
  lecturaVisible,
  chipDeclaracion,
  GLOSA_TIER,
} from '../src/scraper/indicador-lectura'
import type { Indicador } from '../src/scraper/indicadores'
import type { IndicadorMunicipal } from '../src/scraper/indicadores-friccion'

const ROOT = join(__dirname, '..')
const pub = JSON.parse(readFileSync(join(ROOT, 'public/data/indicadores.json'), 'utf8'))
const indicadores: Indicador[] = pub.indicadores
const municipales: IndicadorMunicipal[] = pub.municipales
const byId = (id: string) => indicadores.find((i) => i.id === id)!
const munById = (id: string) => municipales.find((m) => m.id === id)!

describe('scraper/indicador-lectura', () => {
  it('da una lectura a cada indicador publicado, sin dejar ninguno mudo', () => {
    for (const i of indicadores) {
      const l = leerIndicador(i)
      expect(l.que.length).toBeGreaterThan(15)
      expect(l.como.length).toBeGreaterThan(30)
      expect(Array.isArray(l.avisos)).toBe(true)
    }
    for (const m of municipales) {
      const l = leerIndicadorMunicipal(m)
      expect(l.que.length).toBeGreaterThan(5)
      expect(l.como.length).toBeGreaterThan(30)
    }
  })

  it('la frase de «cómo se lee» depende del escalón, no del valor', () => {
    // Es la que impide que la tarjeta se lea como una calificación, y por eso
    // tiene que ser la misma para todos los indicadores del mismo escalón.
    const porTier = new Map<string, Set<string>>()
    for (const i of indicadores.filter((x) => x.valor !== null)) {
      const s = porTier.get(i.tier) ?? new Set()
      s.add(leerIndicador(i).como)
      porTier.set(i.tier, s)
    }
    for (const [tier, frases] of porTier) {
      expect(frases.size, `el escalón ${tier} tiene ${frases.size} redacciones distintas`).toBe(1)
    }
  })

  it('avisa de que un coste por efectivo es un precio, no un rendimiento', () => {
    // El caso que motivó todo esto: percentil 85 en «coste por policía» se lee
    // como una nota si nadie dice que divide un gasto entre otro gasto.
    const policia = byId('b132-130p-coste-unitario')
    expect(policia.tier).toBe('input')
    expect(leerIndicador(policia).como).toMatch(/precio y no un rendimiento/i)
  })

  it('avisa de que el tonelaje es demanda, no logro', () => {
    const residuos = byId('a1621-coste-unitario')
    expect(residuos.tier).toBe('carga')
    const como = leerIndicador(residuos).como
    expect(como).toMatch(/demanda que le llega/i)
    // Y ABRE por la negación. La frase decía primero qué mide y dejaba la
    // advertencia para el final; puesta debajo del gráfico, el lector llegaba
    // antes a «queda más alto que tres de cada cuatro».
    expect(como.startsWith('No mide')).toBe(true)
  })

  it('sitúa entre pares sin publicar un puesto', () => {
    const conPares = indicadores.find((i) => i.pares)!
    const l = leerIndicador(conPares)
    expect(l.donde).toMatch(/municipios valencianos de tamaño parecido/i)
    expect(l.donde).toMatch(/mediana/i)
    // Un ranking es una tabla de clasificación con otro nombre.
    expect(l.donde).not.toMatch(/puesto|posición \d|nº ?\d/i)
  })

  it('explica la tarjeta bloqueada en vez de dejarla sin lectura', () => {
    // El agua era el ejemplo vivo hasta el 2026-09-02, cuando su concesión pasó
    // a publicar cociente. Sin ninguna ficha bloqueada en el panel, el caso se
    // CONSTRUYE en vez de saltarse: la rama existe en el código y una prueba que
    // desaparece con el dato deja de vigilarla justo cuando nadie la mira.
    const base = byId('a161-coste-unitario')
    const bloqueada = {
      ...base,
      numerador: { ...base.numerador, valor: null, estado: 'no-declarado', motivo: 'concesion' },
      valor: null,
      pares: null,
      comparable: false,
    } as unknown as Indicador
    const l = leerIndicador(bloqueada)
    expect(l.que).toMatch(/concedido/i)
    expect(l.como).toMatch(/hecho sobre la declaración/i)
    expect(l.donde).toBeNull()
  })

  it('y la misma ficha, ya con cifra, dice de quién es ese dinero', () => {
    // La otra mitad: publicar el cociente de una concesión sin decir que sale
    // del recibo lo mete en el presupuesto municipal, que es de donde no sale.
    // La entrega de 2025 vuelve a traer el coste a cero: se construye con las
    // cifras de la de 2024, la última que lo declaró.
    const base = byId('a161-coste-unitario')
    const l = leerIndicador({
      ...base,
      numerador: { ...base.numerador, valor: 1898034.08, estado: 'declarado', motivo: undefined },
      valor: 1898034.08 / base.denominador.valor!,
      pares: byId('a165-coste-unitario').pares,
      comparable: true,
    } as unknown as Indicador)
    expect(l.que).toMatch(/€ al año por cada m de red/)
    expect(l.que).toMatch(/no paga el presupuesto municipal sino el recibo/i)
    expect(l.donde).toMatch(/municipios valencianos de tamaño parecido/i)
  })

  it('marca las entregas que no pueden ser un coste, y no las cuenta como tendencia', () => {
    const conAtipicas = indicadores.find((i) => i.serie.some((p) => p.atipico))
    if (!conAtipicas) return // el fixture podría no traer ninguna
    const l = leerIndicador(conAtipicas)
    expect(l.avisos.some((a) => /no puede.* ser un coste|no pueden ser un coste/i.test(a))).toBe(
      true,
    )
    // La tendencia se calcula sobre los puntos limpios: si entrara la cifra
    // disparatada, diría que el servicio subió un 6.000.000 %.
    const tendencia = l.avisos.find((a) => /sube|baja/.test(a))
    if (tendencia) expect(tendencia).not.toMatch(/\d{5,} %/)
  })

  it('sólo afirma tendencia entre entregas que se pudieron contrastar', () => {
    // Alumbrado arranca en 9,10 €/punto de luz en 2014, un año sin banda de
    // pares con la que comprobarlo. Anclar ahí daba «sube un 1517 %», que no es
    // una subida de coste sino un cambio en cómo se declara.
    for (const i of indicadores.filter((x) => x.valor !== null)) {
      const l = leerIndicador(i)
      const tendencia = l.avisos.find((a) => /Entre \d{4} y \d{4}/.test(a))
      if (!tendencia) continue
      const [, desde] = /Entre (\d{4}) y (\d{4})/.exec(tendencia)!
      const punto = i.serie.find((p) => p.anio === Number(desde))!
      // «Comprobada» es haber pasado la cordura (`contrastado`) contra la banda
      // de su modo o, sin ella, contra todos los que declararon ese año; la
      // mediana de su modo no hace falta para una tendencia de cifras propias.
      expect(
        punto.contrastado === true || punto.medianaPares !== undefined,
        `${i.servicio} ancla la tendencia en ${desde}, sin comprobar`,
      ).toBe(true)
      expect(punto.atipico).toBeFalsy()
      expect(punto.otroModo, `${i.servicio} ancla en un año de otro régimen`).toBeUndefined()
    }
  })

  it('cuenta la tendencia contra los pares cuando la posición relativa se mueve', () => {
    // Alumbrado sube un 1517 % en diez años y la mediana de sus pares apenas se
    // mueve: no se encareció, se puso a declarar como los demás. Sin esta
    // frase, el porcentaje absoluto cuenta la historia al revés.
    const l = leerIndicador(byId('a165-coste-unitario'))
    const relativo = l.avisos.find((x) => /Medido contra sus pares/.test(x))
    expect(relativo, 'falta la lectura relativa en alumbrado').toBeDefined()
    expect(relativo).toMatch(/veces la mediana/)
    // Lo que se movió es el COSTE declarado (36.298 € → 490.103 €) con los
    // puntos de luz subiendo: el divisor no explica el salto, así que la frase
    // dice qué se movió y no concluye «cuánto se declara» (2026-10-19).
    expect(relativo).toMatch(/el coste declarado pasa de 36\.298\s€ a 490\.103\s€/)
    expect(relativo).not.toMatch(/cuánto se declara y no en cuánto cuesta/)
  })

  it('no añade la lectura relativa cuando la posición apenas se mueve', () => {
    // La policía va de 1,01× a 1,26× la mediana: eso es movimiento real, no un
    // cambio de criterio contable, y la frase sobraría.
    const l = leerIndicador(byId('b132-130p-coste-unitario'))
    expect(l.avisos.some((x) => /Medido contra sus pares/.test(x))).toBe(false)
  })

  it('escribe los decimales en español', () => {
    // «2.1 veces» es un punto decimal inglés en una interfaz en español, al
    // lado de cifras que Intl formatea bien.
    const l = leerIndicadorMunicipal(munById('periodo-medio-pago'))
    const veces = l.avisos.find((a) => /veces el límite/.test(a))!
    expect(veces).toMatch(/\d,\d veces/)
    expect(veces).not.toMatch(/\d\.\d veces/)
  })

  it('mide el plazo de pago contra el límite legal, no contra nuestra opinión', () => {
    const pmp = munById('periodo-medio-pago')
    const l = leerIndicadorMunicipal(pmp)
    expect(l.que).toMatch(/días/)
    expect(l.avisos.some((a) => /veces el límite/i.test(a))).toBe(true)
    expect(l.como).toMatch(/lo fija la ley/i)
  })

  it('dice que el gasto por habitante es dedicación y no logro', () => {
    const l = leerIndicadorMunicipal(munById('gasto-por-habitante'))
    expect(l.como).toMatch(/no lo que se consigue/i)
    expect(l.donde).toMatch(/municipios/)
  })

  it('no inventa comparación cuando no hay banda', () => {
    const sinPares = municipales.find((m) => !m.pares && m.valor !== null)!
    expect(leerIndicadorMunicipal(sinPares).donde).toBeNull()
  })

  it('la lectura corta de la ejecución no afirma más que su salvedad larga', () => {
    // Señalamiento de la revisión lectora en /gestion, 20-09-2026, y era cierto.
    // La ficha lleva la misma salvedad dos veces y las dos no decían lo mismo:
    // la larga fecha con cuidado —«a lo largo del ejercicio —algunas a final de
    // año»—, y la corta lo comprimía en «hinchado con modificaciones de última
    // hora: … crédito que nunca pudo gastarse». Eso son dos afirmaciones que el
    // dato no sostiene: CUÁNDO (el listado trae un solo corte, a 31 de
    // diciembre, y no fecha ninguna modificación) y POR QUÉ («nunca pudo» es
    // imposibilidad; lo medido es que no se gastó). Y excusa al ayuntamiento
    // con una causa que nadie ha comprobado, que es tan poco nuestro como
    // acusarlo.
    const eje = munById('ejecucion-presupuestaria')
    const corta = leerIndicadorMunicipal(eje).como

    expect(corta).not.toMatch(/última hora/i)
    expect(corta).not.toMatch(/nunca pudo/i)

    // Una página no puede sostener las dos frases, así que se comprueban
    // juntas: si la larga deja de matizar, esta prueba tiene que enterarse.
    expect(eje.caveats.some((c) => /a lo largo del ejercicio/.test(c))).toBe(true)
    expect(eje.caveats.some((c) => /algunas a final de año/.test(c))).toBe(true)

    // Lo que SÍ está medido se sigue diciendo: el divisor es el definitivo, y
    // el crédito añadido por modificación apenas se ejecutó (inversiones reales
    // partió de cero, incorporó 22,06 M€ y ejecutó el 4,7 %).
    expect(corta).toMatch(/crédito definitivo/i)
    expect(corta).toMatch(/no llegó a gastarse/i)
    // Y lo que no se sabe, se dice que no se sabe — que es CUÁNTO llegó tarde, no
    // si alguna lo hizo: «no dice cuándo» pisaba el «algunas a final de año» de
    // la larga, dos renglones más abajo en la misma ficha.
    expect(corta).toMatch(/no dice cuánto llegó demasiado tarde/i)
    expect(corta).not.toMatch(/no dice cuándo/i)
  })
})

describe('la lectura no repite lo que la tarjeta ya enseña', () => {
  // La tarjeta imprimía «81.965 €/efectivo en la entrega de 2024» en cuerpo 30,
  // la fórmula debajo, la banda con mediana y percentil, y ACTO SEGUIDO la
  // misma cifra y la misma posición otra vez en prosa. Cuatro apariciones del
  // mismo número en una tarjeta. Lo que no se deduce mirando —«esto es un
  // precio, no un rendimiento»— quedaba sepultado entre las repeticiones.
  it('calla la posición que la tarjeta ya imprime, y NO la explicación', () => {
    // La versión anterior de esta prueba exigía `que === null`, y era la
    // prueba la que estaba mal. Se descontaba `que` porque entonces era la
    // cifra repetida con otro formato; el arreglo correcto era escribirlo, no
    // callarlo. Al callarlo, la página se quedó sin ninguna frase que dijera
    // qué significa «81.965 €/efectivo» —ni ésta ni ninguna otra— y un lector
    // preguntó exactamente eso.
    const conBanda = indicadores.find((i) => i.valor !== null && i.pares)!
    const l = leerIndicador(conBanda)
    const v = lecturaVisible(l, { cifra: true, banda: true })
    expect(v.que).toBe(l.que)
    expect(v.donde).toBeNull()

    // Control, y es la mitad que importa: lo que NO se deduce mirando sigue
    // entero. Sin esto, una función que devolviera todo a null pasaría.
    expect(v.como).toBe(l.como)
    expect(v.avisos).toEqual(l.avisos)
    expect(v.como.length).toBeGreaterThan(30)
  })

  it('conserva el motivo cuando no hay cifra que lo repita', () => {
    // Una tarjeta bloqueada no tiene número ni banda: ahí `que` ES el
    // contenido («no hay coste por unidad: el servicio está concedido y la
    // entrega trae su coste vacío o a cero…»).
    // Construido por lo mismo que arriba: el panel publicado ya no trae
    // ninguna ficha sin cifra, y `find` devolvía `undefined` — que en un test
    // se ve como un TypeError, con suerte, y como un verde vacío sin ella.
    const base = indicadores.find((i) => i.valor !== null)!
    const bloqueado = {
      ...base,
      numerador: { ...base.numerador, valor: null, estado: 'no-declarado', motivo: 'concesion' },
      valor: null,
      pares: null,
      comparable: false,
    } as unknown as Indicador
    const l = leerIndicador(bloqueado)
    const v = lecturaVisible(l, { cifra: false, banda: false })
    expect(v.que).toBe(l.que)
    expect(v.que!.length).toBeGreaterThan(15)
  })

  it('conserva «no hay comparación» cuando no hay banda que lo diga', () => {
    // Hoy los diez cocientes publicados tienen banda, así que el caso se
    // construye quitándosela a uno real en vez de saltarse la prueba: un test
    // que se salta cuando el dato no colabora es un test que no mide.
    const base = indicadores.find((i) => i.valor !== null && i.pares)!
    const sinBanda = { ...base, pares: undefined, modoGestion: 'directa' as const }
    const v = lecturaVisible(leerIndicador(sinBanda), { cifra: true, banda: false })
    expect(v.donde).toMatch(/No hay comparación/)
  })
})

describe('la leyenda de escalones', () => {
  it('glosa cada escalón que el panel publica de verdad', () => {
    // `entrada` / `carga de trabajo` / `producto` llegaban al lector como una
    // chapa suelta junto a «gestión directa», sin nada que dijera qué son.
    const enUso = new Set(indicadores.filter((i) => i.valor !== null).map((i) => i.tier))
    expect(enUso.size, 'ningún escalón en uso en el panel publicado').toBeGreaterThan(0)
    for (const tier of enUso) {
      expect(GLOSA_TIER[tier], `el escalón ${tier} no tiene glosa`).toBeTruthy()
      // Si la glosa crece hasta la frase larga de COMO_SE_LEE, la leyenda deja
      // de ser una leyenda y vuelve el problema que esto vino a resolver.
      expect(GLOSA_TIER[tier].length, `la glosa de ${tier} ya no es una glosa`).toBeLessThan(60)
    }
  })

  it('no dice lo mismo que la frase larga de la ficha', () => {
    // Dos redacciones de lo mismo en la misma página es la repetición que se
    // acaba de quitar; la glosa tiene que ser un resumen, no una copia.
    for (const tier of Object.keys(GLOSA_TIER) as (keyof typeof GLOSA_TIER)[]) {
      const largo = leerIndicador({
        ...indicadores.find((i) => i.valor !== null)!,
        tier,
      }).como
      expect(largo).not.toBe(GLOSA_TIER[tier])
      expect(largo.length).toBeGreaterThan(GLOSA_TIER[tier].length)
    }
  })
})

describe('el denominador congelado se marca, no se repite entero', () => {
  // El párrafo de ~55 palabras salía idéntico en las diez tarjetas: 550
  // palabras de casi la misma frase en una página que ya iba por las trece
  // pantallas. A esa densidad no refuerza, anestesia — y es el hallazgo que
  // más importa de los que hay aquí. Se cuenta entero arriba una vez, y en la
  // tarjeta queda una marca que dice desde cuándo.
  it('marca cada cociente cuyo denominador nadie vuelve a medir', () => {
    const congelados = indicadores.filter(
      (i) => i.valor !== null && i.declaracion?.denominador?.congelada,
    )
    expect(congelados.length, 'el fixture no trae ningún denominador congelado').toBeGreaterThan(0)

    for (const i of congelados) {
      const chip = chipDeclaracion(i)!
      expect(chip, `${i.servicio} sin marca`).not.toBeNull()
      // La marca dice el MISMO año que la salvedad larga, o las dos se van
      // separando en cuanto alguien toque una.
      expect(chip.texto).toContain(String(i.declaracion!.denominador.desde))
      expect(chip.texto).toMatch(/cantidad|coste/)
      // Y en castellano llano. Ésta es la marca MÁS visible de la tarjeta —va
      // primera y en tono de aviso— y estaba escrita en la única palabra del
      // conjunto que un vecino no tiene por qué conocer.
      expect(chip.texto, 'la marca vuelve a hablar de «denominador»').not.toMatch(/denominador/i)
    }
  })

  it('no marca lo que no está congelado', () => {
    // Control: sin esto, un `chipDeclaracion` que devolviera siempre una marca
    // pasaría la prueba de arriba con las diez tarjetas mintiendo a la vez.
    const base = indicadores.find((i) => i.valor !== null && i.declaracion)!
    const vivo = {
      ...base,
      declaracion: {
        ...base.declaracion!,
        numerador: { ...base.declaracion!.numerador, congelada: false },
        denominador: { ...base.declaracion!.denominador, congelada: false },
      },
    }
    expect(chipDeclaracion(vivo)).toBeNull()
    expect(chipDeclaracion({ ...base, declaracion: null })).toBeNull()
  })

  it('distingue qué mitad se quedó parada', () => {
    // Decir que «el cociente puede moverse sin que el servicio haya cambiado»
    // cuando lo congelado es el coste sería falso al revés —entonces lo que
    // mueve el cociente es la cantidad—, y es la distinción que
    // caveatDeclaracion ya hace.
    const base = indicadores.find((i) => i.valor !== null && i.declaracion)!
    const con = (num: boolean, den: boolean) =>
      chipDeclaracion({
        ...base,
        declaracion: {
          ...base.declaracion!,
          numerador: { ...base.declaracion!.numerador, congelada: num, desde: 2019 },
          denominador: { ...base.declaracion!.denominador, congelada: den, desde: 2019 },
        },
      })!.texto
    expect(con(false, true)).toMatch(/^cantidad sin remedir desde 2019$/)
    expect(con(true, false)).toMatch(/^coste sin actualizar desde 2019$/)
    expect(con(true, true)).toMatch(/^ni coste ni cantidad se remiden desde 2019$/)
  })
})

describe('el tramo del percentil no promete tipicidad', () => {
  it('no dice «en el grueso del grupo» cuando la cifra está lejos de la mediana', () => {
    // La banda de pavimentación va de 0,07 a 1,29 €/m²: diecinueve veces de un
    // cuartil a otro. Caer dentro del intercuartílico no es parecerse a nadie, y
    // la misma tarjeta avisa de que la cifra está a la mitad de la mediana. El
    // lector recibía las dos cosas a la vez, y lo cazó la revisión de superficies.
    const pav = indicadores.find((i) => i.servicio === 'a1532/150P')!
    expect(pav.pares!.percentil).toBeLessThan(50)
    expect(pav.valor! / pav.pares!.mediana).toBeLessThan(0.6)

    const l = leerIndicador(pav)
    const texto = [l.donde ?? '', ...pav.caveats].join(' ')
    expect(texto).not.toMatch(/grueso del grupo/)
    expect(texto).toMatch(/por debajo de la mediana/)
  })

  it('sigue distinguiendo los extremos de los dos lados de la mediana', () => {
    const base = indicadores.find((i) => i.pares)!
    const donde = (percentil: number) =>
      leerIndicador({ ...base, pares: { ...base.pares!, percentil } }).donde ?? ''
    expect(donde(5)).toMatch(/casi todos/)
    expect(donde(95)).toMatch(/casi todos/)
    expect(donde(20)).toMatch(/tres de cada cuatro/)
    expect(donde(44)).toMatch(/por debajo de la mediana/)
    expect(donde(60)).toMatch(/por encima de la mediana/)
    // Y ninguna de las seis frases promete tipicidad.
    for (const p of [5, 20, 44, 60, 80, 95]) expect(donde(p)).not.toMatch(/grueso/)
  })
})
