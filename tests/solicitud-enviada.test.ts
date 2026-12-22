import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import {
  CALENDARIOS,
  arranqueDelPlazo,
  enCastellano,
  etiquetaDeEnvio,
  estadoDeEnvio,
  fraseDeCalendarios,
  fraseDeEnvio,
  resumirEnvios,
  rotuloDelDetalle,
  vencimientoAfirmable,
  type EnvioSolicitud,
} from '../src/scraper/solicitud-enviada'
import { ORGANOS_RECLAMACION, SENTIDOS_RESPUESTA } from '../src/scraper/solicitud-acceso'

/**
 * Las solicitudes que salieron POR CORREO, contadas en el propio reportaje.
 *
 * Por qué un módulo aparte y no `solicitud-acceso.ts`: aquel registro es un
 * instrumento de cobertura del corpus —«tenemos 67 afirmaciones que citan
 * informes técnicos y nunca los hemos pedido»—, exige número de registro de la
 * sede («sin él no consta que se presentara») y su `frasePublica` dice
 * literalmente «El Ayuntamiento». Estas tres solicitudes no tienen número
 * porque salieron por correo, y dos de las tres no van al Ayuntamiento. Meterlas
 * en aquel molde no las registra: las deforma.
 *
 * LA REGLA QUE MÁS IMPORTA, y es de derecho, no de estilo: el artículo 17.2 de
 * la Ley 19/2013 admite «cualquier medio que permita tener constancia» de la
 * identidad, lo pedido y una dirección de contacto — así que un correo es una
 * vía válida de presentación. Pero el artículo 20.1 cuenta el mes «desde la
 * recepción de la solicitud POR EL ÓRGANO COMPETENTE PARA RESOLVER», y de un
 * correo tenemos constancia del envío, no de esa recepción. La frase publicada
 * tiene que decir las dos cosas: la fecha que sí probamos y el hecho de que el
 * cómputo arranca en una que no.
 */

const base: EnvioSolicitud = {
  organismo: 'Ayuntamiento de Riba-roja de Túria',
  calendario: 'ayuntamiento-de-riba-roja',
  enviadaEl: '2026-09-09',
  via: 'correo electrónico',
  respuesta: null,
}

const ministerio: EnvioSolicitud = {
  ...base,
  organismo: 'Secretaría de Estado de Turismo',
  calendario: 'estado-en-madrid',
}

describe('estadoDeEnvio · los desenlaces, y ninguno es «pendiente»', () => {
  // Enviada el 9-09-2026: el mes acaba el 9-10, Día de la Comunitat Valenciana,
  // y el 12 es la Fiesta Nacional, así que el último día es el martes 13
  // (art. 30.5 LPACAP). Hasta el 28-09-2026 esta prueba daba la solicitud por
  // vencida el día 10: con tres días de plazo por delante.
  it('dentro del mes, en-plazo — y el último día todavía cuenta', () => {
    expect(estadoDeEnvio(base, '2026-09-20')).toBe('en-plazo')
    expect(estadoDeEnvio(base, '2026-10-09')).toBe('en-plazo')
    expect(estadoDeEnvio(base, '2026-10-13')).toBe('en-plazo')
  })

  it('pasado el mes sin contestar, vencida-sin-respuesta', () => {
    expect(estadoDeEnvio(base, '2026-10-14')).toBe('vencida-sin-respuesta')
  })

  it('con respuesta, respondida — aunque llegue tarde', () => {
    const r: EnvioSolicitud = {
      ...base,
      respuesta: { fecha: '2026-11-02', sentido: 'parcial' },
    }
    expect(estadoDeEnvio(r, '2026-11-30')).toBe('respondida')
  })
})

describe('fraseDeEnvio · lo que el lector lee', () => {
  // El defecto que este módulo existe para no cometer: `frasePublica` del
  // registro curado dice «El Ayuntamiento tiene de plazo hasta el …». Publicar
  // eso bajo una carta al Ministerio sería una frase falsa sobre un organismo
  // nombrado, en una página que promete una cita por afirmación.
  it('nombra al organismo de la fila, nunca al Ayuntamiento por defecto', () => {
    const f = fraseDeEnvio(ministerio, '2026-09-20')
    expect(f).toContain('Secretaría de Estado de Turismo')
    expect(f).not.toContain('Ayuntamiento')
  })

  // Las fechas van en castellano largo, no en ISO. Esto no es cosmética: la
  // pieza dice «19 de enero de 2026» tres párrafos más arriba, y un
  // «2026-09-09» en medio de la prosa se lee como salida de máquina, que es
  // justo lo que un reportaje no debe parecer. Se vio mirando la página, que es
  // lo único que lo ve.
  it('da la fecha de envío y la del vencimiento, en castellano', () => {
    const f = fraseDeEnvio(base, '2026-09-20')
    expect(f).toContain('9 de septiembre de 2026')
    expect(f).toContain('13 de octubre de 2026')
    expect(f).not.toMatch(/\d{4}-\d{2}-\d{2}/)
  })

  it('enCastellano no inventa meses ni pierde el día', () => {
    expect(enCastellano('2026-01-01')).toBe('1 de enero de 2026')
    expect(enCastellano('2026-12-31')).toBe('31 de diciembre de 2026')
    // Sin ceros a la izquierda: «09 de octubre» no se dice.
    expect(enCastellano('2026-10-09')).toBe('9 de octubre de 2026')
  })

  // LA PRUEBA DE DERECHO. De un correo probamos el envío, no la recepción por
  // el órgano competente, que es donde el art. 20.1 arranca el mes. Si esta
  // frase afirma el vencimiento a secas, la página está firmando un plazo que
  // no puede acreditar.
  it('no afirma que el plazo legal arrancase el día del envío', () => {
    const f = fraseDeEnvio(base, '2026-09-20')
    expect(f).toMatch(/órgano competente/i)
    expect(f).toMatch(/contado desde el envío|si se cuenta desde el envío/i)
  })

  it('el silencio se cuenta como lo que es: no contestaron', () => {
    const f = fraseDeEnvio(base, '2026-10-20')
    expect(f).toMatch(/no (han|ha) contestado|sin respuesta/i)
    // «Desestimada» sería trasladar el efecto jurídico del silencio a un hecho
    // que no ocurrió. Lo ocurrido es que no contestaron.
    expect(f).not.toMatch(/\bdesestimad/i)
  })

  it('respondida dice cuándo y en qué sentido', () => {
    const r: EnvioSolicitud = {
      ...base,
      respuesta: { fecha: '2026-10-02', sentido: 'concedido' },
    }
    const f = fraseDeEnvio(r, '2026-10-20')
    expect(f).toContain('2 de octubre de 2026')
    expect(f).toMatch(/conced/i)
  })
})

describe('resumirEnvios · una pasada tiene que demostrar que hizo algo', () => {
  it('cuenta cada desenlace por separado', () => {
    const r = resumirEnvios(
      [base, ministerio, { ...base, respuesta: { fecha: '2026-10-01', sentido: 'denegado' } }],
      '2026-10-20',
    )
    expect(r.total).toBe(3)
    expect(r.porEstado['vencida-sin-respuesta']).toBe(2)
    expect(r.porEstado.respondida).toBe(1)
    expect(r.concluyente).toBe(true)
  })

  // Sin esto, «no hay solicitudes que mostrar» y «el bloque no se ha cargado»
  // se ven igual: un hueco. Y un hueco se lee como limpio.
  it('una lista vacía NO es concluyente', () => {
    const r = resumirEnvios([], '2026-10-20')
    expect(r.total).toBe(0)
    expect(r.concluyente).toBe(false)
  })
})

describe('etiquetas y tonos · derivados, no a mano', () => {
  it('cada estado tiene etiqueta y tono, sin huecos', async () => {
    const { ESTADOS_ENVIO, ESTADO_ENVIO_ETIQUETA, ESTADO_ENVIO_TONO } =
      await import('../src/scraper/solicitud-enviada')
    // Un estado nuevo sin etiqueta pintaría `undefined` en la página, y un
    // estado sin tono caería al gris de por defecto: las dos cosas se leen como
    // «no pasa nada», que es justo lo contrario de lo que un estado nuevo dice.
    for (const e of ESTADOS_ENVIO) {
      expect(ESTADO_ENVIO_ETIQUETA[e], `falta etiqueta de ${e}`).toBeTruthy()
      expect(ESTADO_ENVIO_TONO[e], `falta tono de ${e}`).toBeTruthy()
    }
    expect(Object.keys(ESTADO_ENVIO_ETIQUETA).sort()).toEqual([...ESTADOS_ENVIO].sort())
  })

  // El mismo reloj se pinta en /laboratorio/cobertura con este vocabulario. Dos
  // superficies que dicen lo mismo con colores distintos es una de las dos
  // mintiendo, y no se sabe cuál.
  it('usa el vocabulario de tonos que ya usa Cobertura', async () => {
    const { ESTADO_ENVIO_TONO } = await import('../src/scraper/solicitud-enviada')
    expect(ESTADO_ENVIO_TONO['en-plazo']).toBe('civic')
    expect(ESTADO_ENVIO_TONO['vencida-sin-respuesta']).toBe('warn')
    expect(ESTADO_ENVIO_TONO.respondida).toBe('ok')
    expect(ESTADO_ENVIO_TONO['sin-calendario']).toBe('neutral')
  })
})

/**
 * El último día inhábil pasa al primer día hábil siguiente (art. 30.5 LPACAP).
 *
 * `venceEl` sumaba el mes y se paraba: el 29-09-2026 cinco filas publicadas
 * acababan en inhábil —el 9 de octubre, Día de la Comunitat Valenciana; el
 * sábado 17 y el domingo 18— y la del Ayuntamiento habría pasado a «sin
 * respuesta» el día 10, con tres días de plazo por delante. La frase da el día
 * de verdad y dice por qué no es el que sale de sumar un mes: un lector que
 * cuente del 9 de septiembre al 9 de octubre tiene que poder reconciliarlo.
 */
describe('el último día inhábil pasa al primer día hábil siguiente (art. 30.5)', () => {
  it('el Ayuntamiento, del Día de la Comunitat Valenciana al martes 13', () => {
    expect(estadoDeEnvio(base, '2026-10-10')).toBe('en-plazo')
    expect(fraseDeEnvio(base, '2026-09-30')).toContain(
      'contado desde el envío, el 13 de octubre de 2026 (prorrogado: el 9 de octubre, Día de la Comunitat Valenciana, y el 12, Fiesta Nacional de España, son inhábiles; art. 30.5 de la Ley 39/2015).',
    )
  })

  it('un sábado, igual: la Secretaría de Estado, del 17 de octubre al lunes 19', () => {
    const seguimiento: EnvioSolicitud = { ...ministerio, enviadaEl: '2026-09-17' }
    expect(estadoDeEnvio(seguimiento, '2026-10-18')).toBe('en-plazo')
    expect(estadoDeEnvio(seguimiento, '2026-10-19')).toBe('en-plazo')
    expect(estadoDeEnvio(seguimiento, '2026-10-20')).toBe('vencida-sin-respuesta')
    expect(fraseDeEnvio(seguimiento, '2026-09-30')).toContain(
      'el 19 de octubre de 2026 (prorrogado: el 17 de octubre, sábado, es inhábil; art. 30.5 de la Ley 39/2015)',
    )
  })

  it('vencida, la frase sigue diciendo el día prorrogado y por qué', () => {
    expect(fraseDeEnvio(base, '2026-10-14')).toContain(
      'Contado desde el envío, el mes del artículo 20 terminó el 13 de octubre de 2026 (prorrogado: el 9 de octubre, Día de la Comunitat Valenciana, y el 12, Fiesta Nacional de España, son inhábiles; art. 30.5 de la Ley 39/2015) y no han contestado.',
    )
  })

  it('sin prórroga, la frase no la menciona (el control)', () => {
    // El 1 de octubre de 2026 es jueves y no es festivo.
    const f = fraseDeEnvio({ ...base, enviadaEl: '2026-09-01' }, '2026-09-20')
    expect(f).toContain('contado desde el envío, el 1 de octubre de 2026.')
    expect(f).not.toMatch(/prorrogad/)
  })
})

/**
 * Cada fila, con el calendario de quien la resuelve (arts. 30.7 y 31.3 LPACAP).
 *
 * El mismo día no es inhábil para todos: el 9 de octubre lo es en la Comunitat
 * Valenciana y no para un ministerio en Madrid; el 2 de noviembre de 2026, al
 * revés; y las fiestas locales son las del municipio de la sede —Riba-roja para
 * el Ayuntamiento, València para la Generalitat, Madrid para los ministerios—.
 */
describe('cada fila, con el calendario de quien la resuelve', () => {
  it('el Día de la Comunitat Valenciana no es inhábil para un ministerio en Madrid', () => {
    expect(estadoDeEnvio(ministerio, '2026-10-10')).toBe('vencida-sin-respuesta')
    const aLaGeneralitat: EnvioSolicitud = { ...base, calendario: 'generalitat-en-valencia' }
    expect(estadoDeEnvio(aLaGeneralitat, '2026-10-10')).toBe('en-plazo')
  })

  it('el 2 de noviembre de 2026 es inhábil en Madrid y no en la Comunitat', () => {
    const alMinisterio: EnvioSolicitud = { ...ministerio, enviadaEl: '2026-10-02' }
    expect(estadoDeEnvio(alMinisterio, '2026-11-03')).toBe('en-plazo')
    expect(estadoDeEnvio(alMinisterio, '2026-11-04')).toBe('vencida-sin-respuesta')
    const aLaGeneralitat: EnvioSolicitud = {
      ...alMinisterio,
      calendario: 'generalitat-en-valencia',
    }
    expect(estadoDeEnvio(aLaGeneralitat, '2026-11-03')).toBe('vencida-sin-respuesta')
  })

  it('las fiestas locales son las de la sede de quien resuelve', () => {
    // 22-01-2026, San Vicente Mártir: local de València, no de Riba-roja.
    const aLaGeneralitat: EnvioSolicitud = {
      ...base,
      enviadaEl: '2025-12-22',
      calendario: 'generalitat-en-valencia',
    }
    expect(estadoDeEnvio(aLaGeneralitat, '2026-01-23')).toBe('en-plazo')
    const alAyuntamiento: EnvioSolicitud = {
      ...aLaGeneralitat,
      calendario: 'ayuntamiento-de-riba-roja',
    }
    expect(estadoDeEnvio(alAyuntamiento, '2026-01-23')).toBe('vencida-sin-respuesta')
    // 14-09-2026, Festividad del Cristo: local de Riba-roja, no de València.
    const cristo: EnvioSolicitud = { ...base, enviadaEl: '2026-08-14' }
    expect(estadoDeEnvio(cristo, '2026-09-15')).toBe('en-plazo')
    const cristoGeneralitat: EnvioSolicitud = { ...cristo, calendario: 'generalitat-en-valencia' }
    expect(estadoDeEnvio(cristoGeneralitat, '2026-09-15')).toBe('vencida-sin-respuesta')
  })
})

/**
 * Sin el calendario del año —o de quien resuelve—, no hay último día.
 *
 * Hasta el día nominal la solicitud está en plazo seguro: la prórroga sólo
 * alarga. Después no se sabe, y eso es un estado propio, `sin-calendario`: darla
 * por vencida sería tomar «no tengo el calendario» por «no hay festivos», y
 * publicar «no han contestado» junto a una administración que quizá tiene
 * todavía un día. Es el mismo fallo cerrado que el reloj de las quejas.
 */
describe('sin el calendario de un año, falla cerrado', () => {
  // El mes acaba el jueves 15-01-2099: ese año no está en ninguna tabla.
  const en2099: EnvioSolicitud = { ...base, enviadaEl: '2098-12-15' }

  it('hasta el día nominal sigue en plazo; después, sin calendario — nunca vencida', () => {
    expect(estadoDeEnvio(en2099, '2099-01-15')).toBe('en-plazo')
    expect(estadoDeEnvio(en2099, '2099-01-16')).toBe('sin-calendario')
    expect(estadoDeEnvio(en2099, '2099-12-31')).toBe('sin-calendario')
  })

  it('la frase da el día nominal «o el primer día hábil siguiente» y dice qué falta', () => {
    const f = fraseDeEnvio(en2099, '2099-02-01')
    expect(f).toContain(
      'contado desde el envío, el 15 de enero de 2099 o, si ese día es inhábil, el primer día hábil siguiente.',
    )
    expect(f).toMatch(/calendario de días inhábiles de 2099/)
    expect(f).not.toMatch(/terminó|no han contestado/)
  })

  // Una fila publicada sin calendario, o con uno que no existe, no hereda el de
  // la sede en silencio: no se sabe cuál es, y falla cerrado igual.
  it('un calendario que no existe, o que no se dice, es ninguno', () => {
    for (const calendario of ['inventado', undefined]) {
      const e = { ...base, calendario } as unknown as EnvioSolicitud
      expect(estadoDeEnvio(e, '2026-10-20'), String(calendario)).toBe('sin-calendario')
    }
  })

  it('y el resumen lo cuenta aparte', () => {
    const r = resumirEnvios([en2099], '2099-02-01')
    expect(r.porEstado['sin-calendario']).toBe(1)
    expect(r.porEstado['vencida-sin-respuesta']).toBe(0)
  })
})

/**
 * Qué calendario se usó, dicho una vez debajo de la lista — y sacado de las
 * filas, no escrito a mano: una nota que nombrara a la Generalitat en una pieza
 * que no le escribe diría algo falso, y una que la callara, algo incompleto.
 */
describe('fraseDeCalendarios · el calendario de quien resuelve, de las filas', () => {
  it('nombra los calendarios que usan las filas, y sólo ésos', () => {
    const f = fraseDeCalendarios([base, ministerio])
    expect(f).toMatch(/art\. 30\.5 de la Ley 39\/2015/)
    expect(f).toContain('Ayuntamiento de Riba-roja de Túria')
    expect(f).toContain('Administración General del Estado')
    expect(f).not.toContain('Generalitat')
  })

  it('sin filas, nada que decir', () => {
    expect(fraseDeCalendarios([])).toBe('')
  })
})

/**
 * La primera respuesta que llegó no cabía en ninguno de los tres sentidos.
 *
 * El 16-09-2026 contestó la Secretaría de Estado de Turismo. No concedió acceso
 * a nada —no entregó un solo documento— ni lo denegó: dijo que no le
 * corresponde y que preguntemos al Ayuntamiento y a la Generalitat. Meter eso en
 * «parcial» («lo concedieron en parte») publicaría un acceso que no hubo, y en
 * «denegado», una negativa que tampoco. Es la regla del centinela: se nombra la
 * cosa o no se escribe.
 *
 * Y el verbo tiene trampa. En la Ley 19/2013 «remitir» es REENVIAR la solicitud
 * al competente (art. 19.1), y eso es justo lo que no hicieron. Escribir
 * «remitieron» sería falso aunque suene a lo que pasó.
 */
describe('respuesta · «no les corresponde»', () => {
  const ministerio: EnvioSolicitud = {
    organismo: 'Secretaría de Estado de Turismo',
    calendario: 'estado-en-madrid',
    enviadaEl: '2026-09-09',
    via: 'correo electrónico',
    respuesta: { fecha: '2026-09-16', sentido: 'no-les-corresponde' as never },
  }

  it('es un sentido propio, no uno forzado', () => {
    expect(SENTIDOS_RESPUESTA).toContain('no-les-corresponde')
  })

  it('dice lo que contestaron, sin conceder ni denegar', () => {
    const f = fraseDeEnvio(ministerio, '2026-09-17')
    expect(f).toMatch(/no les corresponde/i)
    expect(f).not.toMatch(/conced|deneg/i)
  })

  it('no dice «remitieron», que en esta ley significa otra cosa', () => {
    expect(fraseDeEnvio(ministerio, '2026-09-17')).not.toMatch(/\bremit/i)
  })

  it('la fecha va delante: «no les corresponde el 16» se leería como otra cosa', () => {
    expect(fraseDeEnvio(ministerio, '2026-09-17')).toContain(
      'El 16 de septiembre de 2026 contestaron que no les corresponde.',
    )
  })

  // vitest despoja los tipos: que `QUE_HICIERON` sea un Record completo lo
  // comprueba tsc, pero en ejecución una clave olvidada imprime «undefined» en
  // una página pública. Se recorre el enum EXPORTADO, así que un sentido nuevo
  // entra aquí solo.
  it.each([...SENTIDOS_RESPUESTA])('el sentido «%s» compone una frase entera', (sentido) => {
    const f = fraseDeEnvio(
      { ...ministerio, respuesta: { fecha: '2026-10-02', sentido: sentido as never } },
      '2026-10-20',
    )
    expect(f).not.toMatch(/undefined/)
    expect(f).toMatch(/El 2 de octubre de 2026 [a-záéíóú]/)
  })
})

/**
 * Lo que está PUBLICADO tiene que usar sentidos que existen.
 *
 * El bloque `solicitudes` del reportaje no pasa por ningún validador: es JSON
 * escrito a mano. Un sentido mal tecleado no rompería nada en el build y sí
 * imprimiría «undefined» delante de los lectores. Se lee la instantánea real, no
 * un fixture que la copie.
 */
/**
 * Con asiento de registro, el plazo deja de ser «contado desde el envío».
 *
 * De un correo consta el ENVÍO y no la recepción por el órgano competente, y por
 * eso la frase de siempre dice de dónde cuenta. Un asiento de registro sí prueba
 * la entrada: el 21-09-2026 el escrito a Turisme CV se presentó por la sede de la
 * Generalitat con el número GVRTE/2026/4309357. Publicar entonces la misma
 * salvedad sería disculparse por algo que ya consta, y no publicar el número
 * sería quedarse sin la prueba de que consta.
 *
 * Ese mismo escrito se REMITIÓ después a otro órgano, y el asiento dejó de
 * acreditar su vencimiento: el bloque siguiente. Esta regla sigue siendo la de
 * una solicitud que resuelve quien la recibe.
 */
describe('una solicitud con registro dice su número y vence de verdad', () => {
  const conRegistro: EnvioSolicitud = {
    organismo: 'Turisme Comunitat Valenciana',
    calendario: 'generalitat-en-valencia',
    enviadaEl: '2026-09-21',
    via: 'el registro electrónico de la Generalitat',
    registro: 'GVRTE/2026/4309357',
    respuesta: null,
  }

  it('la frase trae el número de registro', () => {
    expect(fraseDeEnvio(conRegistro, '2026-09-30')).toContain('GVRTE/2026/4309357')
  })

  it('y el vencimiento se afirma, sin «contado desde el envío»', () => {
    const f = fraseDeEnvio(conRegistro, '2026-09-30')
    expect(f).toContain('21 de octubre de 2026')
    expect(f).not.toMatch(/contado desde el envío/)
  })

  it('sin registro, la salvedad sigue intacta', () => {
    // El control: si la frase perdiera la cautela para TODAS, esta prueba lo
    // dice. Las tres del coste efectivo y dos del conteo salieron por correo.
    const porCorreo: EnvioSolicitud = { ...conRegistro, registro: undefined }
    expect(fraseDeEnvio(porCorreo, '2026-09-30')).toMatch(/contado desde el envío/)
  })
})

/**
 * Un asiento acredita la entrada donde se presentó. Si quien la recibe la REMITE
 * a otro por considerarlo competente, el mes ya no se deduce de él.
 *
 * Le pasó al escrito del bloque anterior. Presentado el 21-09-2026 con el número
 * GVRTE/2026/4309357, su fila afirmaba «vence el 21 de octubre». El 23-09 la
 * Generalitat comunicó que la información no obraba en poder de la Conselleria
 * de Industria, Turismo, Innovación y Comercio y que había remitido la solicitud
 * a Turisme Comunitat Valenciana (expediente GVAGIP/2026/774). El art. 20.1
 * cuenta el mes «desde la recepción de la solicitud por el órgano competente
 * para resolver», y de esa recepción no consta la fecha: el número seguía siendo
 * cierto y el vencimiento que se sacaba de él había dejado de estar acreditado.
 *
 * Hasta que conste, se cuenta desde la comunicación de la remisión —la primera
 * fecha en que consta que se le había remitido— y se dice así, igual que un
 * correo se cuenta «desde el envío». Qué fecha manda después de una remisión no
 * lo zanja ningún texto (el art. 34.1 de la Ley 1/2022 cuenta desde la entrada
 * en el registro del organismo competente), así que la frase no toma partido:
 * no afirma nada hasta que el órgano diga cuándo la recibió.
 */
describe('una solicitud remitida a otro órgano no vence desde su asiento', () => {
  const remitida: EnvioSolicitud = {
    organismo: 'Turisme Comunitat Valenciana',
    calendario: 'generalitat-en-valencia',
    enviadaEl: '2026-09-21',
    via: 'el registro electrónico de la Generalitat',
    registro: 'GVRTE/2026/4309357',
    respuesta: null,
    remitida: { fecha: '2026-09-23', a: 'Turisme Comunitat Valenciana' },
  }
  const recibida: EnvioSolicitud = {
    ...remitida,
    remitida: { fecha: '2026-09-23', a: 'Turisme Comunitat Valenciana', recibidaEl: '2026-09-24' },
  }

  it('conserva el número de registro, que sigue siendo cierto', () => {
    expect(fraseDeEnvio(remitida, '2026-09-30')).toContain('GVRTE/2026/4309357')
  })

  it('no afirma el vencimiento que se deducía del asiento', () => {
    const f = fraseDeEnvio(remitida, '2026-09-30')
    expect(f).not.toContain('21 de octubre de 2026')
    expect(f).not.toMatch(/vence el/)
  })

  it('dice a quién se remitió, cuándo se comunicó y desde dónde se cuenta', () => {
    const f = fraseDeEnvio(remitida, '2026-09-30')
    expect(f).toContain(
      'El 23 de septiembre de 2026 se comunicó que se había remitido a Turisme Comunitat Valenciana',
    )
    expect(f).toMatch(/no consta todavía cuándo la recibió/)
    expect(f).toMatch(/órgano competente para resolver/)
    expect(f).toContain('contado desde esa comunicación, el 23 de octubre de 2026')
  })

  it('el estado se cuenta desde la comunicación, no desde el asiento', () => {
    expect(estadoDeEnvio(remitida, '2026-10-22')).toBe('en-plazo')
    expect(estadoDeEnvio(remitida, '2026-10-23')).toBe('en-plazo')
    expect(estadoDeEnvio(remitida, '2026-10-24')).toBe('vencida-sin-respuesta')
  })

  it('vencida, sigue diciendo desde dónde se contó', () => {
    expect(fraseDeEnvio(remitida, '2026-10-24')).toContain(
      'Contado desde esa comunicación, el mes del artículo 20 terminó el 23 de octubre de 2026 y no han contestado.',
    )
  })

  // Recibida el 24-09, el mes acaba el sábado 24-10 y pasa al lunes 26
  // (art. 30.5 LPACAP).
  it('cuando consta que la recibió, el vencimiento se afirma desde ahí', () => {
    const f = fraseDeEnvio(recibida, '2026-09-30')
    expect(f).toContain('consta que la recibió el 24 de septiembre de 2026')
    expect(f).toContain('vence el 26 de octubre de 2026 (prorrogado: el 24 de octubre, sábado,')
    expect(f).not.toMatch(/contado desde/i)
    expect(estadoDeEnvio(recibida, '2026-10-26')).toBe('en-plazo')
    expect(estadoDeEnvio(recibida, '2026-10-27')).toBe('vencida-sin-respuesta')
  })

  // La tabla entera, porque la nota del pie se guarda contra esta función: si
  // «acreditado» se equivoca, la nota promete o calla un vencimiento en falso.
  it('arranqueDelPlazo: acredita el asiento propio o la recepción del remitido, nada más', () => {
    const porCorreo: EnvioSolicitud = { ...remitida, registro: undefined, remitida: undefined }
    expect(arranqueDelPlazo(porCorreo)).toEqual({ desde: '2026-09-21', acreditado: false })
    expect(arranqueDelPlazo({ ...remitida, remitida: undefined })).toEqual({
      desde: '2026-09-21',
      acreditado: true,
    })
    expect(arranqueDelPlazo(remitida)).toEqual({ desde: '2026-09-23', acreditado: false })
    expect(arranqueDelPlazo(recibida)).toEqual({ desde: '2026-09-24', acreditado: true })
  })

  // Dos remisiones distintas. La Generalitat la mandó a Turisme CV porque juzgó
  // que la competencia era de éste: «por considerarlo el órgano competente» es lo
  // que dijo. El Ayuntamiento, el 8-10-2026, sólo hizo de registro (art. 16.4 de
  // la Ley 39/2015): la solicitud ya iba dirigida a la Secretaría de Estado, y su
  // comunicación dice que «fue tramitada… a través de ORVE», nada de competencias.
  // Atribuirle ese juicio sería poner en su boca algo que no dijo.
  it('la que remite un registro no le atribuye un juicio de competencia', () => {
    const porRegistro: EnvioSolicitud = {
      ...remitida,
      remitida: { fecha: '2026-10-15', a: 'la Secretaría de Estado de Turismo', porRegistro: true },
    }
    const f = fraseDeEnvio(porRegistro, '2026-10-20')
    expect(f).not.toMatch(/por considerarlo/)
    expect(f).toContain(
      'se había remitido a la Secretaría de Estado de Turismo, a la que iba dirigida, desde el registro en que se presentó',
    )
    expect(f).toMatch(/no consta todavía cuándo la recibió/)
    // El reloj no cambia: se cuenta desde la comunicación, como cualquier remitida.
    expect(arranqueDelPlazo(porRegistro)).toEqual({ desde: '2026-10-15', acreditado: false })
  })
})

/**
 * Una contestación que NO resuelve no es una respuesta, y no puede parar el reloj.
 *
 * El 21-09-2026 Turisme Comunitat Valenciana contestó al escrito del 9 de
 * septiembre que por correo no podía atenderlo y que había que presentarlo por su
 * trámite electrónico. Ni concede, ni deniega, ni dice que no le corresponda: no
 * resuelve. Meterlo en `respuesta` con cualquiera de los sentidos del enum
 * publicaría «respondida» sobre una solicitud que sigue sin contestar —y pararía
 * el cómputo del art. 20 por una contestación que no lo agota—, así que va en su
 * propio campo y el estado lo sigue mandando `respuesta` + la fecha.
 */
describe('una contestación que no resuelve deja el reloj corriendo', () => {
  const conIncidencia: EnvioSolicitud = {
    organismo: 'Turisme Comunitat Valenciana',
    calendario: 'generalitat-en-valencia',
    enviadaEl: '2026-09-09',
    via: 'correo electrónico',
    respuesta: null,
    incidencias: [
      {
        fecha: '2026-09-21',
        texto: 'Contestan que por esta vía no pueden atenderla y que hay que usar su trámite.',
      },
    ],
  }

  it('sigue en plazo mientras el mes no vence', () => {
    expect(estadoDeEnvio(conIncidencia, '2026-09-30')).toBe('en-plazo')
  })

  // El 9-10 y el 12-10 son inhábiles también para la Generalitat: el mes del
  // escrito del 9-09 acaba el 13-10.
  it('y vence como cualquier otra, sin convertirse en respondida', () => {
    expect(estadoDeEnvio(conIncidencia, '2026-10-13')).toBe('en-plazo')
    expect(estadoDeEnvio(conIncidencia, '2026-10-14')).toBe('vencida-sin-respuesta')
  })

  // Vencida, la frase NO puede decir «no han contestado»: justo debajo va la
  // incidencia que cuenta que sí contestaron. Lo que no hicieron es resolver, y
  // eso es lo que el art. 20 mide. El 23-09-2026 eran ya tres filas con
  // incidencia —Turisme CV y el Ayuntamiento en las dos piezas— y la primera
  // habría vencido el 9 de octubre diciendo lo contrario de su línea de debajo.
  it('vencida, dice que no la resolvieron — no que no contestaran', () => {
    const f = fraseDeEnvio(conIncidencia, '2026-10-14')
    expect(f).toContain('sin que la hayan resuelto')
    expect(f).not.toMatch(/no han contestado|no hubo respuesta/)
  })

  it('sin incidencia, el silencio sigue siendo silencio', () => {
    // El control: el cambio de arriba no puede alcanzar a una fila de la que no
    // consta contestación alguna.
    const sinNada: EnvioSolicitud = { ...conIncidencia, incidencias: undefined }
    expect(fraseDeEnvio(sinNada, '2026-10-14')).toMatch(/y no han contestado/)
  })

  // La pastilla, igual que la frase. Decía «sin respuesta» encima de la fila de
  // Hacienda en el coste efectivo, cuyo pliegue cuenta lo que comunicaron el 23
  // y el 30 de septiembre: la revisión lectora lo señaló el 20-10-2026.
  it('la pastilla de una vencida con incidencia dice «sin resolver», no «sin respuesta»', () => {
    expect(etiquetaDeEnvio(conIncidencia, '2026-10-14')).toBe('sin resolver')
    const sinNada: EnvioSolicitud = { ...conIncidencia, incidencias: undefined }
    expect(etiquetaDeEnvio(sinNada, '2026-10-14')).toBe('sin respuesta')
    // Los demás estados no cambian de rótulo por tener incidencias.
    expect(etiquetaDeEnvio(conIncidencia, '2026-09-30')).toBe('en plazo')
  })
})

/**
 * Un plazo SUSPENDIDO no tiene último día.
 *
 * El 29-09-2026 la Dirección General de Comercio, Artesanía y Consumo comunicó
 * (GVAGIP/2026/757) que había dado traslado de la solicitud a la Comisión de
 * Precios a «posibles terceros afectados», con quince días hábiles para alegar,
 * y que el plazo para resolver «quedará suspendido hasta que se reciban las
 * alegaciones o transcurra el plazo establecido para presentarlas» (art. 33.6
 * de la Ley 1/2022; art. 19.3 de la Ley 19/2013). La fila afirmaba «vence el 19
 * de octubre» y el 20 habría pasado a «sin respuesta»: las dos cosas, falsas.
 *
 * No se calcula un día nuevo: no consta cuándo se notificó a los terceros
 * (desde donde corre la suspensión) ni cuándo acabará. Lo que sí consta —la
 * entrada del 18— se sigue diciendo.
 */
describe('un plazo suspendido no vence ni se da por vencido', () => {
  const suspendida: EnvioSolicitud = {
    organismo: 'Comisión de Precios de la Generalitat',
    calendario: 'generalitat-en-valencia',
    enviadaEl: '2026-09-18',
    via: 'el registro electrónico de la Generalitat',
    registro: 'GVRTE/2026/4267645',
    respuesta: null,
    suspendida: {
      fecha: '2026-09-29',
      hasta:
        'hasta que se reciban las alegaciones de los terceros a quienes se dio traslado de la ' +
        'solicitud, o pase el plazo que se les dio para presentarlas',
    },
  }

  it('su estado es propio, y no cambia al pasar el día que habría vencido', () => {
    expect(estadoDeEnvio(suspendida, '2026-10-01')).toBe('suspendida')
    expect(estadoDeEnvio(suspendida, '2026-10-20')).toBe('suspendida')
    expect(estadoDeEnvio(suspendida, '2026-12-31')).toBe('suspendida')
  })

  it('con respuesta, respondida — la suspensión no la tapa', () => {
    const r: EnvioSolicitud = {
      ...suspendida,
      respuesta: { fecha: '2026-11-10', sentido: 'concedido' },
    }
    expect(estadoDeEnvio(r, '2026-11-30')).toBe('respondida')
  })

  it('no afirma un último día, ni el viejo ni uno inventado', () => {
    const f = fraseDeEnvio(suspendida, '2026-10-06')
    expect(f).not.toMatch(/1[89] de octubre/)
    expect(f).not.toMatch(/vence el|terminó/)
  })

  it('dice desde cuándo corría, que la suspendieron, hasta qué, y que no consta la reanudación', () => {
    const f = fraseDeEnvio(suspendida, '2026-10-06')
    expect(f).toContain('con registro GVRTE/2026/4267645')
    expect(f).toContain('corría desde su entrada, el 18 de septiembre de 2026')
    expect(f).toContain(
      'El 29 de septiembre de 2026 se comunicó que el plazo para resolver quedaba suspendido hasta que se reciban las alegaciones',
    )
    expect(f).toMatch(/no consta todavía cuándo se reanuda/)
  })

  it('vencimientoAfirmable: el asiento acredita el arranque, pero suspendida no hay final', () => {
    expect(arranqueDelPlazo(suspendida)).toEqual({ desde: '2026-09-18', acreditado: true })
    expect(vencimientoAfirmable(suspendida)).toBe(false)
    expect(vencimientoAfirmable({ ...suspendida, suspendida: undefined })).toBe(true)
    expect(vencimientoAfirmable({ ...base })).toBe(false)
  })

  it('cuenta aparte en el resumen y lleva etiqueta y tono neutros', async () => {
    const { ESTADO_ENVIO_ETIQUETA, ESTADO_ENVIO_TONO } =
      await import('../src/scraper/solicitud-enviada')
    expect(resumirEnvios([suspendida, base], '2026-10-06').porEstado.suspendida).toBe(1)
    expect(ESTADO_ENVIO_ETIQUETA.suspendida).toBe('plazo suspendido')
    expect(ESTADO_ENVIO_TONO.suspendida).toBe('neutral')
  })
})

/**
 * Ampliado otro mes, el último día se mueve un mes.
 *
 * El art. 20.1 de la Ley 19/2013 deja ampliar el mes «por otro mes» cuando el
 * volumen o la complejidad lo hagan necesario, «previa notificación al
 * solicitante» (en la Comunitat, art. 34.2 de la Ley 1/2022). Lo estrenó el
 * Ayuntamiento el 27-10-2026, víspera del último día: tres oficios por la DEHÚ,
 * uno por solicitud. Sin el campo, la fila del 27-09 (registro 2026014913,
 * entrada el 28-09) habría pasado el 29 a «sin respuesta» con un plazo que ya no
 * había vencido. El oficio dice que el nuevo plazo «finalizará el 28 de noviembre
 * de 2026»; ese día es sábado, así que el último es el lunes 30 (art. 30.5 de la
 * Ley 39/2015).
 */
describe('una ampliación del plazo mueve el último día un mes', () => {
  const ampliada: EnvioSolicitud = {
    organismo: 'Ayuntamiento de Riba-roja de Túria',
    calendario: 'ayuntamiento-de-riba-roja',
    enviadaEl: '2026-09-27',
    via: 'la sede electrónica del Ayuntamiento',
    registro: '2026014913',
    entradaEl: '2026-09-28',
    respuesta: null,
    ampliada: { fecha: '2026-10-27' },
  }

  it('sigue en plazo pasado el primer mes, hasta el último día del segundo', () => {
    expect(estadoDeEnvio(ampliada, '2026-10-29')).toBe('en-plazo')
    expect(estadoDeEnvio(ampliada, '2026-11-30')).toBe('en-plazo')
    expect(estadoDeEnvio(ampliada, '2026-12-01')).toBe('vencida-sin-respuesta')
  })

  it('el control: sin ampliación, la misma fila vence al mes', () => {
    expect(estadoDeEnvio({ ...ampliada, ampliada: undefined }, '2026-10-29')).toBe(
      'vencida-sin-respuesta',
    )
  })

  it('dice cuándo se notificó, y el último día con su prórroga del art. 30.5', () => {
    const f = fraseDeEnvio(ampliada, '2026-10-29')
    expect(f).toContain(
      'y el 27 de octubre de 2026 se notificó que ese plazo se ampliaba un mes más',
    )
    expect(f).toContain(
      'vence el 30 de noviembre de 2026 (prorrogado: el 28 de noviembre, sábado, es inhábil',
    )
    expect(f).not.toContain('28 de octubre')
  })

  it('vencida, dice que terminó el plazo ampliado — no «el mes»', () => {
    const f = fraseDeEnvio(ampliada, '2026-12-01')
    expect(f).toContain(
      'El plazo del artículo 20, ampliado un mes más el 27 de octubre de 2026, terminó el 30 de noviembre de 2026',
    )
    expect(f).not.toMatch(/el mes del artículo 20/i)
  })

  it('por correo, la ampliación no quita la salvedad del envío', () => {
    // Enviada el 9-09: el segundo mes acaba el lunes 9 de noviembre.
    const correo: EnvioSolicitud = { ...base, ampliada: { fecha: '2026-10-08' } }
    expect(estadoDeEnvio(correo, '2026-10-20')).toBe('en-plazo')
    const f = fraseDeEnvio(correo, '2026-10-20')
    expect(f).toContain('se notificó que ese plazo se ampliaba un mes más')
    expect(f).toContain('contado desde el envío, el 9 de noviembre de 2026')
    expect(fraseDeEnvio(correo, '2026-11-10')).toContain(
      'Contado desde el envío, el plazo del artículo 20, ampliado un mes más el 8 de octubre de 2026, terminó',
    )
  })

  it('remitida, la ampliación entra en la frase de la remisión', () => {
    const remitida: EnvioSolicitud = {
      ...ampliada,
      remitida: { fecha: '2026-10-15', a: 'Turisme Comunitat Valenciana' },
      ampliada: { fecha: '2026-11-10' },
    }
    const f = fraseDeEnvio(remitida, '2026-11-20')
    expect(f).toContain('se notificó que ese plazo se ampliaba un mes más')
    expect(f).toContain('contado desde esa comunicación, el 15 de diciembre de 2026')
    expect(fraseDeEnvio(remitida, '2026-12-16')).toContain(
      'Contado desde esa comunicación, el plazo del artículo 20, ampliado un mes más el 10 de noviembre de 2026, terminó',
    )
  })

  it('no toca el arranque: amplía el final, no acredita nada', () => {
    expect(arranqueDelPlazo(ampliada)).toEqual({ desde: '2026-09-28', acreditado: true })
    expect(vencimientoAfirmable(ampliada)).toBe(true)
    expect(vencimientoAfirmable({ ...base, ampliada: { fecha: '2026-10-08' } })).toBe(false)
  })
})

/**
 * Concedido no es entregado.
 *
 * El 19-10-2026 la Dirección General de Comercio, Artesanía y Consumo estimó la
 * solicitud a la Comisión de Precios (GVAGIP/2026/757), pero Hidraqua se había
 * opuesto como tercera afectada, y entonces el art. 22.2 de la Ley 19/2013 sólo
 * deja acceder cuando la concesión sea firme. Con `concedido`, la frase diría
 * «lo concedieron» y el lector entendería que los documentos están en nuestras
 * manos — es el `parcial` forzado de la Secretaría de Estado otra vez. El
 * sentido propio lo dice; cuando lleguen, la fila pasa a `concedido`.
 */
describe('concedido con la entrega aplazada', () => {
  const diferida: EnvioSolicitud = {
    organismo: 'Comisión de Precios de la Generalitat',
    calendario: 'generalitat-en-valencia',
    enviadaEl: '2026-09-18',
    via: 'el registro electrónico de la Generalitat',
    registro: 'GVRTE/2026/4267645',
    respuesta: { fecha: '2026-10-19', sentido: 'concedido-diferido' },
  }

  it('es un sentido del enum', () => {
    expect(SENTIDOS_RESPUESTA).toContain('concedido-diferido')
  })

  it('respondida, y la frase dice que la entrega espera a la firmeza', () => {
    expect(estadoDeEnvio(diferida, '2026-10-20')).toBe('respondida')
    const f = fraseDeEnvio(diferida, '2026-10-20')
    expect(f).toContain('El 19 de octubre de 2026 lo concedieron')
    expect(f).toMatch(/entrega.*aplazada.*firme/)
    expect(f).not.toMatch(/vence el|terminó/)
  })

  it('«lo concedieron» a secas queda para cuando se entrega', () => {
    const entregada: EnvioSolicitud = {
      ...diferida,
      respuesta: { fecha: '2026-10-19', sentido: 'concedido' },
    }
    expect(fraseDeEnvio(entregada, '2026-10-20')).not.toMatch(/aplazada/)
  })
})

/**
 * Estimar no es entregar.
 *
 * Las dos resoluciones de Turisme Comunitat Valenciana (25-11 y 21-12-2026)
 * acuerdan «Estimar la solicitud» y no acompañan ningún documento. Con
 * `concedido` la página decía «lo concedieron», que se lee como que dieron lo
 * pedido. El sentido propio dice lo que la resolución acuerda.
 */
describe('estimada sin acompañar documentos', () => {
  const estimada: EnvioSolicitud = {
    organismo: 'Turisme Comunitat Valenciana',
    calendario: 'generalitat-en-valencia',
    enviadaEl: '2026-10-12',
    via: 'el registro electrónico de la Generalitat',
    registro: 'GVRTE/2026/4658748',
    respuesta: { fecha: '2026-12-21', sentido: 'estimado' },
  }

  it('respondida, y dice que la estimaron, no que lo concedieron', () => {
    expect(estadoDeEnvio(estimada, '2026-12-22')).toBe('respondida')
    const f = fraseDeEnvio(estimada, '2026-12-22')
    expect(f).toContain('El 21 de diciembre de 2026 estimaron la solicitud.')
    expect(f).not.toMatch(/conced/)
  })
})

// Desde el 18-09-2026 son DOS las piezas que publican solicitudes con reloj
// (el conteo y el coste efectivo), y las dos usan este módulo. La prueba recorre
// las instantáneas en vez de fijar una: la siguiente pieza que publique un
// escrito entra sola, y no hereda un candado escrito sólo para la primera.
//
// «Entra sola» no era verdad mientras la lista se escribía a mano: la tercera
// pieza, matrículas y móviles (14-10-2026), publicó tres filas con reloj y
// ninguna de estas comprobaciones las miró. Ahora sale del directorio: toda
// instantánea con un bloque `solicitudes` es una pieza que lo publica.
const DIR_REPORTAJES = 'public/data/reportajes'

/**
 * El resumen de una fila que dice que la resolución estima («desestima», no). La
 * fila del correo del 9-9 a Turisme no lo dice —remite a la otra—, y a ésa esta
 * guarda no la alcanza.
 */
const DICE_QUE_ESTIMA =
  /(?<!\p{L})(estim(a|ó|an|aron|ar) la solicitud|(resolución|es) estimatoria)(?!\p{L})/iu
const PIEZAS = readdirSync(DIR_REPORTAJES)
  .filter((f) => f.endsWith('.json'))
  .filter((f) => {
    const d = JSON.parse(readFileSync(`${DIR_REPORTAJES}/${f}`, 'utf8'))
    return Array.isArray(d?.solicitudes?.items)
  })
  .map((f) => f.replace(/\.json$/, ''))

it('mide algo: la lista de piezas sale del directorio y no está vacía', () => {
  // Las tres que lo publicaban el 18-10-2026; si una deja de hacerlo, que se vea.
  expect(PIEZAS).toEqual(
    expect.arrayContaining(['conteo-visitantes', 'coste-efectivo', 'matriculas-y-moviles']),
  )
})

describe.each(PIEZAS)('instantánea publicada · %s', (slug) => {
  const d = JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8')) as {
    solicitudes: { nota: string; items: EnvioSolicitud[] }
  }

  it('trae solicitudes que mirar (si no, esta prueba aprobaría por no ver nada)', () => {
    expect(d.solicitudes.items.length).toBeGreaterThan(0)
  })

  // `via` es lo que hace legible el plazo: de un correo consta el envío y no la
  // recepción (art. 20.1), y de un registro sí. Sin ella la frase publicada
  // diría «enviada el … por undefined».
  it('cada envío dice por dónde salió y cuándo', () => {
    for (const e of d.solicitudes.items) {
      expect(e.via, `${e.organismo}: falta la vía`).toBeTruthy()
      expect(e.enviadaEl).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  // Sin calendario, la fila falla cerrado y nunca vence: la página no mentiría,
  // pero se quedaría sin plazo. Un calendario mal escrito, igual.
  it('cada envío dice con qué calendario se cuenta su último día', () => {
    for (const e of d.solicitudes.items) {
      expect(
        CALENDARIOS as readonly string[],
        `${e.organismo} · ${e.enviadaEl}: calendario «${e.calendario}»`,
      ).toContain(e.calendario)
    }
  })

  // Qué administración resuelve y dónde tiene su sede se decidió leyendo sus
  // disposiciones (arts. 30.7 y 31.3 LPACAP; BOE-A-2025-23702 para la AGE), no
  // se deduce del nombre. Un organismo nuevo tiene que entrar aquí a propósito:
  // copiar una fila y olvidar cambiarle el calendario le daría los festivos de
  // otro.
  it('cada organismo publicado tiene el calendario que le corresponde', () => {
    const CALENDARIO_DE: Record<string, string> = {
      'Ayuntamiento de Riba-roja de Túria': 'ayuntamiento-de-riba-roja',
      'Turisme Comunitat Valenciana': 'generalitat-en-valencia',
      'Comisión de Precios de la Generalitat': 'generalitat-en-valencia',
      'Secretaría de Estado de Turismo': 'estado-en-madrid',
      'Ministerio de Hacienda · Subdirección General de Estudios Financieros de Entidades Locales':
        'estado-en-madrid',
    }
    for (const e of d.solicitudes.items) {
      expect(
        CALENDARIO_DE[e.organismo],
        `${e.organismo}: organismo sin calendario decidido`,
      ).toBeTruthy()
      expect(e.calendario, `${e.organismo} · ${e.enviadaEl}`).toBe(CALENDARIO_DE[e.organismo])
    }
  })

  // El 17-09-2026 un mismo organismo pasó a tener DOS filas (la solicitud y su
  // seguimiento). El componente usa `organismo + enviadaEl` como clave de React,
  // y dos filas con la misma clave no dan error visible: React reutiliza una y la
  // otra desaparece de la página, que es la forma más silenciosa de perder un
  // reloj legal.
  it('no hay dos solicitudes al mismo organismo el mismo día (la clave de la fila)', () => {
    const claves = d.solicitudes.items.map((e) => `${e.organismo}-${e.enviadaEl}`)
    const repetidas = claves.filter((k, i) => claves.indexOf(k) !== i)
    expect(repetidas).toEqual([])
  })

  // UNA FILA PRESENTADA POR REGISTRO PERO SIN ASIENTO APUNTADO es el caso que
  // hace mentir a la nota del pie. El canal promete un vencimiento acreditado
  // —por eso se presentó por ahí— y la fila, sin número, lo sigue contando desde
  // el envío. El 18-09-2026 la solicitud a la Comisión de Precios quedó así y la
  // nota del coste efectivo decía «se presentó en el registro electrónico de la
  // Generalitat, que sí deja asiento» y ahí se paraba: el lector salía creyendo
  // acreditado un plazo que no lo está.
  //
  // Lo comprobable no es la implicatura —para eso está `review:surfaces`, que lee
  // la página como un visitante— sino que la salvedad esté ESCRITA. Y se guarda
  // la dirección peligrosa: quitarla deja otra vez la página afirmando de más.
  //
  // Se guarda en LAS DOS direcciones, y la segunda no es teórica: el 22-09-2026
  // llegó el asiento de la Comisión de Precios y la salvedad pasó a ser falsa el
  // mismo día. Una cautela que sobrevive a su motivo dice que no sabemos algo que
  // sí sabemos, y en una página cuyo trato con el lector es una cita por
  // afirmación eso cuesta tanto como la afirmación de más.
  //
  // De ahí el «si y sólo si»: la nota lleva la salvedad exactamente cuando hay
  // una fila que la necesita. Así la prueba tampoco puede aprobar por no ver nada.
  it('la nota advierte de un asiento que falta si y sólo si falta alguno', () => {
    const sinAsiento = d.solicitudes.items.filter(
      (e) => /registro|sede/i.test(e.via) && !e.registro,
    )
    const loDice = /no consta/.test(d.solicitudes.nota)
    expect(
      loDice,
      sinAsiento.length > 0
        ? `${sinAsiento.map((e) => e.organismo).join(', ')}: presentada por registro sin asiento ` +
            'apuntado, y la nota no advierte de que ese número no consta'
        : 'ninguna fila espera asiento y la nota sigue diciendo que uno «no consta»',
    ).toBe(sinAsiento.length > 0)
  })

  // LA OTRA MITAD DE LA NOTA: «se puede afirmar». Es una promesa sobre las filas
  // —que alguna tiene el vencimiento acreditado— y el 23-09-2026 se quedó sin
  // objeto en el conteo: la única fila con asiento se remitió a otro órgano, su
  // frase dejó de afirmar y la nota lo seguía prometiendo. Mismo «si y sólo si»
  // que la salvedad de arriba, y contra la función que decide, no contra una
  // copia de su regla. Desde el 06-10-2026 esa función es `vencimientoAfirmable`
  // y no el arranque: una fila suspendida tiene el arranque acreditado y ningún
  // vencimiento que afirmar.
  it('la nota dice que un plazo «se puede afirmar» si y sólo si alguna fila lo tiene acreditado', () => {
    const acreditadas = d.solicitudes.items.filter((e) => vencimientoAfirmable(e))
    const loDice = /se puede afirmar/.test(d.solicitudes.nota)
    expect(
      loDice,
      acreditadas.length > 0
        ? `${acreditadas.map((e) => e.organismo).join(', ')}: vencimiento acreditado y la nota no lo dice`
        : 'ninguna fila tiene el vencimiento acreditado y la nota dice que uno «se puede afirmar»',
    ).toBe(acreditadas.length > 0)
  })

  // Una remisión mueve el reloj, así que tiene que poder leerse: a quién, cuándo,
  // y lo que dijeron al comunicarla, que va en una incidencia con su misma fecha.
  // Sin la incidencia la frase diría «se remitió» sin que la página contara quién
  // lo dijo ni por qué.
  it('cada remisión nombra a quién, va después del envío y consta dicha', () => {
    for (const e of d.solicitudes.items.filter((x) => x.remitida)) {
      const r = e.remitida!
      expect(r.a.trim(), `${e.organismo}: remitida sin decir a quién`).not.toBe('')
      expect(r.fecha >= e.enviadaEl, `${e.organismo}: remitida antes de enviarse`).toBe(true)
      if (r.recibidaEl) expect(r.recibidaEl >= e.enviadaEl).toBe(true)
      expect(
        (e.incidencias ?? []).some((i) => i.fecha === r.fecha),
        `${e.organismo}: la remisión del ${r.fecha} no consta en ninguna incidencia`,
      ).toBe(true)
    }
  })

  // Una suspensión, igual que una remisión, mueve el reloj: tiene que decir
  // hasta qué, ir después del envío y constar dicha —quién la comunicó y con qué
  // palabras— en una incidencia de su misma fecha.
  // Una reclamación por silencio presentada antes de que venza el plazo sería
  // prematura: o la fila calcula mal su reloj, o la fecha está mal copiada. Y sin
  // asiento no consta que se presentara.
  it('cada reclamación lleva asiento, órgano del enum y llega con el plazo vencido o resuelto', () => {
    for (const e of d.solicitudes.items.filter((x) => x.reclamada)) {
      const r = e.reclamada!
      expect(r.registro.trim(), `${e.organismo}: reclamada sin asiento`).not.toBe('')
      expect(ORGANOS_RECLAMACION as readonly string[]).toContain(r.ante)
      expect(r.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      // Como estaba la fila ese día: una respuesta posterior no la da por resuelta
      // entonces, o la prueba dejaría de mirar el plazo de las que contestan tarde.
      const aquelDia: EnvioSolicitud =
        e.respuesta && e.respuesta.fecha > r.fecha ? { ...e, respuesta: null } : e
      expect(
        estadoDeEnvio(aquelDia, r.fecha),
        `${e.organismo} · ${e.enviadaEl}: reclamada el ${r.fecha} con el plazo aún corriendo`,
      ).not.toBe('en-plazo')
    }
  })

  // Una admisión sin expediente no se puede comprobar, y una anterior a la
  // reclamación es una fecha mal copiada.
  it('cada admisión lleva expediente y va después de la reclamación', () => {
    const admitidas = d.solicitudes.items.filter((x) => x.reclamada?.admitida)
    for (const e of admitidas) {
      const r = e.reclamada!
      const a = r.admitida!
      expect(a.expediente.trim(), `${e.organismo}: admitida sin expediente`).not.toBe('')
      expect(a.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(
        new Date(`${a.fecha}T00:00:00Z`).toISOString().slice(0, 10),
        `${e.organismo}: fecha de admisión imposible`,
      ).toBe(a.fecha)
      expect(a.fecha >= r.fecha, `${e.organismo}: admitida antes de reclamarse`).toBe(true)
    }
  })

  it('una resolución que estima sin acompañar documentos no se publica como «lo concedieron»', () => {
    for (const e of d.solicitudes.items.filter((x) => x.respuesta?.sentido === 'concedido')) {
      expect(
        e.respuesta!.resumen ?? '',
        `${e.organismo} (${e.registro ?? e.enviadaEl}): su resumen dice que estima la solicitud`,
      ).not.toMatch(DICE_QUE_ESTIMA)
    }
  })

  it('cada ampliación de una reclamación lleva asiento y va después de reclamar y de la respuesta', () => {
    for (const e of d.solicitudes.items.filter((x) => x.reclamada?.ampliacion)) {
      const r = e.reclamada!
      const a = r.ampliacion!
      expect(a.registro.trim(), `${e.organismo}: ampliada sin asiento`).not.toBe('')
      expect(a.registro, `${e.organismo}: el asiento es el de la reclamación`).not.toBe(r.registro)
      expect(a.alcance.trim(), `${e.organismo}: ampliada sin decir por qué`).not.toBe('')
      expect(a.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(a.fecha >= r.fecha, `${e.organismo}: ampliada antes de reclamar`).toBe(true)
      // El guion pone el punto final y sigue la frase: ni punto ni mayúscula.
      expect(a.alcance, `${e.organismo}: el motivo no continúa la frase`).toMatch(
        /^\p{Ll}.*[^.\s]$/u,
      )
      expect(e.respuesta, `${e.organismo}: ampliada a una respuesta que no consta`).toBeTruthy()
      expect(r.fecha < e.respuesta!.fecha, `${e.organismo}: ya se reclamó contra ella`).toBe(true)
      expect(a.fecha >= e.respuesta!.fecha, `${e.organismo}: ampliada antes de la respuesta`).toBe(
        true,
      )
    }
  })

  it('cada suspensión dice hasta qué, va después del envío y consta dicha', () => {
    for (const e of d.solicitudes.items.filter((x) => x.suspendida)) {
      const s = e.suspendida!
      expect(s.hasta.trim(), `${e.organismo}: suspendida sin decir hasta qué`).not.toBe('')
      expect(s.fecha >= e.enviadaEl, `${e.organismo}: suspendida antes de enviarse`).toBe(true)
      expect(
        (e.incidencias ?? []).some((i) => i.fecha === s.fecha),
        `${e.organismo}: la suspensión del ${s.fecha} no consta en ninguna incidencia`,
      ).toBe(true)
    }
  })

  // Una ampliación mueve el último día un mes, y sólo si se notificó a tiempo:
  // notificada pasado el primer mes, el plazo ya había vencido y la página no
  // puede alargarlo. Se mide con la misma fila sin ampliar, que tiene que seguir
  // en plazo el día de la notificación. Y el oficio que la notificó consta en una
  // incidencia de su misma fecha, con lo que dijo.
  it('cada ampliación se notificó dentro del primer mes y consta dicha', () => {
    for (const e of d.solicitudes.items.filter((x) => x.ampliada)) {
      const a = e.ampliada!
      expect(a.fecha >= e.enviadaEl, `${e.organismo}: ampliada antes de enviarse`).toBe(true)
      // Sin la respuesta, que llegó después: la de Hacienda (2026015108) se amplió
      // el 13-11 y se resolvió el 10-12, y aquí se mira el reloj del día que amplió.
      expect(
        estadoDeEnvio({ ...e, ampliada: undefined, respuesta: null }, a.fecha),
        `${e.organismo}: la ampliación del ${a.fecha} llegó con el primer mes vencido`,
      ).toBe('en-plazo')
      expect(
        (e.incidencias ?? []).some((i) => i.fecha === a.fecha),
        `${e.organismo}: la ampliación del ${a.fecha} no consta en ninguna incidencia`,
      ).toBe(true)
    }
  })

  // Una entrega aplazada tiene que decir por qué y hasta cuándo, con lo que
  // resolvieron: la frase del sentido sólo dice que espera a la firmeza.
  it('cada concesión con entrega aplazada lleva el resumen de lo resuelto', () => {
    for (const e of d.solicitudes.items.filter(
      (x) => x.respuesta?.sentido === 'concedido-diferido',
    )) {
      expect(e.respuesta!.resumen ?? '', `${e.organismo}: aplazada sin resumen`).toMatch(
        /22\.2 de la Ley 19\/2013/,
      )
    }
  })

  // La página enlaza `respuesta.url` como la respuesta íntegra, y dice que es un
  // PDF nuestro con datos tapados: tiene que ser un fichero servido y serlo.
  it('cada respuesta íntegra enlazada es un PDF que se sirve', () => {
    for (const e of d.solicitudes.items.filter((x) => x.respuesta?.url)) {
      const url = e.respuesta!.url!
      expect(url, `${e.organismo}: no es un PDF de esta web`).toMatch(/^\/reportajes\/.+\.pdf$/)
      const cabecera = readFileSync(`public${url}`).subarray(0, 5).toString('latin1')
      expect(cabecera, `${url} no es un PDF`).toBe('%PDF-')
    }
  })

  it('toda respuesta publicada usa un sentido del enum', () => {
    const malos = d.solicitudes.items
      .filter((e) => e.respuesta)
      .map((e) => e.respuesta!.sentido)
      .filter((s) => !(SENTIDOS_RESPUESTA as readonly string[]).includes(s))
    expect(malos).toEqual([])
  })
})

// Las comprobaciones de remisión de arriba recorren sólo las filas que la tienen,
// y sobre ninguna aprobarían sin mirar nada. Ésta dice que miraron algo.
it('mide algo: alguna instantánea publica una remisión', () => {
  const conRemision = PIEZAS.flatMap(
    (slug) =>
      (
        JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8')) as {
          solicitudes: { items: EnvioSolicitud[] }
        }
      ).solicitudes.items,
  ).filter((e) => e.remitida)
  expect(conRemision.length).toBeGreaterThan(0)
})

// Igual con la admisión: sin una fila que la tenga, su comprobación no mira nada.
it('mide algo: alguna instantánea publica una admisión a trámite', () => {
  const conAdmision = PIEZAS.flatMap(
    (slug) =>
      (
        JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8')) as {
          solicitudes: { items: EnvioSolicitud[] }
        }
      ).solicitudes.items,
  ).filter((e) => e.reclamada?.admitida)
  expect(conAdmision.length).toBeGreaterThan(0)
})

it('mide algo: alguna instantánea publica una solicitud estimada, y su resumen lo dice', () => {
  const estimadas = PIEZAS.flatMap(
    (slug) =>
      (
        JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8')) as {
          solicitudes: { items: EnvioSolicitud[] }
        }
      ).solicitudes.items,
  ).filter((e) => e.respuesta?.sentido === 'estimado')
  expect(estimadas.some((e) => DICE_QUE_ESTIMA.test(e.respuesta!.resumen ?? ''))).toBe(true)
})

it('mide algo: alguna instantánea publica una reclamación ampliada', () => {
  const ampliadas = PIEZAS.flatMap(
    (slug) =>
      (
        JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8')) as {
          solicitudes: { items: EnvioSolicitud[] }
        }
      ).solicitudes.items,
  ).filter((e) => e.reclamada?.ampliacion)
  expect(ampliadas.length).toBeGreaterThan(0)
})

it('mide algo: alguna instantánea publica una suspensión', () => {
  const conSuspension = PIEZAS.flatMap(
    (slug) =>
      (
        JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8')) as {
          solicitudes: { items: EnvioSolicitud[] }
        }
      ).solicitudes.items,
  ).filter((e) => e.suspendida)
  expect(conSuspension.length).toBeGreaterThan(0)
})

/**
 * Presentada un día inhábil, el registro da otra fecha de entrada.
 *
 * Las dos solicitudes al Ayuntamiento por su Registro de Entrada se presentaron
 * el domingo 27-09-2026 y los recibos dicen «Fecha de Registro 28/09/2026». El
 * mes corre desde la ENTRADA: contarlo desde el envío afirmaría un vencimiento
 * un día antes del real, que es la dirección que acusa de más.
 */
describe('con fecha de entrada distinta de la de presentación, el plazo sale de la entrada', () => {
  const domingo: EnvioSolicitud = {
    organismo: 'Ayuntamiento de Riba-roja de Túria',
    calendario: 'ayuntamiento-de-riba-roja',
    enviadaEl: '2026-09-27',
    via: 'la sede electrónica del Ayuntamiento',
    registro: '2026014913',
    entradaEl: '2026-09-28',
    respuesta: null,
  }

  it('afirma el vencimiento contado desde la entrada, y dice cuál es', () => {
    const f = fraseDeEnvio(domingo, '2026-10-01')
    expect(f).toContain('enviada el 27 de septiembre de 2026')
    expect(f).toContain('que da como fecha de registro el 28 de septiembre de 2026')
    expect(f).toContain('vence el 28 de octubre de 2026')
    expect(f).not.toContain('27 de octubre')
  })

  it('arranqueDelPlazo y el estado usan la entrada', () => {
    expect(arranqueDelPlazo(domingo)).toEqual({ desde: '2026-09-28', acreditado: true })
    expect(estadoDeEnvio(domingo, '2026-10-28')).toBe('en-plazo')
    expect(estadoDeEnvio(domingo, '2026-10-29')).toBe('vencida-sin-respuesta')
  })
})

describe.each(PIEZAS)('fechas de entrada publicadas · %s', (slug) => {
  const d = JSON.parse(readFileSync(`public/data/reportajes/${slug}.json`, 'utf8')) as {
    solicitudes: { items: EnvioSolicitud[] }
  }
  // Una fecha de entrada sin asiento no la prueba nada, y una anterior al envío
  // es imposible: las dos serían un reloj inventado.
  it('sólo con asiento, y nunca antes del envío', () => {
    for (const e of d.solicitudes.items.filter((x) => x.entradaEl)) {
      expect(e.registro, `${e.organismo}: fecha de entrada sin asiento`).toBeTruthy()
      expect(e.entradaEl! >= e.enviadaEl, `${e.organismo}: entrada antes del envío`).toBe(true)
    }
  })
})

/**
 * Una incidencia cuenta lo que pasó un día; dónde está el reloj HOY lo dice
 * sólo `fraseDeEnvio`.
 *
 * La incidencia de Turisme Comunitat Valenciana del 21-09-2026 terminaba «así
 * que el mes del artículo 20 sigue corriendo». Era cierto ese día. El 14-10 el
 * mes terminó y la fila decía a la vez, una línea encima, que «terminó el 13 de
 * octubre … sin que la hayan resuelto», y debajo, que seguía corriendo. Lo
 * levantó `review:surfaces` en el pre-push del 18-10-2026; ninguna prueba podía,
 * porque el dato estaba bien y la frase mal. Se corrigió con su nota en
 * `meta.correcciones`.
 *
 * Lo que una incidencia sí puede decir del reloj es lo que no caduca: que esa
 * contestación no lo detiene, o que no dice desde cuándo corre.
 */
const ESTADO_DEL_RELOJ =
  /sigue corriendo|sigue en plazo|est[aá] en plazo|(?:a[uú]n|todav[ií]a) no (?:ha )?vencid|ya ha vencido|ha vencido/i

describe('una incidencia no dice en qué punto está el plazo', () => {
  const incidencias = PIEZAS.flatMap((slug) =>
    (
      JSON.parse(readFileSync(`${DIR_REPORTAJES}/${slug}.json`, 'utf8')) as {
        solicitudes: { items: EnvioSolicitud[] }
      }
    ).solicitudes.items.flatMap((e) =>
      (e.incidencias ?? []).map((i) => ({ slug, organismo: e.organismo, ...i })),
    ),
  )

  it('mide algo: hay incidencias publicadas que leer', () => {
    expect(incidencias.length).toBeGreaterThan(0)
  })

  it('el patrón caza la frase que lo estrenó', () => {
    expect(
      'ni dicen que no les corresponda, así que el mes del artículo 20 sigue corriendo.',
    ).toMatch(ESTADO_DEL_RELOJ)
  })

  it('ninguna publicada lo hace', () => {
    const malas = incidencias
      .filter((i) => ESTADO_DEL_RELOJ.test(i.texto))
      .map(
        (i) => `${i.slug} · ${i.organismo} · ${i.fecha}: «${i.texto.match(ESTADO_DEL_RELOJ)![0]}»`,
      )
    expect(malas).toEqual([])
  })
})

/**
 * Una pieza cuyas cifras están «congeladas» a su fecha y cuyo apartado de
 * solicitudes cuenta algo POSTERIOR tiene que decir que ese apartado se mueve.
 *
 * Matrículas y móviles se publicó el 14-10-2026 con «cifras congeladas a 14 de
 * octubre», y el 15 su fila de la Generalitat contó una remisión de ese día:
 * `review:surfaces` lo leyó como una pieza que contradice su propia fecha
 * (pre-push del 18-10-2026). No la contradice —el reloj se calcula con el «hoy»
 * de quien lee y la pieza ya lo dice—, pero la nota no avisaba de que el
 * apartado se actualiza. El coste efectivo lo avisaba desde el 22-09; el conteo,
 * con filas del 15-10 bajo una pieza del 9-09, tampoco.
 */
describe('un apartado de solicitudes que se movió tras publicarse lo dice', () => {
  const fechasDe = (e: EnvioSolicitud): string[] =>
    [
      e.enviadaEl,
      e.entradaEl,
      e.respuesta?.fecha,
      e.remitida?.fecha,
      e.remitida?.recibidaEl,
      e.suspendida?.fecha,
      e.ampliada?.fecha,
      e.reclamada?.fecha,
      e.reclamada?.admitida?.fecha,
      e.reclamada?.ampliacion?.fecha,
      ...(e.incidencias ?? []).map((i) => i.fecha),
    ].filter((f): f is string => !!f)

  const piezas = PIEZAS.map((slug) => {
    const d = JSON.parse(readFileSync(`${DIR_REPORTAJES}/${slug}.json`, 'utf8')) as {
      meta: { publicadoEl?: string }
      solicitudes: { nota: string; items: EnvioSolicitud[] }
    }
    const ultima = d.solicitudes.items.flatMap(fechasDe).sort().pop() ?? ''
    return { slug, publicadoEl: d.meta.publicadoEl ?? '', ultima, nota: d.solicitudes.nota }
  })
  const movidas = piezas.filter((p) => p.publicadoEl && p.ultima > p.publicadoEl)

  // La premisa medida: hoy hay piezas cuyo apartado cuenta algo posterior a su
  // publicación. Sin ella, la comprobación de abajo aprobaría sin mirar nada.
  it('mide algo: alguna pieza cuenta en sus solicitudes algo posterior a su publicación', () => {
    expect(movidas.length).toBeGreaterThan(0)
  })

  it('y su nota dice que el apartado se actualiza', () => {
    const calladas = movidas
      .filter((p) => !/se actualiza/.test(p.nota))
      .map((p) => `${p.slug}: publicada el ${p.publicadoEl}, cuenta algo del ${p.ultima}`)
    expect(calladas).toEqual([])
  })
})

/**
 * Lo que se pliega de cada fila, y el rótulo que lo abre.
 *
 * Plegado desde el 19-10-2026: el apartado del conteo medía 3.470 px en
 * escritorio y 5.750 a 375, casi un tercio de la pieza. A la vista quedan la
 * pastilla y la frase calculada —quién, cuándo, el reloj— y, si la hay, la
 * respuesta; se pliegan lo que se pidió y las comunicaciones que no resolvieron.
 * Pero plegarlas no puede callarlas: la fila de quien contestó sin resolver
 * sigue «en plazo», y sin el rótulo se leería como si nadie hubiera dicho nada.
 * Así que el rótulo nombra cada fecha.
 */
describe('una reclamación ante el Consell se dice y no mueve el reloj', () => {
  const vencida: EnvioSolicitud = {
    ...base,
    via: 'la sede electrónica del Ayuntamiento',
    enviadaEl: '2026-10-12',
    registro: '2026015752',
    entradaEl: '2026-10-13',
  }
  const reclamada: EnvioSolicitud = {
    ...vencida,
    reclamada: { fecha: '2026-12-07', ante: 'consell-cv', registro: 'GVRTE/2026/5650630' },
  }

  it('la frase añade cuándo, ante quién y con qué asiento, tras la del plazo', () => {
    const f = fraseDeEnvio(reclamada, '2026-12-08')
    expect(f.startsWith(fraseDeEnvio(vencida, '2026-12-08'))).toBe(true)
    expect(f).toMatch(
      /El 7 de diciembre de 2026 se presentó una reclamación ante el Consell de Transparència de la Comunitat Valenciana, con registro GVRTE\/2026\/5650630\.$/,
    )
  })

  it('el estado y la pastilla no cambian: sigue sin resolverse', () => {
    expect(estadoDeEnvio(reclamada, '2026-12-08')).toBe('vencida-sin-respuesta')
    expect(etiquetaDeEnvio(reclamada, '2026-12-08')).toBe(etiquetaDeEnvio(vencida, '2026-12-08'))
  })

  it('con alcance, dice qué parte cubre', () => {
    const parcial: EnvioSolicitud = {
      ...reclamada,
      reclamada: { ...reclamada.reclamada!, alcance: 'limitada a los nueve documentos' },
    }
    expect(fraseDeEnvio(parcial, '2026-12-08')).toMatch(
      /con registro GVRTE\/2026\/5650630, limitada a los nueve documentos\.$/,
    )
  })

  it('sin reclamación, la frase no la menciona', () => {
    expect(fraseDeEnvio(vencida, '2026-12-08')).not.toMatch(/reclamaci/)
  })

  // La admisión a trámite es un paso del Consell, no un juicio sobre el fondo:
  // se dice con su fecha y su expediente, y el estado de la fila no cambia.
  const admitida: EnvioSolicitud = {
    ...reclamada,
    reclamada: {
      ...reclamada.reclamada!,
      admitida: { fecha: '2026-12-17', expediente: 'GESOC/RE/2026/1247' },
    },
  }

  it('admitida, la frase añade cuándo y con qué expediente, tras la de la reclamación', () => {
    const f = fraseDeEnvio(admitida, '2026-12-18')
    expect(f.startsWith(fraseDeEnvio(reclamada, '2026-12-18'))).toBe(true)
    expect(f).toMatch(
      /con registro GVRTE\/2026\/5650630\. En un escrito del 17 de diciembre de 2026, el Consell de Transparència comunicó que la reclamación está admitida a trámite y en período de instrucción, con expediente GESOC\/RE\/2026\/1247\.$/,
    )
  })

  it('admitida y con alcance, el alcance sigue en la frase de la reclamación', () => {
    const ambas: EnvioSolicitud = {
      ...admitida,
      reclamada: { ...admitida.reclamada!, alcance: 'limitada a los nueve documentos' },
    }
    expect(fraseDeEnvio(ambas, '2026-12-18')).toMatch(
      /limitada a los nueve documentos\. En un escrito del 17 de diciembre de 2026, el Consell de Transparència comunicó que la reclamación está admitida a trámite y en período de instrucción, con expediente GESOC\/RE\/2026\/1247\.$/,
    )
  })

  it('ante el CTBG, lo nombra como Consejo de Transparencia', () => {
    const ctbg: EnvioSolicitud = {
      ...admitida,
      reclamada: { ...admitida.reclamada!, ante: 'ctbg' },
    }
    expect(fraseDeEnvio(ctbg, '2026-12-18')).toMatch(
      /En un escrito del 17 de diciembre de 2026, el Consejo de Transparencia comunicó que la reclamación está admitida a trámite y en período de instrucción, con expediente GESOC\/RE\/2026\/1247\.$/,
    )
  })

  it('admitida, el estado y la pastilla no cambian: sigue sin resolverse', () => {
    expect(estadoDeEnvio(admitida, '2026-12-18')).toBe('vencida-sin-respuesta')
    expect(etiquetaDeEnvio(admitida, '2026-12-18')).toBe(etiquetaDeEnvio(reclamada, '2026-12-18'))
  })

  // Resuelta DESPUÉS de reclamar (Turisme CV, 21-12-2026): la frase da primero la
  // respuesta, y sin «antes» se leería que se reclamó contra ella.
  const resueltaTarde: EnvioSolicitud = {
    ...admitida,
    respuesta: { fecha: '2026-12-21', sentido: 'estimado' },
  }

  it('resuelta después de reclamar, dice que la reclamación fue antes y por qué', () => {
    const f = fraseDeEnvio(resueltaTarde, '2026-12-22')
    expect(estadoDeEnvio(resueltaTarde, '2026-12-22')).toBe('respondida')
    expect(f).toMatch(
      /El 21 de diciembre de 2026 estimaron la solicitud\. Antes, el 7 de diciembre de 2026, se había presentado una reclamación por falta de resolución ante el Consell de Transparència de la Comunitat Valenciana, con registro GVRTE\/2026\/5650630\. En un escrito del 17 de diciembre de 2026, el Consell de Transparència comunicó que la reclamación estaba admitida a trámite y en período de instrucción, con expediente GESOC\/RE\/2026\/1247\.$/,
    )
  })

  it('ampliada a la respuesta, dice que se pidió, cuándo, con qué asiento y por qué', () => {
    const ampliada: EnvioSolicitud = {
      ...resueltaTarde,
      reclamada: {
        ...resueltaTarde.reclamada!,
        ampliacion: {
          fecha: '2026-12-22',
          registro: 'GVRTE/2026/5925924',
          alcance: 'que estima la solicitud sin entregar las copias',
        },
      },
    }
    const f = fraseDeEnvio(ampliada, '2026-12-22')
    expect(f).toBe(
      `${fraseDeEnvio(resueltaTarde, '2026-12-22')} El 22 de diciembre de 2026, ` +
        'con registro GVRTE/2026/5925924, se pidió ampliar esa reclamación a la resolución ' +
        'del 21 de diciembre de 2026, que estima la solicitud sin entregar las copias.',
    )
    expect(estadoDeEnvio(ampliada, '2026-12-22')).toBe('respondida')

    // Sin respuesta, o reclamada ya contra ella, no hay a qué ampliarla.
    for (const respuesta of [null, { fecha: '2026-11-25', sentido: 'denegado' as const }]) {
      expect(fraseDeEnvio({ ...ampliada, respuesta }, '2026-12-22')).not.toMatch(/ampliar/)
    }
  })

  it('reclamada después de la respuesta, la frase sigue el orden y no dice «antes»', () => {
    const contra: EnvioSolicitud = {
      ...reclamada,
      respuesta: { fecha: '2026-11-25', sentido: 'denegado' },
    }
    const f = fraseDeEnvio(contra, '2026-12-08')
    expect(f).toMatch(/lo denegaron\. El 7 de diciembre de 2026 se presentó una reclamación ante/)
    expect(f).not.toMatch(/Antes|falta de resolución/)
  })
})

describe('rotuloDelDetalle · lo plegado se anuncia', () => {
  it('sin comunicaciones, sólo lo que se pidió', () => {
    expect(rotuloDelDetalle(base)).toBe('Lo que se pidió')
  })

  it('con una, su fecha, y que no la resolvió', () => {
    const r: EnvioSolicitud = {
      ...base,
      incidencias: [{ fecha: '2026-09-23', texto: 'Que se presente por el Registro.' }],
    }
    expect(rotuloDelDetalle(r)).toBe(
      'Lo que comunicaron el 23 de septiembre de 2026, sin resolverla, y lo que se pidió',
    )
  })

  it('con varias, todas, en orden y sin repetir', () => {
    const r: EnvioSolicitud = {
      ...base,
      incidencias: [
        { fecha: '2026-09-29', texto: 'b' },
        { fecha: '2026-09-21', texto: 'a' },
        { fecha: '2026-09-29', texto: 'c' },
      ],
    }
    expect(rotuloDelDetalle(r)).toBe(
      'Lo que comunicaron el 21 de septiembre de 2026 y el 29 de septiembre de 2026, sin resolverla, y lo que se pidió',
    )
  })

  // Sin filas con comunicaciones, las dos de arriba probarían un caso que la
  // página no tiene.
  it('mide algo: alguna fila publicada lleva comunicaciones', () => {
    const filas = PIEZAS.flatMap(
      (slug) =>
        (
          JSON.parse(readFileSync(`${DIR_REPORTAJES}/${slug}.json`, 'utf8')) as {
            solicitudes: { items: EnvioSolicitud[] }
          }
        ).solicitudes.items,
    )
    expect(filas.filter((e) => e.incidencias?.length).length).toBeGreaterThan(0)
  })
})

/**
 * La prórroga del art. 30.5 tiene que poder reconciliarse aunque salte MÁS de un
 * día inhábil.
 *
 * Lo destapó la solicitud a la Secretaría de Estado de Turismo: aceptada el
 * 6-11-2026, su mes acaba el domingo 6 de diciembre, y en Madrid el lunes 7
 * (traslado del Día de la Constitución) y el martes 8 (Inmaculada) también son
 * inhábiles. La frase decía «vence el 9 de diciembre (prorrogado: el 6 de
 * diciembre, domingo, es inhábil)», y quien contara un mes se quedaba esperando
 * el 7. Un sábado o un domingo después del nominal se da por sabido; un festivo,
 * no: se nombra.
 */
describe('prórroga que salta varios inhábiles', () => {
  const aceptada: EnvioSolicitud = {
    organismo: 'Secretaría de Estado de Turismo',
    calendario: 'estado-en-madrid',
    enviadaEl: '2026-09-30',
    via: 'el Registro de Entrada del Ayuntamiento de Riba-roja de Túria',
    registro: '2026015109',
    respuesta: null,
    remitida: {
      fecha: '2026-10-15',
      a: 'la Secretaría de Estado de Turismo',
      recibidaEl: '2026-11-06',
      porRegistro: true,
    },
  }

  it('nombra cada festivo que salta, no sólo el día nominal', () => {
    expect(fraseDeEnvio(aceptada, '2026-11-08')).toContain(
      'vence el 9 de diciembre de 2026 (prorrogado: el 6 de diciembre, domingo, el 7, ' +
        'Lunes siguiente al Día de la Constitución Española, y el 8, Inmaculada Concepción, ' +
        'son inhábiles; art. 30.5 de la Ley 39/2015).',
    )
  })

  it('vencida, dice lo mismo', () => {
    expect(fraseDeEnvio(aceptada, '2026-12-10')).toContain(
      'terminó el 9 de diciembre de 2026 (prorrogado: el 6 de diciembre, domingo, el 7, ' +
        'Lunes siguiente al Día de la Constitución Española, y el 8, Inmaculada Concepción, ' +
        'son inhábiles; art. 30.5 de la Ley 39/2015)',
    )
  })

  it('el control: un fin de semana tras el sábado nominal no se enumera', () => {
    // Acaba el sábado 17 de octubre; el domingo 18 se da por sabido.
    const sabado: EnvioSolicitud = {
      ...aceptada,
      remitida: { ...aceptada.remitida!, recibidaEl: '2026-09-17' },
    }
    expect(fraseDeEnvio(sabado, '2026-10-01')).toContain(
      'vence el 19 de octubre de 2026 (prorrogado: el 17 de octubre, sábado, es inhábil; art. 30.5 de la Ley 39/2015).',
    )
  })
})
