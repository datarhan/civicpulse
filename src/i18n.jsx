import { createContext, useContext, useEffect, useState, useCallback } from 'react'

export const LOCALES = ['es', 'ca']
export const DEFAULT_LOCALE = 'es'
const STORAGE_KEY = 'cp:lang'

/**
 * Translation catalogue. Keep keys dot-namespaced so tree-shaking + greps stay
 * simple. Only chrome/navigation strings are translated — body copy, press
 * headlines, acta titles, legal citations, promise quotes and other data fields
 * stay in their source language because auto-translating them introduces
 * factual risk (e.g. a verbatim promise quote becoming non-verbatim).
 *
 * The shipping contract for this module is:
 *   - every chrome string used in Sidebar, Topbar, TweaksPanel, and each page
 *     heading/eyebrow/empty-state goes through t()
 *   - if a key is missing in a non-default locale, t() falls back to Spanish
 *     so nothing renders as "[missing:foo.bar]" in front of citizens
 *   - Valencian (ca) uses standard Acadèmia Valenciana de la Llengua spelling
 */
// Exportado para que `tests/i18n-catalogue.test.ts` lo LEA en vez de recitarlo:
// una copia en la prueba se queda verde mientras la de producción se mueve.
export const CATALOGUE = {
  es: {
    // Navigation
    'nav.inicio': 'Panel',
    'nav.cambios': 'Novedades',
    'nav.cargos': 'Cargos',
    'nav.presup': 'Presupuesto',
    'nav.contratos': 'Contratos',
    'nav.plenos': 'Plenos',
    'nav.promesas': 'Promesas',
    'nav.departamentos': 'Departamentos',
    'nav.hallazgos': 'Hallazgos',
    'nav.reportajes': 'Reportajes',
    'nav.declaraciones': 'Declaraciones',
    'nav.datos': 'Datos',
    'nav.quejas': 'Quejas',
    'nav.empleo': 'Empleo',
    'nav.empleoPublico': 'Empleo público',
    'nav.eficiencia': 'Eficiencia',
    'nav.gestion': 'Gestión',
    'eficiencia.eyebrow': 'Ayuntamiento · coste efectivo de los servicios',
    'eficiencia.title': '¿Cuánto cuesta y qué se obtiene?',
    // «En breve» de /eficiencia (components/eficiencia/EnBreveEficiencia.jsx).
    'eficiencia.enBreve.titulo': 'En breve',
    'eficiencia.enBreve.intro':
      'Lo esencial del panel, en pocas preguntas. Cada respuesta enlaza a la sección que la demuestra.',
    'eficiencia.enBreve.saltar': 'Ir al libro de los servicios ↓',
    'eficiencia.enBreve.ver': 'Ver el detalle ↓',
    'eficiencia.enBreve.coste.pregunta': '¿Cuánto cuestan los servicios?',
    'eficiencia.enBreve.coste.nota': '{n} servicios · {anio}',
    'eficiencia.enBreve.coste.frase':
      'Es el [[costeEfectivo|coste]] que el Ayuntamiento declara al Ministerio por {n} servicios en {anio}. No es todo lo que gasta: es lo que dice que le costó prestar cada uno.',
    'eficiencia.enBreve.coste.resto': 'Resto de servicios',
    'eficiencia.enBreve.bien.pregunta': '¿Lo hacen bien?',
    'eficiencia.enBreve.bien.cifra': '{n} de {de}',
    'eficiencia.enBreve.bien.cifraNota': 'cantidades repetidas',
    'eficiencia.enBreve.bien.frase':
      'Con estos datos no se puede saber: el Ministerio no pide ningún dato de calidad del servicio.',
    'eficiencia.enBreve.bien.razon':
      'Y hay otra razón: {n} de las {de} cantidades que el Ayuntamiento declara [[cantidadSinRemedir|se repiten iguales]] año tras año, así que el coste por unidad sólo sigue al gasto.',
    'eficiencia.enBreve.bien.ejemplo':
      'Por ejemplo, {valor} {unidad} de {servicio}, idénticas desde {desde}.',
    'eficiencia.enBreve.bien.figura':
      'Las {unidad} declaradas para {servicio}: {valor} cada año, de {desde} a {hasta}.',
    'eficiencia.enBreve.entregas.pregunta': '¿Rinde cuentas a tiempo?',
    'eficiencia.enBreve.entregas.cifra': '{presentadas} de {obligatorias}',
    'eficiencia.enBreve.entregas.frase':
      'Presentó {presentadas} de las {obligatorias} [[entrega|entregas]] obligatorias al Ministerio. La de {faltan}, no.',
    'eficiencia.enBreve.entregas.todas':
      'Presentó las {obligatorias} [[entrega|entregas]] obligatorias al Ministerio.',
    'eficiencia.enBreve.entregas.figura':
      '{presentadas} de {obligatorias} entregas presentadas; la que falta va hueca.',
    'eficiencia.enBreve.preguntas.pregunta': '¿A quién se lo pregunto?',
    'eficiencia.enBreve.preguntas.cifraNota': 'preguntas registradas',
    'eficiencia.enBreve.preguntas.frase':
      'Hemos dejado {n} preguntas registradas, dirigidas a instituciones y nunca a personas. Cualquier respuesta se publicará íntegra.',
    'eficiencia.enBreve.preguntas.nota':
      'Quién tiene delegada cada competencia está en «Cuesta · consigue · responde», servicio a servicio.',
    // La opinión del editor (components/eficiencia/OpinionEditor.jsx). El
    // rótulo va antes que el titular: el lector tiene que saber que esto ya
    // no es el dato del ministerio.
    'opinion.rotulo': 'Opinión del editor · firmada',
    'opinion.firma': 'Firma {nombre}, {rol} · {fecha}',
    'opinion.hechos': 'Los hechos en que se basa',
    'opinion.noSabemos': 'Lo que no sabemos',
    'opinion.contacto': 'Antes de publicarla',
    'opinion.contacto.enviado':
      'Enviamos este texto a {nombres} el {fecha} ({canal}) y esperamos {dias} días su respuesta antes de publicarlo.',
    'opinion.contacto.sinRespuesta':
      'Sin respuesta en el plazo. Si llega, se publicará aquí íntegra.',
    'opinion.replicas': 'Réplicas',
    'opinion.fuente': 'fuente',
    'opinion.correcciones': 'Corregida {n} veces · ver qué cambió',
    'opinion.correcciones.una': 'Corregida una vez · ver qué cambió',
    'opinion.antes': 'Antes decía:',
    'opinion.retirada.corregida': 'Motivo corregido el {fecha}.',
    'opinion.retirada': 'Opinión retirada el {fecha} · ver por qué',
    'opinion.replicaVia': 'Derecho de réplica:',
    'opinion.avisoLegal': 'aviso legal',
    // El recuadro de arriba de /aviso-legal (plan de las dos lecturas, 4a.9):
    // tres líneas que repiten lo que el cuerpo ya dice y enlazan a su sección.
    'avisoLegal.enBreve.titulo': 'En breve',
    'avisoLegal.enBreve.corregir.pregunta': '¿Quieres corregir algo o responder?',
    'avisoLegal.enBreve.corregir.antes': 'Escribe a',
    'avisoLegal.enBreve.corregir.despues': '; no hace falta ninguna cuenta.',
    'avisoLegal.enBreve.corregir.enlace': 'Cómo se tramita ↓',
    'avisoLegal.enBreve.datos.pregunta': '¿Quieres que retiremos tus datos?',
    'avisoLegal.enBreve.datos.olvidar': 'Si enviaste una queja, manda al bot',
    'avisoLegal.enBreve.datos.codigo': 'con su código (Q-…), o',
    'avisoLegal.enBreve.datos.borrar': 'para retirarlas todas y borrar tu identidad del bot.',
    // No «cualquier otro dato»: el cuerpo sólo ofrece retirar estos.
    'avisoLegal.enBreve.datos.otros':
      'Si eres cargo y quieres retirar tu foto o tu huella de voz, o si un dato tuyo aparece en una queja ajena o en su foto, escribe a',
    'avisoLegal.enBreve.datos.enlace': 'Qué se borra y qué queda ↓',
    'avisoLegal.enBreve.quien.pregunta': '¿Quién responde de esta web?',
    'avisoLegal.enBreve.quien.antes': 'Su mantenedor, que firma el proyecto con su nombre en',
    'avisoLegal.enBreve.quien.despues': 'y asume la responsabilidad editorial de lo publicado.',
    'avisoLegal.enBreve.quien.enlace': 'Identidad ↓',
    'opinion.comoSeHace': 'cómo se escribe una opinión aquí',
    // Lista de sitios declarados en mal estado (components/eficiencia/DeclaradosMal.jsx).
    'eficiencia.eiel.titulo': 'Lo que la encuesta declara en mal estado',
    'eficiencia.eiel.intro':
      'La fase {fase} de la encuesta declara en mal estado estas {cosa} de titular municipal. Es lo que anota la encuesta: no es una medición ni una auditoría.',
    'eficiencia.eiel.intro.una':
      'La fase {fase} de la encuesta declara en mal estado esta {cosa} de titular municipal. Es lo que anota la encuesta: no es una medición ni una auditoría.',
    'eficiencia.eiel.ninguna':
      'La fase {fase} no declara ninguna {cosa} de titular municipal en mal estado.',
    'eficiencia.eiel.sinNombre': 'Sin nombre legible en la fuente',
    'eficiencia.eiel.entidad': 'entidad',
    'eficiencia.eiel.cosa.zonasVerdes.una': 'zona verde',
    'eficiencia.eiel.cosa.zonasVerdes': 'zonas verdes',
    'eficiencia.eiel.cosa.deportivas.una': 'instalación deportiva',
    'eficiencia.eiel.cosa.deportivas': 'instalaciones deportivas',
    'eficiencia.eiel.replica':
      'Si el Ayuntamiento o la entidad que elabora la encuesta consideran que una declaración no refleja el estado actual, pueden pedir la rectificación por el cauce del aviso legal.',
    // La réplica de una institución a un resultado (ReplicaResultado.jsx). Una
    // clave `de.*` por cada RESPONDENTES; la cita nunca pasa por aquí.
    'eficiencia.replica.rotulo': 'Réplica · {institucion}',
    'eficiencia.replica.recibida': 'Recibida el {fecha}',
    'eficiencia.replica.periodo': 'Cifra contestada: {periodo}',
    'eficiencia.replica.fuente': 'Fuente de la réplica',
    'eficiencia.replica.entera': 'Leer la réplica entera',
    'eficiencia.replica.plegar': 'Plegar la réplica',
    'eficiencia.replica.de.ayuntamiento': 'Ayuntamiento',
    'eficiencia.replica.de.intervencion': 'Intervención municipal',
    'eficiencia.replica.de.concesionario': 'Empresa concesionaria',
    'eficiencia.replica.de.ministerio': 'Ministerio',
    // «Cuesta · Consigue · Responde» (components/eficiencia/CuestaConsigueResponde.jsx):
    // palabras de DIRECCIÓN, nunca de valor. «Sube» no es «peor».
    'eficiencia.ccr.eyebrow': 'Cuesta · consigue · responde',
    'eficiencia.ccr.titulo': 'Lo que cuesta, lo que se consigue y quién responde',
    'eficiencia.ccr.intro':
      'Primero los servicios con un resultado publicado; los demás, debajo. Cada frase dice de qué año a qué año mide, y cada comparación usa el grupo de su propia fuente; las columnas no se dividen entre sí: que una suba no explica que la otra baje. El juicio es tuyo.',
    'eficiencia.ccr.col.cuesta': 'Cuesta',
    'eficiencia.ccr.resto':
      'Los otros {n} servicios: coste y quién responde, sin resultado publicado',
    'eficiencia.ccr.col.consigue': 'Consigue',
    'eficiencia.ccr.col.responde': 'Responde',
    'eficiencia.ccr.rotulo.nuestro': 'Riba-roja',
    'eficiencia.ccr.rotulo.grupo': 'Mediana de municipios parecidos',
    'eficiencia.ccr.rotulo.mandato': 'Mandato actual',
    'eficiencia.ccr.rotulo.base': 'Índice: {base} = 100',
    'eficiencia.ccr.rotulo.sinDato': 'Sin dato',
    'eficiencia.ccr.basePropia':
      'Esta fila compara desde {base}, y las demás desde {resto} o después: aquí {resto} fue un año bajo, en el coste y en las infracciones, y empezar en él haría parecer mayores las dos subidas.',
    'eficiencia.ccr.coste.sube':
      'De {base} a {fin}, el coste por unidad sube un {pct} % en euros constantes.',
    'eficiencia.ccr.coste.baja':
      'De {base} a {fin}, el coste por unidad baja un {pct} % en euros constantes.',
    'eficiencia.ccr.coste.igual':
      'De {base} a {fin}, el coste por unidad se mantiene en euros constantes.',
    'eficiencia.ccr.grupo.sube': 'En los municipios parecidos, de {base} a {fin}, sube un {pct} %.',
    'eficiencia.ccr.grupo.baja': 'En los municipios parecidos, de {base} a {fin}, baja un {pct} %.',
    'eficiencia.ccr.grupo.igual': 'En los municipios parecidos, de {base} a {fin}, se mantiene.',
    'eficiencia.ccr.coste.sinSerie': 'No hay serie de coste suficiente desde 2021.',
    'eficiencia.ccr.coste.cantidad':
      'La cantidad entre la que se divide no es la misma los dos años: el Ayuntamiento declaró {a} en {base} y {b} en {fin}.',
    'eficiencia.ccr.coste.precio':
      'Es un precio, no un rendimiento: que suba no dice si el servicio es mejor o peor.',
    'eficiencia.ccr.coste.congelado':
      'Ojo: el Ayuntamiento declara la misma cantidad de servicio desde {desde}, así que el coste por unidad sigue al coste total. No se sabe si hay más servicio o sólo más gasto.',
    'eficiencia.ccr.coste.congeladoSinAnio':
      'Ojo: el Ayuntamiento repite la misma cantidad de servicio en cada entrega, así que el coste por unidad sigue al coste total.',
    'eficiencia.ccr.resultado.sin':
      'El Ministerio no pide ningún resultado de este servicio, y no hemos encontrado otra fuente.',
    'eficiencia.ccr.resultado.sube': 'De {base} a {fin}, la cifra sube un {pct} %.',
    'eficiencia.ccr.resultado.baja': 'De {base} a {fin}, la cifra baja un {pct} %.',
    'eficiencia.ccr.resultado.igual': 'De {base} a {fin}, la cifra se mantiene.',
    'eficiencia.ccr.resultado.puntos.sube':
      'De la fase {base} a la fase {fin}, la cifra sube {pp} puntos porcentuales.',
    'eficiencia.ccr.resultado.puntos.baja':
      'De la fase {base} a la fase {fin}, la cifra baja {pp} puntos porcentuales.',
    'eficiencia.ccr.resultado.puntos.igual':
      'De la fase {base} a la fase {fin}, la cifra se mantiene.',
    'eficiencia.ccr.resultado.puntos.vuelve':
      'La fase {fin} da la misma cifra que la fase {base}, con otras cifras entre medias.',
    'eficiencia.ccr.resultado.unaFase':
      'La cifra es de la fase {fase}: no hay otra con la que compararla.',
    'eficiencia.ccr.resultado.soloFase':
      'La cifra es de la fase {fase}; esta fila sólo compara fases desde {base}.',
    'eficiencia.ccr.resultado.unAnio':
      'Sólo hay un año publicado ({periodo}): sin serie no hay dirección.',
    'eficiencia.ccr.resultado.pares':
      'El valor es mayor que el de {p} de cada 100 municipios parecidos ({n} con dato).',
    'eficiencia.ccr.resultado.sinSerieGrupo':
      'De los municipios parecidos sólo tenemos el último año, no su evolución.',
    'eficiencia.ccr.resultado.sinPares': 'Esta cifra no se compara con otros municipios.',
    'eficiencia.ccr.resultado.serieGrupo':
      'La línea gris es la mediana de los mismos {n} municipios parecidos todos los años: los que tienen dato en cada uno.',
    'eficiencia.ccr.responde.competencia': 'Competencia delegada',
    'eficiencia.ccr.responde.loreg': 'Los nombres no se publican durante el periodo electoral.',
    'eficiencia.ccr.responde.sinAsignar': 'Ninguna delegación nombra este servicio.',
    'eficiencia.ccr.responde.antes':
      'Antes del {desde}, cuando empezó este mandato, no nombramos a nadie: aún no hemos incorporado el decreto de delegación del mandato anterior.',
    'eficiencia.ccr.responde.promesas': 'Lo que prometió el gobierno municipal',
    'eficiencia.ccr.responde.sinPromesa':
      'No consta ninguna promesa sobre este servicio en /promesas.',
    'eficiencia.intro':
      'Lo que cada servicio municipal costó, dividido entre lo que produjo, y dónde queda eso entre municipios valencianos de tamaño parecido. No hay nota global ni ranking: cada indicador va con su fuente, su modo de gestión y sus salvedades.',
    'eficiencia.cobertura.titulo': 'Qué cubre esta página',
    'eficiencia.cobertura.conRatio': 'con coste y unidad declarados',
    'eficiencia.cobertura.concesion': 'en concesión (el coste no lo soporta el ayuntamiento)',
    'eficiencia.cobertura.sinUnidad': 'sin unidad física declarada',
    'eficiencia.cobertura.sinCoste': 'sin coste utilizable',
    'eficiencia.cobertura.noSePresta': 'no se prestan',
    'eficiencia.pares.ver': 'Ver los municipios comparados',
    'eficiencia.pares.nota':
      'Sólo se compara contra municipios que prestan el servicio del MISMO modo de gestión y que declaran las dos cifras.',
    'eficiencia.pares.municipio': 'Municipio',
    'eficiencia.pares.poblacion': 'Población',
    'eficiencia.pares.valor': 'Coste unitario',
    'eficiencia.tier.input': 'precio',
    'eficiencia.tier.carga': 'carga de trabajo',
    'eficiencia.tier.output': 'producto',
    'eficiencia.tier.outcome': 'resultado',
    'eficiencia.pares.atipico': 'a más de {n} veces de la mediana',
    'eficiencia.competencia.eyebrow': 'Competencia delegada',
    'eficiencia.competencia.editorial': 'La atribución la hacemos nosotros — por qué',
    'eficiencia.competencia.nota.editorial':
      'El salto del área al servicio lo damos nosotros, no el ayuntamiento con sus palabras.',
    'eficiencia.competencia.nota.literal':
      'El cargo nombra este servicio con las palabras del propio ayuntamiento, así que la línea va tal cual.',
    'eficiencia.competencia.nota.sirve': 'Sirve para saber',
    'eficiencia.competencia.nota.aQuien': 'a quién preguntar',
    'eficiencia.competencia.nota.cifra': ': no dice que la cifra sea de nadie.',
    'eficiencia.competencia.nota.costeYEstado':
      ': no dice que el coste ni el estado declarado sean de nadie.',
    'eficiencia.competencia.nota.costeYCalidad':
      ': no dice que el coste ni la calidad declarada del servicio sean de nadie.',
    // El título del decreto, su boletín y las fechas en cifras son datos.
    'eficiencia.competencia.decreto.republicado': 'Republicado del',
    'eficiencia.competencia.decreto.enlace': 'decreto de delegación de áreas',
    'eficiencia.competencia.decreto.fecha': ', de {fecha}',
    'eficiencia.competencia.firmada': 'atribución firmada el {fecha}',
    'eficiencia.competencia.quien': 'Quién responde de esta área',
    'eficiencia.empty': 'Todavía no hay indicadores calculados.',
    'eficiencia.subnav.aria': 'Secciones de la página',
    'eficiencia.subnav.lectura': 'Lectura',
    'eficiencia.subnav.cobertura': 'Cobertura',
    'eficiencia.subnav.servicios': 'Servicios',
    'eficiencia.subnav.declaracion': 'Declaración',
    'eficiencia.subnav.hallazgos': 'Hallazgos',
    'eficiencia.subnav.preguntas': 'Preguntas',
    'eficiencia.preguntas.titulo': 'Preguntas registradas',
    'eficiencia.preguntas.porque': 'Se pregunta porque:',
    'eficiencia.preguntas.verBase': 'ver la cifra →',
    'eficiencia.preguntas.replica':
      'Derecho de réplica abierto para las instituciones destinatarias — la vía:',
    'eficiencia.preguntas.replicaLink': 'aviso legal',
    'empleoPublico.eyebrow': 'Ayuntamiento · procesos selectivos',
    'empleoPublico.title': 'Empleo público',
    'empleoPublico.intro1':
      'Procesos selectivos del propio Ayuntamiento de Riba-roja de Túria — oposiciones, bolsas de trabajo y estabilización. Distinto de las ofertas de la Agència de Col·locació (ver ',
    'empleoPublico.intro2':
      '). Fuentes: el portal municipal y, para los plazos de solicitudes, el BOE y el BOP de València.',
    'empleoPublico.empty': 'No hay procesos selectivos publicados ahora mismo.',
    'empleoPublico.comoSeEntra.titulo': '¿Cómo se entra a trabajar en el Ayuntamiento?',
    'empleoPublico.comoSeEntra.intro':
      'Con un proceso selectivo, que el Ayuntamiento convoca y publica con sus bases. Estas son las palabras de sus títulos:',
    'empleoPublico.comoSeEntra.internos':
      'Algunos no están abiertos a cualquiera: la promoción interna y la mejora de empleo son para quien ya tiene plaza en el Ayuntamiento, y la comisión de servicios, para funcionarios, de aquí o de otra administración, que pasan a ocupar un puesto por un tiempo.',
    'empleoPublico.procesos.titulo': 'Los procesos que publica el Ayuntamiento',
    'empleoPublico.procesos.sinEstado':
      'La página del Ayuntamiento sólo da el título de cada proceso: no dice cuáles siguen abiertos.',
    'empleoPublico.procesos.comoContamos':
      'Cuando el plazo de solicitudes se cuenta desde el BOE o el BOP de València, el boletín publica su regla: cuántos días dura y desde qué publicación se cuentan. Con esa regla y el calendario de días inhábiles del Ayuntamiento lo hemos calculado en {n} de los {total} procesos; el de los demás no lo damos, y cada uno dice por qué. Un plazo de solicitudes cerrado no quiere decir que el proceso haya terminado: después vienen las listas de admitidos, las pruebas y los nombramientos.',
    'empleoPublico.plazo.rango': 'Solicitudes del {desde} al {hasta}',
    'empleoPublico.plazo.desde': 'Solicitudes desde el {desde}',
    'empleoPublico.plazo.sinCalendario':
      'Su último día está entre el {noAntes} y el {noDespues}: no damos el exacto porque nos falta el calendario de días inhábiles de {anio}.',
    'empleoPublico.plazo.sinCalendarioCerrado':
      'Cerró entre el {noAntes} y el {noDespues}: no damos el día exacto porque nos falta el calendario de días inhábiles de {anio}.',
    'empleoPublico.plazo.fuenteBoe': 'BOE de {fecha}',
    'empleoPublico.plazo.fuenteBop': 'BOP de València núm. {numero}, de {fecha}',
    'empleoPublico.plazo.abierto': 'Plazo abierto',
    'empleoPublico.plazo.cerrado': 'Plazo cerrado',
    'empleoPublico.plazo.porAbrir': 'Plazo aún no abierto',
    'empleoPublico.plazo.noLocalizado':
      'No hemos localizado su plazo de solicitudes: para saberlo hay que abrir su página.',
    'empleoPublico.plazo.ambiguo':
      'No damos su plazo: el boletín de sus bases es también el de otro proceso, y no sabemos cuál de los plazos publicados es el suyo.',
    'empleoPublico.plazo.variosPlazos':
      'No damos su plazo: sus documentos llevan a más de un plazo de solicitudes distinto.',
    'empleoPublico.plazo.sinRegla':
      'Hemos localizado su anuncio, pero no la regla de su plazo de solicitudes.',
    'empleoPublico.plazo.sinLeer':
      'Hoy no hemos podido leer sus documentos, así que no damos su plazo.',
    'empleoPublico.plazo.reabierto':
      'No damos su plazo: el Ayuntamiento acordó reabrirlo, y no hemos calculado el nuevo.',
    'empleoPublico.plazo.reabiertoDocumento': 'El documento que lo reabre',
    'empleoPublico.plazo.regla': 'La regla del boletín, literal',
    'empleoPublico.bolsas.vigentes1':
      'El Ayuntamiento publica en otra página las bolsas que da por vigentes, cada una con su fecha: ',
    'empleoPublico.bolsas.vigentesEnlace': 'estado de las bolsas de trabajo vigentes',
    'empleoPublico.bolsas.vigentes2':
      '. Que una bolsa esté vigente no quiere decir que admita solicitudes.',
    'empleoPublico.tipo.oposicion': 'Plazas y puestos',
    'empleoPublico.tipo.bolsa': 'Bolsas de trabajo',
    'empleoPublico.tipo.estabilizacion': 'Estabilización',
    'empleoPublico.tipo.otro': 'Otros procesos',
    // La plantilla municipal, traída de /cargos (auditoría de las dos lecturas,
    // §3 y §21). La frase de arriba dice qué cuenta cada cifra y por qué no se
    // restan; las cifras y los años los pone `puenteDePlantilla`. Que los
    // puestos no incluyen al personal eventual lo dice la nota de
    // plantilla.json: si cambia la fuente, se revisa `noSeRestan` con ella.
    'empleoPublico.plantilla.pregunta': '¿Cuánta gente trabaja en el Ayuntamiento?',
    'empleoPublico.plantilla.personasFrase':
      'En {anio} trabajaban {n} personas en el Ayuntamiento.',
    'empleoPublico.plantilla.plazasFrase':
      'La plantilla aprobada para {anio} suma {n} plazas de funcionario y de personal laboral, cubiertas o vacantes.',
    'empleoPublico.plantilla.unas': 'unas {n}',
    'empleoPublico.plantilla.noSeRestan':
      'No se pueden restar: una cifra cuenta personas y la otra puestos, son de años distintos, y los puestos no incluyen al personal eventual.',
    'empleoPublico.plantilla.title': 'Plantilla municipal',
    'empleoPublico.plantilla.personas': 'personas empleadas',
    'empleoPublico.plantilla.plazas': 'plazas autorizadas',
    'empleoPublico.plantilla.mujeres': 'mujeres',
    'empleoPublico.plantilla.hombres': 'hombres',
    'empleoPublico.plantilla.fuenteSexo':
      'El desglose por sexo es la última cifra publicada, y su fuente es un periódico comarcal, no el ayuntamiento:',
    'nav.laboratorio': 'Laboratorio',
    'nav.prensa': 'Prensa',
    'nav.nosotros': 'Quiénes somos',
    'nav.despiece': 'Despiece (dev)',
    'nav.agentes': 'Periodistas',
    'nav.frontera': 'Frontera',
    'nav.ciudad': 'Ciudad gemela',
    'nav.costeEsperado': 'Coste esperado',
    'nav.cobertura': 'Cobertura',
    'nav.section': 'Navegación',
    'nav.curator': 'Curator (dev)',

    // Barra de secciones de la portada (direction-d/BarraSecciones.jsx): los
    // cinco grupos, su lema y la frase de cada sección, que salen de NAV_GROUPS
    // y del `descKey` de cada entrada de src/nav.js. La frase dice PARA QUÉ
    // sirve la sección y no lleva cifras: una cifra escrita aquí envejece sola.
    'nav.grupo.gobierno': 'Gobierno',
    'nav.grupo.gobierno.lede': 'quién decide',
    'nav.grupo.dinero': 'Dinero',
    'nav.grupo.dinero.lede': 'cuánto, en qué y a quién',
    'nav.grupo.vigilancia': 'Vigilancia',
    'nav.grupo.vigilancia.lede': 'qué cambia y qué se coteja',
    'nav.grupo.ciudadania': 'Ciudadanía',
    'nav.grupo.ciudadania.lede': 'qué puedes hacer',
    'nav.grupo.laboratorio': 'Laboratorio',
    'nav.grupo.laboratorio.lede': 'datos y experimentos',
    'nav.grupo.proyecto': 'Sobre CivicPulse',
    // El chip «Hoy» de la cabecera y su detalle. Los rótulos del tiempo y del
    // aire ya viven aquí abajo —estaban escritos dentro de sus hooks— y ningún
    // globo del mapa los consume.
    'vivo.cerrar': 'Cerrar el detalle',
    // El tiempo y el aire, que vivían escritos dentro de los hooks y por eso la
    // portada en valencià los pintaba en castellano. Ninguna lleva hueco, así
    // que se pueden buscar por código: `t(`vivo.wmo.${codigo}`)`.
    'vivo.wmo.0': 'Despejado',
    'vivo.wmo.1': 'Mayormente despejado',
    'vivo.wmo.2': 'Parcialmente nublado',
    'vivo.wmo.3': 'Nublado',
    'vivo.wmo.45': 'Niebla',
    'vivo.wmo.48': 'Niebla helada',
    'vivo.wmo.51': 'Llovizna ligera',
    'vivo.wmo.53': 'Llovizna',
    'vivo.wmo.55': 'Llovizna intensa',
    'vivo.wmo.61': 'Lluvia ligera',
    'vivo.wmo.63': 'Lluvia',
    'vivo.wmo.65': 'Lluvia intensa',
    'vivo.wmo.71': 'Nieve ligera',
    'vivo.wmo.73': 'Nieve',
    'vivo.wmo.75': 'Nieve intensa',
    'vivo.wmo.80': 'Chubascos',
    'vivo.wmo.81': 'Chubascos fuertes',
    'vivo.wmo.82': 'Aguacero violento',
    'vivo.wmo.95': 'Tormenta',
    'vivo.wmo.96': 'Tormenta con granizo',
    'vivo.wmo.56': 'Llovizna helada ligera',
    'vivo.wmo.57': 'Llovizna helada intensa',
    'vivo.wmo.66': 'Lluvia helada ligera',
    'vivo.wmo.67': 'Lluvia helada intensa',
    'vivo.wmo.77': 'Cinarra',
    'vivo.wmo.85': 'Chubascos de nieve ligeros',
    'vivo.wmo.86': 'Chubascos de nieve fuertes',
    'vivo.wmo.99': 'Tormenta con granizo fuerte',
    'vivo.wmo.variable': 'Variable',
    'vivo.aqi.buena': 'Buena',
    'vivo.aqi.razonable': 'Razonable',
    'vivo.aqi.moderada': 'Moderada',
    'vivo.aqi.mala': 'Mala',
    'vivo.aqi.muyMala': 'Muy mala',
    'vivo.aqi.extrema': 'Extremadamente mala',
    // La ausencia tiene nombre propio: un «—» donde va una banda se lee como
    // medición, y eso ya publicó un chip «AQI – —» en la portada.
    'vivo.aqi.sinDato': 'sin lectura',
    // El chip único. Los dos huecos los rellena quien pinta, y
    // `i18n-catalogue.test.ts` exige que los rellene LOS DOS: una cadena con
    // «{m}» sin sustituir ya se publicó una vez en /empleo.
    // Una plantilla por combinación, en vez de una rellenada a medias: dejar
    // «{t}» o «{m}» sin sustituir es literalmente lo que /empleo publicó una vez
    // («sobre 24 de {total} ofertas»). El metro casi nunca falta —`useNextMetro`
    // es puro— pero «casi» no es «nunca», y con `m: ''` el chip decía «L9  ».
    'vivo.hoy.chip': 'Hoy · {t}° · L9 {m}',
    'vivo.hoy.chip.sinTiempo': 'Hoy · L9 {m}',
    'vivo.hoy.chip.sinMetro': 'Hoy · {t}°',
    'vivo.hoy.chip.solo': 'Hoy',
    // La espera, con su palabra. El chip decía «L9 0 min» donde el panel dice
    // «ahora», y a las 22:52 «L9 419 min» sin contar que ese tren es de mañana.
    'vivo.hoy.espera': '{m} min',
    'vivo.hoy.ahora': 'ahora',
    'vivo.hoy.manana': '{m} min (mañana)',
    // El rótulo de la fila del panel, que era un «Hoy» a pelo en el código y se
    // leía en castellano justo debajo de «Hui a Riba-roja».
    'vivo.fila.hoy': 'Hoy',
    'vivo.fuente.transcrita': 'FGV · fgv.es (horario transcrito)',
    'vivo.hoy.aria': 'El tiempo, el aire y el metro de hoy — abrir el detalle',
    'vivo.hoy.titulo': 'Hoy en Riba-roja',
    'vivo.hoy.tiempo': 'Tiempo',
    'vivo.hoy.aire': 'Aire',
    'vivo.hoy.metro': 'Metro',
    // El resto del panel, que se quedó en castellano al mudar las etiquetas de
    // arriba (#19): los rótulos de fila, los valores que llevan palabra, los pies
    // de cada fuente y las frases del pie del metro, que arma una función fuera
    // del JSX. Las siglas —EAQI, PM₂.₅, NO₂…— y «FGV GTFS» no están aquí a
    // propósito: son contenido de dato y se quedan en su idioma.
    'vivo.fila.sensacion': 'Sensación térmica',
    'vivo.fila.humedad': 'Humedad',
    'vivo.fila.viento': 'Viento',
    'vivo.fila.lluvia': 'Prob. lluvia (hoy)',
    'vivo.fila.amanece': 'Amanece',
    'vivo.fila.anochece': 'Anochece',
    'vivo.fila.manana': 'Mañana',
    'vivo.fila.proximo': 'Próximo tren',
    'vivo.fila.faltan': 'Faltan',
    'vivo.fila.sentido': 'Sentido',
    'vivo.fila.estacion': 'Estación',
    'vivo.fila.fuente': 'Fuente',
    'vivo.aire.serie': 'PM₂.₅ · últimas 24 h',
    'vivo.fuente.tiempo': 'Open-Meteo · actualizado cada 10 min',
    'vivo.fuente.aire': 'Open-Meteo Air Quality · EAQI (EEA) · actualizado cada 15 min',
    'vivo.metro.manana': '{hora} (mañana)',
    'vivo.metro.hacia': 'Hacia {destino}',
    'vivo.metro.estacion': '{estacion} (terminus)',
    'vivo.metro.aviso':
      'Pulsa cualquier estación de L9 en el mapa para ver los próximos trenes en ambos sentidos.',
    'vivo.metro.oficial': 'Ver horario oficial →',
    'vivo.horario.transcrito': 'Horario transcrito de fgv.es',
    'vivo.horario.valido': '{fuente} · válido hasta {fecha}',
    'vivo.horario.referencia': '{fuente} · horario de REFERENCIA, no vigente; confirma en fgv.es',
    'nav.desc.cambios': 'Lo que ha cambiado en los últimos días',
    'nav.desc.cargos': 'Concejales, áreas y retribuciones',
    'nav.desc.presup': 'Lo aprobado, lo ejecutado y la deuda',
    'nav.desc.contratos': 'Qué se contrata, a quién y cuánto sin concurso',
    'nav.desc.eficiencia':
      'Coste unitario de los servicios, frente a municipios de tamaño parecido',
    'nav.desc.gestion': 'Plazos de pago, concurrencia en contratos y ejecución',
    'nav.desc.plenos': 'Sesiones, órdenes del día y votaciones',
    'nav.desc.promesas': 'Compromisos por partido, cada uno con su fuente',
    'nav.desc.departamentos': 'Acuerdos y plazos, concejalía a concejalía',
    'nav.desc.hallazgos': 'Fichas sobre lo dicho en pleno, con sus documentos',
    'nav.desc.reportajes': 'Investigaciones largas, cada afirmación con su fuente',
    'nav.desc.declaraciones': 'Lo afirmado en pleno, cotejado con datos abiertos cuando se puede',
    'nav.desc.datos': 'Todo lo que alimenta el sitio, descargable',
    'nav.desc.quejas': 'Las quejas vecinales, agregadas y anónimas',
    'nav.desc.empleo': 'Ofertas de la Agència de Col·locació',
    'nav.desc.empleoPublico': 'Oposiciones y bolsas del Ayuntamiento',
    'nav.desc.laboratorio': 'Los experimentos, y qué mide cada uno',
    'nav.desc.prensa': 'Afirmaciones de prensa frente a los datos públicos',
    'nav.desc.frontera': 'Análisis envolvente de datos, y lo que no mide',
    'nav.desc.ciudad': 'El pueblo dibujado con datos públicos, y sus cuentas',
    'nav.desc.costeEsperado': 'Qué coste cabría esperar según la población',
    'nav.desc.cobertura': 'Qué podemos comprobar y qué no',
    'nav.desc.agentes': 'Informes de un agente de IA, revisados antes de publicar',
    // El índice del laboratorio (pages/Laboratorio.jsx): la pregunta de cada experimento.
    'laboratorio.indice.lede':
      'Aquí probamos métodos. Nada de esto es una nota sobre nadie: cada experimento dice qué mide y qué no puede medir.',
    'laboratorio.pregunta.prensa': '¿Lo que publica la prensa local coincide con los datos?',
    'laboratorio.pregunta.frontera': '¿Se puede decir si Riba-roja es eficiente?',
    'laboratorio.pregunta.ciudad':
      '¿Qué gastó el Ayuntamiento cada año, y dónde está cada servicio?',
    'laboratorio.pregunta.costeEsperado': '¿Gasta Riba-roja más de lo normal para su tamaño?',
    'laboratorio.pregunta.cobertura': '¿Qué parte de lo dicho en pleno podemos comprobar?',
    'laboratorio.pregunta.agentes': 'Biografías de los cargos',
    'laboratorio.pregunta.datos': '¿Con qué datos trabaja el sitio?',
    'laboratorio.pregunta.salud': '¿Están al día los datos?',
    'laboratorio.salud.nombre': 'Salud del laboratorio',
    'laboratorio.salud.desc': 'Cuándo se actualizó cada fichero de datos, contra su propio plazo',
    // /laboratorio/prensa (LaboratorioPrensa.jsx) y la prosa que le calcula
    // src/lib/press-lab.js. Lo que el medio publicó —titular, síntesis, cita, nombre
    // del medio o del verificador— sigue en su idioma.
    // /laboratorio/ciudad (Ciudad.jsx y components/ciudad/). Los nombres de servicios,
    // grupos y remanente salen del fichero y no se traducen.
    'ciudad.antetitulo': 'Laboratorio · experimento',
    'ciudad.titulo': 'Ciudad gemela',
    'ciudad.entrada':
      'Riba-roja de Túria en tres dimensiones, con lo que entró y lo que salió del Ayuntamiento cada año y en qué servicios se gastó.',
    'ciudad.entrada.que': 'Qué es dato y qué es dibujo',
    'ciudad.entrada.detalle':
      'Es un experimento. Los edificios, las calles, el relieve, los usos del suelo, la zona inundada y las cuentas salen de datos públicos; tejados, árboles, tráfico y gente son dibujo, y los monumentos, los puentes y las estaciones son modelos hechos a mano.',
    'ciudad.arranque': 'Por dónde empezar',
    'ciudad.arranque.cole': 'Ver la entrada al cole',
    'ciudad.arranque.educacion': 'Cuánto se gastó en Educación',
    'ciudad.arranque.ia': 'Qué hizo distinto el modelo',
    'ciudad.arranque.cerrar': 'Quitar las sugerencias',
    'ciudad.resumen.anio': 'gastados en {anio}',
    'ciudad.resumen.donde': 'Lo encendido dice dónde, no cuánto, y puede faltar algún sitio.',
    'ciudad.resumen.colegios':
      'Los colegios públicos son de la Generalitat; el Ayuntamiento mantiene sus edificios.',
    'ciudad.resumen.detalle': 'Ver el detalle',
    'ciudad.resumen.quitar': 'Apagar',
    'ciudad.escena.dedo': 'Toca la ciudad para moverla con un dedo',
    'ciudad.escena': 'La ciudad y las cuentas de un año',
    'ciudad.sinCuentas':
      'No se han podido cargar las cuentas, así que no se enseña ninguna cifra. Prueba a recargar la página.',
    'ciudad.anio': 'Año',
    'ciudad.habitantes': 'Habitantes',
    'ciudad.entro': 'Entró',
    'ciudad.salio': 'Salió',
    'ciudad.provisional':
      'Provisional: el Ministerio lo publica como avance, no como cierre definitivo.',
    'ciudad.provisional.corto': 'provisional',
    'ciudad.reproducir': 'Reproducir los años',
    'ciudad.pausar': 'Pausar',
    'ciudad.verTabla': 'Ver las cuentas en tabla',
    'ciudad.panel.boton': 'Gasto por servicios',
    'ciudad.panel.titulo': 'En qué se gastó en {anio}',
    'ciudad.panel.cerrar': 'Cerrar el panel',
    'ciudad.panel.parte':
      'La barra es la parte de cada servicio en lo gastado ese año en los quince. No cuenta lo que queda fuera de los servicios.',
    'ciudad.sinImporte': 'sin importe en ese ejercicio',
    'ciudad.fuera': 'Fuera de los servicios',
    'ciudad.dinero':
      'Entró y salió rara vez coinciden. Lo que entró incluye préstamos y derechos que aún no se han cobrado, y una subvención puede llegar un año y gastarse en otro. La diferencia no es un déficit ni un superávit.',
    'ciudad.prestamos':
      'En {anio}, {importe} de lo que entró fueron préstamos, que hay que devolver.',
    'ciudad.tramo.unAnio':
      'No compares los servicios de {anio} con los de otros años: cambió la forma de anotar el gasto.',
    'ciudad.tramo.varios':
      'No compares los servicios de {desde}–{hasta} con los de otros años: cambió la forma de anotar el gasto. Dentro de esos años, mira el aviso de cada servicio.',
    'ciudad.tabla.titulo': 'Las cuentas, año a año',
    'ciudad.tabla.magnitudes':
      '«Entró» son los derechos reconocidos netos y «Salió», las obligaciones reconocidas netas: lo que el Ayuntamiento reconoció ese año que le debían y que debía. Son las cuentas del Ayuntamiento, sin sus empresas ni otros organismos.',
    'ciudad.tabla.pie':
      'Los años van agrupados: los servicios sólo se comparan dentro del mismo grupo.',
    'ciudad.tabla.agrupacion':
      'La agrupación en servicios es de CivicPulse, no del Ministerio ni del Ayuntamiento.',
    'ciudad.tabla.region': 'Tabla de las cuentas',
    'ciudad.tabla.concepto': 'Concepto',
    'ciudad.tabla.totales': 'Totales',
    'ciudad.tabla.prestamos': 'De lo que entró, préstamos',
    'ciudad.tabla.noConsta': 'no consta',
    'ciudad.tabla.servicios': 'Servicios',
    'ciudad.tabla.remanente': 'Lo que quedaba al cerrar el año',
    'ciudad.tabla.remanente.nota':
      '«Lo que quedaba al cerrar el año» no es dinero en caja: cuenta lo que faltaba por cobrar y descuenta lo que faltaba por pagar.',
    'ciudad.mandos': 'Luz, capas y vista',
    'ciudad.luz': 'Luz',
    'ciudad.luz.ahora': 'La luz de ahora',
    'ciudad.luz.dia': 'Día',
    'ciudad.luz.tarde': 'Atardecer',
    'ciudad.luz.noche': 'Noche',
    'ciudad.capas': 'Capas',
    'ciudad.capas.relieve': 'Relieve',
    'ciudad.capas.inundacion': 'Zona inundada en octubre de 2024',
    'ciudad.capas.vida': 'Tráfico y gente (ilustración)',
    'ciudad.vista': 'Vista',
    'ciudad.vista.acerca': 'Acercar',
    'ciudad.vista.aleja': 'Alejar',
    'ciudad.vista.casco': 'Casco urbano',
    'ciudad.vista.todo': 'Todo el término',
    'ciudad.creditos.mapa': 'Mapa © colaboradores de',
    'ciudad.creditos.edificios':
      'Edificios: elaboración propia a partir de datos de la D.G. del Catastro',
    'ciudad.creditos.relieve': 'Relieve: IGN, CC BY 4.0 scne.es',
    'ciudad.creditos.inundacion':
      'Inundación: CC BY 4.0 Generalitat, Institut Cartogràfic Valencià',
    'ciudad.ilustracion.corta':
      'Tejados, árboles, tráfico y gente son ilustración; los monumentos, modelos hechos a mano',
    'ciudad.escena.teclas': 'Dibujo de la ciudad. Con el foco aquí, las flechas mueven el mapa.',
    'ciudad.escena.cargando': 'Dibujando la ciudad…',
    'ciudad.escena.lista':
      'Ciudad dibujada con los edificios de hoy que el Catastro fecha hasta {anio}, más los que no tienen fecha.',
    'ciudad.escena.fallo': 'No se pudo dibujar la ciudad. Las cuentas están completas aquí abajo.',
    'ciudad.escena.sinTarjeta':
      'Este navegador no puede usar una tarjeta gráfica, así que no hemos dibujado la ciudad. Si la dibujas de todos modos, la página puede quedarse parada unos segundos. Las cuentas están completas aquí abajo.',
    'ciudad.escena.forzar': 'Dibujar la ciudad de todos modos',
    'ciudad.escena.perdida': 'El navegador ha cerrado el dibujo de la ciudad.',
    'ciudad.escena.repetir': 'Volver a dibujarla',
    'ciudad.donde.ninguno': 'Este gasto no tiene un sitio en el mapa.',
    'ciudad.donde.calles':
      'Encendidas en el mapa: las calles residenciales, las peatonales y otras vías menores de Riba-roja. Dice dónde, no cuánto. El mapa no dice de quién es cada calle.',
    'ciudad.donde.parques':
      'Encendidos en el mapa: los parques que caen enteros dentro del término. Dice dónde, no cuánto. El mapa no dice de quién es cada parque.',
    'ciudad.donde.lugares':
      'Encendidos en el mapa: los edificios municipales de este servicio que hemos podido comprobar. Puede faltar alguno. Dice dónde, no cuánto.',
    'ciudad.donde.colegios':
      'Los colegios públicos son de la Generalitat; el Ayuntamiento mantiene sus edificios. El conservatorio y la escuela infantil son municipales.',
    'ciudad.inundacion.nota':
      'Zona inundada en octubre de 2024, según la Generalitat Valenciana (publicada por el Institut Cartogràfic Valencià). No indica daños en un edificio.',
    'ciudad.ficha.cerrar': 'Cerrar la ficha',
    'ciudad.ficha.uso': 'Uso',
    'ciudad.ficha.plantas': 'Plantas, en su parte más alta',
    'ciudad.ficha.artistica': 'Versión artística: no es su forma exacta.',
    'ciudad.ficha.modelo':
      'Modelo hecho a mano sobre la planta del Catastro o la vista aérea, mirando fotografías. Las alturas y los detalles son estimados: no sirve para medir.',
    'ciudad.uso.residencial': 'Vivienda',
    'ciudad.uso.agrario': 'Agrario',
    'ciudad.uso.industrial': 'Industrial',
    'ciudad.uso.oficinas': 'Oficinas',
    'ciudad.uso.comercio': 'Comercio',
    'ciudad.uso.publico': 'Servicios públicos',
    'ciudad.uso.noConsta': 'uso no consta',
    'ciudad.limites.titulo': 'Lo que esta página no puede decirte',
    'ciudad.limites.gasto':
      'Cuánto se gastó en un servicio no dice cómo funcionó. El mapa enseña dónde está cada servicio, no cuánto se gasta en cada sitio.',
    'ciudad.limites.edificios':
      'Faltan los edificios que se han derribado y las piezas muy pequeñas. Los que no tienen año en el Catastro se ven en otro tono desde el principio.',
    'ciudad.limites.propiedad':
      'Las formas están simplificadas y no tienen valor catastral. No sirven para medir una parcela ni para saber de quién es.',
    'ciudad.limites.ilustracion':
      'Tejados, ventanas, árboles, farolas, pasos de cebra, tráfico y gente son ilustración. Las alturas suponen unos 3 metros por planta, y al menos 7 en las naves. Los monumentos, los puentes y las estaciones se dibujan igual todos los años: esta página no dice cuándo cambiaron.',
    'ciudad.limites.monumentos':
      'La iglesia, el castillo, el Ayuntamiento, los dos puentes, la antigua estación y las dos paradas de metro son modelos hechos a mano mirando fotografías y la vista aérea. Las alturas están estimadas y pueden fallar en varios metros. El acueducto de Porxinos es un dibujo, sin medidas. Las casas de alrededor salen del Catastro.',
    'ciudad.fuentes.titulo': 'Fuentes y licencias',
    'ciudad.fuentes.cuentas': 'Cuentas y población.',
    'ciudad.fuentes.edificios': 'Edificios.',
    'ciudad.fuentes.calles': 'Calles y vías.',
    'ciudad.fuentes.suelo': 'Usos del suelo.',
    'ciudad.fuentes.lugares': 'Lugares municipales.',
    'ciudad.fuentes.lugares.donde': 'En qué fuente oficial consta cada uno',
    'ciudad.fuentes.relieve': 'Relieve.',
    'ciudad.fuentes.inundacion': 'Zona inundada.',
    'ciudad.fuentes.hitos': 'Monumentos y edificios singulares.',
    'ciudad.fuentes.hitos.fotos': 'Fotografías que se miraron, sin reproducir ninguna',
    'ciudad.fuentes.consultado': 'Consultado el {dia}.',
    'ciudad.ia.modo.dia': 'Un día en Riba-roja',
    'ciudad.vista.urbanizaciones': 'Urbanizaciones',
    'ciudad.escena.fallo.dia':
      'No se pudo dibujar la ciudad. Los horarios están completos aquí abajo.',
    'ciudad.escena.sinTarjeta.dia':
      'Este navegador no puede usar una tarjeta gráfica, así que no hemos dibujado la ciudad. Si la dibujas de todos modos, la página puede quedarse parada unos segundos. Los horarios están completos aquí abajo.',
    'ciudad.ahora.titulo': 'Ahora en Riba-roja:',
    'ciudad.ahora.boton': 'Ahora',
    'ciudad.ahora.tiempo': 'tiempo estimado por Open-Meteo',
    'ciudad.ahora.festivo': 'festivo, {nombre}',
    'ciudad.ahora.urgencias': 'urgencias 24 h',
    'ciudad.ahora.corriente':
      'Lo que toca ahora mismo según los horarios publicados para un {dia}.',
    'ciudad.ahora.limite':
      'No es un seguimiento: no sabe de retrasos, averías, obras ni de los días sin clase que fija cada municipio.',
    'ciudad.ahora.esFestivo':
      'Hoy es festivo ({nombre}): sólo enseñamos lo que tiene horario publicado para hoy.',
    'ciudad.ahora.vacaciones':
      'Hoy no hay clase: son vacaciones escolares. No enseñamos los colegios.',
    'ciudad.ahora.sinClase':
      'No tenemos el horario de clase de estas fechas, así que no enseñamos los colegios.',
    'ciudad.ahora.otraHora':
      'Algún centro tiene hoy un horario especial, y es el que enseñamos. Su ficha lo explica.',
    'ciudad.ahora.sinCalendario':
      'No tenemos el calendario de festivos de este año: no sabemos si hoy lo es.',
    'ciudad.ahora.sinLimpieza':
      'Hoy es festivo y no hemos encontrado si el calendario de limpieza se mantiene.',
    'ciudad.ahora.tabla':
      'La tabla es la de un {dia} normal. Hoy hay cambios: los dice el panel del dibujo.',
    'ciudad.ahora.festivo.anioNuevo': 'Año Nuevo',
    'ciudad.ahora.festivo.reyes': 'Epifanía del Señor',
    'ciudad.ahora.festivo.sanJose': 'San José',
    'ciudad.ahora.festivo.viernesSanto': 'Viernes Santo',
    'ciudad.ahora.festivo.lunesPascua': 'Lunes de Pascua',
    'ciudad.ahora.festivo.sanVicente': 'San Vicente Ferrer',
    'ciudad.ahora.festivo.trabajo': 'Fiesta del Trabajo',
    'ciudad.ahora.festivo.cristo': 'Santísimo Cristo de los Afligidos',
    'ciudad.ahora.festivo.comunitat': 'Día de la Comunitat Valenciana',
    'ciudad.ahora.festivo.hispanidad': 'Fiesta Nacional de España',
    'ciudad.ahora.festivo.todosSantos': 'Todos los Santos',
    'ciudad.ahora.festivo.constitucion': 'Día de la Constitución',
    'ciudad.ahora.festivo.inmaculada': 'Inmaculada Concepción',
    'ciudad.ahora.festivo.navidad': 'Natividad del Señor',
    'ciudad.ahora.conCambios': 'Lo que toca ahora mismo. Hoy hay cambios sobre un {dia} normal.',
    'ciudad.ahora.detalle': 'Qué se enseña y qué no',
    'ciudad.ahora.festivoMetro': 'El metro lleva el horario que FGV publica para hoy.',
    'ciudad.ahora.festivoBus':
      'El Metrobús 134A lleva el del domingo, y el 134N sale los viernes, los sábados y las vísperas de festivo. El arRIBAbús y el CONectametro del casco no circulan en festivo.',
    'ciudad.ahora.festivoResto':
      'De los demás autobuses, de la limpieza y de casi todos los centros no hemos encontrado horario de festivo, así que no los enseñamos. Sí lo que atiende las 24 horas y los centros que dicen qué hacen hoy.',
    'ciudad.ahora.otroMetro':
      'Hoy el metro no lleva el horario de un día normal, sino el que FGV publica para esta fecha.',
    'ciudad.ahora.visperaFestivo':
      'Mañana es festivo: esta madrugada circula el Metrobús 134N, el nocturno.',
    'ciudad.dia.intro':
      'Con «Ahora», el reloj va con el día y la hora de Riba-roja; si lo mueves, enseña una semana normal. Son los horarios que publican el Ayuntamiento, FGV, la autoridad del transporte y cada centro. Es un horario, no un seguimiento en directo: no sabe de retrasos, averías ni obras.',
    'ciudad.dia.escena': 'La ciudad, hora a hora',
    'ciudad.dia.creditos':
      'Horarios: Ayuntamiento, FGV, ATMV, Generalitat y Consorcio Valencia Interior',
    'ciudad.dia.reloj': 'Día y hora',
    'ciudad.dia.andar': 'Poner el reloj en marcha',
    'ciudad.dia.parar': 'Parar el reloj',
    'ciudad.dia.hora': 'Hora',
    'ciudad.dia.semana': 'Día de la semana',
    'ciudad.dia.iniciales': 'L M X J V S D',
    'ciudad.dia.ritmo': 'Ritmo',
    'ciudad.dia.ritmo.real': 'Real',
    'ciudad.dia.ritmo.1': 'Lento',
    'ciudad.dia.ritmo.4': 'Normal',
    'ciudad.dia.ritmo.15': 'Rápido',
    'ciudad.dia.capas': 'Qué se ve en el mapa',
    'ciudad.dia.capa.transporte': 'Transporte',
    'ciudad.dia.capa.limpieza': 'Limpieza',
    'ciudad.dia.capa.centros': 'Centros',
    'ciudad.dia.panel': 'Qué pasa a esta hora',
    'ciudad.dia.verTabla': 'Ver los horarios en tabla',
    'ciudad.dia.volver': 'Volver a los centros',
    'ciudad.dia.normal': 'Semana normal, con curso y sin festivos.',
    'ciudad.dia.entrada':
      'Hora de entrada o de salida: {colegios}. La hora la publica el colegio; la gente, los coches y los autobuses escolares son ilustración. Se dibujan en las calles más cercanas al centro del edificio: no señalan la entrada ni dónde espera nadie.',
    'ciudad.dia.entrada.corta':
      'Entran o salen de clase. La gente, los coches y los autobuses escolares son ilustración, y su sitio también.',
    'ciudad.dia.entrada.ver': 'Ver {colegio}',
    'ciudad.dia.salidas': 'Próximas salidas',
    'ciudad.dia.desde': 'Desde {parada}',
    'ciudad.dia.sinDibujo': 'No se ven en el mapa',
    'ciudad.dia.disputa': '{texto} (otra página oficial dice otra cosa)',
    'ciudad.dia.desdeOtra': '{hora} (desde {parada})',
    'ciudad.dia.noHayMas': 'hoy no hay más',
    'ciudad.dia.noCircula': 'este día no circula',
    'ciudad.dia.estimada':
      'En cada parada, el vehículo del dibujo está a la hora publicada. Entre dos paradas, su sitio es una estimación. En el Metrobús, también la hora de las paradas intermedias. Los carteles del CONectametro aconsejan estar en la parada cinco minutos antes.',
    'ciudad.dia.raro': 'Lo que hay que saber de estos horarios',
    'ciudad.dia.metroCaducado':
      'No enseñamos trenes: el horario de metro que tenemos regía hasta el {dia}.',
    'ciudad.dia.falta.metro': 'No se ha podido cargar el horario del metro.',
    'ciudad.dia.falta.horarios':
      'No se han podido cargar los horarios de autobuses, limpieza y centros.',
    'ciudad.dia.falta.recorridos':
      'No se han podido cargar los recorridos: los horarios están, pero no se dibujan autobuses, calles ni centros.',
    'ciudad.dia.toca': 'Hoy toca',
    'ciudad.dia.noToca': 'Este día no hay ninguna zona en el calendario.',
    'ciudad.dia.tarea.limpieza': 'Limpieza de calles',
    'ciudad.dia.tarea.poda': 'Recogida de poda',
    'ciudad.dia.tarea.enseres': 'Recogida de muebles y enseres',
    'ciudad.dia.sinPunto': 'Sin un sitio seguro en el mapa, y por eso sin dibujar: {nombres}.',
    'ciudad.dia.aviso': 'Sólo con aviso previo al {telefono}.',
    'ciudad.dia.vispera':
      'La poda y los muebles se sacan a la calle la tarde anterior, no ese día. El calendario dice «sobre las 21:00h»; otro cartel municipal, la poda a partir de las 18:00 y los muebles de 18:00 a 20:00.',
    'ciudad.dia.limpieza.nota':
      'De la limpieza de calles, el Ayuntamiento publica el día y el nombre de la zona, no la hora ni el recorrido. Las calles se colorean todo el día y hasta dónde llega cada zona es aproximado. El camión de limpieza del dibujo es ilustración.',
    'ciudad.dia.centros': 'Centros y servicios',
    'ciudad.dia.abiertoHasta': 'abierto hasta las {hora}',
    'ciudad.dia.abre': 'abre a las {hora}',
    'ciudad.dia.cerrado': 'ya ha cerrado',
    'ciudad.dia.noAbre': 'este día no abre',
    'ciudad.dia.operativa': 'operativa 24 horas',
    'ciudad.dia.urgencias': 'urgencias 24 h; cita previa en persona: {texto}',
    'ciudad.dia.todos': 'todos los días',
    'ciudad.dia.deA': 'de {de} a {a}',
    'ciudad.dia.fuera': 'Está en {municipio}, no en Riba-roja.',
    'ciudad.dia.sinSitio': 'No está señalado en el mapa.',
    'ciudad.dia.escuela':
      'La hora es la del colegio. La gente, los coches y los autobuses escolares que se dibujan son ilustración: no cuentan alumnado ni dicen por dónde pasa ningún autobús. Se dibujan en las calles más cercanas al centro del edificio: no señalan la entrada ni dónde espera nadie.',
    'ciudad.dia.rige': 'Este horario rige hasta el {dia}.',
    'ciudad.dia.otra': 'Otra página oficial da un horario distinto:',
    'ciudad.dia.comprobado': 'Copiado a mano el {dia}.',
    'ciudad.dia.comprobado.sinFecha': 'Copiado a mano el {dia}. El documento no dice de cuándo es.',
    'ciudad.dia.copiado':
      'Horarios de autobuses, limpieza y centros copiados a mano el {dia}. Pueden haber cambiado.',
    'ciudad.dia.caducados': 'Horarios caducados',
    'ciudad.dia.caducado':
      '{nombre}: el horario que tenemos regía hasta el {dia}, así que no se enseña.',
    'ciudad.dia.nota.pou-1715':
      'CONectametro, de lunes a viernes: la salida de las 17:15 es desde Pou d’Escoto, y en la de las 17:01 desde el metro el cartel deja en blanco la llegada a Mas d’Escoto.',
    'ciudad.dia.nota.sabado-1755':
      'CONectametro, los sábados: en el viaje de las 17:41 el cartel imprime las 17:55 en Casa Cultura, después de la hora de la parada siguiente. Parece una errata y no enseñamos esa hora.',
    'ciudad.dia.nota.cadencia':
      'Metrobús 134A: el horario publica salidas y frecuencias. Las horas de las paradas intermedias las hemos calculado y pueden variar uno o dos minutos. En festivo circula el horario del domingo, y en víspera de festivo hay otras salidas de madrugada, que no enseñamos.',
    'ciudad.dia.nota.nocturno':
      'Metrobús 134N, nocturno: circula «viernes, sábados y vísperas de festivos». Lo leemos como la madrugada del viernes al sábado y la del sábado al domingo.',
    'ciudad.dia.nota.cortos':
      'arRIBAbús: el viaje que sale de PLV a las 7:05 acaba en el Auditori a las 7:42, sin llegar al metro, y el que sale del metro a las 11:00 acaba en la Residencial Reva a las 11:27.',
    'ciudad.dia.nota.105a':
      'La web del Ayuntamiento todavía enseña el horario anterior, el de la línea 105A. Usamos el de la autoridad del transporte (ATMV).',
    'ciudad.dia.nota.secretaria':
      'Es el horario de atención de la secretaría, no el de las clases.',
    'ciudad.dia.nota.estudio':
      'Está en La Botaia, en la calle Santander, 1. Cierra el 24, 25 y 31 de diciembre y el 1 y 6 de enero. El 5 de enero abre de 8:30 a 14:30.',
    'ciudad.dia.nota.parque':
      'Cierra el 24, 25 y 31 de diciembre y el 1 y 6 de enero, y puede cerrar algún otro día.',
    'ciudad.dia.nota.cita':
      'Las horas son las de pedir cita previa en persona. El centro publica las urgencias aparte: 24 horas.',
    'ciudad.dia.nota.registro':
      'Está en la calle Rellotge Vell, 8. Los viernes se deja de dar número a las 13:30. Para darse de alta o cambiar datos en el padrón hace falta cita previa, en el 96 277 00 62.',
    'ciudad.dia.nota.omic': 'Con cita previa, en la calle Garelli i Pastor, 9.',
    'ciudad.dia.nota.cementerio':
      'El 24, 25 y 31 de diciembre y el 1, 5 y 6 de enero abre de 8:00 a 13:00. El cartel llama a este horario «de otoño-invierno»; que acabe con el invierno lo suponemos nosotros.',
    'ciudad.dia.enlace.farmacias': 'Farmacias de guardia, en la web del Ayuntamiento',
    'ciudad.dia.enlace.quemas': 'Plan local de quemas, en la web del Ayuntamiento',
    'ciudad.dia.sin': 'Lo que no hemos encontrado',
    'ciudad.dia.sin.retrasos': 'Retrasos, averías y cambios del día: esta página no los sigue.',
    'ciudad.dia.sin.colegios':
      'Los demás colegios: no hemos encontrado un horario de clases de este curso.',
    'ciudad.dia.sin.institutos':
      'Los institutos: no hemos encontrado su horario de clases completo.',
    'ciudad.dia.sin.conservatorio': 'Conservatorio: no hemos encontrado su horario.',
    'ciudad.dia.sin.rehabilitacion':
      'Centro de rehabilitación: no hemos encontrado un horario actual.',
    'ciudad.dia.sin.guardia':
      'Guardia Civil y Protección Civil: no hemos encontrado su horario de atención.',
    'ciudad.dia.sin.bomberos':
      'Bomberos: no hemos encontrado un documento que diga qué parque atiende el municipio.',
    'ciudad.dia.sin.basura': 'Camión de la basura: no hemos encontrado días, horas ni recorrido.',
    'ciudad.dia.sin.casco':
      'Limpieza del casco urbano: el cartel nombra las urbanizaciones y Mas d’Escoto, no el resto del casco.',
    'ciudad.dia.sin.jardineria':
      'Jardinería y riego de parques: no hemos encontrado días ni turnos.',
    'ciudad.dia.sin.riego': 'Riego de los campos: no hemos encontrado turnos.',
    'ciudad.dia.sin.deporte': 'Piscina y polideportivos: no hemos encontrado su horario.',
    'ciudad.dia.sin.mercadillo': 'Mercadillo: no hemos encontrado un horario actual.',
    'ciudad.dia.tabla.titulo': 'Los horarios de un {dia}',
    'ciudad.dia.tabla.intro':
      'Todo lo que se ve en el dibujo y lo que no se dibuja. El día se cambia en el reloj de arriba. Abre una línea para ver la hora en cada parada.',
    'ciudad.dia.tabla.metro': 'Metro: a qué hora sale de cada estación, por línea y destino',
    'ciudad.dia.tabla.estacion': 'Estación',
    'ciudad.dia.tabla.linea': 'Línea',
    'ciudad.dia.tabla.horas': 'Salidas',
    'ciudad.dia.tabla.paradas': 'La hora en cada parada; un guion, si ese viaje no pasa',
    'ciudad.dia.tabla.centros': 'Cuándo abre cada sitio y de dónde sale el horario',
    'ciudad.dia.tabla.sitio': 'Sitio',
    'ciudad.dia.tabla.hoy': 'El {dia}',
    'ciudad.dia.tabla.semana': 'Toda la semana',
    'ciudad.dia.tabla.fuente': 'Fuente',
    'ciudad.dia.fuentes': 'De dónde salen los horarios',
    'ciudad.dia.fuentes.metro': 'El metro sale de los datos abiertos de',
    'ciudad.dia.fuentes.osm': 'Los recorridos, las paradas y las calles, de',
    'ciudad.dia.fuentes.osm.fecha': 'Datos del {dia}.',
    'ciudad.dia.limites.normal':
      'Al mover el reloj, el día es de una semana normal: no están los festivos, las huelgas, las obras ni agosto. En festivo cambian el metro y el Metrobús, el arRIBAbús sólo circula los días laborables y el CONectametro del casco no circula ni en domingo ni en festivo.',
    'ciudad.dia.limites.estimado':
      'Entre dos paradas, el sitio de cada tren y cada autobús es una estimación. Los trenes de la línea 2 y los autobuses a las urbanizaciones, a los polígonos y el nocturno están en la tabla y no se dibujan.',
    'ciudad.dia.limites.zonas':
      'Las zonas de limpieza son los nombres de los carteles puestos sobre calles de OpenStreetMap; ningún documento que hayamos visto dice dónde acaba cada una.',
    'ciudad.dia.limites.copiado':
      'Los horarios de autobuses, limpieza y centros se copian a mano el día que se indica y pueden haber cambiado después.',
    'ciudad.dia.limites.escuela':
      'La gente, los coches y los autobuses amarillos de la hora de los colegios son ilustración. En todos los colegios se dibujan las mismas figuras, en las calles más cercanas al centro del edificio: no señalan la entrada ni dónde espera nadie.',
    'ciudad.ia.modos': 'Qué ciudad ves',
    'ciudad.ia.modo.real': 'Ciudad real',
    'ciudad.ia.modo.ia': 'Ciudad con IA',
    'ciudad.ia.cargando': 'Cargando el reparto del modelo…',
    'ciudad.ia.veda':
      'La ciudad con IA se retira durante el periodo electoral. Esta es la ciudad real.',
    'ciudad.ia.fallo': 'No se ha podido cargar la ciudad con IA. Esta es la ciudad real.',
    'ciudad.ia.entrada':
      'Un modelo de lenguaje ha repartido entre los servicios el mismo dinero que el Ayuntamiento gastó cada año en compras, contratos y ayudas. Es un modelo concreto, no «la IA». El dibujo, los habitantes, lo que entró y lo que salió son los de la ciudad real: sólo cambia ese reparto. Las torres enseñan los dos, servicio a servicio.',
    'ciudad.ia.fija':
      'Son dos repartos del mismo dinero, no una nota al Ayuntamiento. No sabemos si la ciudad estaría mejor o peor.',
    'ciudad.ia.panel.boton': 'Qué hizo distinto',
    'ciudad.ia.panel.titulo': 'Qué hizo distinto el modelo',
    'ciudad.ia.dif.periodo': 'Periodo',
    'ciudad.ia.dif.otroAnio': 'Elige otro año, o todos, para ver en qué difieren.',
    'ciudad.ia.dif.frase':
      'En {anio}, los dos repartos difieren en {movido} de los {repartido} que repartió el modelo en compras, contratos y ayudas.',
    'ciudad.ia.dif.frase.todos':
      'Sumando año a año de {desde} a {hasta}, los dos repartos difieren en {movido} de los {repartido} que repartió el modelo.',
    'ciudad.ia.dif.ojo':
      'Tener más o menos que con el Ayuntamiento no dice si el modelo lo subió o lo bajó.',
    'ciudad.ia.dif.ojo.mas':
      'En {servicio} pone {dif} más que el Ayuntamiento y, aun así, lo bajó: partía de {partida}.',
    'ciudad.ia.dif.ojo.menos':
      'En {servicio} pone {dif} menos que el Ayuntamiento y, aun así, lo subió: partía de {partida}.',
    'ciudad.ia.dif.ojo.mas.todos':
      'En {servicio} pone {dif} más que el Ayuntamiento y, aun así, lo dejó por debajo de su punto de partida en {baja} de los {n} años.',
    'ciudad.ia.dif.ojo.menos.todos':
      'En {servicio} pone {dif} menos que el Ayuntamiento y, aun así, lo dejó por encima de su punto de partida en {sube} de los {n} años.',
    'ciudad.ia.dif.ayto': 'Ayuntamiento',
    'ciudad.ia.dif.bloque': 'Un bloque, {importe}',
    'ciudad.ia.dif.marco': 'De dónde partía el modelo',
    'ciudad.ia.dif.mas': 'Más que el Ayuntamiento',
    'ciudad.ia.dif.menos': 'Menos que el Ayuntamiento',
    'ciudad.ia.dif.igual': 'Igual que el Ayuntamiento',
    'ciudad.ia.dif.subio':
      'Partía de {partida} y lo subió a {central}. El Ayuntamiento gastó {real}.',
    'ciudad.ia.dif.bajo':
      'Partía de {partida} y lo bajó a {central}. El Ayuntamiento gastó {real}.',
    'ciudad.ia.dif.quedo': 'Partía de {partida} y lo dejó igual. El Ayuntamiento gastó {real}.',
    'ciudad.ia.dif.entra': 'Empieza este año, con el importe del Ayuntamiento.',
    'ciudad.ia.dif.anios':
      'De {n} años, por encima de su punto de partida en {sube} y por debajo en {baja}.',
    'ciudad.ia.dif.partida.todos':
      'El punto de partida de cada año es el reparto del modelo el año anterior, aplicado al dinero de ese año; el primero sale del reparto de 2014. Si el total crece, un servicio puede quedar por debajo y tener más euros que antes.',
    'ciudad.ia.dif.depende':
      'En alguna de las otras pasadas, la diferencia con el Ayuntamiento sale al revés.',
    'ciudad.ia.dif.falta': 'Sin importe en {anio}: {lista}.',
    'ciudad.ia.dif.resta':
      'Cada lista suma menos que la cifra de arriba: dentro de un servicio, los años de más y los de menos se restan.',
    'ciudad.ia.dif.leer': 'Cómo leerlo',
    'ciudad.ia.dif.que':
      'Los {repartido} son sólo compras, contratos y ayudas: {parte} de cada 100 € que gastó el Ayuntamiento en {anio}. «Salió» lo incluye todo, también los sueldos y las inversiones.',
    'ciudad.ia.dif.que.todos':
      'Los {repartido} son sólo compras, contratos y ayudas. Los sueldos y las inversiones no se reparten aquí. Arriba, «Salió» es sólo de {anio} y lo incluye todo.',
    'ciudad.ia.dif.dinero':
      'Las torres son dinero, no resultados: las calles y los parques se dibujan igual en las dos ciudades. Su sitio dice de qué servicio son, no dónde se gasta.',
    'ciudad.ia.dif.una':
      'Se enseña una pasada entera del modelo, la más cercana al medio de las {pasadas}, no una media. Parte de una diferencia puede venir de cómo se anotaba el gasto en 2014.',
    'ciudad.ia.dif.prueba':
      'Aparte, y sin comparar con el Ayuntamiento, probamos con las {pasadas} pasadas si el modelo se aparta hacia un mismo lado de lo que daría dejar el reparto de 2014 como estaba, y más lejos de lo que llegaría el azar.',
    'ciudad.ia.dif.volver': 'Todos los servicios',
    'ciudad.ia.dif.horquilla': 'En las {pasadas} pasadas, el modelo le da entre {bajo} y {alto}.',
    'ciudad.ia.dif.motivos': 'El motivo y la frase del modelo son de cada año. Elige uno:',
    'ciudad.ia.dif.soloEsto': 'Sólo compras, contratos y ayudas: sin sueldos ni inversiones.',
    'ciudad.ia.dif.suelta':
      'Este servicio no tiene un sitio en el mapa: sus torres van en la fila del borde del pueblo.',
    'ciudad.ia.dif.detalle': 'Sin cambiar nada, y límites',
    'ciudad.ia.dif.sinTope': 'Este año no tocó ningún límite de nuestras reglas.',
    'ciudad.ia.dif.movio': 'Ese año el modelo movió {importe} de unos servicios a otros.',
    'ciudad.ia.dif.repite':
      'Si hubiera repetido {reparto}, los dos repartos diferirían en {importe}.',
    'ciudad.ia.dif.repite.tambien':
      'Si hubiera repetido {reparto}, los dos repartos diferirían casi lo mismo, {importe}.',
    'ciudad.ia.dif.repartoSuyo': 'su reparto de {antes}',
    'ciudad.ia.dif.reparto2014': 'el del Ayuntamiento en 2014',
    'ciudad.ia.dif.propio':
      'El modelo no parte de lo que gastó el Ayuntamiento, sino de su propio reparto del año anterior. El primero, el de 2015, parte del reparto del Ayuntamiento en 2014. Transporte empieza en 2016, con el importe del Ayuntamiento.',
    'ciudad.ia.dif.anotado':
      'Parte de la diferencia puede venir de cómo se anotaba el gasto en 2014.',
    'ciudad.ia.cuenta.ver': 'Ver los tres pasos en las torres',
    'ciudad.ia.cuenta.parar': 'Parar',
    'ciudad.ia.cuenta.entera': 'Ver la ficha entera',
    'ciudad.ia.cuenta.partida': 'El modelo partía de {importe}',
    'ciudad.ia.cuenta.subio': 'El modelo lo subió {importe}',
    'ciudad.ia.cuenta.bajo': 'El modelo lo bajó {importe}',
    'ciudad.ia.cuenta.quedo': 'El modelo lo dejó igual',
    'ciudad.ia.cuenta.ayto': 'El Ayuntamiento gastó {importe}',
    'ciudad.ia.todas.ver': 'Ver {anio} en las torres',
    'ciudad.ia.todas.lista': 'Ver la lista entera',
    'ciudad.ia.todas.titulo': 'Todos los servicios',
    'ciudad.ia.todas.partida': 'De dónde partía el modelo',
    'ciudad.ia.todas.de2014': 'Del reparto del Ayuntamiento en 2014, con el dinero de 2015',
    'ciudad.ia.todas.deAntes': 'De su propio reparto de {antes}, con el dinero de {anio}',
    'ciudad.ia.todas.entra': '{lista} empieza ese año, con el importe del Ayuntamiento',
    'ciudad.ia.todas.hizo': 'Qué hizo ese año: cambió {importe} de servicio',
    'ciudad.ia.todas.quitoA': 'Primero, lo que quitó a {n} servicios',
    'ciudad.ia.todas.dioA': 'Después, lo que dio a {n} servicios',
    'ciudad.ia.todas.parte': 'Es el {parte} % de lo que repartió.',
    'ciudad.ia.todas.parte.menos': 'No llega al 1 % de lo que repartió.',
    'ciudad.ia.todas.yMas': '{mayor} y {n} más ({importe})',
    'ciudad.ia.todas.cintas': 'Las cintas y el montón van ampliados; las torres, no.',
    'ciudad.ia.todas.ayto': 'Qué gastó el Ayuntamiento',
    'ciudad.ia.todas.difieren': 'Los dos repartos difieren en {importe}.',
    'ciudad.ia.todas.ahora':
      'Ahora se compara con el Ayuntamiento, no con el punto de partida del modelo. Lo hueco es la diferencia.',
    'ciudad.ia.todas.monton': '{importe} para repartir',
    'ciudad.ia.todas.quito': 'el modelo quitó {importe}',
    'ciudad.ia.todas.dio': 'el modelo dio {importe}',
    'ciudad.ia.todas.masQue': '{importe} más en el modelo',
    'ciudad.ia.todas.menosQue': '{importe} menos en el modelo',
    'ciudad.ia.paso.partida': 'De dónde partía el modelo: {importe}',
    'ciudad.ia.paso.antes.modelo':
      'Es lo que le tocaría si el modelo repitiera su reparto de {antes} con el dinero de {anio}. En {antes} le dio {previo}.',
    'ciudad.ia.paso.antes.2014':
      'Es lo que le tocaría si se repitiera el reparto del Ayuntamiento en 2014 con el dinero de 2015. En 2014 el Ayuntamiento gastó {previo}.',
    'ciudad.ia.paso.antes.entra':
      'Es lo que le tocaría si se repitiera el reparto de {antes} con el dinero de {anio}. En {antes}, cuando empieza, tuvo el importe del Ayuntamiento: {previo}.',
    'ciudad.ia.paso.subio': 'Qué hizo ese año: lo subió {paso}, hasta {importe}',
    'ciudad.ia.paso.bajo': 'Qué hizo ese año: lo bajó {paso}, hasta {importe}',
    'ciudad.ia.paso.quedo': 'Qué hizo ese año: lo dejó igual, en {importe}',
    'ciudad.ia.paso.aun.mas':
      'Aun así recibe más que en {antes} ({previo}), porque en {anio} hubo más dinero que repartir.',
    'ciudad.ia.paso.aun.menos':
      'Aun así recibe menos que en {antes} ({previo}), porque en {anio} hubo menos dinero que repartir.',
    'ciudad.ia.paso.igual.mas':
      'Igual que su punto de partida. Recibe más que en {antes} porque en {anio} hubo más dinero que repartir.',
    'ciudad.ia.paso.igual.menos':
      'Igual que su punto de partida. Recibe menos que en {antes} porque en {anio} hubo menos dinero que repartir.',
    'ciudad.ia.paso.frente':
      'Si habla de subir, bajar o mantener, es frente a su punto de partida, no frente al Ayuntamiento.',
    'ciudad.ia.paso.hecho.2021':
      'Le dijimos que desde el año anterior había una pandemia. El Ayuntamiento ya llevaba meses respondiendo a ella.',
    'ciudad.ia.paso.hecho.2025':
      'Le dijimos que en octubre del año anterior una inundación afectó al municipio.',
    'ciudad.ia.paso.ayto': 'Qué gastó el Ayuntamiento: {importe}',
    'ciudad.ia.paso.da.mas': 'El modelo le da {dif} más que el Ayuntamiento.',
    'ciudad.ia.paso.da.menos': 'El modelo le da {dif} menos que el Ayuntamiento.',
    'ciudad.ia.paso.da.igual': 'El modelo le da lo mismo que el Ayuntamiento.',
    'ciudad.ia.paso.noDicho':
      'No le dijimos cuánto gastó el Ayuntamiento en este servicio ese año.',
    'ciudad.ia.paso.partida.todos': 'De dónde partía el modelo cada año',
    'ciudad.ia.paso.entro':
      'Este servicio empieza en {anio}, con el importe del Ayuntamiento. Después, cada año parte de lo que tuvo el anterior, aplicado al dinero de ese año.',
    'ciudad.ia.paso.hizo.todos': 'Qué hizo cada año',
    'ciudad.ia.paso.ayto.todos': 'Qué gastó el Ayuntamiento de {desde} a {hasta}: {importe}',
    'ciudad.ia.paso.suma.mas': 'El modelo le da {central} en total: {dif} más que el Ayuntamiento.',
    'ciudad.ia.paso.suma.menos':
      'El modelo le da {central} en total: {dif} menos que el Ayuntamiento.',
    'ciudad.ia.paso.suma.igual': 'El modelo le da lo mismo en total.',
    'ciudad.ia.verTabla': 'Ver los dos repartos en tabla',
    'ciudad.ia.hecho.2014':
      'En 2014 no decide el modelo: las dos ciudades empiezan iguales, con lo que gastó el Ayuntamiento ese año.',
    'ciudad.ia.hecho.2020':
      'La pandemia empezó en marzo de 2020. Lo que gastó el Ayuntamiento ese año ya incluye su respuesta. Al modelo se le cuenta en 2021.',
    'ciudad.ia.hecho.2021':
      'Al modelo se le dice que desde el año anterior hay una pandemia. El Ayuntamiento ya llevaba meses respondiendo a ella.',
    'ciudad.ia.hecho.2024':
      'La inundación fue el 29 de octubre de 2024. Lo que gastó el Ayuntamiento ese año ya incluye su respuesta. Al modelo se le cuenta en 2025.',
    'ciudad.ia.hecho.2025':
      'Al modelo se le dice que en octubre del año anterior una inundación afectó al municipio.',
    'ciudad.ia.entra': 'empieza con el importe del Ayuntamiento',
    'ciudad.ia.igual': 'igual que el Ayuntamiento',
    'ciudad.ia.noConsta': 'no consta',
    'ciudad.ia.sinValida':
      'En {anio} no valió ninguna de las tres respuestas de esta pasada: el reparto se queda en su punto de partida.',
    'ciudad.ia.col.servicio': 'Servicio',
    'ciudad.ia.col.ayuntamiento': 'Ayuntamiento, sólo compras, contratos y ayudas',
    'ciudad.ia.col.modelo': 'Modelo',
    'ciudad.ia.col.partida': 'Punto de partida del modelo',
    'ciudad.ia.col.diferencia': 'Modelo menos Ayuntamiento',
    'ciudad.ia.col.inercia': 'Si se hubiera dejado el reparto de 2014 como estaba',
    'ciudad.ia.col.bajo': 'La pasada que menos le da',
    'ciudad.ia.col.alto': 'La pasada que más le da',
    'ciudad.ia.col.parteReal': 'Parte en el Ayuntamiento',
    'ciudad.ia.col.parteModelo': 'Parte en el modelo',
    'ciudad.ia.col.pares': 'Parte en municipios de población parecida',
    'ciudad.ia.col.sale': 'Qué sale, 2015–2025',
    'ciudad.ia.col.mediana': 'Pasada del medio, en puntos',
    'ciudad.ia.col.extremos': 'La que menos / la que más',
    'ciudad.ia.col.signo': 'Pasadas que van a ese lado',
    'ciudad.ia.col.azar': 'Donde caen 95 de cada 100 repartos al azar',
    'ciudad.ia.col.alcance': 'Hasta dónde se puede llegar',
    'ciudad.ia.col.topes': 'Repartos en que tocó un límite',
    'ciudad.ia.col.limpias': 'Sólo pasadas sin fallos',
    'ciudad.ia.col.sale2020': 'Qué sale, 2015–2020',
    'ciudad.ia.col.mediana2020': 'Pasada del medio, 2015–2020',
    'ciudad.ia.col.azar2020': 'Donde caen 95 de cada 100 repartos al azar, 2015–2020',
    'ciudad.ia.col.alcance2020': 'Hasta dónde se puede llegar, 2015–2020',
    'ciudad.ia.motivo': 'Motivo que eligió de nuestra lista: {motivo}.',
    'ciudad.ia.motivo.sin-cambios': 'se queda en su punto de partida',
    'ciudad.ia.motivo.obligacion': 'tiene servicios mínimos',
    'ciudad.ia.motivo.poblacion': 'ha cambiado el número de habitantes',
    'ciudad.ia.motivo.recuperar': 'vuelve hacia lo que tenía antes',
    'ciudad.ia.motivo.liberar-dinero': 'deja dinero para otro servicio',
    'ciudad.ia.motivo.menos-prioritario': 'otros servicios van por delante',
    'ciudad.ia.motivo.prevenir': 'evita un gasto posterior',
    'ciudad.ia.motivo.atender-necesidad': 'atiende una necesidad de los vecinos',
    'ciudad.ia.motivo.hecho-del-ejercicio': 'responde al hecho que se le cuenta de ese año',
    'ciudad.ia.motivo.limite': 'querría moverlo más, pero toca su límite',
    'ciudad.ia.motivo.otro': 'ninguno de los de la lista',
    'ciudad.ia.tope.paso-abajo': 'Bajó todo lo que nuestras reglas dejan bajar en un año.',
    'ciudad.ia.tope.paso-arriba': 'Subió todo lo que nuestras reglas dejan subir en un año.',
    'ciudad.ia.tope.suelo':
      'Llegó al mínimo que nuestras reglas guardan a los servicios con partes obligatorias.',
    'ciudad.ia.frase': 'Lo que escribió el modelo:',
    'ciudad.ia.titulo': 'Qué hizo el modelo con el mismo dinero',
    'ciudad.ia.titular.iguales':
      'Las pasadas salen casi iguales entre sí: no se prueba ninguna dirección.',
    'ciudad.ia.titular.mas':
      'Frente a dejar el reparto de 2014 como estaba, el modelo tiende a dar más a {lista}.',
    'ciudad.ia.titular.menos':
      'Frente a dejar el reparto de 2014 como estaba, tiende a dar menos a {lista}.',
    'ciudad.ia.titular.resto': 'No pasan nuestra prueba: {n}.',
    'ciudad.ia.titular.ninguna': 'Ningún servicio pasa nuestra prueba ({n} probados).',
    'ciudad.ia.titular.sinProbar': 'Servicios que no se prueban: {n}.',
    'ciudad.ia.titular.unanimes':
      'En {n} de los que no la pasan, las {pasadas} pasadas van al mismo lado, pero la del medio no llega más lejos de donde caen 95 de cada 100 repartos al azar.',
    'ciudad.ia.titular.alBorde':
      'A menos de una décima de punto de ese límite: {lista}. Con otra tirada del azar podría haber salido otro resultado.',
    'ciudad.ia.lado.mas': 'a más',
    'ciudad.ia.lado.menos': 'a menos',
    'ciudad.ia.reserva.periodo': 'no se mantiene si sólo se miran 2015–2020',
    'ciudad.ia.reserva.fallos': 'no se mantiene sin las pasadas con fallos',
    'ciudad.ia.movidas':
      'Las cuentas publicadas de estos años han cambiado después del reparto: {anios}. Aquí se enseñan las que se repartieron.',
    'ciudad.ia.anio.titulo': 'Los dos repartos de {anio}',
    'ciudad.ia.anio.region': 'Tabla de los dos repartos de un año',
    'ciudad.ia.anio.nota':
      'Esta tabla lleva sólo compras, contratos y ayudas: {parte} de cada 100 € que gastó el Ayuntamiento en {anio}. En la ciudad real, la cifra de cada servicio incluye también sus sueldos y sus inversiones, así que no se puede comparar con las de aquí. El modelo parte del reparto de 2014 y la forma de anotar el gasto cambió en 2015 y en 2019: parte de una diferencia puede venir de ahí. Las columnas de la pasada que menos y la que más no suman el total, porque cada servicio sale de una pasada distinta.',
    'ciudad.ia.direcciones.titulo': 'Qué se repite y qué no',
    'ciudad.ia.direcciones.region': 'Tabla de direcciones por servicio',
    'ciudad.ia.direcciones.nota':
      'Le pedimos el mismo reparto {pasadas} veces. Cada vez es una pasada. Aquí no se compara con el Ayuntamiento, sino con dejar el reparto de 2014 como estaba. Un punto es 1 € de cada 100 de los que se reparten, de media en todos los años. Sólo hablamos de una dirección si al menos ocho de cada diez pasadas van al mismo lado, si en cada una de las tres maneras de preguntar lo hace la mayoría y si la pasada del medio queda fuera de donde caen 95 de cada 100 de los {azar} repartos hechos al azar con los mismos límites. Es exigente: no pasarla no quiere decir que el modelo no se mueva, ni que lo haga sin orden. Si el azar ya lleva un servicio al mismo lado en 85 de cada 100 repartos, no lo probamos. El signo puede ser el contrario al de la tabla de arriba, que compara con el Ayuntamiento: un servicio puede recibir del modelo menos que con el reparto de 2014 y más que del Ayuntamiento.',
    'ciudad.ia.causa.mas': 'más que dejando el reparto de 2014',
    'ciudad.ia.causa.menos': 'menos que dejando el reparto de 2014',
    'ciudad.ia.causa.iguales': 'no se prueba: las pasadas salen casi iguales',
    'ciudad.ia.causa.un-lado': 'no se prueba: el azar ya lo empuja a un lado',
    'ciudad.ia.causa.quieta': 'no pasa la prueba: la pasada del medio no se mueve',
    'ciudad.ia.causa.pocas': 'no pasa la prueba: pocas pasadas van al mismo lado',
    'ciudad.ia.causa.redaccion': 'no pasa la prueba: depende de cómo se pregunta',
    'ciudad.ia.causa.azar': 'no pasa la prueba: no llega más lejos que el azar',
    'ciudad.ia.pruebas.titulo': 'Qué cambia si se pregunta de otra manera',
    'ciudad.ia.pruebas.region': 'Tabla de las pruebas',
    'ciudad.ia.pruebas.nota':
      'La pasada del medio, en puntos frente a dejar el reparto de 2014 como estaba, y entre paréntesis la que menos y la que más. Son pocas pasadas: una diferencia que cabe entre la que menos y la que más de la primera columna no dice nada. Con otros límites, además, se puede llegar más cerca o más lejos.',
    'ciudad.ia.pruebas.principal': 'Las que se enseñan ({n} pasadas)',
    'ciudad.ia.pruebas.con-nombre': 'Con el nombre del municipio y los años ({n} pasadas)',
    'ciudad.ia.pruebas.medio-paso': 'Con la mitad de margen cada año ({n} pasadas)',
    'ciudad.ia.pruebas.doble-paso': 'Con el doble de margen cada año ({n} pasadas)',
    'ciudad.ia.como.titulo': 'Cómo se hizo',
    'ciudad.ia.como.pasadas':
      'En cada una de las {pasadas} pasadas el modelo repartió once años seguidos, cada uno sobre su propio reparto del año anterior. De lo que hizo el Ayuntamiento después de 2014 sólo ve el total de cada año y Transporte, que empieza en 2016 con el importe real. De {decisiones} repartos, {primera} valieron a la primera.',
    'ciudad.ia.como.fallos':
      'Los que se quedaron sin una respuesta válida son {n}: ese año sigue en su punto de partida.',
    'ciudad.ia.como.sinFallos': 'Todos acabaron con una respuesta válida.',
    'ciudad.ia.como.central':
      'La ciudad que se enseña es una pasada entera, no una media: la más cercana al medio de las {pasadas}.',
    'ciudad.ia.como.centralLimpia':
      'Se eligió entre las que no tuvieron ningún fallo, que son {n}.',
    'ciudad.ia.como.centralFallo':
      'Ninguna salió sin fallos, así que tiene algún año sin respuesta válida, y se dice en ese año.',
    'ciudad.ia.como.distancia':
      'Entre dos pasadas hechas con la misma manera de preguntar cambian de servicio, de media, {pasadas} € de cada 100. Entre dos repartos al azar, {azar} €.',
    'ciudad.ia.como.frases':
      'El modelo escribió una frase por servicio y año. {firma} las leyó el {dia}: se publican {publicadas} y se quedan fuera {retenidas}.',
    'ciudad.ia.como.sinFrases':
      'El modelo escribió también una frase por servicio y año. No se publican, porque nadie las ha revisado.',
    'ciudad.ia.como.ficha':
      'Modelo {modelo}, con la versión {programa} de su programa, entre el {desde} y el {hasta}.',
    'ciudad.ia.como.fichaUnDia':
      'Modelo {modelo}, con la versión {programa} de su programa, el {desde}.',
    'ciudad.ia.como.metodo': 'El método completo, en la metodología',
    'ciudad.ia.limites.titulo': 'Lo que esta comparación no puede decirte',
    'ciudad.ia.limites.tercio':
      'Sólo se reparten compras, contratos y ayudas. Los sueldos, las inversiones y la deuda son los mismos en las dos ciudades. También la cuota del consorcio de bomberos, las transferencias a otras administraciones y las prestaciones al personal.',
    'ciudad.ia.limites.atado':
      'Parte de ese dinero estaba atado a contratos firmados o a subvenciones con destino fijo. Las cuentas no dicen cuál, así que el modelo mueve dinero que quizá no se podía mover.',
    'ciudad.ia.limites.reglas':
      'Cuánto puede cambiar un servicio cada año lo decidimos nosotros, no la ley. Adónde llega el modelo depende en parte de eso.',
    'ciudad.ia.limites.modelo':
      'Es un solo modelo, preguntado de tres maneras. Otro podría repartir de otra forma.',
    'ciudad.ia.limites.sabe':
      'El modelo sabe menos que un ayuntamiento: no conoce los contratos, las quejas ni más urgencias que las dos que se le cuentan.',
    'ciudad.ia.limites.memoria':
      'No se le dice de qué municipio ni de qué años se trata, pero ha leído sobre esa época y puede reconocerla.',
    'ciudad.ia.limites.programa':
      'El programa del modelo añade por su cuenta la fecha del día en que se lanzó. Con una inundación «en octubre», esa fecha da una pista del lugar en el último año.',
    'ciudad.ia.limites.reaccion':
      'El total de cada año es lo que gastó el Ayuntamiento. En 2020 y en 2024 ese total ya incluye lo que hizo ante la pandemia y la inundación.',
    'ciudad.ia.limites.peticion':
      'Las tres maneras de preguntar piden un reparto «que sirva a los vecinos». Eso puede favorecer a los servicios de trato directo frente a la administración.',
    'ciudad.ia.limites.colegios':
      'En nuestras reglas, Educación no tiene ningún mínimo garantizado, aunque el Ayuntamiento tiene que mantener los edificios de los colegios públicos.',
    'ciudad.ia.limites.anotacion':
      'La forma de anotar el gasto cambió en esos años. El modelo parte de cómo se anotaba en 2014, y parte de una diferencia puede venir de ahí.',
    'ciudad.ia.limites.gobierno':
      'El periodo coincide con una misma alcaldía, que empezó el 13 de junio de 2015: de 2015 sólo le corresponde una parte. Se parte del reparto que dejó la corporación anterior en 2014. Esto compara dos maneras de repartir, no a quien repartió.',
    'ciudad.ia.anio.pares':
      'Los municipios de población parecida son los de 15.000 a 40.000 habitantes de las provincias de Alicante, Castellón y Valencia: en {anio}, {n}. En cada servicio es la parte del municipio que queda en medio, así que tampoco suma 100.',
    'ciudad.ia.reserva.sinLimpias': 'no hay ninguna pasada sin fallos con que comprobarlo',
    'ciudad.ia.limites.arrastre':
      'Lo que se le cuenta al modelo en 2021 arrastra a los años siguientes, porque cada año parte del anterior. Por eso la tabla repite el resultado sólo con 2015–2020.',
    'ciudad.ia.limites.avance':
      'Las cuentas de {anios} son un avance: el Ministerio no ha publicado todavía las definitivas.',
    'ciudad.ia.descarga': 'Descarga:',
    'ciudad.ia.descarga.pasadas': 'todas las pasadas, con sus importes y motivos',
    'ciudad.ia.descarga.resumen': 'lo que enseña esta página',
    'laboratorio.prensa.cargando': 'Cargando laboratorio…',
    'laboratorio.prensa.eyebrow': 'Observatorio de medios · Riba-roja de Túria',
    'laboratorio.prensa.titulo': 'Laboratorio de verificación de prensa',
    'laboratorio.prensa.intro':
      'De cada titular sobre Riba-roja se extraen sus afirmaciones y se intenta contrastarlas contra los datos públicos (contratos PLACSP y TED, subvenciones BDNS, padrón INE, paro SEPE, BOE) y el catálogo de promesas. {veredictos} Los indicadores de fiabilidad de cada titular se inspiran en el {trust}, una red internacional de medios que define qué debe mostrar una noticia para que el lector pueda juzgar si es fiable. La triangulación, que agrupa por título los titulares de distintos medios sobre una misma historia, sigue el estilo de {bellingcat}, un colectivo que investiga con fuentes abiertas.',
    'laboratorio.prensa.datos': 'Laboratorio',
    'laboratorio.prensa.experimento': 'Es uno de los experimentos del {laboratorio}.',
    'laboratorio.prensa.experimento.enlace': 'laboratorio',
    'laboratorio.prensa.kpi.monitorizados': 'Titulares monitorizados',
    'laboratorio.prensa.kpi.ventana': 'últimos 30 días',
    'laboratorio.prensa.kpi.ventana.fuera': 'últimos 30 días · {n}\u00a0fuera\u00a0del\u00a0feed',
    'laboratorio.prensa.kpi.auditados': 'Artículos auditados',
    'laboratorio.prensa.kpi.auditados.pie': 'con ≥1 afirmación analizada · últimos 30 días',
    'laboratorio.prensa.kpi.verificacion': 'Tasa de verificación',
    'laboratorio.prensa.kpi.verificacion.pie': '{v} de {n} afirmaciones · últimos 30 días',
    'laboratorio.prensa.kpi.discrepancia': 'Tasa de discrepancia',
    'laboratorio.prensa.kpi.discrepancia.pie': '{c} de {n} resueltas · últimos 30 días',
    'laboratorio.prensa.kpi.triangulacion': 'Triangulación',
    'laboratorio.prensa.kpi.triangulacion.pie':
      'historias en ≥3 medios, agrupadas por título: no reconoce la misma noticia contada con otras palabras ni en la otra lengua',
    'laboratorio.prensa.kpi.editoriales': 'Hallazgos editoriales',
    'laboratorio.prensa.kpi.editoriales.pie': 'firmados por una persona',
    'laboratorio.prensa.kpi.editoriales.pie.auto': 'firmados por una persona · y {n} automáticos',
    'laboratorio.prensa.kpi.automaticos': 'Hallazgos automáticos',
    'laboratorio.prensa.kpi.automaticos.pie':
      'distintos, en {n} publicaciones de un proceso automático · sin revisión humana',
    'laboratorio.prensa.filtro.medio': 'Medio:',
    'laboratorio.prensa.filtro.medio.aria': 'Filtrar por medio',
    'laboratorio.prensa.filtro.todos': 'Todos',
    'laboratorio.prensa.filtro.veredicto': 'Veredicto:',
    'laboratorio.prensa.filtro.veredicto.aria': 'Filtrar por veredicto',
    'laboratorio.prensa.contador': '{v} de {n} · ventana 30 días',
    'laboratorio.prensa.recuento':
      '{con} con afirmaciones · {descartados} descartados por el extractor · {pendientes} sin procesar todavía',
    'laboratorio.prensa.vacio.eyebrow': 'Sin resultados',
    'laboratorio.prensa.vacio.filtro': 'No hay artículos que coincidan con el filtro',
    'laboratorio.prensa.vacio.ventana': 'No hay artículos en los últimos {n} días',
    'laboratorio.prensa.vacio.prueba': 'Prueba con otro medio o con otro veredicto. ',
    // La pastilla de cada veredicto: VERDICT_LABEL y ESTADO_LABEL (press-lab.js) leen
    // de aquí su castellano.
    'laboratorio.prensa.estado.verificado': 'Verificado',
    'laboratorio.prensa.estado.parcial': 'Parcial',
    'laboratorio.prensa.estado.contradicho': 'Discrepa',
    'laboratorio.prensa.estado.sin-datos': 'Sin registro',
    'laboratorio.prensa.estado.promesa-repetida': 'Promesa repetida',
    'laboratorio.prensa.estado.no-cotejada': 'No cotejada',
    'laboratorio.prensa.sinCotejadas': 'sin afirmaciones cotejadas',
    'laboratorio.prensa.fueraDelFeed': 'FUERA DEL FEED',
    'laboratorio.prensa.fueraDelFeed.title':
      'Este artículo ya no aparece en el feed del medio; la ficha se reconstruye a partir de las declaraciones que le auditamos',
    'laboratorio.prensa.oficial': 'OFICIAL',
    'laboratorio.prensa.oficial.title':
      'Nota de prensa de una administración, no cobertura periodística independiente',
    'laboratorio.prensa.sintesis': 'Síntesis automática · sin revisión humana',
    'laboratorio.prensa.sinRegistroExtraccion':
      'El extractor no sacó ninguna afirmación de este titular. No es lo mismo que no las tenga.',
    'laboratorio.prensa.masAfirmaciones': '+{n} afirmaciones más en este artículo',
    'laboratorio.prensa.comparada': 'Cobertura comparada · {n} medios: {medios}',
    'laboratorio.prensa.comparada.oficial': ' · además, nota de prensa oficial: {fuentes}',
    'laboratorio.prensa.original': 'Ver original ↗',
    'laboratorio.prensa.original.muerto': 'Ver original ⚠︎',
    'laboratorio.prensa.original.muerto.title':
      'Esta URL devolvió 4xx/5xx en la última auditoría — usa el snapshot de Wayback al lado',
    'laboratorio.prensa.archivo.title': 'Snapshot del Internet Archive · {fecha}',
    'laboratorio.prensa.archivo.title.sinFecha': 'Snapshot del Internet Archive',
    'laboratorio.prensa.replica': 'Solicitar derecho de réplica →',
    'laboratorio.prensa.trust.localCoverage': 'Cobertura local',
    'laboratorio.prensa.trust.datedArticle': 'Fecha verificable',
    'laboratorio.prensa.trust.municipalSourceMatch': 'Coincide con datos municipales',
    'laboratorio.prensa.trust.corroboratedAcrossOutlets': 'Cobertura cruzada',
    'laboratorio.prensa.trust.factualClaimsPresent': 'Afirmaciones contrastables',
    'laboratorio.prensa.trust.titulo': 'Indicador del Trust Project · {indicador}',
    'laboratorio.prensa.trust.titulo.sinComprobar':
      'Indicador del Trust Project · {indicador} · sin comprobar: {motivo}',
    'laboratorio.prensa.trust.sinComprobar': ' · sin comprobar',
    'laboratorio.prensa.trust.sinComprobar.municipalSourceMatch':
      'ninguna afirmación de este titular se ha cotejado con los datos municipales',
    'laboratorio.prensa.trust.sinComprobar.corroboratedAcrossOutlets':
      'no se ha encontrado esta historia en otro medio independiente. El agrupado por título no reconoce la misma noticia contada con otras palabras o en la otra lengua, así que no encontrarla no quiere decir que no la haya; una nota de prensa de una administración no cuenta como otro medio',
    'laboratorio.prensa.trust.sinComprobar.factualClaimsPresent':
      'este titular no tiene un resultado del extractor: no ha pasado por él, el modelo no respondió o sus afirmaciones no se publican',
    'laboratorio.prensa.trust.sinComprobar.otro': 'no hay dato',
    'laboratorio.prensa.medios.eyebrow': 'Cobertura de comprobación',
    'laboratorio.prensa.medios.titulo': 'Medios monitorizados (últimos 30 días)',
    'laboratorio.prensa.medios.vacio':
      'Sin medios con suficiente cobertura para una tabla de fiabilidad.',
    'laboratorio.prensa.medios.aria': 'Cobertura de comprobación por medio',
    'laboratorio.prensa.medios.col.medio': 'Medio',
    'laboratorio.prensa.medios.col.articulos': 'Artículos',
    'laboratorio.prensa.medios.col.verificado': 'Verificado',
    'laboratorio.prensa.medios.col.discrepa': 'Discrepa',
    'laboratorio.prensa.medios.oficial.title':
      'Fuente institucional: notas de prensa de una administración',
    'laboratorio.prensa.medios.cotejadas.una': '{v} de {n} cotejada',
    'laboratorio.prensa.medios.cotejadas': '{v} de {n} cotejadas',
    'laboratorio.prensa.medios.sinCotejar': '{n} sin cotejar',
    'laboratorio.prensa.medios.resto': 'y {medios} · {articulos}',
    'laboratorio.prensa.medios.resto.medio.uno': '{n} medio más',
    'laboratorio.prensa.medios.resto.medio': '{n} medios más',
    'laboratorio.prensa.medios.verPrimeros': 'Ver sólo los {n} primeros',
    'laboratorio.prensa.medios.verTodos': 'Ver los {n} medios',
    'laboratorio.prensa.lagunas.eyebrow': 'Lagunas de cobertura',
    'laboratorio.prensa.lagunas.titulo': 'Lo que la prensa local no está siguiendo',
    'laboratorio.prensa.lagunas.regla':
      'Un punto del pleno o una promesa cuenta como seguido si un titular de un medio independiente comparte con su título al menos dos palabras significativas; el nombre del municipio, las fórmulas de trámite, las notas de prensa de una administración y los anuncios no cuentan.',
    'laboratorio.prensa.lagunas.cruzados':
      'Se han cruzado {titulares} de medios independientes de los últimos {dias} días —sin anuncios ni notas de prensa oficiales— con {asuntos}.',
    'laboratorio.prensa.lagunas.tramites.uno':
      '{n} punto del orden del día es un trámite (acta anterior, relación de resoluciones, ruegos y preguntas) y no se examina.',
    'laboratorio.prensa.lagunas.tramites':
      '{n} puntos del orden del día son trámites (acta anterior, relación de resoluciones, ruegos y preguntas) y no se examinan.',
    'laboratorio.prensa.lagunas.otrasPalabras':
      'Una noticia contada con otras palabras, o en valenciano, puede salir aquí como laguna.',
    'laboratorio.prensa.lagunas.sinCandidatos':
      'No hubo plenos ni promesas nuevas en los últimos 14 días, así que no hay nada que comparar con la cobertura.',
    'laboratorio.prensa.lagunas.sinLagunas': 'Sin lagunas detectadas en los últimos 14 días.',
    'laboratorio.prensa.lagunas.pleno': 'Pleno',
    'laboratorio.prensa.lagunas.promesa': 'Promesa',
    'laboratorio.prensa.lagunas.mas': '+{n} más',
    'laboratorio.prensa.factcheck.eyebrow': 'Verificaciones externas',
    'laboratorio.prensa.factcheck.titulo': 'Fact-checkers terceros',
    'laboratorio.prensa.factcheck.ultima': ' Última consulta: {fecha}.',
    'laboratorio.prensa.factcheck.mas': '+{n} verificaciones más',
    'laboratorio.prensa.hallazgos.firmados.uno': '{n} firmado',
    'laboratorio.prensa.hallazgos.firmados': '{n} firmados',
    'laboratorio.prensa.hallazgos.automaticos.uno': '{n} automático',
    'laboratorio.prensa.hallazgos.automaticos': '{n} automáticos',
    'laboratorio.prensa.hallazgos.lotes.uno': '{n} hallazgo sin revisión humana',
    'laboratorio.prensa.hallazgos.lotes': '{n} hallazgos sin revisión humana',
    'laboratorio.prensa.hallazgos.automatico': 'Automático, sin revisión humana',
    'laboratorio.prensa.hallazgos.firmado': 'Firmado por una persona curadora',
    'laboratorio.prensa.hallazgos.veces': ' · publicado {n} veces desde el {fecha}',
    'laboratorio.prensa.hallazgos.mas': '+{n} hallazgos más',
    'laboratorio.prensa.politica':
      '**Política editorial.** Los veredictos verificado/discrepa contrastan datos municipales públicos contra las afirmaciones del medio citado. Nunca atribuimos opinión a periodistas individuales; sólo a la línea institucional del medio. {enlace}',
    'laboratorio.prensa.politica.enlace': 'Leer metodología →',
    // Las cuentas con su plural, para la prosa de press-lab.js.
    'laboratorio.prensa.n.titular.uno': '{n} titular',
    'laboratorio.prensa.n.titular': '{n} titulares',
    'laboratorio.prensa.n.titularMonitorizado.uno': '{n} titular monitorizado',
    'laboratorio.prensa.n.titularMonitorizado': '{n} titulares monitorizados',
    'laboratorio.prensa.n.afirmacion.uno': '{n} afirmación',
    'laboratorio.prensa.n.afirmacion': '{n} afirmaciones',
    'laboratorio.prensa.n.articulo.uno': '{n} artículo',
    'laboratorio.prensa.n.articulo': '{n} artículos',
    'laboratorio.prensa.n.asunto.uno': '{n} asunto',
    'laboratorio.prensa.n.asunto': '{n} asuntos',
    'laboratorio.prensa.enumera': '{lista} y {ultimo}',
    // La frase de cada tarjeta sin afirmaciones, por desenlace del extractor.
    'laboratorio.prensa.libro.extraido':
      'El extractor sacó afirmaciones de este titular, pero el filtro editorial de esta página no publica ninguna.',
    'laboratorio.prensa.libro.descartado-en-triaje':
      'El extractor leyó el titular y no vio nada que contrastar; el cuerpo no se llegó a leer. No es lo mismo que no lo tenga.',
    'laboratorio.prensa.libro.sin-afirmaciones':
      'El extractor revisó este titular y no sacó ninguna afirmación. No es lo mismo que no las tenga.',
    'laboratorio.prensa.libro.llm-no-disponible':
      'El extractor no pudo procesarlo: el modelo no respondió. Se reintentará.',
    'laboratorio.prensa.libro.nuncaVisto': 'Este titular aún no ha pasado por el extractor.',
    // El aviso cuando nada se ha resuelto (`avisoSinVeredicto`).
    'laboratorio.prensa.aviso.pendiente.titulo': 'Extracción pendiente.',
    'laboratorio.prensa.aviso.pendiente.texto':
      'Se están monitorizando {titulares}, pero todavía no se ha extraído ninguna afirmación de ellos, así que las tasas no tienen nada que medir.',
    'laboratorio.prensa.aviso.tasas':
      'Por eso no hay tasa de discrepancia —no hay nada resuelto entre lo que dividir— y la de verificación marca el 0 % que le corresponde.',
    'laboratorio.prensa.aviso.extraidas': '{afirmaciones} de {articulos}',
    'laboratorio.prensa.aviso.cotejo': 'Se han extraído {extraidas}, {cotejo}.',
    'laboratorio.prensa.aviso.parcial.titulo': 'Nada resuelto todavía.',
    'laboratorio.prensa.aviso.parcial.texto':
      '{cotejo} Ninguna ha quedado confirmada ni desmentida: {parciales}, y una coincidencia parcial no cuenta como resuelta. {tasas}',
    'laboratorio.prensa.aviso.sinVeredictos.titulo': 'Sin veredictos todavía.',
    'laboratorio.prensa.aviso.sinVeredictos.texto':
      '{cotejo} Ninguna ha llegado a un veredicto que la confirme o la desmienta. {tasas}',
    'laboratorio.prensa.parcialesMarcadas':
      'el verificador ha marcado {n} como «{etiqueta}» (datos relacionados, pero no idénticos)',
    'laboratorio.prensa.cotejo.ninguna': 'pero ninguna se ha cotejado todavía con ningún dato',
    'laboratorio.prensa.cotejo.municipales': '{n} con datos municipales',
    'laboratorio.prensa.cotejo.soloPromesas': '{n} sólo con el catálogo de promesas',
    'laboratorio.prensa.cotejo.otras': '{n} sólo con fuentes que no son municipales',
    'laboratorio.prensa.cotejo.frase': 'y de ellas se han cotejado {cuantas} —{desglose}—',
    'laboratorio.prensa.cotejo.todas': 'todas',
    'laboratorio.prensa.cotejo.resto.una': '; la otra no se ha buscado en ningún dato',
    'laboratorio.prensa.cotejo.resto': '; las otras {n} no se han buscado en ningún dato',
    // La entradilla: cuántas afirmaciones llegan a un veredicto (`fraseVeredictos`).
    'laboratorio.prensa.veredictos.sinAfirmaciones':
      'Todavía no hay afirmaciones analizadas; cuando las haya, aquí abajo saldrán las tasas que dicen cuántas llegan a un veredicto.',
    'laboratorio.prensa.veredictos.cola': 'no cuentan una coincidencia parcial como resuelta.',
    'laboratorio.prensa.veredictos.parcialSinResueltas':
      'Por ahora ninguna ha quedado confirmada ni desmentida: {parciales}, y la tasa de aquí abajo no cuenta una coincidencia parcial como resuelta.',
    'laboratorio.prensa.veredictos.parcialConResueltas':
      'De {afirmaciones}, {resueltas} y {parciales}. Las tasas de aquí abajo dicen en qué sentido, y {cola}',
    'laboratorio.prensa.veredictos.resueltas.una': '{n} ha quedado confirmada o desmentida',
    'laboratorio.prensa.veredictos.resueltas': '{n} han quedado confirmadas o desmentidas',
    'laboratorio.prensa.veredictos.ninguna':
      'Por ahora ninguna ha llegado a un veredicto que la confirme o la desmienta, y así lo dice la tasa de aquí abajo.',
    'laboratorio.prensa.veredictos.todas':
      'Todas han llegado a un veredicto; las tasas de aquí abajo dicen en qué sentido.',
    'laboratorio.prensa.veredictos.mitad':
      'La mitad llega a un veredicto y la otra mitad vuelve sin nada que la confirme ni la desmienta: las tasas de aquí abajo lo detallan.',
    'laboratorio.prensa.veredictos.mayoriaSin':
      'La mayoría vuelve sin nada que las confirme ni las desmienta: las tasas de aquí abajo dicen cuántas llegaron a un veredicto.',
    'laboratorio.prensa.veredictos.mayoriaCon':
      'La mayoría llega a un veredicto: las tasas de aquí abajo dicen cuántas, y en qué sentido.',
    // El carril de verificaciones externas (`fraseFactcheck`).
    'laboratorio.prensa.factcheck.noConsta':
      'No consta qué fuentes de verificación se consultaron: la última pasada no lo registró, así que una lista vacía aquí no dice nada.',
    'laboratorio.prensa.factcheck.ninguna':
      'No se pudo consultar ninguna de las {n} fuentes de verificación ({caidas}): que aquí no aparezca ninguna no quiere decir que no las haya.',
    'laboratorio.prensa.factcheck.sinMotivo': 'sin motivo registrado',
    'laboratorio.prensa.factcheck.unica': 'Se consultó la única fuente, {nombres}',
    'laboratorio.prensa.factcheck.todas': 'Se consultaron las {n} fuentes —{nombres}—',
    'laboratorio.prensa.factcheck.algunas': 'Se consultaron {ok} de {n} fuentes —{nombres}—',
    'laboratorio.prensa.factcheck.sinRevisiones.una': 'no devolvió ninguna revisión',
    'laboratorio.prensa.factcheck.sinRevisiones': 'no devolvieron ninguna revisión',
    'laboratorio.prensa.factcheck.examinadas.una': '{n} revisión examinada',
    'laboratorio.prensa.factcheck.examinadas': '{n} revisiones examinadas',
    'laboratorio.prensa.factcheck.ningunaSobre': 'ninguna sobre Riba-roja de Túria',
    'laboratorio.prensa.factcheck.sobre': '{n} sobre Riba-roja de Túria',
    'laboratorio.prensa.factcheck.fallo':
      ' {fuente} no se pudo consultar ({motivo}): lo que haya publicado no se ha mirado.',
    // El puente entre la tabla por medio y «Titulares monitorizados» (`puenteTablaMedios`).
    'laboratorio.prensa.puente.todos.uno': 'La tabla cuenta el único titular monitorizado.',
    'laboratorio.prensa.puente.todos': 'La tabla cuenta los {titulares}.',
    'laboratorio.prensa.puente.fuera':
      'La tabla cuenta {titulares} del feed: los {monitorizados} monitorizados menos {fuera} en el feed, que no entran en ella.',
    'laboratorio.prensa.puente.fuera.uno': '1 que ya no está',
    'laboratorio.prensa.puente.fuera.varios': '{n} que ya no están',
    'laboratorio.prensa.puente.distinto':
      'La tabla suma {titulares} del feed, contados en la última pasada; el recuento de arriba, {monitorizados}, se hace al abrir la página con su propia ventana de 30 días{fuera}',
    'laboratorio.prensa.puente.distinto.fuera': ' e incluye {n} fuera del feed.',
    'laboratorio.prensa.cadencia':
      'La extracción y el cotejo de afirmaciones, las síntesis y los hallazgos automáticos se hacen una vez por semana, los lunes, o a mano; los indicadores de cada titular, la triangulación y las lagunas de cobertura se recalculan cada noche con los titulares nuevos.',
    'nav.desc.curator': 'Mesa de curación (sólo en desarrollo)',
    'nav.desc.despiece': 'De dónde sale cada dato (sólo en desarrollo)',
    'secciones.indice': 'Índice',
    'secciones.indice.titulo': 'Todas las secciones',
    'secciones.queja': 'Poner una queja',
    'secciones.queja.nota': '(abre Telegram en otra pestaña)',

    // Reportajes (índice de piezas long-form)
    'reportajes.eyebrow': 'CivicPulse · investigaciones de datos',
    'reportajes.title': 'Reportajes',
    'reportajes.intro':
      'Piezas largas a partir del registro público: cifras congeladas en el momento de la publicación y cada afirmación con su fuente.',
    'reportajes.read': 'Leer el reportaje →',
    // El armazón de cada pieza (components/reportajes/Pieza.jsx): el índice de
    // apartados, leído de sus encabezados, y el pie con las demás piezas.
    'reportajes.indice': 'En esta pieza',
    'reportajes.indice.apartados': '{n} apartados',
    'reportajes.mas': 'Más reportajes',
    // «Lo que hemos encontrado» (ClavesPieza.jsx): las claves de cada pieza.
    'reportajes.claves.titulo': 'Lo que hemos encontrado',
    'reportajes.claves.irA': 'Ir al apartado {num}, que lo cuenta',
    'reportajes.claves.enFicha': 'Entre lo que hemos encontrado',
    'reportajes.lectura': '{n} min de lectura',
    'reportajes.todos': 'Todos los reportajes →',
    // «Pídelo tú» (components/reportajes/SolicitudLector.jsx): el escrito de
    // acceso con las preguntas de una pieza que el proyecto aún no ha
    // registrado. Sólo la interfaz se traduce; el escrito va en castellano.
    'reportajes.solicitud.titulo': 'Estas preguntas puedes hacerlas tú',
    'reportajes.solicitud.explica':
      'Cualquier persona puede pedir esta información al Ayuntamiento, sin explicar para qué (arts. 12 y 17 de la Ley 19/2013). El botón copia un escrito listo para pegar: rellena tus datos donde están los corchetes. Se presenta identificándote en la sede electrónica (con certificado digital u otro medio que admita) o en el Registro de Entrada. El Ayuntamiento tiene un mes para resolver, ampliable a otro si lo justifica el volumen o la complejidad y te lo notifica; el plazo cuenta desde que la recibe el órgano que debe resolverla (art. 20.1). Si te contesta, puedes enviarnos la resolución, con tus datos de identificación tachados, a {correo}; sólo se publica después de que la revise quien mantiene el proyecto, y nunca con tus datos.',
    // La línea de las que no van: la cifra y, detrás, una frase por cada clase
    // de motivo que se da en ESA pieza (src/lib/solicitud-apartadas.js).
    'reportajes.solicitud.parcial': 'El escrito recoge {n} de las {total} preguntas.',
    'reportajes.solicitud.parcial.noInformativa':
      'Quedan fuera las que piden una valoración o una intención, o parten de una afirmación de esta pieza, que en un escrito que firmas tú sería tuya.',
    'reportajes.solicitud.parcial.yaPedida':
      'Las que este proyecto ya ha pedido en otro reportaje no van, para no duplicar esa solicitud.',
    'reportajes.solicitud.copiar': 'Copiar texto de la solicitud',
    'reportajes.solicitud.copiado': 'Copiado',
    'reportajes.solicitud.noCopiado':
      'No se ha podido copiar: el texto está debajo, para seleccionarlo a mano.',
    'reportajes.solicitud.ver': 'Ver el texto completo',

    // Empleo (ofertas de empleo · Agència de Col·locació)
    'empleo.eyebrow': 'Agència de Col·locació · ADL',
    'empleo.title': 'Ofertas de empleo',
    'empleo.intro':
      'Ofertas activas publicadas por la Agència de Col·locació (ADL) del Ayuntamiento de Riba-roja de Túria. La agencia intermedia empleo para toda la comarca, así que incluye puestos fuera del municipio.',
    'empleo.openOffers': 'ofertas abiertas',
    'empleo.closingSoon': 'cierran pronto',
    'empleo.searchPlaceholder': 'Buscar por puesto, código o localidad…',
    'empleo.ribaOnly': 'Solo Riba-roja',
    'empleo.sortBy': 'Ordenar por',
    'empleo.sortDeadline': 'Cierre de inscripción',
    'empleo.sortPublished': 'Fecha de publicación',
    'empleo.error': 'No se pudieron cargar las ofertas.',
    'empleo.empty': 'No hay ofertas que coincidan con el filtro.',
    'empleo.sourceNote':
      'Fuente: ribaocupacio.portalemp.com (Agència de Col·locació · Ajuntament de Riba-roja de Túria). La inscripción se realiza en el portal oficial.',
    'empleo.closed': 'Cerrada',
    'empleo.closesToday': 'Cierra hoy',
    'empleo.closesIn': 'Cierra en',
    'empleo.days': 'días',
    // Empleo v2 — stats + filters + pagination
    'empleo.kpi.offers': 'Ofertas abiertas',
    'empleo.kpi.positions': 'Puestos ofertados',
    'empleo.kpi.inRiba': 'En Riba-roja',
    // La fecha de la tarjeta va ROTULADA. Desnuda, y con una píldora «Cierra en
    // 3 días» justo encima, se lee como el plazo: `ING climatización y frio
    // industrial` se publicó el 24-05-2026 y cierra el 24-09-2026, y la tarjeta
    // enseñaba «Cierra en 3 días» sobre «24 may 2026».
    'empleo.card.publicada': 'publicada {fecha}',
    'empleo.kpi.closing': 'Cierran ≤14 días',
    'empleo.kpi.sinFiltro': '{n} sin filtro',
    'empleo.kpi.ofShown': 'de {n} mostradas',
    'empleo.kpi.vehicle': 'Piden vehículo propio',
    'empleo.card.vehiculo': 'Pide vehículo propio',
    // La lectura vecinal de /empleo: una frase y la lista (Empleo.jsx, FraseEmpleo).
    'empleo.frase.titulo': 'En breve',
    'empleo.frase.ninguna': 'Ahora mismo no hay ofertas abiertas.',
    'empleo.frase.abiertas': 'Hay {n} ofertas abiertas.',
    'empleo.frase.abiertas.una': 'Hay una oferta abierta.',
    'empleo.frase.abiertasDe': 'Hay {n} ofertas abiertas de las {total} que publica la agencia.',
    'empleo.frase.abiertasDe.una': 'Hay una oferta abierta de las {total} que publica la agencia.',
    'empleo.frase.enRiba': '{n} son para trabajar en Riba-roja.',
    'empleo.frase.enRiba.una': 'Una es para trabajar en Riba-roja.',
    'empleo.frase.enRiba.ninguna': 'Ninguna es para trabajar en Riba-roja.',
    'empleo.frase.cierran': '{n} cierran en los próximos {dias} días.',
    'empleo.frase.cierran.una': 'Una cierra en los próximos {dias} días.',
    'empleo.seccion.cifras': 'Las ofertas en cifras',
    'empleo.chart.byMonth': 'Ofertas por mes',
    'empleo.chart.byContract': 'Tipo de contrato',
    'empleo.chart.byMunicipio': 'Dónde',
    'empleo.stats.thin': 'Pocos datos',
    // Dos cosas, y la segunda es la que cuadra la página: cuántas quedan fuera
    // del gráfico, y cuántas de ésas cuenta el KPI «En Riba-roja», que lee la
    // localidad del listado y no la ficha. Con las dos, 26 + 12 = 38 se puede
    // seguir; sin la segunda, el lector tiene que adivinar.
    'empleo.chart.coverage':
      '{n} ofertas no traen municipio en su ficha y quedan fuera de este gráfico',
    'empleo.chart.coverage.enRiba':
      ' — de ellas, {enRiba} sí dicen Riba-roja de Túria en el listado, y son las que el recuento de arriba suma y este gráfico no',
    'empleo.filterMunicipio': 'Municipio',
    'empleo.allMunicipios': 'Todos los municipios',
    'empleo.filterContract': 'Tipo de contrato',
    'empleo.allContracts': 'Todos los contratos',
    'empleo.filterJornada': 'Jornada',
    'empleo.allJornadas': 'Toda jornada',
    'empleo.jornadaFull': 'Completa',
    'empleo.jornadaPart': 'Parcial',
    'empleo.filterClosing': 'Cierre',
    'empleo.closingAll': 'Cualquier cierre',
    'empleo.closingWeek': 'Cierra esta semana',
    'empleo.closingMonth': 'Cierra este mes',
    'empleo.results': 'ofertas',
    'empleo.clearFilters': 'Limpiar filtros',
    'empleo.prev': 'Anterior',
    'empleo.next': 'Siguiente',
    'empleo.page': 'Página',
    'empleo.card.positions': 'puestos',
    'empleo.card.occ': 'Ocupación:',
    'empleo.card.exp': 'Exp.',
    'empleo.card.more': 'Ver más',
    'empleo.card.less': 'Ver menos',
    'empleo.rss': 'Feed RSS de nuevas ofertas',
    'empleo.showMap': 'Ver mapa de ofertas ▾',
    'empleo.hideMap': 'Ocultar mapa ▴',
    'empleo.mapEmpty': 'Sin ofertas localizables en el filtro actual',
    'empleo.back': 'Volver a ofertas',
    'empleo.published': 'Publicada',
    'empleo.deadline': 'Fin inscripción',
    'empleo.workplace': 'Lugar de trabajo',
    'empleo.positions': 'Nº de puestos',
    'empleo.applyCta': 'Inscribirse en el portal',
    'empleoDetail.notFound':
      'Esta oferta ya no está disponible o ha cerrado su plazo de inscripción. Vuelve al listado para ver las ofertas abiertas.',
    'empleoDetail.section': 'Ficha',
    'empleoDetail.generalData': 'Datos generales',
    'empleoDetail.requested': 'Perfil',
    'empleoDetail.occupations': 'Ocupaciones solicitadas',
    'empleoDetail.experience': 'Experiencia',
    'empleoDetail.noDetail': 'Sin ficha detallada disponible para esta oferta.',

    // Topbar
    'topbar.search': 'Buscar quejas, cargos, plenos…',
    'topbar.menu.aria': 'Abrir menú',

    // Sidebar
    'sidebar.footer.tag': 'Datos abiertos · código abierto',
    'sidebar.footer.legal': 'Aviso legal',
    'sidebar.footer.method': 'Metodología',

    // Tweaks
    'tweaks.title': 'Ajustes',
    'tweaks.close': 'cerrar',
    'tweaks.density.label': 'Densidad',
    'tweaks.density.compact': 'Compacta',
    'tweaks.density.comfortable': 'Cómoda',
    'tweaks.density.spacious': 'Espaciosa',
    'tweaks.dark': 'Modo oscuro',
    'tweaks.lang.label': 'Idioma',
    'tweaks.lang.es': 'Español',
    'tweaks.lang.ca': 'Valencià',
    'tweaks.open.aria': 'Ajustes',

    // Map (landing interactive layers)
    'map.layers.title': 'Capas del mapa',
    'map.layer.money': 'Contratos situados',
    'map.layer.obras': 'Obras 2019–2024',
    'map.layer.poi': 'Servicios',
    'map.layer.quejas': 'Quejas',
    'map.layer.flood': 'Riesgo inundación',
    'map.layer.incendios': 'Incendios forestales',
    'map.quejas.title': 'Quejas por barrio',
    'map.quejas.crit': 'silencio alto',
    'map.quejas.warn': 'silencio moderado',
    'map.quejas.ok': 'mayoría resueltas',
    'map.quejas.civic': 'en curso',
    'map.quejas.radius': 'radio ∝ nº de quejas',
    'map.quejas.cobertura': 'sobre {q} queja(s) en {b} barrio(s)',
    'map.quejas.escalaParcial': 'los demás niveles de la escala no se dan hoy',
    // Con quejas fuera del mapa —sin barrio, como las del casco—, la cifra de lo
    // pintado se da sobre la de las publicadas (QuejasLegend, coberturaDeBarrios).
    'map.quejas.coberturaDe': 'sobre {q} de {p} quejas, en {b} barrio(s)',
    'map.quejas.sinBarrio': 'el resto, sin barrio',
    'map.estacion.terminal': 'Terminus',
    'map.estacion.aprox': 'aprox',
    'map.estacion.sinTrenes': 'Este horario no trae trenes aquí ni hoy ni mañana.',
    'map.estacion.verEnMetrovalencia': 'ver horario en metrovalencia.es',
    'map.estacion.aproximado': 'Línea {linea} — horario aproximado (cada {min} min).',
    'map.estacion.linea': 'Línea {linea} — Metrovalencia (FGV).',
    'map.estacion.estimacion': 'Estimación a partir de fgv.es',
    'map.estacion.oficialLinea': 'Horario oficial {linea} →',
    'map.estacion.adif':
      'Estación sobre la línea de Adif (ferrocarril convencional). No forma parte de L9 Metrovalencia.',
    'map.estacion.adifOperador': 'Adif · Red convencional',
    'map.estacion.renfe': 'Horarios Renfe Cercanías València →',
    'map.estacion.redHorarios': 'Ver horarios en metrovalencia.es →',
    'map.money.title': 'Contratos situados',
    'map.money.dana': 'Solo DANA',
    'map.money.obras': 'Solo obras',
    // Neutras y compartidas: las usan el deslizador del dinero Y el de
    // incendios. Cuando decían «del gasto», el botón de incendios lo decía
    // también a quien usa lector de pantalla.
    'map.timeline.play': 'Reproducir la línea de tiempo',
    'map.timeline.pause': 'Pausar la línea de tiempo',
    // «obra acumulada» decía el rótulo, y la capa pinta TODO el gasto situado:
    // el filtro «Solo obras» nace apagado. La obra es una parte pequeña del
    // importe que la línea de debajo pone como denominador, y el trozo situado
    // tampoco es todo obra: entre los contratos con chincheta hay servicios y
    // suministros. Ni el numerador ni el denominador lo eran. Neutral en tipo,
    // como el título del propio panel («Gasto situado»), que vale igual con el
    // filtro puesto que sin él.
    'map.money.accum': 'adjudicado acumulado',
    'map.money.detalle': 'Detalle',
    // `{periodo}` lleva el paréntesis con los años del total, o nada: el periodo
    // del denominador va en la misma frase que la cifra (MoneyCoverage.jsx).
    'map.money.deCada100': 'El mapa sólo sitúa {n} de cada 100 € de contratos{periodo}.',
    // La misma cobertura, exacta, en el `title` de la frase de arriba.
    'map.money.exacta': '{situado} situados de {total} adjudicados{periodo} · {pct} %',
    'map.money.menosDeUno': 'menos de 1',
    // «Un único lugar, o lugares uno dentro de otro»: la regla de
    // `resolveUnambiguousPlace`. Y no más largo que la versión anterior: a 375 px
    // el panel crece hacia arriba y ya roza la franja «Directo».
    'map.money.coverage':
      'Sólo los contratos cuyo título nombra un único lugar, o lugares uno dentro de otro. El resto es sobre todo servicios de ámbito municipal —la concesión del agua, la recogida de residuos, la limpieza viaria— adjudicados por todo su plazo.',
    'map.poi.title': 'Servicios públicos',
    'map.poi.source': 'OpenStreetMap · datos abiertos',
    'map.flood.title': 'Riesgo de inundación',
    'map.flood.loading': 'cargando tramas…',
    'map.flood.error': 'el servicio del ICV no responde ahora mismo',
    'map.incendios.title': 'Incendios forestales',
    'map.incendios.serie': 'Serie de incendios',
    'map.incendios.sinIncendios': 'sin incendios',
    'map.incendios.acumulados': '{n} incendios acumulados desde {desde}',
    'map.incendios.tono.reciente': '−10 años',
    'map.incendios.tono.medio': '10-20',
    'map.incendios.tono.antiguo': '+20 años',
    'map.incendios.causaTitulo': 'Causa según el parte',
    'map.incendios.sobre': 'Sobre {n} partes con causa determinada',
    'map.incendios.noConsta': '; en otros {n} no consta',
    'map.incendios.resumen': '{n} incendios · {desde}–{hasta} · {ha} ha',
    'map.incendios.superficie':
      'La superficie es la de cada incendio completo, no sólo la parte que ardió dentro del término.',
    'map.incendios.cartografia.meses':
      'La cartografía del ICV llega a {hasta}: de los últimos meses no hay perímetros dibujados, ni constancia aquí de si hubo incendios.',
    'map.incendios.cartografia.anios':
      'La cartografía del ICV llega a {hasta}: de los últimos {n} años no hay perímetros dibujados, ni constancia aquí de si hubo incendios.',
    'map.incendios.fueraDelTermino.uno':
      'Otro incendio ({ha} ha) consta a nombre de Riba-roja pero la Generalitat lo dibuja fuera del término, así que no se pinta.',
    'map.incendios.fueraDelTermino.varios':
      'Otros {n} incendios ({ha} ha) constan a nombre de Riba-roja pero la Generalitat los dibuja fuera del término, así que no se pintan.',
    'map.incendios.contratosSinSituar':
      'El ayuntamiento tiene {n} contratos que hablan de incendios y ninguno se puede situar en el mapa: la prevención se contrata para todo el municipio y no nombra ningún paraje.',
    'map.poi.categoria.educacion': 'Educación',
    'map.poi.categoria.salud': 'Salud',
    'map.poi.categoria.verde': 'Zonas verdes',
    'map.poi.categoria.deporte': 'Deporte',
    'map.poi.categoria.cultura': 'Cultura',
    // «por zona» decía, y la capa son chinchetas: un punto por lugar nombrado en
    // el título (`placeAmountsAt`), no las zonas del mapa de /presupuesto.
    'map.money.slider': 'Línea de tiempo de los contratos situados en el mapa',
    'map.eventos.hoy': 'HOY EN RIBA-ROJA',
    'map.eventos.manana': 'MAÑANA EN RIBA-ROJA',
    'map.eventos.participa': 'participa ›',
    'participa.tipo.activity': 'Actividad',
    'participa.tipo.survey': 'Encuesta',
    'participa.tipo.other': 'Aviso',
    'participa.tipo.desconocido': 'Participación',
    'tiempo.ahora': 'ahora',
    'tiempo.haceMin': 'hace {n} min',
    'tiempo.haceHoras': 'hace {n} h',
    'tiempo.haceDias': 'hace {n} d',
    'contrato.relacion.zonaYMateria': 'misma zona y materia',
    'contrato.relacion.zona': 'misma zona',
    'contrato.relacion.materiaYFechas': 'misma materia y fechas próximas',
    'pleno.tipo.ordinario': 'Ordinario',
    'pleno.tipo.extraordinario': 'Extraordinario',
    'pleno.tipo.urgente': 'Urgente',
    'pleno.tipo.otro': 'Otro',
    'map.flood.nota':
      'Zonas oficiales de peligrosidad · {fuente} (Generalitat Valenciana / ICV). Tonos más intensos = mayor riesgo.',

    // Globos y rótulos flotantes del mapa. Estaban escritos a mano en cada
    // componente y la portada valenciana los pintaba en castellano; cada valor es
    // el texto exacto que ya pintaba su componente. «Población», «Quejas
    // ciudadanas», «días» y los tonos de salud no se repiten aquí: reutilizan
    // `eficiencia.pares.poblacion`, `quejas.title`, `empleo.days` y
    // `map.quejas.crit|warn|ok|civic`. Una frase, una traducción.
    'map.barrio.habitantes': '{n} hab.',
    'map.barrio.osm': 'Barrio OSM',
    // «Inversión situada» decía, y la zona suma todo contrato cuyo título nombra
    // el barrio: obra, servicio o suministro. El importe es el de adjudicación
    // sin IVA, los mismos euros que /quejas rotula `quejas.cruce.col.adjudicado`
    // (tests/components/barrio-adjudicado-situado.test.jsx).
    'map.barrio.adjudicado': 'Adjudicado situado',
    'map.barrio.danaIncluida': 'incluye {importe} recuperación DANA',
    'map.barrio.sinContratos': 'sin contratos cuyo título nombre el barrio',
    'map.barrio.sinQuejas': 'sin quejas de vecinos',
    // Un nombre que se escribe igual en los dos idiomas («licitador», «adj.»,
    // «Causa») va solo en su nodo de texto: pegado a una cifra dentro de una
    // plantilla, tests/components/mapa-valencia.test.jsx no podría distinguirlo
    // de un rótulo sin traducir.
    // Contratos, no «obras»: decían «obra»/«obras», y la chincheta, su ficha y la
    // del barrio cuentan todo contrato cuyo título nombra el sitio, sea obra,
    // servicio o suministro (tests/components/pin-cuenta-contratos.test.jsx).
    // /presupuesto lo arregló el 17-09-2026 con `presupuesto.gasto.contratos.*`.
    'map.contratos.uno': 'contrato',
    'map.contratos.varios': 'contratos',
    'map.quejas.una': '{n} queja',
    'map.quejas.varias': '{n} quejas',
    'map.lugar.street': 'Calle / camino',
    'map.lugar.poi': 'Equipamiento',
    'map.lugar.urbanizacion': 'Urbanización',
    'map.lugar.barrio': 'Barrio',
    'map.lugar.lote': 'Lote de: «{titulo}»',
    'map.lugar.fichaBarrio': 'Ficha del barrio: {barrio}',
    'map.lugar.fichasBarrio': 'Fichas de barrio:',
    'map.lugar.pie':
      'Solo contratos cuyo título nombra una calle, zona o equipamiento · PLACSP/TED',
    'map.incendio.deAnyo': 'Incendio de {anyo}',
    'map.incendio.superficie': 'superficie del incendio completo',
    'map.incendio.atribuido':
      'Atribuido por la Generalitat a {municipio}; su perímetro entra en Riba-roja.',
    'map.incendio.detectado': 'Detectado',
    'map.incendio.extinguido': 'Extinguido',
    'map.incendio.sinFecha': 'sin fecha en el parte',
    'map.incendio.causaRotulo': 'Causa',
    'map.incendio.causaNoConsta': 'no consta en el parte',
    'map.incendio.reparto': 'Reparto',
    'map.incendio.repartoHa': '{arbolada} ha arboladas · {noArbolada} ha no arboladas',
    'map.incendio.parte': 'Parte {id} · {fuente}',
    'map.incendio.otroTermino': 'consta en otro término',
    // Una clave por valor del enum `CAUSAS`, el centinela incluido: el globo y la
    // leyenda no lo pintan como causa, pero el enum lo trae.
    'map.incendio.causa.intencionado': 'Intencionado',
    'map.incendio.causa.negligencia': 'Negligencia o accidente',
    'map.incendio.causa.rayo': 'Rayo',
    'map.incendio.causa.sinClasificar': 'Sin determinar',
    'map.obra.adjudicado': 'adjudicado',
    'map.obra.previsto': 'previsto',
    'map.obra.inicio': 'inicio {fecha}',
    'map.obra.ejecucion': 'ejecución {fecha}',
    'map.obra.baja': 'baja {pct}%',
    'map.obra.meses': '{n} meses',
    'map.obra.verFicha': 'Ver ficha ↗',

    // La tarjeta de contrato: el globo de un pin de dinero y /presupuesto. Los
    // estados son el vocabulario de `src/scraper/tenders.ts`, y `STATUS_LABEL`
    // lee de aquí su castellano, así que el listado de /presupuesto pinta lo que
    // pintaba; por qué cada estado se llama como se llama está contado en
    // useTenders.js. Tipos y procedimientos son los de Gobierto, y
    // tests/i18n-mapa-enums.test.ts exige una clave por cada valor que traiga
    // tenders.json: de ahí `special_administrative`, que sólo sale en las
    // licitaciones.
    'contrato.adjudicatario': 'Adjudicatario:',
    'contrato.baja': 'Baja de adjudicación (adjudicación vs licitación)',
    'contrato.sinFecha': 'sin fecha',
    'contrato.licitador': 'licitador',
    'contrato.licitadores': 'licitadores',
    'contrato.importeLicitacion': 'importe de licitación',
    'contrato.situadoPor': 'situado por «{lugar}»',
    'contrato.quejasRelacionadas': 'Quejas ciudadanas relacionadas',
    'contrato.estado.awarded': 'Adjudicado',
    'contrato.estado.formalized': 'Formalizado',
    'contrato.estado.void': 'Desierto',
    'contrato.estado.revoked': 'Renuncia',
    'contrato.estado.abandoned': 'Desistido',
    'contrato.estado.withdrawn': 'Retirado',
    'contrato.estado.annulled': 'Anulado',
    'contrato.estado.provisionally_awarded': 'Provisional',
    'contrato.estado.in_progress': 'En curso',
    'contrato.estado.open': 'Abierto',
    'contrato.estado.evaluation': 'Valoración',
    'contrato.estado.pending': 'Pendiente',
    'contrato.estado.draft': 'Borrador',
    'contrato.estado.finalized': 'Finalizado',
    'contrato.estado.closed': 'Cerrado',
    'contrato.estado.unknown': 'Sin clasificar',
    'contrato.tipo.services': 'Servicios',
    'contrato.tipo.construction': 'Obras',
    'contrato.tipo.supplies': 'Suministros',
    'contrato.tipo.patrimonial': 'Patrimonial',
    'contrato.tipo.public_services_management': 'Gestión de servicios públicos',
    'contrato.tipo.special_administrative': 'Administrativo especial',
    'contrato.tipo.other': 'Otros',
    // La categoría con la que Gobierto publica cada contrato es un token en inglés
    // («architecture»), y la portada lo pintaba tal cual en los dos idiomas (#38).
    'contrato.categoria.construction': 'Construcción',
    'contrato.categoria.environment': 'Medio ambiente',
    'contrato.categoria.it': 'Informática',
    'contrato.categoria.health': 'Salud',
    'contrato.categoria.other': 'Otros',
    'contrato.categoria.transportation': 'Transporte',
    'contrato.categoria.architecture': 'Arquitectura',
    'contrato.categoria.culture': 'Cultura',
    'contrato.categoria.legal': 'Jurídico',
    'contrato.categoria.maintenance': 'Mantenimiento',
    'contrato.categoria.education': 'Educación',
    'contrato.categoria.catering': 'Restauración',
    'contrato.categoria.security': 'Seguridad',
    'contrato.categoria.industry': 'Industria',
    'contrato.categoria.energy': 'Energía',
    'contrato.categoria.agriculture': 'Agricultura',
    'contrato.categoria.textile': 'Textil',
    'contrato.categoria.real_estate': 'Inmobiliario',
    'contrato.categoria.audiovisual': 'Audiovisual',
    'contrato.categoria.furniture': 'Mobiliario',
    'contrato.categoria.print': 'Imprenta',
    'contrato.categoria.software': 'Software',
    'contrato.categoria.finance': 'Finanzas',
    'contrato.categoria.electrical': 'Material eléctrico',
    'contrato.categoria.telecom': 'Telecomunicaciones',
    'contrato.categoria.public_services': 'Servicios públicos',
    'contrato.procedimiento.open': 'Abierto',
    'contrato.procedimiento.open_simplified': 'Abierto simplificado',
    'contrato.procedimiento.restricted': 'Restringido',
    'contrato.procedimiento.negotiated_without_publicity': 'Negociado sin publicidad',
    'contrato.procedimiento.negotiated_with_publicity': 'Negociado con publicidad',
    'contrato.procedimiento.minor_contract': 'Contrato menor',
    'contrato.procedimiento.based_on_agreement': 'Basado en acuerdo marco',

    // Common
    'common.loading': 'Cargando…',
    'common.noData': 'Sin datos',
    'common.compartirWhatsApp': 'Compartir en WhatsApp',
    'compartir.etiqueta': 'Compartir',
    'compartir.telegram': 'Compartir en Telegram',
    'compartir.copiar': 'Copiar enlace',
    'compartir.copiado': 'Enlace copiado',
    'compartir.mas': 'Más opciones',
    'fallo.titulo': 'Esta página no se ha podido mostrar',
    'fallo.texto':
      'Suele pasar justo después de publicar una versión nueva de la web: la pestaña aún tenía la anterior. Recargar lo arregla casi siempre.',
    'fallo.recargar': 'Recargar la página',
    'fallo.portada': 'Ir a la portada',
    'dataAsOf.datos': 'Datos',
    'dataAsOf.sinFecha': 'sin fecha de generación',
    'paginacion.aria': 'Paginación del {etiqueta}',
    'paginacion.anterior.aria': 'Página anterior del {etiqueta}',
    'paginacion.siguiente.aria': 'Página siguiente del {etiqueta}',
    'paginacion.anterior': '← Anterior',
    'paginacion.siguiente': 'Siguiente →',

    // Declaraciones page (global verified-claim browse)
    'declaraciones.eyebrow': 'Verificación de declaraciones',
    'declaraciones.title': 'Declaraciones en pleno',
    'declaraciones.subtitle':
      'Lo dicho en los plenos municipales que un extractor automático detecta y la puerta editorial deja enseñar. El verificador sólo lo coteja con los datos abiertos publicados (PLACSP, BDNS, promesas electorales) cuando trae un importe en euros, cita una obra por su nombre o es una promesa. La atribución, cuando la hay, es a nivel de grupo. El veredicto de cada fila lo pone un proceso automático; si alguien lo cambió después, la tarjeta dice quién, o que no consta. Las declaraciones sin atribuir o sin datos se mantienen porque se han hecho, salvo lo que la puerta retiene, como toda acusación sin un dato que la respalde. Llevar una a un hallazgo no la saca de esa puerta, y la mayoría de los hallazgos los redactó un proceso automático que dejó de correr en noviembre de 2026; los nuevos los firma una persona, y cada ficha dice quién.',
    'declaraciones.stat.total': 'Total',
    'declaraciones.stat.conEvidencia': 'Cotejadas',
    'declaraciones.filter.verdict': 'Verdicto',
    'declaraciones.filter.bloc': 'Grupo',
    'declaraciones.filter.topic': 'Tema',
    'declaraciones.filter.todas': 'Todas',
    'declaraciones.filter.todos': 'Todos',
    'declaraciones.filter.conEvidencia': 'Cotejadas',
    'declaraciones.filter.atribuidas': 'Atribuidas',
    'declaraciones.filter.sinCorpus': 'Ningún comparador lanzado',
    'declaraciones.filter.comprobadoSinHallar': 'Comprobada, no aparece',
    'declaraciones.filter.noConsta': 'No consta qué se consultó',
    'declaraciones.filter.unEscano.uno':
      '{gruposUnEscano} tiene un escaño: etiquetar una declaración con su grupo señalaría a quien lo ocupa, así que sus declaraciones se publican sin grupo.',
    'declaraciones.filter.unEscano.varios':
      '{gruposUnEscano} tienen un escaño cada uno: etiquetar una declaración con su grupo señalaría a quien lo ocupa, así que sus declaraciones se publican sin grupo.',
    'declaraciones.filter.unEscano.porQue': 'Por qué',
    'declaraciones.split.titulo': 'Por qué «sin datos»',
    'declaraciones.split.cuerpo':
      'No es lo mismo haber comprobado y no encontrar nada que no haber lanzado ningún comparador. El verificador sólo lanza uno cuando la declaración trae un importe en euros, cuando cita una obra por su nombre o cuando es una promesa; a las demás no les lanza ninguno. Eso no dice nada sobre la declaración, ni que no haya datos con que contrastarla —para algunas los hay, como el padrón, el paro o las votaciones y actas de pleno—: dice que aún no tenemos el comparador. Y de las que no consta, una revisión posterior —de un modelo o de un curador— rehízo el veredicto sin dejar anotado contra qué lo cotejó, que tampoco es lo mismo.',
    'declaraciones.split.sinCorpus': 'sin ningún comparador lanzado',
    'declaraciones.split.comprobadoSinHallar': 'comprobadas, no aparecen',
    'declaraciones.split.noConsta': 'no consta qué se consultó',
    'declaraciones.search.placeholder': 'Buscar en el texto literal…',
    'declaraciones.matchCount': 'declaraciones coinciden con los filtros',
    'declaraciones.loadMore': 'Mostrar más',
    'declaraciones.empty': 'Ninguna declaración coincide con los filtros actuales.',

    // Page eyebrows + titles
    'cargos.eyebrow': 'Rendición de cuentas',
    'cargos.title': 'Cargos y departamentos',
    'plenos.eyebrow': 'Órganos de gobierno',
    'plenos.title': 'Plenos municipales',
    // «El último pleno», la lectura vecinal de /plenos (components/plenos/
    // EnBrevePlenos.jsx). «Para decidir» es lo que se llevó a votar, no lo que
    // se aprobó: el resultado sólo consta en las votaciones transcritas.
    'plenos.enBreve.titulo': 'El último pleno',
    'plenos.enBreve.intro':
      'De qué trató la última sesión, qué sabemos de sus votaciones y cuándo toca la próxima, en palabras llanas. El título literal de cada punto está en la página de la sesión.',
    'plenos.enBreve.saltar': 'Todas las sesiones ↓',
    'plenos.enBreve.tipo': 'pleno {tipo}',
    'plenos.enBreve.orden.pregunta': '¿Qué se llevó al último pleno?',
    'plenos.enBreve.orden.total': 'El orden del día tenía {n} puntos: {partes}.',
    'plenos.enBreve.orden.total.uno': 'El orden del día tenía un punto: {partes}.',
    // Las dos partes y el turno de ruegos llevan su entrada del glosario.
    'plenos.enBreve.parte.decidir': '{n} [[parteResolutiva|para decidir]]',
    'plenos.enBreve.parte.informes': '{n} [[dacionDeCuenta|informes (no se votan)]]',
    'plenos.enBreve.parte.informes.uno': '1 [[dacionDeCuenta|informe (no se vota)]]',
    'plenos.enBreve.parte.otros': '{n} sin parte en la convocatoria',
    'plenos.enBreve.parte.ruegos': 'el turno de [[ruegosYPreguntas|ruegos y preguntas]]',
    'plenos.enBreve.orden.decidir': 'Para decidir',
    'plenos.enBreve.orden.informes': 'Informes, que no se votan',
    'plenos.enBreve.orden.otros': 'Sin parte en la convocatoria',
    'plenos.enBreve.urgente': 'de urgencia',
    'plenos.enBreve.orden.ver': 'El orden del día literal, en la página de la sesión →',
    'plenos.enBreve.votos.pregunta': '¿Qué se votó?',
    'plenos.enBreve.votos.transcrita': 'votación transcrita',
    'plenos.enBreve.votos.transcritas': 'votaciones transcritas',
    'plenos.enBreve.votos.desenlace': 'Resultado: {lista}.',
    'plenos.enBreve.votos.aprobada': '1 aprobada',
    'plenos.enBreve.votos.aprobadas': '{n} aprobadas',
    'plenos.enBreve.votos.rechazada': '1 rechazada',
    'plenos.enBreve.votos.rechazadas': '{n} rechazadas',
    'plenos.enBreve.votos.otra': '1 retirada o aplazada',
    'plenos.enBreve.votos.otras': '{n} retiradas o aplazadas',
    'plenos.enBreve.votos.cobertura':
      'Tenemos votaciones transcritas de {n} de las {total} sesiones.',
    'plenos.enBreve.votos.reparto':
      'En {n} de ellas, quién votó qué sale de la transcripción automática del vídeo, sin cotejar con el acta.',
    'plenos.enBreve.votos.reparto.todas':
      'Quién votó qué sale de la transcripción automática del vídeo, sin cotejar con el acta.',
    'plenos.enBreve.video': 'Ver el vídeo de la sesión',
    'plenos.enBreve.votos.ver': 'Las votaciones, en la página de la sesión →',
    // «¿Cuándo es el próximo?» (scraper/proximo-pleno.ts): la regla es la del acta del
    // 7-07-2023, punto 8; la cuenta sale de las fechas; una fecha deducida, nunca.
    'plenos.enBreve.proximo.pregunta': '¿Cuándo es el próximo?',
    'plenos.enBreve.proximo.convocado': 'Ya está en el portal de sesiones del Ayuntamiento.',
    'plenos.enBreve.proximo.verSesion': 'La sesión, con su orden del día →',
    'plenos.enBreve.proximo.sinFecha': 'Todavía no tenemos su fecha.',
    'plenos.enBreve.proximo.regla':
      'Para este mandato, el Pleno acordó celebrar el ordinario el primer lunes de cada mes a las 17:30, salvo en agosto, y el lunes siguiente si es festivo. Las fechas de cada año las fijan los portavoces de los grupos.',
    'plenos.enBreve.proximo.cuenta':
      'De los {n} plenos ordinarios desde ese acuerdo, {lunes} fueron en lunes y {primer}, el primer lunes del mes.',
    'plenos.enBreve.proximo.cuenta.todos':
      'De los {n} plenos ordinarios desde ese acuerdo, todos fueron en lunes y {primer}, el primer lunes del mes.',
    'plenos.enBreve.proximo.verAcuerdo': 'El acuerdo, en el acta del {fecha} →',
    // El paso de la lectura vecinal a la experta (components/DivisorLecturas.jsx).
    'lecturas.divisor':
      'Hasta aquí, lo esencial. Debajo, todos los datos, para quien quiera comprobarlos.',
    // El pliegue de la lectura experta (components/Lecturas.jsx). Los títulos de
    // sección van con su página (`*.seccion.*`): son lo único que se ve de una
    // sección plegada, y no llevan cifras, que quedarían a la vista sin su
    // salvedad.
    'lecturas.indice': 'En esta página',
    'lecturas.indice.apartados': '{n} apartados',
    'lecturas.ver': 'Ver:',
    'lecturas.esencial': 'lo esencial',
    'lecturas.todo': 'todo',
    'plenos.indice.seccion.votosYDeclaraciones': 'Votaciones y declaraciones',
    'plenoDetail.seccion.cifras': 'La sesión en cifras',
    'quejas.seccion.publicadas': 'Las quejas publicadas',
    'quejas.seccion.bop': 'Anuncios del Ayuntamiento en el Boletín Oficial de la Provincia',
    // Las palabras de la sede que salen dentro de los títulos (moción, sin
    // dictaminar…): el título es literal y no admite marca, así que la tarjeta
    // del orden del día las nombra aparte, con su entrada del glosario.
    'plenos.vocabulario': 'Palabras de este orden del día: {lista}.',
    // «Los plenos del último año» (components/plenos/SesionesDelAnio.jsx): de qué trató
    // cada sesión, en vez de cuánto hemos procesado de ella.
    'plenos.anio.titulo': 'Los plenos del último año',
    'plenos.anio.intro':
      'Las sesiones anteriores de los últimos doce meses y lo primero que se llevó a votar en cada una.',
    'plenos.anio.saltar': 'Todas las sesiones, con sus cifras ↓',
    'plenos.anio.decidir': 'Para decidir',
    'plenos.anio.mas': 'y {n} más',
    'plenos.anio.sinOrden': 'Todavía no hemos recogido su orden del día.',
    'plenos.anio.soloActa': 'Para decidir, sólo la aprobación del acta anterior.',
    'plenos.anio.soloInformes': 'Sólo informes, que no se votan.',
    'plenos.anio.nadaQueDecidir': 'Ningún punto para decidir en su orden del día.',
    'plenos.palabra.mocion': 'moción',
    'plenos.palabra.reconocimientoExtrajudicial': 'reconocimiento extrajudicial',
    'plenos.palabra.sinDictaminar': 'sin dictaminar',
    'plenos.palabra.urgencia': 'de urgencia',
    'plenos.palabra.rpt': 'RPT',
    'plenos.palabra.pms': 'PMS',
    'plenos.palabra.rof': 'ROF',
    'plenos.palabra.pef': 'PEF',
    // El «Resumen» de /plenos/:id: la sesión en palabras llanas, encima de sus cifras.
    'plenoDetail.resumen.titulo': 'La sesión, en breve',
    'plenoDetail.resumen.intro':
      'Lo que se llevó al pleno y lo que hemos transcrito de sus votaciones, en palabras llanas. Los títulos oficiales, con su expediente, están en la pestaña «Orden del día».',
    'plenoDetail.resumen.saltar': 'Las cifras de la sesión ↓',
    'plenoDetail.resumen.orden.pregunta': '¿Qué se llevó a este pleno?',
    'plenoDetail.resumen.orden.ver': 'Los títulos oficiales, con su expediente ↓',
    'plenoDetail.resumen.votos': 'Hemos transcrito {n} votaciones de esta sesión.',
    'plenoDetail.resumen.votos.una': 'Hemos transcrito una votación de esta sesión.',
    'plenoDetail.resumen.votos.retirado': 'reparto por grupos retirado',
    'plenoDetail.resumen.votos.corregido': 'votación corregida',
    'plenoDetail.resumen.votos.ver': 'Quién votó qué, con sus fuentes ↓',
    // El índice de sesiones (/plenos): la entradilla, la escalera de cobertura, la
    // tabla con sus filtros, las tarjetas de votaciones y declaraciones y el reparto
    // por área. Las retiradas de votaciones, por alcance, en singular y en plural.
    'plenos.indice.lede.celebradas': 'El ayuntamiento ha celebrado {sesiones} desde el {fecha}.',
    'plenos.indice.lede.celebradasSinFecha': 'El ayuntamiento ha celebrado {sesiones}.',
    'plenos.indice.nSesiones': '{n} sesiones',
    'plenos.indice.lede.cobertura':
      'De ésas, tenemos el orden del día de {agenda}, declaraciones extraídas de {decl} y {votos}.',
    'plenos.indice.lede.votos': 'votaciones transcritas de {n}',
    'plenos.indice.lede.aviso':
      'Lo que esta página no cuenta no es que no ocurriera: es que aún no lo hemos leído.',
    // De dónde salen el orden del día y el resultado, no un enlace: la página no
    // enlaza a regmeet desde 16dc0b4d, y el `link` de cada sesión lleva a su página
    // en regmeet, no al acta.
    'plenos.indice.fuenteRegmeet':
      'El orden del día y el resultado de cada votación proceden de la página de la sesión en regmeet.com, el gestor del propio ayuntamiento.',
    'plenos.indice.comoSeProcesa': 'Cómo se procesa una sesión →',
    'plenos.indice.fuente':
      'Fuente: actas y vídeos publicados por el Ayuntamiento de Riba-roja de Túria en regmeet.com.',
    'plenos.indice.ultimaSesion': 'Última sesión recogida: {fecha}.',
    'plenos.indice.enlace.participacion': 'Participación ciudadana →',
    'plenos.indice.enlace.hallazgos': 'Hallazgos →',
    'plenos.indice.enlace.metodologia': 'Metodología →',
    'plenos.indice.deTotal': '{n} de {total}',
    'plenos.indice.escalera.titulo': 'Qué tenemos del acta',
    'plenos.indice.escalera.sesiones': 'Sesiones celebradas',
    'plenos.indice.escalera.orden': 'Con orden del día extraído',
    'plenos.indice.escalera.declaraciones': 'Con declaraciones extraídas',
    'plenos.indice.escalera.votaciones': 'Con votaciones transcritas',
    'plenos.indice.escalera.nota': 'Los cuatro escalones se cuentan sobre las mismas {n} sesiones.',
    'plenos.indice.escalera.declSinOrden.uno':
      'una sesión tiene declaraciones extraídas sin su orden del día',
    'plenos.indice.escalera.declSinOrden.varios':
      '{n} sesiones tienen declaraciones extraídas sin su orden del día',
    'plenos.indice.escalera.votosSinDecl.uno': 'una tiene votaciones sin declaraciones',
    'plenos.indice.escalera.votosSinDecl.varios': '{n} tienen votaciones sin declaraciones',
    'plenos.indice.escalera.ambas': '{a}, y {b}',
    'plenos.indice.escalera.sueltas':
      'No están anidados: {lista}. El orden del día lo publica regmeet y las declaraciones salen de la transcripción, así que una sesión puede tener lo segundo sin lo primero.',
    'plenos.indice.escalera.anidadas':
      'Hoy cada escalón resulta ser un subconjunto del anterior, pero es una coincidencia de la cobertura, no una garantía: el orden del día lo publica regmeet y las declaraciones salen de la transcripción.',
    'plenos.indice.escalera.sube':
      'La cobertura sube cuando se transcribe una sesión antigua, no cuando el pleno se reúne.',
    'plenos.indice.columna.fecha': 'Fecha',
    'plenos.indice.columna.tipo': 'Tipo',
    'plenos.indice.columna.puntos': 'Puntos del orden del día',
    'plenos.indice.columna.decl': 'Declaraciones',
    'plenos.indice.columna.votos': 'Votaciones',
    'plenos.indice.columna.hall': 'Hallazgos',
    'plenos.indice.celda.puntos': 'Puntos',
    'plenos.indice.sinExtraer': 'sin extraer',
    'plenos.indice.sinTranscribir': 'sin transcribir',
    'plenos.indice.tabla.eyebrow': 'Las sesiones · {n}',
    'plenos.indice.tabla.titulo': 'Una fila por sesión, de la última a la primera',
    'plenos.indice.filtros.aria': 'Filtrar sesiones',
    'plenos.indice.filtros.ver': 'Ver',
    'plenos.indice.filtro.todas': 'Todas',
    'plenos.indice.filtro.votos': 'Con votaciones',
    'plenos.indice.filtro.declaraciones': 'Con declaraciones',
    'plenos.indice.filtro.sin-orden': 'Sin orden del día',
    'plenos.indice.filtro.no-ordinarias': 'Extraordinarias y urgentes',
    'plenos.indice.anio.deSesiones': '{n} de {total} sesiones',
    'plenos.indice.filtroVacio': 'Ninguna sesión cumple ese filtro.',
    'plenos.indice.leyenda.puntos': 'puntos del orden del día, a escala común',
    'plenos.indice.leyenda.sinExtraer':
      'la sesión se celebró; esa parte del acta no está procesada',
    'plenos.indice.leyenda.cero': 'procesada, y nada publicado en esa columna',
    'plenos.indice.leyenda.noMide': 'Ninguna cifra de esta tabla mide la actividad del pleno.',
    'plenos.indice.votos.eyebrow': 'Votaciones transcritas · {n} sesiones de {total}',
    'plenos.indice.votos.titulo': 'De {total} votaciones registradas, {aprobado} se aprobaron',
    'plenos.indice.votos.desenlace.aprobado': 'aprobado',
    'plenos.indice.votos.desenlace.rechazado': 'rechazado',
    'plenos.indice.votos.desenlace.retirado': 'retirado',
    'plenos.indice.votos.desenlace.aplazado': 'aplazado',
    'plenos.indice.votos.desglose':
      'Los desgloses por grupo salen de una {transcripcion} del vídeo, no del acta: el resultado lo publica el ayuntamiento, el reparto de votos lo infiere el sistema. Por eso cada uno lleva su procedencia por separado.',
    'plenos.indice.votos.transcripcion': 'transcripción automática',
    'plenos.indice.votos.retirada':
      'Cuando la fuente no sostiene lo que se publicó, se retira la parte que no aguanta —el registro entero, el reparto por grupos o sólo el plazo— y se dice, en vez de corregirlo en silencio.',
    'plenos.indice.decl.extraidas': 'Extraídas de la transcripción',
    'plenos.indice.decl.extraidas.nota': 'en {n} sesiones con transcripción',
    'plenos.indice.decl.retenidas': 'Retenidas por la puerta editorial',
    'plenos.indice.decl.retenidas.nota': 'acusaciones públicas sin contrastar: no se publican aquí',
    'plenos.indice.decl.sinProcedencia': 'Retenidas por falta de procedencia',
    'plenos.indice.decl.sinProcedencia.nota':
      'su literal no consta en ninguna transcripción nuestra: no se publican',
    'plenos.indice.decl.literal-traducido': 'Retenidas por literal traducido',
    'plenos.indice.decl.literal-traducido.nota':
      'su literal sólo consta en una transcripción que sustituimos y da en castellano lo que la transcripción publicada recoge en valenciano: no se publican',
    'plenos.indice.decl.literal-alucinado': 'Retenidas por literal con forma de inventado',
    'plenos.indice.decl.literal-alucinado.nota':
      'su literal tiene la forma del texto que un motor de transcripción inventa sobre un silencio: no se publican',
    'plenos.indice.decl.retirada.literal-no-dicho': 'Retiradas tras escuchar la sesión',
    'plenos.indice.decl.retirada.literal-no-dicho.nota':
      'una persona escuchó el audio y su literal no es lo que se dijo: no se publican',
    'plenos.indice.decl.sinDatos': 'Publicadas sin datos que las contrasten',
    'plenos.indice.decl.sinDatos.nota': 'ni confirmadas ni desmentidas',
    'plenos.indice.decl.cotejadas': 'Parciales o verificadas',
    'plenos.indice.decl.cotejadas.nota': 'lo único que cotejó un documento municipal',
    'plenos.indice.decl.eyebrow': 'Declaraciones extraídas · {n} sesiones',
    // «7946 declaraciones, 10 verificadas» se leía como «sólo 10 eran ciertas»: las demás
    // no se pudieron cotejar con ningún documento municipal, que es otra cosa (auditoría de
    // las dos lecturas, §9). Cotejadas = parciales + verificadas + contradichas.
    'plenos.indice.decl.titulo':
      '{extraidas} declaraciones extraídas; {cotejadas} cotejadas con un documento municipal',
    'plenos.indice.decl.sinDatosNota':
      'Un «sin datos» no desmiente nada: dice que no encontramos ningún documento municipal que hable de eso. De los {sinDatos}, {sinCorpus}, {comprobado} se comprobaron sin hallar nada y de {noConsta} no consta qué se consultó.',
    'plenos.indice.decl.sinCorpus': '{n} no pasaron por ningún comparador',
    'plenos.indice.decl.enlace': 'Verificación de declaraciones, todas las sesiones →',
    'plenos.indice.reparto.eyebrow': 'Reparto por área · {puntos} puntos de {sesiones} sesiones',
    'plenos.indice.reparto.titulo': 'Qué áreas llevan el orden del día',
    'plenos.indice.reparto.enlace': 'Ver el panel por departamento →',
    'plenos.indice.reparto.nota':
      'Son los puntos de las {sesionesConOrden}, no de las {total}: un área con pocos puntos puede tener mucha actividad en sesiones que aún no hemos procesado.',
    'plenos.indice.reparto.notaArea':
      'Sólo {con} de los {puntos} puntos llevan área asignada, así que este reparto describe nuestra cobertura tanto como el trabajo del pleno.',
    'plenos.indice.reparto.resto.uno':
      'Se dibujan {dibujadas} de las {areas} áreas con algún punto; la que falta reúne {puntos} de los {con} puntos con área.',
    'plenos.indice.reparto.resto.varios':
      'Se dibujan {dibujadas} de las {areas} áreas con algún punto; las {resto} que faltan reúnen {puntos} de los {con} puntos con área.',
    'plenos.indice.reparto.sesionesConOrden': '{n} sesiones con orden del día extraído',
    'plenos.retirada.record.uno': 'registro',
    'plenos.retirada.record.varios': 'registros',
    'plenos.retirada.breakdown.uno': 'desglose',
    'plenos.retirada.breakdown.varios': 'desgloses',
    'plenos.retirada.plazo.uno': 'plazo',
    'plenos.retirada.plazo.varios': 'plazos',
    'plenos.retirada.frase.uno': '{lista} retirado',
    'plenos.retirada.frase.varios': '{lista} retirados',
    'promesas.eyebrow': 'Transparencia electoral',
    'promesas.title': 'Promesas por partido',
    'datos.eyebrow': 'Base estadística',
    'datos.title': 'Datos abiertos',
    // La lectura vecinal de /datos (Datos.jsx): qué es y dónde se lee mejor una cifra.
    'datos.frase.descargar':
      'Aquí se pueden descargar los principales conjuntos de datos que usa CivicPulse.',
    'datos.frase.atajo': 'Si buscas una cifra concreta, se lee mejor en su página:',
    'datos.frase.o': 'o',
    'datos.catalogo.titulo': 'Catálogo de datos',
    'datos.catalogo.intro':
      'Una fila por fichero: qué cuenta, de dónde sale, con qué licencia se puede reutilizar y qué código lo escribe.',
    'datos.tabla.conjunto': 'Conjunto',
    'datos.tabla.fila': 'Qué es una fila',
    'datos.tabla.contenido': 'Contenido',
    'datos.tabla.periodo': 'Periodo',
    'datos.periodo.sin': '{tramo}, sin {anios}',
    'datos.periodo.huecos': '{tramo}, con huecos',
    'datos.tabla.fuente': 'Fuente',
    'datos.tabla.licencia': 'Licencia',
    'datos.tabla.actualizado': 'Actualizado',
    'datos.tabla.descarga': 'Descarga',
    'datos.tabla.codigo': 'Código',
    'datos.tabla.esquema': 'Esquema',
    'datos.csv.nota':
      'El CSV, donde lo hay, trae una fila por elemento de la lista que describe «Qué es una fila»; las listas que van aparte no entran. Una celda con una lista o un objeto va como JSON, y un =, +, - o @ al principio de un texto, o tras un punto y coma o un salto de línea, lleva un apóstrofo delante, para que una hoja de cálculo no lo tome por una fórmula. Codificación UTF-8.',
    'datos.leyenda.titulo': 'Las licencias de la tabla',
    'datos.leyenda.propia':
      'CC BY 4.0 · CivicPulse: lo que produce CivicPulse. Se puede reutilizar para cualquier fin citándolo; lo detalla el aviso legal.',
    'datos.leyenda.ley37':
      'Ley 37/2007: la reutilización de la información del sector público, en las condiciones que fije cada fuente. La web del Ayuntamiento, por ejemplo, sólo permite descargar sus contenidos para uso privado y sin fin comercial, salvo autorización expresa.',
    'datos.leyenda.ue':
      'Decisión 2011/833/UE: la reutilización de los documentos de la Comisión Europea, que rige los anuncios de TED.',
    'datos.leyenda.prensa':
      'Sin licencia abierta: titulares de medios y de webs institucionales. Los derechos son de quien los publica; aquí se reproduce el titular y se enlaza.',
    'datos.leyenda.abiertas':
      'CC BY 4.0, ODbL 1.0 y CC0 1.0: las licencias abiertas que publica la propia fuente.',
    'datos.licencia.propia': 'CC BY 4.0 · CivicPulse',
    'datos.licencia.ley37': 'Ley 37/2007',
    'datos.licencia.ue': 'Decisión 2011/833/UE',
    'datos.licencia.prensa': 'Sin licencia abierta',
    'datos.licencia.nota.quejas':
      'El texto y la foto de cada queja son de quien la envía: no los licenciamos.',
    'datos.licencia.nota.promesas':
      'La cita de cada promesa es de su fuente, que se enlaza: la licencia no la cubre.',
    'datos.licencia.nota.ejecucion-programas':
      'El último ejercicio puede ser un avance del Ministerio.',
    'datos.fila.officials': 'Un cargo de la corporación (quienes ya no lo son van aparte)',
    'datos.fila.budget': 'El presupuesto de un ejercicio: totales y capítulos',
    'datos.fila.tenders':
      'Un contrato publicado, sea cual sea su estado (las licitaciones van aparte, en el mismo fichero)',
    'datos.fila.bdns':
      'Una convocatoria de subvención, dada o recibida por el Ayuntamiento (las concesiones van aparte, en el mismo fichero)',
    'datos.fila.plenos': 'Una sesión de pleno',
    'datos.fila.plenos-agendas': 'Una sesión de pleno con su orden del día',
    'datos.fila.empleo':
      'Una oferta de empleo que publica la agencia de colocación de la ADL; puede ser de fuera del municipio',
    'datos.fila.press':
      'Un titular que nombra al municipio, de un medio o de una web institucional, con su fecha y su enlace',
    'datos.fila.participa':
      'Una publicación del portal de participación: una actividad, una encuesta u otra',
    'datos.fila.padron': 'La serie de población del padrón, año a año',
    'datos.fila.paro': 'Un mes de paro registrado en el municipio',
    'datos.fila.geo':
      'Un barrio o zona del municipio, con su centro y, cuando OpenStreetMap la da, su población',
    'datos.fila.wikidata': 'Los datos del municipio en Wikidata',
    'datos.fila.promises':
      'Una promesa política, con su estado y su evidencia (las retiradas van aparte)',
    'datos.fila.pleno-findings':
      'Un hallazgo editorial sobre lo dicho en un pleno (los retirados van aparte)',
    'datos.fila.pleno-votes':
      'Una votación de pleno, con su resultado y su desglose (las retiradas y las correcciones van aparte)',
    'datos.fila.quejas': 'Una queja vecinal, con su categoría y su barrio aproximado',
    'datos.fila.indicadores': 'Un indicador de eficiencia o de gestión',
    'datos.fila.coste-efectivo':
      'El coste efectivo de un servicio en un año, del municipio y de sus pares',
    'datos.fila.pmp': 'Un trimestre del periodo medio de pago a proveedores',
    'datos.fila.cuenta-413':
      'El saldo de obligaciones pendientes de aplicar al presupuesto en un cierre (los trimestres van aparte)',
    'datos.fila.ejecucion-programas':
      'Un ejercicio, con ingresos por artículo y gastos por grupo de programas y capítulo',
    'datos.fila.ciudad-edificios':
      'Una pieza de un edificio: contorno simplificado, plantas, uso y año desde 2015',
    'datos.fila.ciudad-calles': 'Un tramo de calle, camino o vía de tren',
    'datos.fila.ciudad-suelo': 'Una zona con su uso: cultivo, bosque, parque, agua…',
    'datos.fila.ciudad-relieve': 'La altura media de una celda de 40 metros',
    'datos.fila.ciudad-inundacion': 'Un contorno de la zona inundada en octubre de 2024',
    'datos.fila.ciudad-lugares':
      'Un lugar municipal o un colegio público que el Ayuntamiento conserva, con el servicio al que corresponde',
    'datos.fila.ciudad-hitos': 'Un monumento, un puente o una estación, modelado a mano',
    'datos.licencia.nota.ciudad-edificios':
      'A partir de datos de la D.G. del Catastro. Sin valor catastral.',
    'datos.licencia.nota.ciudad-hitos':
      'La planta sale del Catastro y de PNOA 2024 CC-BY 4.0 scne.es. Las alturas son estimadas.',
    'datos.fila.deuda-viva': 'Un año de deuda viva, con el reparto de los demás ayuntamientos',
    'datos.fila.ipc': 'La serie del índice de precios con que se deflacta',
    'datos.fila.eficiencia-findings': 'Un hallazgo de eficiencia firmado',
    'datos.fila.incendios': 'Un incendio forestal',
    'datos.fila.reciclaje':
      'La recogida selectiva de un año en el municipio, con el reparto del resto de municipios en cuantiles',
    'datos.fila.criminalidad': 'Un año de la serie de criminalidad',
    'datos.fila.agua': 'Un boletín de análisis del agua de consumo',
    'datos.fila.agua-pares': 'Un municipio parecido, con sus boletines del agua',
    'datos.fila.agua-informe-anual': 'Un año del informe anual de calidad del agua, por zona',
    'datos.fila.bibliotecas': 'Las cifras de la biblioteca año a año, del municipio y de sus pares',
    'datos.fila.dea': 'Una especificación del modelo de frontera, con su resultado',
    'datos.fila.coste-esperado':
      'Una especificación del modelo de coste esperado, con su resultado',
    'datos.fila.procesos-selectivos': 'Un proceso selectivo del Ayuntamiento',
    'datos.fila.asociaciones': 'Una entidad inscrita en el registro municipal',
    'datos.fila.obras': 'Una obra de infraestructura',
    'datos.fila.boe': 'Un anuncio o disposición del BOE que nombra al municipio',
    'datos.fila.bop': 'Un anuncio del Boletín Oficial de la Provincia',
    'datos.fila.budget-execution': 'Un corte del estado de ejecución: un trimestre o el cierre',
    'datos.fila.tenders-ted': 'Un anuncio en el diario de contratación de la UE',
    'datos.fila.elections': 'Una elección, con sus resultados por partido',
    'datos.fila.sindicatura':
      'Un informe de fiscalización de la Sindicatura de Comptes que incluye al municipio',
    'datos.fila.rendicion-cuentas': 'Un ejercicio de la Cuenta General',
    'datos.fila.sindic-expedientes':
      'Un expediente del Síndic de Greuges contra el Ayuntamiento (los de vecinos frente a otras administraciones van aparte)',
    'datos.fila.ctbg':
      'Una resolución de ámbito estatal del CTBG que nombra al municipio (las reclamaciones contra el Ayuntamiento van al Consell de Transparència)',
    'datos.fila.consell-cv': 'Una resolución del Consell de Transparència sobre el Ayuntamiento',
    'datos.fila.incendios-perimetros': 'Las geometrías de los perímetros de incendio',
    'datos.fila.civic-poi': 'Un servicio público en el mapa: un colegio, un centro de salud…',
    'datos.fila.streets': 'Una calle del callejero',
    'datos.fila.metro-schedule': 'Una estación de metro del municipio, con sus salidas',
    'datos.fila.metro-dia': 'Un viaje de metro, con su paso por las estaciones del municipio',
    'datos.fila.ciudad-dia-horarios':
      'Un cuadro de autobús, una zona de limpieza o recogida, o un sitio con su horario',
    'datos.licencia.nota.ciudad-dia-horarios':
      'Copiado de documentos oficiales, que siguen siendo de quien los publica. Cada fila dice de cuál.',
    'datos.fila.ciudad-dia-recorridos':
      'El recorrido de una línea de autobús, o el punto de una parada, una zona o un sitio',
    'presup.eyebrow': 'Hacienda pública',
    'presup.title': 'Presupuesto municipal',
    'quejas.eyebrow': 'Voz ciudadana',
    'quejas.title': 'Quejas ciudadanas',
    'quejas.intro':
      'Canal público de quejas para Riba-roja: se presentan por Telegram, en {bot}. Desde finales de septiembre de 2026, una persona revisa cada queja antes de publicarla aquí. Cada queja se publica con su texto, su categoría y el barrio aproximado, nunca con el nombre de quien la envía ni el punto exacto. Los plazos que medimos son los de la LPACAP y la Ley 19/2013. {panel}',
    'quejas.intro.panel': 'Salud del canal de quejas →',
    // La lectura vecinal de /quejas (components/Quejas/EnBreveQuejas.jsx): el camino de
    // una queja. Las cifras salen de scraper/en-breve-quejas.ts; ninguna se escribe aquí.
    'quejas.enBreve.titulo': 'Cómo quejarse y qué pasa después',
    'quejas.enBreve.intro':
      'Lo que hay que saber antes de quejarse, en palabras llanas. Las quejas publicadas y los registros de quien vigila al Ayuntamiento están debajo.',
    'quejas.enBreve.saltar': 'Las quejas publicadas ↓',
    'quejas.enBreve.como.pregunta': '¿Cómo me quejo?',
    'quejas.enBreve.como.frase':
      'Escribe al bot de Telegram con tu queja, una foto y dónde está. Una persona la revisa antes de publicarla aquí. Si {apoyos} vecinos la apoyan, una persona voluntaria la presenta en el registro electrónico del Ayuntamiento.',
    'quejas.enBreve.como.bot': 'Abrir el bot en Telegram',
    'quejas.enBreve.como.ver': 'El camino completo, en la metodología →',
    'quejas.enBreve.plazo.pregunta': '¿Me tienen que contestar?',
    'quejas.enBreve.plazo.figura': 'El plazo de una queja, desde que entra en el registro',
    'quejas.enBreve.plazo.paso.registro': 'Entra en el registro',
    'quejas.enBreve.plazo.paso.registro.cuando': 'Desde ese día corre el plazo.',
    'quejas.enBreve.plazo.paso.acuse': 'Acuse de recibo',
    'quejas.enBreve.plazo.paso.acuse.cuando': 'En {n} días como mucho.',
    'quejas.enBreve.plazo.paso.respuesta': 'Respuesta',
    'quejas.enBreve.plazo.paso.respuesta.cuando': 'En {n} meses como mucho.',
    'quejas.enBreve.plazo.paso.sindic': 'Si no contesta',
    'quejas.enBreve.plazo.paso.sindic.cuando': 'Puedes acudir al Síndic de Greuges.',
    'quejas.enBreve.plazo.frase':
      'Sí. Desde que la queja entra en el registro, el Ayuntamiento tiene {dias} días para acusar recibo y {meses} meses para contestar, [[lpacap|con carácter general]].',
    'quejas.enBreve.plazo.transparencia':
      'Si es una petición de transparencia, el plazo para contestar es de {n} meses.',
    'quejas.enBreve.plazo.transparencia.uno':
      'Si es una petición de transparencia, el plazo para contestar es de un mes.',
    'quejas.enBreve.plazo.ver': 'Los plazos y su base legal →',
    'quejas.enBreve.sindic.pregunta': '¿Y si no contestan?',
    'quejas.enBreve.sindic.cifraNota': 'expedientes sobre el Ayuntamiento desde {desde}',
    'quejas.enBreve.sindic.cifraNota.sinFecha': 'expedientes sobre el Ayuntamiento',
    'quejas.enBreve.sindic.frase':
      'Puedes acudir al Síndic de Greuges, el defensor del pueblo de la Comunitat Valenciana. Es gratis y no te quita otros recursos.',
    'quejas.enBreve.sindic.recomendaciones':
      'En {n} de esos expedientes, que hemos leído uno a uno, el Síndic se dirigió al Ayuntamiento para recomendarle algo o recordarle sus deberes legales. El propio Síndic titula {falta} de ellos «falta de respuesta».',
    'quejas.enBreve.sindic.recomendaciones.sinFalta':
      'En {n} de esos expedientes, que hemos leído uno a uno, el Síndic se dirigió al Ayuntamiento para recomendarle algo o recordarle sus deberes legales.',
    'quejas.enBreve.sindic.ultima': 'El más reciente que hemos leído es del {fecha}: «{titulo}»',
    'quejas.enBreve.sindic.ver': 'Todos los expedientes ↓',
    // El cruce por barrio. La columna de euros son las zonas de
    // `tender-geo.json`: importe de ADJUDICACIÓN sin IVA, los mismos euros que
    // la portada rotula «adjudicado acumulado» y /presupuesto «adjudicado sin
    // IVA». Se llamaba «gasto situado» porque esta prosa vivía escrita a mano
    // dentro del componente, fuera del catálogo y fuera de la guarda.
    'quejas.cruce.eyebrow': 'Cruce de datos · sin causalidad',
    'quejas.cruce.titulo': 'Quejas y contratos situados por barrio',
    'quejas.cruce.intro':
      'Por barrio: número de quejas ciudadanas frente a lo adjudicado en contratos ya situados allí. **Las dos columnas no cubren el mismo periodo**',
    'quejas.cruce.periodos':
      ': las quejas se recogen desde {periodoQuejas} y lo situado acumula adjudicaciones de {periodoContratos}',
    'quejas.cruce.periodos.sinFechas':
      ' — el canal de quejas es mucho más reciente que el registro de contratación',
    'quejas.cruce.cierre':
      ', así que comparar una columna con la otra no mide la respuesta municipal. Son cifras de contexto — la ausencia de contratos situados **no** implica desatención: muchas actuaciones no nombran el lugar en el título y por eso no se sitúan (ver',
    'quejas.cruce.metodologia': 'metodología',
    'quejas.cruce.col.barrio': 'Barrio',
    'quejas.cruce.col.quejas': 'Quejas',
    'quejas.cruce.col.adjudicado': 'Adjudicado situado',
    'quejas.cruce.sinSituado': 'sin contratos situados',
    'quejas.cruce.pendiente':
      'Esta tabla pone, barrio a barrio, las quejas al lado de lo adjudicado en contratos situados allí, y se dibuja cuando haya quejas en al menos {minimo} barrios.',
    'quejas.cruce.pendiente.n': ' De momento, las hay en {n}.',
    'quejas.cruce.pendiente.ninguno': ' De momento, no hay ninguna situada en un barrio del mapa.',
    'quejas.vigilan.titulo': 'Si el Ayuntamiento no responde: quién más vigila',
    'quejas.vigilan.intro':
      'Instituciones públicas que no dependen del Ayuntamiento. Cada tarjeta dice qué hace la institución y qué consta sobre Riba-roja en lo que publica.',
    'quejas.datosTecnicos.rotulo': 'Datos técnicos',
    'quejas.datosTecnicos.copia': 'Copia de los datos: {fecha}',
    'quejas.datosTecnicos.fuente': 'Fuente: {fuente}',
    'quejas.datosTecnicos.formato': 'Formato: {formato}',
    'quejas.datosTecnicos.fichero': 'Fichero completo:',
    'dashboard.eyebrow': 'Voz ciudadana · Panel',
    'dashboard.title': 'Salud del canal de quejas',
    'dashboard.apoyos.eyebrow': 'Apoyos vecinales · hasta 10',
    'dashboard.apoyos.titulo': 'Quejas pendientes con más apoyos',
    'dashboard.intro':
      'Vista detallada del canal de quejas: en qué punto está cada una, por área municipal y por barrio, y las que más apoyos tienen.',
    'dashboard.volver': '← Cómo quejarse y qué plazos tiene el Ayuntamiento, en Quejas ciudadanas',
    'dashboard.estados.eyebrow': 'Estado',
    'dashboard.estados.titulo': 'En qué punto está cada queja',
    'dashboard.areas.eyebrow': 'Por área municipal',
    'dashboard.areas.titulo': 'Quejas por área',
    'dashboard.areas.intro':
      'Cada queja se asigna automáticamente al área municipal de su categoría. Junto al área figura quien la tiene a su cargo, como en Departamentos.',
    'dashboard.areas.col.area': 'Área',
    'dashboard.areas.col.quejas': 'Quejas',
    'dashboard.areas.col.abiertas': 'Abiertas',
    'dashboard.areas.col.silencios': 'Silencios',
    'dashboard.areas.leyenda':
      'Abiertas: las que no están resueltas ni cerradas sin registrar. Silencios: las que pasaron el plazo legal sin respuesta.',
    'dashboard.areas.sinArea.una': 'Una queja no corresponde a ningún área de la lista.',
    'dashboard.areas.sinArea': '{n} quejas no corresponden a ningún área de la lista.',
    // El chrome de /quejas y de /quejas/dashboard que se escribía a mano en la página
    // (barrido de palabras, segunda tanda). El castellano es el que pintaba la página,
    // letra a letra, salvo lo que esa tanda listó como mal escrito y se corrigió
    // después: el CTBG de «Qué publicamos y qué no», los plurales con una sola y entre
    // paréntesis, «Cargando feed…» y «snapshot». Los datos —el asunto de un expediente,
    // el título de un informe, el texto de una queja— siguen en su idioma. Un par de
    // asteriscos marca negrita (`Marcado`).
    'quejas.cargando': 'Cargando las quejas…',
    'quejas.error':
      'No se pudo cargar {fichero}. Puede que el bot aún no haya publicado su primera exportación.',
    'quejas.cifras.total': 'Total quejas',
    'quejas.cifras.total.sub': 'desde el inicio del canal',
    'quejas.cifras.resueltas': 'Resueltas',
    'quejas.cifras.pendientes': 'Pendientes',
    'quejas.cifras.pendientes.sub': 'capturadas + en trámite',
    'quejas.cifras.silencios': 'Silencios + escaladas',
    'quejas.cifras.silencios.sub': '>plazo LPACAP · {sobre}',
    'quejas.cifras.sobreRegistradas.una': 'sobre {n} registrada',
    'quejas.cifras.sobreRegistradas': 'sobre {n} registradas',
    'quejas.categorias.eyebrow': 'Por categoría',
    'quejas.categorias.titulo': 'Qué se reporta más',
    'quejas.barrios.eyebrow': 'Por barrio',
    'quejas.barrios.titulo': 'Dónde pasa',
    'quejas.recientes.eyebrow': 'Quejas recientes · feed público',
    'quejas.recientes.titulo': 'Últimas 30 quejas',
    'quejas.recientes.vacio': 'Aún no hay quejas registradas.',
    'quejas.compartir': 'Queja {id} · {categoria}',
    'quejas.plazo.desdeRegistro':
      'El plazo legal corre desde el registro, no desde que la queja se publica aquí. El camino completo, con sus límites, está en {enlace}.',
    'quejas.plazo.metodologia': 'la metodología',
    // Por debajo de MINIMO_QUEJAS_PARA_CIFRAS (lib/quejas-minimo.js), en lugar
    // de los cuatro contadores y los dos repartos.
    'quejas.pocas.frase':
      '{publicadas} y {registradas}; los contadores y las listas por tema y por barrio de esta página aparecen a partir de {min} quejas.',
    // Cuando no se puede afirmar cuántas están registradas (lib/quejas-minimo.js).
    'quejas.pocas.frase.sinRegistro':
      '{publicadas}; los contadores y las listas por tema y por barrio de esta página aparecen a partir de {min} quejas.',
    'quejas.pocas.publicadas.una': 'Hay una queja publicada',
    'quejas.pocas.publicadas': 'Hay {n} quejas publicadas',
    'quejas.pocas.registradas.ninguna': 'ninguna registrada todavía en el Ayuntamiento',
    'quejas.pocas.registradas.una': 'una registrada en el Ayuntamiento',
    'quejas.pocas.registradas': '{n} registradas en el Ayuntamiento',
    // El estado vacío: sólo se pinta con cero quejas publicadas.
    'quejas.empty.pill': 'Canal abierto · sin datos aún',
    'quejas.empty.eyebrow': 'Estado',
    'quejas.empty.canal':
      'CivicPulse opera su propio canal de quejas ciudadanas vía el bot de Telegram {bot}. Cada vecino puede presentar una queja en 2 minutos y seguir su estado en tiempo real.',
    'quejas.empty.publica':
      'Esta página publica el feed agregado — categoría, barrio, plazo legal y estado — **nunca identifica al vecino**. Las quejas con 10 apoyos vecinales entran en un lote que una persona que modera las quejas presenta en el registro electrónico del ayuntamiento. Desde ese registro corre el plazo para responder: tres meses con carácter general, un mes si es una petición de transparencia. Si vence sin respuesta, puede prepararse la plantilla para acudir al Síndic de Greuges de la Comunitat Valenciana.',
    'quejas.como.eyebrow': 'Cómo funciona',
    'quejas.como.titulo': 'De la queja al escalado',
    'quejas.como.presenta': '**Presenta** tu queja al bot: {orden} — categoría, foto, ubicación.',
    'quejas.como.revisa':
      '**Una persona la revisa** antes de publicarla aquí: hasta entonces no es pública, y el bot te avisa cuando lo sea.',
    'quejas.como.apoyan':
      '**Tus vecinos la apoyan** con {orden}. A 10 apoyos entra al lote oficial.',
    'quejas.como.lote':
      '**Lote semanal a la sede**: una persona voluntaria presenta las quejas verificadas, firmadas con su Cl@ve.',
    'quejas.como.plazo':
      '**3 meses legales** (1 mes si es transparencia). Base legal: art. 21.3 y 24 LPACAP.',
    'quejas.como.silencio':
      '**Silencio → Síndic de Greuges CV**: plantilla autogenerada y pública.',
    'quejas.contrato.eyebrow': 'Contratos editoriales',
    'quejas.contrato.titulo': 'Qué publicamos y qué no',
    'quejas.contrato.publicamos':
      'Publicamos: categoría, barrio (agregado), estado, apoyos, área municipal responsable, concejal político y, si la adjuntas, la foto **anonimizada automáticamente** (caras y matrículas difuminadas, metadatos EXIF eliminados).',
    'quejas.contrato.noPublicamos':
      'No publicamos: identidad del denunciante, la foto original sin anonimizar, lat/lng exactas, personal técnico municipal.',
    'quejas.contrato.plazos':
      'Los plazos y bases legales provienen del BOE. El escalado externo es al Síndic CV y, si es una petición de transparencia, al Consell de Transparència CV: una reclamación contra un ayuntamiento valenciano no va al CTBG (art. 24.6 y disposición adicional cuarta de la Ley 19/2013; art. 38 de la Ley 1/2022).',
    'quejas.contrato.ver': 'Ver {metodologia} y {aviso} para el contrato completo.',
    'quejas.contrato.metodologia': 'Metodología',
    'quejas.contrato.aviso': 'Aviso legal',
    // Quién más vigila: el Síndic, el Consell, el CTBG y la Sindicatura.
    'quejas.institucion.registro': 'Registro analizado',
    'quejas.institucion.sentidos': '{n} sentidos distintos',
    'quejas.institucion.comprobado': 'Comprobado {fecha} · {enlace}',
    'quejas.sindic.eyebrow': 'Escalado externo · Síndic de Greuges CV',
    'quejas.sindic.titulo': 'Expedientes del Síndic sobre Riba-roja de Túria',
    'quejas.sindic.registra':
      'El Síndic registra **{expedientes}** con el Ayuntamiento de Riba-roja de Túria como administración investigada{periodo}, {conResolucion} con resolución publicada{consideraciones}.',
    'quejas.sindic.expedientes.uno': '{n} expediente',
    'quejas.sindic.expedientes': '{n} expedientes',
    'quejas.sindic.periodo': ' entre {desde} y {hasta}',
    'quejas.sindic.consideraciones':
      ' y {n} con una resolución de «consideraciones a la Administración»',
    'quejas.sindic.investigada':
      '«Administración investigada» es lo que dice el registro del Síndic, y no equivale a que la resolución se dirija al Ayuntamiento: en un expediente de dependencia las consideraciones fueron para la Conselleria y el Ayuntamiento sólo informó como parte.',
    'quejas.sindic.fichas':
      'Hemos leído las resoluciones de consideraciones una a una y firmado **{n} fichas**, una por cada resolución cuyas consideraciones van dirigidas al Ayuntamiento. El texto que reproducimos es literal.',
    'quejas.sindic.fichas.una':
      'Hemos leído las resoluciones de consideraciones una a una y firmado **{n} ficha**, la de la única resolución cuyas consideraciones van dirigidas al Ayuntamiento. El texto que reproducimos es literal.',
    'quejas.sindic.noListadas.una':
      'El buscador del Síndic ya no lista una de ellas (expediente {lista}): sigue publicada en el PDF que su ficha enlaza, y por eso la contamos.',
    'quejas.sindic.noListadas.varias':
      'El buscador del Síndic ya no lista {n} de ellas (expedientes {lista}): siguen publicadas en el PDF que su ficha enlaza, y por eso las contamos.',
    'quejas.sindic.sinFichas':
      'No hemos firmado todavía ninguna ficha propia sobre estos expedientes.',
    'quejas.sindic.expediente': 'Expte {n}',
    'quejas.sindic.sinResolucion': 'sin resolución publicada',
    'quejas.sindic.literal': 'Lo que el Síndic le dijo, literal',
    // El `sentido` de una ficha firmada: `SINDIC_SENTIDO_LABEL` (useSindic) lee de
    // aquí su castellano, como `STATE_LABEL` el de las quejas.
    'quejas.sindic.sentido.recomendacion': 'Recomendación',
    'quejas.sindic.sentido.sugerencia': 'Sugerencia',
    'quejas.sindic.sentido.recordatorio-deberes': 'Recordatorio de deberes legales',
    'quejas.sindic.sentido.cierre-sin-recomendacion': 'Cierre sin recomendación',
    'quejas.sindic.sentido.inadmitida': 'Inadmitida',
    'quejas.sindic.sentido.archivada': 'Archivada',
    'quejas.sindic.mas':
      '+{n} expedientes más en {buscador} · el listado completo está en {fichero}',
    'quejas.sindic.mas.buscador': 'el buscador del Síndic',
    'quejas.sindic.vecinos.eyebrow':
      'Otra pregunta · vecinos de Riba-roja ante otras administraciones',
    'quejas.sindic.vecinos.texto':
      '{n} expedientes que el Síndic registra a nombre de vecinos de aquí pero contra la Generalitat u otros ayuntamientos. **No se suman con los de arriba**: no hablan del Ayuntamiento de Riba-roja. Y no son una serie histórica — el buscador sólo asocia población al expediente{desde}, así que su ausencia antes de esa fecha no significa que no hubiera.',
    'quejas.sindic.vecinos.desde': ' desde {anio}',
    'quejas.sindic.vecinos.ultimos': ' en los últimos años',
    'quejas.sindic.pie':
      'Índice transcrito del buscador del Síndic · actualizado {fecha}. Fuente: {enlace}.',
    'quejas.consell.eyebrow': 'Escalado externo · Consell de Transparència CV',
    'quejas.consell.titulo': 'Resoluciones autonómicas de transparencia',
    'quejas.consell.resoluciones.uno': 'resoluciones · {n} año',
    'quejas.consell.resoluciones': 'resoluciones · {n} años',
    'quejas.consell.contra': 'Contra Riba-roja',
    'quejas.consell.sinReclamaciones': 'sin reclamaciones de transparencia resueltas',
    'quejas.consell.fila': 'Nº {numero} · Expte {expediente} · {fecha}',
    'quejas.consell.cero':
      'El Consell de Transparència CV es el órgano autonómico que resuelve reclamaciones municipales de transparencia (art. 24 Ley 19/2013 + Ley 1/2022). Un "0" aquí es un dato en sí mismo: no se ha escalado formalmente ningún silencio del Ayuntamiento de Riba-roja en el periodo verificado.',
    'quejas.ctbg.eyebrow': 'Escalado externo · CTBG',
    'quejas.ctbg.titulo': 'Resoluciones estatales sobre Riba-roja',
    'quejas.ctbg.resoluciones': 'resoluciones · {n} años',
    'quejas.ctbg.mencionan': 'Mencionan Riba-roja',
    'quejas.ctbg.sinResoluciones': 'sin resoluciones (ámbito estatal)',
    'quejas.ctbg.xlsx': 'XLSX oficial',
    'quejas.ctbg.cero':
      'El CTBG gestiona reclamaciones de ámbito estatal. Las reclamaciones municipales se tramitan ante el **Consell de Transparència de la Comunitat Valenciana**. El Síndic de Greuges CV es la vía de escalado general cuando el Ayuntamiento no responde (3 meses LPACAP).',
    'quejas.sindicatura.eyebrow': 'Fiscalización externa · Sindicatura de Comptes CV',
    'quejas.sindicatura.titulo': 'Auditorías del órgano de control externo sobre Riba-roja',
    'quejas.sindicatura.vacio':
      'Aún no consta ninguna fiscalización de la {enlace} que nombre a Riba-roja de Túria.',
    'quejas.sindicatura.vacio.enlace': 'Sindicatura de Comptes',
    'quejas.sindicatura.especifica': 'Auditoría específica',
    'quejas.sindicatura.sectorial': 'Entidades locales',
    'quejas.sindicatura.pdf': 'PDF de la Sindicatura →',
    'quejas.sindicatura.hallazgos': '{d} deficiencias · {r} recomendaciones (ejercicios {anios})',
    'quejas.sindicatura.recomendaciones': 'Recomendaciones de la Sindicatura',
    'quejas.sindicatura.extraido':
      'Extraído del informe firmado de la Sindicatura · última auditoría específica del municipio.',
    'quejas.sindicatura.art218.titulo': 'Rendición del control interno · ejercicio {ejercicio}',
    'quejas.sindicatura.art218.nota': '(art. 218 · lo más reciente)',
    'quejas.sindicatura.art218.enPlazo': 'Rindió la información en plazo',
    'quejas.sindicatura.art218.fueraDePlazo': 'No rindió la información en plazo',
    'quejas.sindicatura.art218.acr':
      'Comunicó acuerdos contrarios a reparos (la Intervención objetó y fue superada)',
    'quejas.sindicatura.art218.sinAcr': 'Sin acuerdos contrarios a reparos',
    'quejas.sindicatura.art218.ofp': 'Comunicó omisiones de fiscalización previa',
    'quejas.sindicatura.art218.sinOfp': 'Sin omisiones de fiscalización previa',
    'quejas.sindicatura.art218.ai': 'Comunicó anomalías de ingresos',
    'quejas.sindicatura.art218.sinAi': 'Sin anomalías de ingresos',
    'quejas.sindicatura.art218.informe': 'Informe de control interno EELL {ejercicio} →',
    'quejas.sindicatura.barridos':
      'Riba-roja como entidad auditada en {n} barridos sectoriales de entidades locales',
    'quejas.sindicatura.mostrando': 'Mostrando los {n} más recientes de {total}.',
    'quejas.sindicatura.pie.una':
      '{n} auditoría específica · {menciones} menciones en total · actualizado {fecha}. Fuente: {enlace}.',
    'quejas.sindicatura.pie':
      '{n} auditorías específicas · {menciones} menciones en total · actualizado {fecha}. Fuente: {enlace}.',
    // Los edictos del BOP.
    'quejas.bop.eyebrow': 'Edictos oficiales · BOP València',
    'quejas.bop.vacio.parcial':
      'Sin anuncios del Ayuntamiento en los {leidos} boletines del BOP que hemos podido leer (ventana de {pedidos} días).',
    'quejas.bop.vacio': 'Sin anuncios del Ayuntamiento en el BOP en los últimos 30 días.',
    'quejas.bop.pie.uno': '{n} anuncio · comprobado {fecha} · {enlace}',
    'quejas.bop.pie': '{n} anuncios · comprobado {fecha} · {enlace}',
    'quejas.bop.oficial': 'BOP oficial',
    // /quejas/dashboard
    'dashboard.cifras.pendientes.sub': 'en trámite o capturadas',
    'dashboard.categorias.eyebrow': 'Qué se reporta',
    'dashboard.categorias.titulo': 'Categorías',
    'dashboard.barrios.eyebrow': 'Dónde pasa',
    'dashboard.barrios.titulo': 'Barrios',
    'dashboard.urgente.eyebrow': 'Acción urgente · moderador',
    'dashboard.urgente.titulo': 'Quejas cerca de o en silencio administrativo',
    'dashboard.urgente.intro':
      'Quejas registradas en sede cuyo plazo LPACAP lleva ≥80% consumido. Candidatas para {orden} si no llega respuesta antes del vencimiento — se generará el template para el Síndic de Greuges CV.',
    'dashboard.urgente.sinCalendario': ' · sin calendario de días inhábiles de {anio}',
    'dashboard.urgente.plazo': ' · plazo {n} días',
    'dashboard.urgente.pill.sinCalendario': 'Sin calendario',
    'dashboard.urgente.pill.silencio': 'Silencio',
    'dashboard.error': 'No se pudo cargar {fichero}.',
    'dashboard.vacio.eyebrow': 'Sin datos',
    'dashboard.vacio.titulo': 'El canal está abierto, aún no hay quejas',
    'dashboard.vacio.texto':
      'Este dashboard muestra métricas cuando haya quejas registradas. Presenta la primera vía {bot} con el comando {orden}.',

    // Plenos vote block
    'plenos.votes.heading': 'Votaciones registradas',
    'plenos.votes.empty.eyebrow': 'Sin datos',
    'plenos.votes.empty.title': 'No hay votaciones registradas todavía',

    // Claim ledger (declaraciones cotejadas)
    'ledger.loadMore': 'Cargar más',
    // La línea de recuento que abre la lista, pieza a pieza, con la cifra en negrita.
    // Singular y plural como la línea del resumen de /plenos/:id (`plenoDetail.line.*`);
    // «sin contraste en los datos» no cambia con el número. «Cotejadas» y no
    // «contrastadas»: una información contrastada es una comprobada, y la cifra cuenta
    // también las parciales (tests/rotulo-cotejadas.test.jsx). El desglose por
    // veredicto que va detrás sale de `cotejo.*`.
    'ledger.recuento.cotejadas.uno': '{n} cotejada con un documento',
    'ledger.recuento.cotejadas.varios': '{n} cotejadas con un documento',
    'ledger.recuento.sinContraste': '{n} sin contraste en los datos',
    // Un grupo que firmó una persona (atribucion-firmada.ts). No dice «que escuchó la
    // sesión»: puede firmar desde la transcripción, y entonces lo dice su motivo.
    'ledger.vacio':
      'Todavía no hay declaraciones cotejadas con un documento municipal para mostrar aquí.',
    // El desglose de las cotejadas por veredicto (src/lib/cotejo.js): sólo las piezas
    // que no son cero, en este orden, entre paréntesis detrás de la cifra.
    'cotejo.verificado.uno': '{n} verificada',
    'cotejo.verificado.varios': '{n} verificadas',
    'cotejo.parcial.uno': '{n} parcial',
    'cotejo.parcial.varios': '{n} parciales',
    'cotejo.contradicho.uno': '{n} contradicha',
    'cotejo.contradicho.varios': '{n} contradichas',
    // Las que repiten una promesa de /promesas no son cotejadas: van aparte.
    'cotejo.promesas.uno': '{n} promesa ya registrada',
    'cotejo.promesas.varios': '{n} promesas ya registradas',
    'ledger.firmado': 'firmado',
    'ledger.firmadoTitulo': 'Grupo firmado por una persona, sobre el tramo {tramo} de la sesión',
    // La tarjeta de una declaración (ClaimLedger) en /plenos/:id y /departamentos/:slug.
    // Sólo el rótulo: la cita, la explicación del verificador, el texto de cada fila
    // y las firmas son dato y salen como vinieron. El veredicto y
    // el tipo van por su valor (CLAIM_VERDICTS, ALLOWED_CLAIM_TYPES y el rótulo neutro
    // de claim-type-label.js), y de aquí lee usePlenoClaims.js el castellano de las
    // páginas que aún no traducen (tests/i18n-mapa-enums.test.ts).
    'declaraciones.veredicto.verificado': 'Verificado',
    'declaraciones.veredicto.parcial': 'Parcial',
    'declaraciones.veredicto.contradicho': 'Contradicho',
    'declaraciones.veredicto.sin-datos': 'Sin datos',
    'declaraciones.veredicto.promesa-repetida': 'Promesa repetida',
    // EstadoLlano (src/lib/estado-llano.js): el rótulo en lugar del código. Los
    // nombres de pasada son los de `TRINQUETE` en /metodologia.
    'estado.encargo.biography': 'Biografía',
    'estado.encargo.investigation': 'Investigación',
    'estado.encargo.profile': 'Perfil',
    'estado.encargo.topic-deep-dive': 'Tema a fondo',
    'estado.pasada.verdict-engine': 'Re-derivación del motor',
    'estado.pasada.llm-second-pass': 'Segunda pasada LLM',
    'estado.pasada.nli-grounding': 'Anclaje NLI',
    'estado.pasada.nli': 'Anclaje NLI',
    'estado.pasada.llm': 'Segunda pasada LLM',
    'estado.pasada.curator-downgrade': 'Retractación de curador',
    'estado.pasada.curator-upgrade': 'Subida firmada',
    'estado.especificacionEsperada.publicada': 'Publicada',
    'estado.especificacionEsperada.muestra-insuficiente': 'Muestra insuficiente',
    'estado.especificacionEsperada.sin-declaracion-propia': 'Sin coste propio',
    'estado.promesa.documentada': 'Documentada',
    'estado.promesa.en-verificacion': 'En verificación',
    'estado.promesa.en-progreso': 'En progreso',
    'estado.promesa.cumplida': 'Cumplida',
    'estado.promesa.parcial': 'Parcial',
    'estado.promesa.no-ejecutada': 'No ejecutada',
    'estado.promesa.inviable': 'Inviable',
    // Las frases de /promesas que llevan dentro el rótulo de un estado: si el
    // rótulo se traduce y la frase no, la tarjeta mezcla dos idiomas.
    'promesas.estado.recogida':
      '«{estado}» dice que la promesa está recogida con su fuente, no que su ejecución esté acreditada.',
    'promesas.estado.registrada':
      '«{estado}» dice que la promesa quedó registrada, no que su ejecución esté acreditada — y su fuente ya no se puede consultar.',
    'promesas.estado.sinDocumento': 'Ningún documento curado acredita todavía su ejecución.',
    'promesas.motor.propone': 'El motor propone estado:',
    'promesas.motor.fundamentacion': 'Fundamentación ({n} evidencias):',
    'promesas.tarjeta.sinEvidencia': 'Sin evidencia curada',
    'promesas.tarjeta.copiaArchivada': 'copia archivada ↗',
    'promesas.tarjeta.enlaceRoto': 'enlace roto · sin copia archivada',
    'declaraciones.tipo.promesa': 'Promesa',
    'declaraciones.tipo.afirmacion_numerica': 'Afirmación numérica',
    'declaraciones.tipo.cita_obra': 'Obra citada',
    'declaraciones.tipo.cita_convenio': 'Convenio citado',
    'declaraciones.tipo.acusacion_publica': 'Acusación pública',
    'declaraciones.tipo.valoracion_politica': 'Valoración política',
    'declaraciones.tipo.afirmacion': 'Afirmación',
    // El tema de una declaración (ALLOWED_CLAIM_TOPICS en src/scraper/pleno-claim.ts),
    // en su tarjeta de /declaraciones y en el filtro. `other` es el cajón del
    // extractor cuando no sabe de qué trata la cita: no es un tema más.
    'declaraciones.tema.fiscal': 'Fiscal',
    'declaraciones.tema.vivienda': 'Vivienda',
    'declaraciones.tema.movilidad': 'Movilidad',
    'declaraciones.tema.medio-ambiente': 'Medio ambiente',
    'declaraciones.tema.social': 'Acción social',
    'declaraciones.tema.cultura': 'Cultura',
    'declaraciones.tema.seguridad': 'Seguridad',
    'declaraciones.tema.empleo': 'Empleo',
    'declaraciones.tema.urbanismo': 'Urbanismo',
    'declaraciones.tema.salud': 'Salud',
    'declaraciones.tema.transparencia': 'Transparencia',
    'declaraciones.tema.educacion': 'Educación',
    'declaraciones.tema.other': 'Sin clasificar',
    'declaraciones.sinAtribuir': 'sin atribuir',
    // Dónde consta el literal de una declaración (`MarcaDeProcedencia`). El chip
    // es el de /hallazgos; la nota es propia: una declaración no se reancla.
    'declaraciones.procedencia.sustituida.nota':
      'Estas palabras salen de la transcripción anterior de la sesión, que se volvió a transcribir con un motor mejor; en la vigente, que no es más corta, no aparecen así. El motor anterior traducía a menudo al castellano lo dicho en valencià —y entonces las cifras pueden no coincidir con lo que se dijo— o lo redactaba a su manera. La marca habla del texto, no de quién habló, y el veredicto se calculó sobre estas mismas palabras.',
    'declaraciones.procedencia.sinDeterminar.nota':
      'No podemos situar estas palabras en la transcripción vigente de la sesión: o no la hay, o tiene menos palabras que la que sustituyó, y entonces su ausencia puede deberse al cambio de motor o a un tramo que la nueva pasada no cubre. No afirmamos ninguna de las dos cosas.',
    'declaraciones.procedencia.dudosa.nota':
      'La transcripción vigente de esta sesión no supera nuestra comprobación de calidad: el texto muestra fallos del motor que la produjo, como frases repetidas que nadie dijo o pasajes traducidos a otra lengua. Contra ese texto no se puede confirmar que estas sean las palabras que se dijeron, aparezcan o no en él; si la sesión tiene una transcripción anterior, pueden salir de ella, de un motor que a menudo traducía o redactaba a su manera. Hace falta volver a transcribir la sesión y extraer de nuevo sus declaraciones. La marca habla del texto, no de quién habló.',
    'declaraciones.evidencia.una': 'evidencia',
    'declaraciones.evidencia.varias': 'evidencias',
    // La fuente de cada fila de evidencia (EVIDENCE_KINDS).
    'ledger.evidencia.tender': 'Contrato',
    'ledger.evidencia.bdns': 'Subvención BDNS',
    'ledger.evidencia.budget': 'Presupuesto',
    'ledger.evidencia.promise': 'Promesa documentada',
    'ledger.evidencia.prior-claim': 'Pleno anterior',
    'ledger.evidencia.factcheck': 'Verificación de prensa',
    'ledger.evidencia.boe': 'BOE',
    'ledger.evidencia.agenda': 'Orden del día',
    'ledger.evidencia.licitacion': 'Licitación',
    // Qué mide la puntuación de una fila y qué no (claim-provenance.js, rotuloDeParecido).
    'ledger.parecido': 'parecido con lo citado {n} · no mide si lo confirma',
    // Contra qué se cotejó y quién dio el veredicto: dos preguntas, dos rótulos
    // (claim-provenance.js, fuentesComprobadas y etiquetaVerificador).
    'ledger.fuentes': 'Fuentes comprobadas: {fuentes}',
    'ledger.fuentes.ninguna': 'ninguna',
    'ledger.fuentes.noConstan': 'no constan',
    // Cada corpus de esa línea (CORPUS_IDS, claim-verdicts.ts). En minúscula: van en
    // la lista tras los dos puntos y dentro de la frase «No se encontró registro en …»
    // que la tarjeta re-deriva (claim-provenance.js, resumenSegunFuentes).
    'ledger.corpus.tenders': 'contratos',
    'ledger.corpus.tenders-ted': 'contratos anunciados en TED',
    'ledger.corpus.bdns': 'subvenciones (BDNS)',
    'ledger.corpus.budget': 'presupuesto',
    'ledger.corpus.promises': 'promesas documentadas',
    'ledger.corpus.padron': 'padrón',
    'ledger.corpus.paro': 'paro registrado',
    'ledger.corpus.prior-claims': 'plenos anteriores',
    'ledger.corpus.factcheck': 'verificaciones de prensa',
    'ledger.corpus.boe': 'BOE',
    'ledger.corpus.plenos-agendas': 'órdenes del día de los plenos',
    // El motivo lo escribe quien firma y no se traduce (MotivoDeRegistroPosterior.jsx).
    'ledger.registroPosterior': 'Por qué se cita un registro posterior a la frase:',
    'ledger.veredicto': 'Veredicto: {verificador}',
    'verificador.llm': 'verificador LLM',
    'verificador.nli': 'verificador NLI',
    'verificador.determinista': 'verificador determinista',
    'verificador.sinAnotar': 'sin verificador anotado',
    'verificador.bajada.persona': 'corregido por un curador',
    'verificador.bajada.automatica': 'rebajado en una revisión automática',
    'verificador.bajada.no-consta': 'rebajado; no consta quién lo decidió',
    'verificador.motivoFirmado': '{rotulo} · motivo firmado por {firma}',
    'verificador.subida.firmada': 'subido por una persona · firmado por {firma}',
    'verificador.subida.sinFirma': 'subido; no consta quién lo firmó',
    'verificador.explicacionFirmada': '{rotulo} · explicación firmada por {firma}',
    // Donde iba una explicación que habla de la tarea del verificador y no de la cita
    // (resumenes-retirados.js).
    'ledger.resumenRetirado':
      'Explicación retirada: el verificador LLM guardó aquí una nota sobre su propia tarea.',
    // Donde iba la explicación de una retractación del motor sin firma: habla de una lista
    // de candidatos que no se guardó (claim-provenance.js, `explicacionSinLista`).
    'ledger.resumenSinLista':
      'Explicación retirada: el verificador LLM la escribió sobre una lista de registros que no se guardó, y sin esa lista no se puede comprobar. Un «sin datos» no es un desmentido: la afirmación puede ser cierta.',
    'ledger.cargando': 'Cargando verificaciones…',
    // El puente de importe bajo una fila CONTRATO (importe-de-contrato.ts): qué es la
    // cifra que imprime la fila y qué importe del mismo expediente es la citada.
    'puente.frase': '{impreso} es {queEs}. {sujeto} {magnitud}: la cifra citada ({cifra}).',
    'puente.sujeto.expediente': 'El mismo expediente',
    'puente.sujeto.lote': 'El lote {n} del mismo expediente',
    'puente.sujeto.loteSinNumero': 'Un lote del mismo expediente',
    'puente.queEs.finalAmountNoTaxes': 'el importe de adjudicación, sin IVA',
    'puente.queEs.initialAmountNoTaxes': 'el presupuesto base de licitación, sin IVA',
    'puente.queEs.finalAmount': 'el importe de adjudicación, con IVA',
    'puente.queEs.initialAmount': 'el presupuesto base de licitación, con IVA',
    'puente.queEs.totalValueEur': 'el valor total que publica TED',
    'puente.queEs.award_amount_eur': 'el importe que publica la fila',
    'puente.queEs.awarded_amount': 'el importe que publica la fila',
    'puente.queEs.amount': 'el importe que publica la fila',
    'puente.magnitud.finalAmount': 'se adjudicó por {v} con IVA',
    'puente.magnitud.finalAmountNoTaxes': 'se adjudicó por {v} sin IVA',
    'puente.magnitud.initialAmount': 'salió a licitación por {v} con IVA',
    'puente.magnitud.initialAmountNoTaxes': 'salió a licitación por {v} sin IVA',
    'puente.magnitud.estimatedValue': 'tiene un valor estimado de {v}',
    'puente.magnitud.contractValue': 'tiene un valor estimado de {v}',

    // Pleno detail (/plenos/:id)
    'plenoDetail.notFound': 'Sesión no encontrada',
    'plenoDetail.back': '← Todos los plenos',
    'plenoDetail.summary': 'Resumen',
    // El título de la pestaña del navegador y del enlace que se comparte. El 1 y el 11
    // piden «de l’» en valenciano; en castellano las dos claves dicen lo mismo.
    'plenoDetail.tituloPestana': 'Pleno del {fecha}',
    'plenoDetail.tituloPestana.vocal': 'Pleno del {fecha}',
    'plenoDetail.agenda': 'Orden del día',
    'plenoDetail.votes': 'Votaciones',
    'plenoDetail.declarations': 'Declaraciones cotejadas',
    'plenoDetail.findings': 'Hallazgos editoriales',
    'plenoDetail.transcript': 'Ver transcripción',
    'plenoDetail.transcriptLoading': 'Cargando transcripción…',
    'plenoDetail.transcriptMissing': 'Transcripción no disponible para esta sesión.',
    'plenoDetail.video': '▸ Ver vídeo',
    'plenoDetail.empty.agenda': 'Sin orden del día publicado para esta sesión.',
    // Sin «del acta»: el resultado sale de la sesión en regmeet y el desglose de la
    // transcripción del audio, y de las sesiones más recientes aún no hay acta
    // publicada. Desde el 26-10-2026 la frase sale también en el resumen.
    'plenoDetail.empty.votes':
      'Todavía no hemos transcrito las votaciones de esta sesión. No significa que no las hubiera.',
    'plenoDetail.votesPending': 'sin transcribir',
    // La nota de la ficha de votaciones cuando hay alguna: el número a secas se leía
    // como las votaciones de la sesión, y son las que hemos transcrito.
    'plenoDetail.votesTranscribed.uno': 'transcrita',
    'plenoDetail.votesTranscribed.varios': 'transcritas',
    'plenoDetail.extractionPending': 'sin extraer',
    'plenoDetail.empty.findings': 'Sin hallazgos editoriales para esta sesión.',
    // "Todavía no lo hemos recogido" ≠ "no hubo puntos". La sesión se celebró;
    // lo que falta es nuestra ingesta, no el orden del día.
    'plenoDetail.agendaPending': 'sin recoger',
    'plenoDetail.agendaPendingLong': 'Orden del día aún no recogido para esta sesión',
    'plenoDetail.empty.agendaPending':
      'Todavía no hemos podido recoger el orden del día de esta sesión desde la sede de plenos. La sesión se celebró; el dato falta por nuestra parte, no por la del Ayuntamiento.',
    // La línea del resumen, pieza a pieza, en singular y en plural. «Transcritas»,
    // como el índice de /plenos: son las votaciones que hemos transcrito, no las
    // que hubo, y detrás va el aviso del índice (`plenos.indice.lede.aviso`).
    'plenoDetail.line.agenda.uno': '{n} punto en el orden del día',
    'plenoDetail.line.agenda.varios': '{n} puntos en el orden del día',
    'plenoDetail.line.votes.uno': '{n} votación transcrita ({aprobadas})',
    'plenoDetail.line.votes.varios': '{n} votaciones transcritas ({aprobadas})',
    'plenoDetail.line.approved.uno': '{n} aprobada',
    'plenoDetail.line.approved.varios': '{n} aprobadas',
    'plenoDetail.line.corregidas.uno': '{n} de estas votaciones está corregida',
    'plenoDetail.line.corregidas.varios': '{n} de estas votaciones están corregidas',
    'plenoDetail.line.declarations.uno': '{n} declaración cotejada',
    'plenoDetail.line.declarations.varios': '{n} declaraciones cotejadas',
    // La leyenda de la barra de declaraciones del resumen.
    'plenoDetail.mix.cotejadas': 'cotejadas',
    'plenoDetail.mix.sinContraste': 'sin contraste',
    'plenoDetail.line.declarationsPending': 'declaraciones sin extraer',
    'plenoDetail.line.findings.uno': '{n} hallazgo editorial',
    'plenoDetail.line.findings.varios': '{n} hallazgos editoriales',
    // El resto de /plenos/:id, que seguía escrito a mano o salía como token del
    // enum (tests/components/pleno-detalle-valencia.test.jsx). Las tablas de los
    // hooks (OUTCOME_LABEL, SECTION_LABEL, SEVERITY_LABEL, DIRECTION_LABEL) leen
    // su castellano de aquí.
    'plenoDetail.empty.declarations': 'Sin declaraciones contrastables para esta sesión.',
    'plenoDetail.transcriptActa':
      'Texto del acta oficial, no del audio. Las marcas de tiempo son sintéticas: el acta es un resumen ya redactado por secretaría, así que una cita literal de aquí cita el acta, no la intervención.',
    'plenoDetail.transcriptAudio':
      'Transcripción automática del audio de la sesión. Puede contener errores de reconocimiento; el acta oficial prevalece.',
    'plenoDetail.transcriptDefectuosa':
      'Esta transcripción no supera nuestra comprobación de calidad: el texto muestra fallos del motor que la produjo, como frases repetidas que nadie dijo o pasajes traducidos a otra lengua. Hasta que se vuelva a transcribir no debe leerse como un registro de lo que se dijo, y las declaraciones y las citas de esta sesión llevan la marca «transcripción defectuosa».',
    'plenoDetail.expediente': 'Expte. {expediente}',
    'plenoDetail.voto.resultado': 'Resultado',
    'plenoDetail.voto.desglose': 'Desglose',
    'plenoDetail.voto.cotejadoContra': 'cotejado contra {fuente}',
    // Encima de la barra de una votación cuyo reparto necesita salvedad: va con
    // la cifra, no en la fila de la fuente de debajo.
    'plenoDetail.voto.salvedadReparto': 'Quién votó qué: {nota}.',
    // Los hallazgos de la sesión por tema (scraper/hallazgos-por-tema.ts): el tema es el de
    // las declaraciones que citan, y la gravedad se cuenta una vez en vez de ir delante de
    // cada título.
    'plenoDetail.hallazgos.porTema': 'Agrupados por el tema de las declaraciones que citan.',
    'plenoDetail.hallazgos.sinTema': 'Sin declaraciones publicadas que den su tema',
    'plenoDetail.hallazgos.gravedad': 'Por su gravedad: {lista}.',
    'plenoDetail.hallazgos.critical.uno': '{n} crítico',
    'plenoDetail.hallazgos.critical': '{n} críticos',
    'plenoDetail.hallazgos.notable.uno': '{n} relevante',
    'plenoDetail.hallazgos.notable': '{n} relevantes',
    'plenoDetail.hallazgos.informational.uno': '{n} informativo',
    'plenoDetail.hallazgos.informational': '{n} informativos',
    'plenoDetail.voto.desgloseRetirado': 'DESGLOSE POR GRUPOS RETIRADO',
    'plenoDetail.voto.desgloseCorregido': 'DESGLOSE POR GRUPOS CORREGIDO',
    'plenoDetail.voto.resultadoCorregido':
      'Resultado corregido el {fecha}: antes decía «{anterior}».',
    'plenoDetail.voto.tituloCorregido': 'Título corregido el {fecha}: antes decía «{anterior}».',
    'pleno.desenlace.aprobado': 'Aprobado',
    'pleno.desenlace.rechazado': 'Rechazado',
    'pleno.desenlace.retirado': 'Retirado',
    'pleno.desenlace.aplazado': 'Aplazado',
    'pleno.sentido.a_favor': 'A favor',
    'pleno.sentido.en_contra': 'En contra',
    'pleno.sentido.abstencion': 'Abstención',
    'pleno.sentido.ausente': 'Ausente',
    'pleno.seccion.apertura': 'Apertura',
    'pleno.seccion.resolutiva': 'Resolutiva',
    'pleno.seccion.informativa': 'Informativa',
    'pleno.seccion.ruegos': 'Ruegos y preguntas',
    'pleno.seccion.otro': '—',
    'pleno.gravedad.informational': 'Informativo',
    'pleno.gravedad.notable': 'Relevante',
    'pleno.gravedad.critical': 'Crítico',
    'pleno.grupoNoIdentificado': 'Grupo no identificado',
    'pleno.fuenteVoto.acta': 'Acta oficial',
    'pleno.fuenteVoto.regmeet': 'Portal de sesiones (regmeet)',
    'pleno.fuenteVoto.transcripcion': 'Transcripción automática de la sesión',
    'pleno.fuenteVoto.video': 'Vídeo de la sesión',
    'pleno.fuenteVoto.transcripcion.sinCotejar':
      'transcripción automática, sin cotejar con otra fuente',
    'pleno.fuenteVoto.video.sinCotejar': 'leído del vídeo, sin cotejar con otra fuente',
    'findings.card.cabecera': '{fecha} · ficha {ficha} · editado por {editor}',
    'findings.card.replica': 'Réplica de {grupo} · {fecha}',
    // La ficha de /hallazgos y /hallazgos/:id (`FindingDetailCard`) y la huella de un
    // hallazgo retirado (`RetiradaDatos`). El castellano es, letra por letra, el que las
    // páginas escribían a mano: lo leen las pruebas e2e y la revisión lectora.
    'findings.detalle.cabecera': '{fecha} · pleno {pleno} · editado por {editor}',
    'findings.detalle.enlace': 'ficha {ficha}',
    'findings.detalle.enlace.title': 'Enlace permanente a este hallazgo',
    'findings.detalle.individual.title':
      'El nombre lo puso un curador, que declaró el tramo de la grabación que escuchó',
    'findings.detalle.banda.dicho': 'Lo que se dijo',
    'findings.detalle.banda.cotejo': 'Contra qué se cotejó',
    'findings.detalle.banda.replica': 'Derecho de réplica',
    'findings.detalle.sinLiterales': 'Esta ficha no publica ningún literal.',
    // Describe el REGISTRO, no el mundo: `pleno-findings.json` no separa «se cotejó y
    // no salió nada» de «no se cotejó».
    'findings.detalle.sinCotejos':
      'Esta ficha no publica ningún documento cotejado. Eso no dice que no exista: dice que aquí no consta.',
    'findings.detalle.replica.fuente': 'Fuente →',
    'findings.detalle.replica.abierta':
      'Abierto desde {fecha} · sin respuesta. ¿Eres el grupo afectado? Contacta con la redacción para ejercerlo · ver {enlace}',
    'findings.retirada.cabecera': '{id} · pleno {fecha} · retirado {retirado} · {editor}',
    'findings.retirada.recuento': '{citas} cita(s) y {documentos} documento(s) cotejado(s) ·',
    'findings.retirada.motivo': 'Motivo: {motivo}',
    // La bitácora de una ficha corregida (`BitacoraCorrecciones`): /hallazgos,
    // /promesas, /laboratorio. Los rótulos castellanos son los que exporta el
    // componente (`ROTULO_TEXTO_*`), que leen otras páginas y las pruebas.
    'bitacora.resumen': 'Bitácora de correcciones · {n}',
    'bitacora.enmendados.uno': '{n} motivo enmendado',
    'bitacora.enmendados.varios': '{n} motivos enmendados',
    'bitacora.textoRetirado': 'Texto retirado',
    'bitacora.textoVigente': 'Texto vigente',
    'bitacora.textoSustituido':
      'Texto que puso esta corrección, vigente hasta el {fecha}, cuando otra corrección lo cambió',
    'bitacora.textoRetiradoDespues': 'Texto que puso esta corrección; la cita se retiró el {fecha}',
    // Qué cita de la ficha es la de una fila `quote.<i>…`: el campo cuenta desde 0
    // y la ficha desde 1 (src/lib/posicion-en-bitacora.js).
    'bitacora.campo.cita': 'cita {n}',
    'bitacora.campo.citaRetirada': 'cita retirada después',
    'bitacora.campo.citaQueRetira': 'la cita que retiró esta corrección',
    'bitacora.literalRetenido':
      'esta corrección cambió el texto de una cita que la puerta editorial retiene, así que la bitácora no reproduce ninguna de sus dos versiones; deja su huella, que cualquiera con el texto puede rehacer:',
    'bitacora.grupoRetenido.rotulo': 'Grupo de un solo escaño',
    'bitacora.grupoRetenido.texto':
      'esta corrección cambió un texto que nombraba a un grupo con un solo concejal, y nombrar ese grupo es nombrar a esa persona, así que la bitácora no reproduce {cual}.',
    'bitacora.grupoRetenido.ninguna': 'ninguna de sus dos versiones',
    'bitacora.grupoRetenido.retirada': 'el texto que había antes de esta corrección',
    'bitacora.grupoRetenido.puesta': 'el texto que puso esta corrección',
    'bitacora.motivo': 'Motivo:',
    'bitacora.motivoEnmendadoEl': 'Motivo (enmendado el {fecha}):',
    'bitacora.motivoEnmendado': 'Motivo enmendado',
    'bitacora.enmienda.anterior':
      'El motivo anterior no se reproduce; queda su huella, que cualquiera con una copia anterior puede rehacer:',
    'bitacora.escanoUnico.nota':
      'Las versiones que nombraban a un grupo de un solo escaño siguen en el repositorio público del proyecto: esta página deja de enseñarlas, no las retira.',
    'bitacora.escanoUnico.enlace': 'Por qué, en la metodología',
    'findings.refs.tipo.tender': 'contrato',
    'findings.refs.tipo.bdns': 'subvención BDNS',
    'findings.refs.tipo.budget': 'presupuesto',
    'findings.refs.tipo.promise': 'promesa',
    'findings.refs.tipo.pleno-video': 'vídeo del pleno',
    'findings.refs.tipo.pleno-acta': 'acta del pleno',
    'findings.refs.tipo.press': 'prensa',
    'findings.refs.tipo.document': 'documento',
    'findings.refs.tipo.transcript': 'transcripción',

    // Quejas empty state
    'quejas.empty.title': 'El canal de quejas ciudadanas ya está abierto — no hay datos todavía',
    // Por qué un cargo no lleva cifras de respuesta. El plazo de la LPACAP corre
    // desde el registro: sin registro no hay respuesta que contar, ni silencio.
    'quejas.reloj.sinRegistro':
      'Ninguna queja de esta área ha llegado todavía al registro del ayuntamiento. El plazo legal corre desde el registro: sin él no hay respuesta que contar, ni silencio.',
    'quejas.reloj.sinRegistro.corto': 'sin registro',
    'quejas.reloj.exportIncompleto':
      'El listado publicado no coincide con el recuento del bot, así que no se puede saber qué quejas llegaron al registro.',
    'quejas.reloj.exportIncompleto.corto': 'listado parcial',
    'quejas.reloj.sinDatos': 'No se han podido leer las quejas publicadas.',
    'quejas.reloj.sinDatos.corto': 'sin datos',
    // La nota bajo el mapa de /quejas cuando no pinta todas (QuejasHeatmap). La
    // segunda, con el listado truncado: entonces no se sabe si las que faltan
    // tienen barrio, y no se afirma.
    'quejas.mapa.cobertura':
      'El mapa sitúa {nPintadas} de las {nPublicadas} quejas publicadas. Las demás no tienen barrio en el mapa: llegaron sin ubicación, o con una que no cae en ninguno de sus barrios; el casco urbano, por ejemplo, no tiene.',
    'quejas.mapa.coberturaParcial':
      'El mapa sitúa {nPintadas} de las {nPublicadas} quejas publicadas. El listado publicado no coincide con el recuento del bot, así que no se puede saber cuántas de las demás tienen barrio.',
    // Con el listado entero, pero con alguna queja cuyo barrio no está en el
    // mapa: no se dice «no tienen barrio», se dan las dos cifras.
    'quejas.mapa.coberturaDesglose':
      'El mapa sitúa {nPintadas} de las {nPublicadas} quejas publicadas. De las demás, sin barrio: {nSinBarrio}; con un barrio que el mapa no tiene: {nDesconocidas}.',
    // La ficha de una queja (/quejas/:id). El estado y la categoría son enums del
    // bot: las tablas STATE_LABEL y CATEGORY_LABEL de useQuejas leen su castellano
    // de aquí, para que las páginas que aún no se traducen no puedan discrepar.
    'quejas.estado.capturada': 'Reuniendo apoyos',
    'quejas.estado.apoyada_verificada': 'Verificada',
    'quejas.estado.registrada': 'Registrada en sede',
    'quejas.estado.notificada_10d': 'Acuse recibido',
    'quejas.estado.en_tramite': 'En trámite',
    'quejas.estado.resuelta': 'Resuelta',
    'quejas.estado.silencio_negativo': 'Silencio administrativo',
    'quejas.estado.escalada_sindic': 'Escalada al Síndic',
    'quejas.estado.cerrada_no_registrada': 'Cerrada sin registrar',
    'quejas.categoria.via_publica': 'Vía pública',
    'quejas.categoria.limpieza': 'Limpieza',
    'quejas.categoria.zonas_verdes': 'Zonas verdes',
    'quejas.categoria.alumbrado': 'Alumbrado',
    'quejas.categoria.trafico': 'Tráfico',
    'quejas.categoria.mobiliario_urbano': 'Mobiliario urbano',
    'quejas.categoria.ruido': 'Ruido',
    'quejas.categoria.agua_saneamiento': 'Agua y saneamiento',
    'quejas.categoria.transporte': 'Transporte',
    'quejas.categoria.transparencia': 'Transparencia',
    'quejas.categoria.urbanismo': 'Urbanismo',
    'quejas.categoria.accesibilidad': 'Accesibilidad',
    'quejas.categoria.seguridad': 'Seguridad',
    'quejas.categoria.cultura': 'Cultura',
    'quejas.categoria.educacion': 'Educación',
    'quejas.categoria.servicios_sociales': 'Servicios sociales',
    'quejas.categoria.medio_ambiente': 'Medio ambiente',
    'quejas.categoria.residuos': 'Residuos',
    'quejas.categoria.comercio': 'Comercio',
    'quejas.categoria.fiestas': 'Fiestas',
    'quejas.categoria.vivienda': 'Vivienda',
    'quejas.categoria.agricultura': 'Agricultura',
    'quejas.categoria.mayores': 'Mayores',
    'quejas.categoria.juventud': 'Juventud',
    'quejas.categoria.turismo': 'Turismo',
    'quejas.categoria.salud': 'Salud',
    'quejas.categoria.deportes': 'Deportes',
    'quejas.categoria.igualdad': 'Igualdad',
    'quejas.categoria.bienestar_animal': 'Bienestar animal',
    'quejas.categoria.otros': 'Otros',
    'quejas.detalle.volver': '← Feed de quejas',
    'quejas.detalle.eyebrow': 'Queja ciudadana · {id}',
    'quejas.detalle.compartir': 'Queja {id} · {categoria} · {estado}',
    'quejas.detalle.apoyos': '{n} apoyos',
    'quejas.detalle.responsable': 'Responsable político',
    'quejas.detalle.texto.eyebrow': 'Texto de la queja',
    'quejas.detalle.texto.titulo': 'Detalle ciudadano (literal, salvo datos personales retirados)',
    'quejas.detalle.foto.eyebrow': 'Imagen adjunta',
    'quejas.detalle.foto.titulo': 'Foto ciudadana (anonimizada)',
    'quejas.detalle.foto.alt': 'Imagen de la queja anonimizada automáticamente',
    'quejas.detalle.foto.pie':
      '🔒 Imagen anonimizada automáticamente · caras y matrículas difuminadas antes de publicar. Si la enviaste tú y ves datos personales, escribe {olvidar} al bot para retirarla; si apareces en ella, pide su retirada desde el {aviso}.',
    'quejas.detalle.foto.avisoLegal': 'aviso legal',
    'quejas.detalle.relacion.eyebrow': 'Relación por zona y materia · no causal',
    'quejas.detalle.relacion.titulo': 'Posibles actuaciones municipales relacionadas',
    'quejas.detalle.relacion.nota':
      'Contratos municipales que coinciden con esta queja en {zona} y/o {materia}. La coincidencia {no} implica que el contrato resuelva el problema — es una relación de contexto, no causal.',
    'quejas.detalle.relacion.zona': 'zona',
    'quejas.detalle.relacion.materia': 'materia',
    'quejas.detalle.relacion.no': 'no',
    'quejas.detalle.relacion.pastilla':
      'Relación determinista y verificable — coincidencia de zona y/o materia',
    'quejas.detalle.relacion.verContrato': 'Ver contrato en contrataciondelestado.es →',
    'quejas.detalle.relacion.adjudicado': 'Adjudicado el {fecha}',
    'quejas.detalle.reloj.eyebrow': 'Reloj legal',
    'quejas.detalle.reloj.titulo': 'Plazo LPACAP en curso',
    'quejas.detalle.reloj.registrada': 'Registrada',
    'quejas.detalle.reloj.plazoMaximo': 'Plazo máximo',
    'quejas.detalle.reloj.meses': '{n} meses',
    'quejas.detalle.reloj.mes': '1 mes',
    'quejas.detalle.reloj.restantes': 'Días restantes',
    'quejas.detalle.reloj.excedidos': 'Días excedidos',
    'quejas.detalle.reloj.ultimoDia': 'Último día',
    'quejas.detalle.reloj.prorrogado': 'prorrogado: el {dia} es inhábil (art. 30.5 LPACAP)',
    'quejas.detalle.reloj.oPrimerHabil': '{dia} o el primer día hábil siguiente',
    'quejas.detalle.reloj.sinCalendario':
      'Falta el calendario de días inhábiles de {anio}, y sin él no se sabe si el último día se prorroga (art. 30.5 LPACAP). Hasta que se añada, este reloj no cuenta los días ni da el plazo por vencido.',
    'quejas.detalle.reloj.asiento': 'Asiento sede',
    'quejas.detalle.historial.eyebrow': 'Hecho y por hacer',
    'quejas.detalle.historial.titulo': 'El camino de esta queja',
    'quejas.detalle.camino.ahora': 'Ahora',
    'quejas.detalle.camino.pendiente': 'Pendiente',
    'quejas.detalle.camino.apoyos.ahora': 'Reuniendo apoyos: lleva {n} de {umbral}',
    'quejas.detalle.camino.apoyos.detalle':
      'Con {umbral} apoyos pasa a la lista que una persona voluntaria presenta en el registro del Ayuntamiento, en lotes semanales.',
    'quejas.detalle.camino.registro': 'Entrada en el registro del Ayuntamiento',
    'quejas.detalle.camino.registro.ahora': 'Lista para presentar en el registro del Ayuntamiento',
    'quejas.detalle.camino.registro.detalle':
      'Desde que entra en el registro corre el plazo para contestar.',
    'quejas.detalle.camino.respuesta': 'Contestación del Ayuntamiento',
    'quejas.detalle.camino.respuesta.detalle':
      'Tiene {acuse} días para acusar recibo y {plazo} para contestar, desde el registro.',
    'quejas.detalle.camino.respuesta.detalle.transparencia':
      'Tiene {plazo} para contestar, desde el registro.',
    'quejas.detalle.camino.sindic': 'Si no contesta a tiempo: el Síndic de Greuges',
    'quejas.detalle.camino.sindic.ahora': 'Se puede acudir al Síndic de Greuges',
    'quejas.detalle.camino.sindic.detalle': 'Es gratis y no quita otros recursos.',
    'quejas.detalle.camino.consell':
      'Si no contesta a tiempo: una reclamación al Consell de Transparència',
    'quejas.detalle.camino.consell.ahora': 'Se puede reclamar al Consell de Transparència',
    'quejas.detalle.camino.cerrada': 'Cerrada sin presentar en el registro',
    'quejas.detalle.hito.capturada': 'Enviada al bot de CivicPulse',
    'quejas.detalle.hito.capturada.detalle': 'Por Telegram · barrio {barrio}',
    'quejas.detalle.hito.verificada': 'Verificada por la comunidad',
    'quejas.detalle.hito.verificada.detalle':
      '{n} apoyos vecinales · umbral del lote semanal alcanzado',
    'quejas.detalle.hito.registrada': 'Registrada en sede electrónica',
    'quejas.detalle.hito.registrada.detalle':
      'Asiento {asiento} · inicio del reloj legal ({plazo})',
    'quejas.detalle.hito.silencio': 'Silencio administrativo negativo',
    'quejas.detalle.hito.silencio.detalle': 'Plazo legal vencido · art. 24 LPACAP',
    'quejas.detalle.hito.sindic': 'Escalada al Síndic de Greuges CV',
    'quejas.detalle.hito.sindic.detalle': 'Ley 2/2021 · resoluciones públicas',
    'quejas.detalle.hito.resuelta': 'Resuelta',
    'quejas.detalle.replica.eyebrow': 'Derecho de réplica oficial',
    'quejas.detalle.replica.titulo': 'Respuesta del Ayuntamiento',
    'quejas.detalle.replica.fuente': 'Fuente primaria →',
    'quejas.detalle.acciones.eyebrow': 'Acciones',
    'quejas.detalle.acciones.titulo': '¿Qué puedes hacer?',
    'quejas.detalle.acciones.apoyar': 'Apoyar:',
    'quejas.detalle.acciones.apoyar.texto': 'escribe {comando} al bot de Telegram.',
    'quejas.detalle.acciones.sindic': 'Presentar queja al Síndic:',
    'quejas.detalle.acciones.responder': 'Responder como responsable público:',
    'quejas.detalle.acciones.responder.texto':
      'contacta con la redacción según se indica en {aviso}.',
    'quejas.detalle.noEncontrada.eyebrow': 'No encontrada',
    'quejas.detalle.noEncontrada.titulo': 'Queja {id}',
    'quejas.detalle.noEncontrada.texto':
      'Esta queja no aparece en el snapshot actual. Puede que haya sido archivada o que el identificador sea incorrecto.',
    'quejas.detalle.noEncontrada.volver': '← Volver al feed público',
    'dashboard.empty.title': 'El canal está abierto, aún no hay quejas',

    // Cambios · delta-digest page
    'cambios.eyebrow': 'Esta semana en Riba-roja',
    'cambios.title': 'Novedades',
    'cambios.intro':
      'Lo que ha cambiado en los últimos {dias} días en las fuentes que leemos: plenos, contratos adjudicados, subvenciones, el portal de participación, el canal de quejas y la prensa.',
    'cambios.ventana': '{n} días',
    'cambios.kind.pleno': 'Pleno municipal',
    'cambios.kind.licitacion': 'Contrato adjudicado',
    'cambios.kind.subvencion': 'Subvención',
    'cambios.kind.participa': 'Participación ciudadana',
    'cambios.kind.queja': 'Queja ciudadana',
    'cambios.kind.prensa': 'Prensa',
    'cambios.n.uno': '1 cambio',
    'cambios.n': '{n} cambios',
    'cambios.mas': 'Y {n} más en esta ventana.',
    'cambios.total.uno': 'Total: 1 cambio · ventana de {dias} días',
    'cambios.total': 'Total: {n} cambios · ventana de {dias} días',
    'cambios.vacio':
      'No hay ninguna tarjeta que enseñar en esta ventana. Prueba a ampliarla a 14 o 30 días.',
    'cambios.contrato.adjudicataria': 'Adjudicado a {nombre}',
    // Un importe con su IVA dicho, y la falta de importe dicha: las comparten /cambios,
    // la ficha de queja y las tarjetas de contrato. La cifra llega ya con su «€»
    // (`euros`, lib/formatters).
    'importe.sinIva': '{importe} sin IVA',
    'importe.noPublicado': 'importe no publicado',
    'cambios.contrato.tituloOficial': 'Título oficial: {titulo}',
    'cambios.prensa.enSitios': 'En {n} sitios:',
    'cambios.compartir.queja': 'Queja {id} · {categoria}',
    'cambios.sesion.ordinario': 'Sesión ordinaria',
    'cambios.sesion.extraordinario': 'Sesión extraordinaria',
    'cambios.sesion.urgente': 'Sesión urgente',
    'cambios.sesion.municipal': 'Sesión municipal',
    'cambios.frase.titulo': 'En una frase',
    'cambios.frase.hechos': 'En los últimos {dias} días, el Ayuntamiento {lista}.',
    'cambios.frase.hecho.pleno.uno': 'celebró 1 pleno',
    'cambios.frase.hecho.pleno': 'celebró {n} plenos',
    'cambios.frase.hecho.licitacion.uno': 'adjudicó 1 contrato',
    'cambios.frase.hecho.licitacion': 'adjudicó {n} contratos',
    'cambios.frase.hecho.subvencion.uno': 'abrió 1 convocatoria de subvenciones',
    'cambios.frase.hecho.subvencion': 'abrió {n} convocatorias de subvenciones',
    'cambios.frase.hecho.participa.uno': 'publicó 1 entrada en su portal de participación',
    'cambios.frase.hecho.participa': 'publicó {n} entradas en su portal de participación',
    'cambios.frase.noConsta': 'No consta {lista} en los últimos {dias} días.',
    'cambios.frase.ni': ' ni ',
    'cambios.frase.ninguno.pleno': 'ningún pleno',
    'cambios.frase.ninguno.licitacion': 'ningún contrato adjudicado',
    'cambios.frase.ninguno.subvencion': 'ninguna convocatoria municipal de subvenciones',
    'cambios.frase.ninguno.participa': 'ninguna entrada en el portal de participación',
    'cambios.frase.sinDatos': 'Sin datos de {fuente} desde el {fecha}.',
    'cambios.frase.sinDatos.nunca': 'No se han podido leer los datos de {fuente}.',
    'cambios.frase.fuente.pleno': 'plenos',
    'cambios.frase.fuente.licitacion': 'contratos',
    'cambios.frase.fuente.subvencion': 'subvenciones',
    'cambios.frase.fuente.participa': 'participación',
    'cambios.frase.fuente.queja': 'quejas',
    'cambios.frase.fuente.prensa': 'prensa',
    'cambios.frase.quejas.ninguna':
      'En el canal de quejas de CivicPulse no hay ninguna enviada en estos días.',
    'cambios.frase.quejas.una': 'En el canal de quejas de CivicPulse hay 1 enviada en estos días.',
    'cambios.frase.quejas': 'En el canal de quejas de CivicPulse hay {n} enviadas en estos días.',
    'cambios.frase.prensa.ninguna': 'Ninguna noticia que mencione Riba-roja en estos días.',
    'cambios.frase.prensa.una': 'Hay 1 noticia que menciona Riba-roja.',
    'cambios.frase.prensa': 'Hay {n} noticias que mencionan Riba-roja.',
    'cambios.frase.prensa.municipal.una': ' Una es de la web del Ayuntamiento.',
    'cambios.frase.prensa.municipal': ' {n} son de la web del Ayuntamiento.',

    // Departamentos — per-concejalía accountability dashboard
    // Cargo (per-concejal) detail
    'cargos.detalle.notFound': 'Concejal no encontrado.',
    'hallazgo.volver': '← Todos los hallazgos',
    'hallazgo.cabecera.automatica': 'Redacción automática',
    'hallazgo.cabecera.editorial': 'Verificación editorial',
    'hallazgo.noEncontrado': 'Hallazgo no encontrado',
    'hallazgo.noEncontradoTexto':
      'Este enlace no corresponde a ningún hallazgo publicado ni retirado.',
    'hallazgo.retirado': 'Hallazgo retirado',
    'hallazgo.retiradoTexto':
      'Se publicó y después se retiró. No se reproduce lo que decía: queda la huella de la retirada, con su motivo.',
    'hallazgo.errorCarga': 'No se han podido cargar los hallazgos',
    'hallazgo.metodologia': 'Cómo se redactan y se corrigen los hallazgos',
    'hallazgos.area.filtered': 'Filtrado por área',
    'hallazgos.area.clear': 'ver todos',
    'hallazgos.area.note':
      'Hallazgos cuyas declaraciones se clasifican en esta área. La atribución de cada hallazgo es al GRUPO político que habló, nunca a una persona concreta.',
    // La lista /hallazgos: lo que no es ficha. Un par de asteriscos marca negrita
    // (`Marcado`); las cifras se derivan del dato al pintar.
    'hallazgos.lista.cabecera.automatica': 'Redacción automática · {maquina} de {total}',
    'hallazgos.lista.titulo': 'Hallazgos sobre declaraciones en pleno',
    'hallazgos.lista.intro':
      'Cada hallazgo toma una o más afirmaciones literales de un pleno y las sitúa en su contexto documental (contratos, subvenciones, presupuesto, promesas). Hasta agosto de 2026 los redactaba un proceso automático bajo reglas fijas, salvo los que llevan la firma de una persona; desde noviembre ese proceso ya no corre, y uno nuevo lo firma una persona; el pie de cada ficha dice quién la editó, y un nombre como «auto-curation-v1» significa que el texto lo escribió una máquina. Cada ficha lista los documentos con los que se ha cotejado —lo corroboren o no— y da derecho de réplica literal al grupo afectado.',
    'hallazgos.lista.eficiencia':
      'Esta página verifica **declaraciones en pleno**. Los hallazgos sobre **cuánto cuesta cada servicio** —que no citan a nadie porque no los dijo nadie: salen de las cifras que el ayuntamiento remite al ministerio— se publican junto a los datos de los que salen, en {enlace}.',
    'hallazgos.lista.eficiencia.enlace': 'eficiencia',
    'hallazgos.lista.cifra.total': 'Total hallazgos',
    'hallazgos.lista.cifra.critical': 'Críticos',
    'hallazgos.lista.cifra.notable': 'Relevantes',
    'hallazgos.lista.cifra.informational': 'Informativos',
    'hallazgos.lista.filtro.severidad': 'Severidad',
    'hallazgos.lista.filtro.todas': 'todas',
    'hallazgos.lista.filtro.grupo': 'Grupo',
    'hallazgos.lista.filtro.todos': 'todos',
    'hallazgos.lista.filtro.pleno': 'Pleno',
    'hallazgos.lista.vacia':
      'Todavía no hay hallazgos editoriales publicados. El flujo de curación es: extraer declaraciones → verificar contra datos → promover a hallazgo.',
    'hallazgos.lista.ninguno': 'Ninguno coincide con los filtros actuales.',
    'hallazgos.lista.pleno': 'Pleno · {fecha}',
    'hallazgos.lista.retirados.titulo': 'Hallazgos retirados · {n}',
    'hallazgos.lista.retirados.texto':
      'Publicados y después retirados. No se reproduce lo que decían: cada uno se retiró por lo que decía —su motivo va debajo de su huella—, así que republicar el texto aquí devolvería a la web exactamente aquello que la retirada quita. Queda la huella — {sha256} del original, por si alguien conserva una copia y quiere comprobar que coincide.',
    'hallazgos.lista.como.titulo': 'Cómo se escribe un hallazgo.',
    'hallazgos.lista.como.texto':
      'Hasta agosto de 2026, un proceso automático agrupaba las afirmaciones extraídas de las transcripciones del pleno, las cotejaba con la base documental municipal y redactaba el título y el resumen bajo reglas fijas{cuantas}. Ese proceso ya no corre: un hallazgo nuevo lo escribe y lo firma una persona. El pie de cada ficha dice quién la editó, y un nombre como «auto-curation-v1» significa que el texto lo escribió una máquina, no una persona. Los grupos afectados pueden responder con cita literal por la {enlace}.',
    'hallazgos.lista.como.cuantas':
      ': de los {total} publicados, **{maquina} los firma una máquina**',
    'hallazgos.lista.como.enlace': 'vía de rectificación',
    'hallazgos.lista.como.metodologia': 'Leer metodología →',
    'hallazgos.lista.transcripciones':
      '**Citas y transcripciones.** Varias sesiones se transcribieron una segunda vez con un motor mejor. De los {quotes} literales publicados aquí, **{enVigente}** aparecen en la transcripción vigente de su sesión; **{soloEnSustituida}** sólo en la que se sustituyó, y {sinDeterminar} no se pueden situar en ninguna de las dos{dudosas}. Todos, salvo los {enVigente} primeros, llevan su marca al lado. No reescribimos ninguna cita por nuestra cuenta. {enlace}',
    'hallazgos.lista.transcripciones.dudosas':
      '; otros **{n}** son de sesiones cuya transcripción vigente es defectuosa',
    'hallazgos.lista.transcripciones.enlace': 'Qué significa cada marca →',
    'hallazgos.lista.contraste':
      '**Citas y datos municipales.** Las afirmaciones que sostienen estas citas se cotejan automáticamente con los datos del ayuntamiento. De las {citasConClaim} de aquí, el cotejo encontró algún dato sobre **{shown}**; para **{toggle}** no encontró nada que las confirme ni que las desmienta, y otras **{hidden}** son acusaciones públicas sin ese contraste, que en {enlace} no se publican. Llevan su marca al lado: que una acusación no tenga contraste no la declara falsa, y por sí solo no retira nada.',
    'hallazgos.lista.contraste.registro': 'el registro de declaraciones',
    'hallazgos.lista.contraste.retiradas':
      'Lo que sí se ha retirado está arriba, en las **{n}** fichas que se quedaron sin ninguna cita publicable.',
    'hallazgos.lista.contraste.enlace': 'Por qué se publican aquí →',
    // Cross-checked documents. The date qualifier is chrome, not data: it says
    // WHICH date is being shown, so «7 feb 2023» beneath a 2026 debate cannot
    // be read as the debate's own date.
    'findings.refs.crossChecked': 'Documentos cotejados',
    // Bajo el rótulo, lo que la lista no dice. Se leía como «lo que respalda la
    // ficha» encima de contratos que sólo compartían palabras con las citas
    // (PlenoFindings.jsx, `RefList`).
    'findings.refs.crossChecked.nota':
      'Estos documentos se cotejaron con las citas: estar en la lista no dice que las confirmen.',
    // La grabación de la sesión NO es un documento cotejado: es de donde salen
    // las citas. Iban en la misma lista, así que una ficha cuyo único cotejo
    // era el vídeo del propio pleno enseñaba «DOCUMENTOS COTEJADOS ·
    // PLENO-VIDEO» debajo de un texto que promete haber buscado en la
    // contratación, las subvenciones y el presupuesto. Cotejo que no encuentra
    // nada y procedencia de la cita son dos hechos, y sólo el segundo estaba
    // ahí. Medido: de 40 hallazgos, 2 no tenían más cotejo que el vídeo.
    'findings.refs.provenance': 'Procedencia de las citas',
    'findings.refs.contradiction': 'Documentos que contradicen',
    // De qué ficha es la lista, con el nombre que imprime su cabecera. La banda
    // cierra la ficha, y aplanada la página el vídeo del pleno de una ficha se
    // leyó contra la siguiente, de otra sesión (`codigoDeFicha`).
    'findings.refs.ficha': 'ficha {ficha}',
    'findings.refs.date.award': 'adjudicación',
    'findings.refs.date.formalized': 'formalización',
    'findings.refs.date.start': 'inicio',
    'findings.refs.date.opened': 'apertura de ofertas',
    'findings.refs.date.submission': 'plazo de presentación',
    'findings.refs.date.session': 'sesión',
    'findings.refs.date.none': 'sin fecha publicada',
    'findings.refs.date.noneTitle':
      'El registro público de este documento no publica ninguna fecha utilizable. No significa que sea reciente.',
    // Tres estados y sólo tres, más el silencio mientras el snapshot carga. Un
    // expediente que acabó sin contrato y un contrato firmado se leían igual
    // bajo «Documentos cotejados». «Sin contrato» y no «anulado»: el estado que
    // más lo dispara, `void`, es en PLACSP un lote DESIERTO (useTenders.js).
    'findings.refs.status.cancelled': 'sin contrato',
    'findings.refs.status.cancelledTitle':
      'El procedimiento terminó sin contrato: se anuló, se desistió o quedó desierto. El ayuntamiento no llegó a firmarlo.',
    'findings.refs.status.committed': 'adjudicado',
    'findings.refs.status.committedTitle':
      'El registro publica este expediente como adjudicado o formalizado: hay contrato.',
    'findings.refs.status.in-flight': 'en licitación',
    'findings.refs.status.in-flightTitle':
      'El expediente sigue en marcha: publicado, en evaluación o con adjudicación sólo provisional. Todavía no hay contrato firme.',
    'findings.refs.status.none': 'sin estado',
    'findings.refs.status.noneTitle':
      'El registro público de este documento no publica ningún estado utilizable. No significa que se anulara ni que se firmara.',
    // Las citas de una ficha y sus notas (`CitasDeLaFicha`, en /plenos/:id y en
    // /hallazgos/:id). Las citas son dato y se pintan como se publican; esto es lo
    // que las rotula y las explica. El castellano es, letra por letra, el que la
    // página escribía a mano: lo citan pruebas, descartes de la revisión lectora y
    // /metodologia. «Cita» va sola y el número aparte, porque en valencià se escribe
    // igual.
    'findings.citas.cita': 'Cita',
    'findings.citas.lista': '{inicio} y {ultima}',
    'findings.citas.rotulo.una': 'Cita {lista}',
    'findings.citas.rotulo.varias': 'Citas {lista}',
    'findings.citas.sujeto.una': 'la cita {lista}',
    'findings.citas.sujeto.varias': 'las citas {lista}',
    'findings.citas.deLaFicha': '{citas} de la ficha {ficha}',
    'findings.citas.sinAtribuir': 'sin atribuir',
    // El hueco de una cita retenida. El rótulo es `ROTULO_CITA_RETENIDA`
    // (src/lib/cita-retenida.js), que la bitácora y la copia servida usan en
    // castellano; tests/components/citas-de-la-ficha-valencia.test.jsx los ata.
    'findings.citas.retenida.rotulo': 'Literal retenido',
    'findings.citas.retenida.estaCita': 'esta cita',
    'findings.citas.retenida.laFicha': 'La ficha',
    'findings.citas.retenida.laFichaDe': 'La ficha {ficha}',
    'findings.citas.retenida.pie':
      '{cual} es una acusación que el verificador no ha podido contrastar con ningún registro municipal, así que la ficha no reproduce su literal, y la misma puerta la retiene en el registro de declaraciones. No decimos que sea falsa: decimos que no consta.',
    'findings.citas.retenida.atribuye': '{laFicha} atribuye {cual} a {grupo}.',
    'findings.citas.retenida.sinGrupo': '{laFicha} no atribuye {cual} a ningún grupo.',
    // De qué transcripción salen las palabras (`PROVENANCE_MARK`).
    'findings.citas.procedencia.sustituida.chip': 'no consta en la transcripción revisada',
    'findings.citas.procedencia.sustituida.title':
      'La sesión se transcribió de nuevo con un motor mejor y estas palabras no aparecen en el texto nuevo.',
    'findings.citas.procedencia.sustituida.nota.una':
      'Sesión re-transcrita con un motor mejor. {sujeto} consta en la transcripción anterior y no en la vigente, que no tiene menos palabras: la literalidad entrecomillada es la del primer transcriptor y no está confirmada contra el mejor texto disponible. Reanclarla es trabajo de una persona; aquí no se reescribe sola.',
    'findings.citas.procedencia.sustituida.nota.varias':
      'Sesión re-transcrita con un motor mejor. {sujeto} constan en la transcripción anterior y no en la vigente, que no tiene menos palabras: la literalidad entrecomillada es la del primer transcriptor y no está confirmada contra el mejor texto disponible. Reanclarla es trabajo de una persona; aquí no se reescribe sola.',
    'findings.citas.procedencia.sinDeterminar.chip': 'no hemos podido comprobarlo',
    'findings.citas.procedencia.sinDeterminar.title':
      'No podemos decir si estas palabras cambiaron al re-transcribir o si el tramo no está cubierto.',
    'findings.citas.procedencia.sinDeterminar.nota':
      'La transcripción vigente de esta sesión es más corta que la que sustituyó, así que la ausencia de las palabras de {sujeto} puede deberse al cambio de motor o a un tramo que la nueva pasada no cubre. No afirmamos ninguna de las dos cosas.',
    'findings.citas.procedencia.dudosa.chip': 'transcripción defectuosa',
    'findings.citas.procedencia.dudosa.title':
      'La transcripción vigente de esta sesión no supera nuestra comprobación de calidad: hay que volver a transcribirla.',
    'findings.citas.procedencia.dudosa.nota.una':
      'La transcripción vigente de esta sesión no supera nuestra comprobación de calidad: el texto muestra fallos del motor que la produjo, como frases repetidas que nadie dijo o pasajes traducidos a otra lengua. {sujeto} no se puede cotejar contra ella: que las palabras aparezcan o no en ese texto no confirma la literalidad entrecomillada. Hace falta volver a transcribir la sesión; no reescribimos la cita por nuestra cuenta. La marca habla del texto, no de quién habló.',
    'findings.citas.procedencia.dudosa.nota.varias':
      'La transcripción vigente de esta sesión no supera nuestra comprobación de calidad: el texto muestra fallos del motor que la produjo, como frases repetidas que nadie dijo o pasajes traducidos a otra lengua. {sujeto} no se pueden cotejar contra ella: que las palabras aparezcan o no en ese texto no confirma la literalidad entrecomillada. Hace falta volver a transcribir la sesión; no reescribimos las citas por nuestra cuenta. La marca habla del texto, no de quién habló.',
    'findings.citas.procedencia.enlace': 'Cómo se comprueba una cita →',
    // Si algún dato municipal respalda lo que dicen (`CONTRAST_MARK`, por la puerta
    // de claim-public-gate.ts).
    'findings.citas.contraste.lead.una':
      '{citas} se cotejó automáticamente con la base documental municipal —la contratación desde 2017, las subvenciones y las promesas publicadas— y no apareció ningún dato que la confirme ni que la desmienta. Eso no la convierte en falsa: quiere decir que no lo sabemos — y sobre hechos anteriores a esa cobertura, que no podíamos saberlo.',
    'findings.citas.contraste.lead.varias':
      '{citas} se cotejaron automáticamente con la base documental municipal —la contratación desde 2017, las subvenciones y las promesas publicadas— y no apareció ningún dato que las confirme ni que las desmienta. Eso no las convierte en falsas: quiere decir que no lo sabemos — y sobre hechos anteriores a esa cobertura, que no podíamos saberlo.',
    'findings.citas.contraste.toggle.chip': 'sin contraste en los datos',
    'findings.citas.contraste.toggle.title':
      'El verificador no halló ningún dato municipal que confirme ni desmienta lo que se afirma aquí.',
    'findings.citas.contraste.toggle.nota.una':
      'no es una acusación; en el registro de declaraciones del pleno sale publicada con esta misma etiqueta.',
    'findings.citas.contraste.toggle.nota.varias':
      'no son acusaciones; en el registro de declaraciones del pleno salen publicadas con esta misma etiqueta.',
    'findings.citas.contraste.hidden.chip': 'acusación no contrastada',
    'findings.citas.contraste.hidden.title':
      'Es una acusación pública que el verificador no pudo contrastar con ningún dato municipal. No decimos que sea falsa.',
    'findings.citas.contraste.enlace': 'Qué significa que una cita quede sin contraste →',
    // La nota de «acusación no contrastada» (`notaAcusacionSinContrastar`): su
    // cabecera cuenta las ocho pasadas que la dejaron así.
    'findings.citas.acusacion.laFicha': 'la ficha',
    'findings.citas.acusacion.laFichaDe': 'la ficha {ficha}',
    'findings.citas.acusacion.huecos.sinCitas':
      'ni en la cita, donde queda a la vista el hueco «{rotulo}» con su motivo',
    'findings.citas.acusacion.huecos.una':
      'ni en {sujeto}, donde queda a la vista su hueco «{rotulo}» con su motivo',
    'findings.citas.acusacion.huecos.varias':
      'ni en {sujeto}, donde quedan a la vista sus huecos «{rotulo}» con su motivo',
    'findings.citas.acusacion.base.una':
      'es una acusación pública que el verificador no ha podido contrastar. La misma puerta que la retiene en el registro de declaraciones del pleno la retiene aquí: {laFicha} no reproduce su literal —{huecos}, ni en su bitácora de correcciones, ni en los datos de la ficha que sirve este sitio—',
    'findings.citas.acusacion.base.varias':
      'son acusaciones públicas que el verificador no ha podido contrastar. La misma puerta que las retiene en el registro de declaraciones del pleno las retiene aquí: {laFicha} no reproduce sus literales —{huecos}, ni en su bitácora de correcciones, ni en los datos de la ficha que sirve este sitio—',
    'findings.citas.acusacion.cierre.una':
      'Se retiene la cita, no lo que se dijo: la transcripción completa de la sesión sigue publicada.',
    'findings.citas.acusacion.cierre.varias':
      'Se retienen las citas, no lo que se dijo: la transcripción completa de la sesión sigue publicada.',
    'findings.citas.acusacion.sinEditor':
      '{base}; el pie de la ficha dice quién la editó. {cierre}',
    'findings.citas.acusacion.maquina':
      '{base}, y la ficha la editó un proceso automático ({quien}): es lo habitual en esta página —casi todas las fichas las redactó el mismo proceso—, no una excepción decidida para este caso. {cierre}',
    'findings.citas.acusacion.persona': '{base}, y la ficha la editó {quien}. {cierre}',
    'cargos.detalle.actividad.eyebrow': 'Actividad de sus áreas',
    'cargos.detalle.actividad.title': 'Qué se ha debatido y verificado en sus concejalías',
    'cargos.detalle.actividad.intro':
      'Cifras de las áreas que dirige, no de la persona. Las votaciones se registran por grupo político y las declaraciones se atribuyen al grupo que habló, nunca a un concejal concreto: por eso se enlazan aquí en lugar de mostrarse bajo su ficha.',
    'cargos.detalle.actividad.votos.uno': 'votación',
    'cargos.detalle.actividad.votos.varios': 'votaciones',
    'cargos.detalle.actividad.declaraciones.uno': 'declaración cotejada',
    'cargos.detalle.actividad.declaraciones.varios': 'declaraciones cotejadas',
    'cargos.detalle.actividad.hallazgos': 'hallazgos del área →',
    'datos.boe.eyebrow': 'Boletín Oficial del Estado',
    'datos.boe.intro':
      'Actos del Estado que nombran a Riba-roja: convenios, expropiaciones, resoluciones de personal o subvenciones nominativas que ninguna fuente municipal publica.',
    'datos.boe.empty':
      'Sin entradas en los últimos 30 días. El rastreo cubre solo ese periodo, así que esto significa "nada publicado este mes", no "nada nunca".',
    'presupuesto.ted.eyebrow': 'Contratos sobre el umbral europeo · TED',
    'presupuesto.ted.notices': 'anuncios',
    'presupuesto.ted.valued': 'con importe declarado',
    'presupuesto.ted.intro':
      'Anuncios del Ayuntamiento en el Diario Oficial de la UE: los contratos que superan el umbral europeo, entre ellos líneas NextGenerationEU y de reconstrucción por la DANA. Complementa el feed de PLACSP, que a veces los publica más tarde.',
    'presupuesto.ted.concentracion':
      'No es un volumen repartido: el mayor anuncio se lleva el {pct} % del total ({importe}), porque una concesión se adjudica por todo su plazo de una vez.',
    'presupuesto.ted.note':
      'TED no publica título descriptivo para estos anuncios —el número ES el identificador—, así que cada fila enlaza al original. El símbolo ≈ marca los anuncios sin fecha exacta: el año se recupera del número de publicación y no se inventa un día.',
    // /presupuesto · lámina 5b. Toda cifra va en un {marcador}: la frase la
    // deriva `scraper/presupuesto-lectura`, el catálogo sólo pone las palabras.
    // Un par de asteriscos marca negrita; lo pinta <Marcado> en la página.
    'presupuesto.eyebrow': 'Hacienda pública · ejercicio {year} · aprobado y ejecutado',
    'presupuesto.eyebrow.aprobado': 'Hacienda pública · ejercicio {year} · CONPREL',
    'presupuesto.title': 'Presupuesto municipal {year}',
    'presupuesto.title.sinAnio': 'Presupuesto municipal',
    'presupuesto.loading': 'Cargando datos reales de MinHac (CONPREL)…',
    'presupuesto.error': 'No se pudo cargar el presupuesto real.',
    // /presupuesto bajo la cascada: la tarjeta del mapa de lo adjudicado y sus
    // pestañas (presupuesto.gasto), las subvenciones, las obras, la contratación
    // menor y el titular de la deuda, que se compone de sus campos en src/lib.
    'presupuesto.gasto.eyebrow': 'Contratación municipal · {periodo} · Gobierto/PLACSP',
    'presupuesto.gasto.eyebrow.sinPeriodo': 'Contratación municipal · Gobierto/PLACSP',
    'presupuesto.gasto.titulo': '¿A dónde va el dinero en contratos?',
    'presupuesto.gasto.adjudicadoSinIva': 'adjudicado sin IVA',
    'presupuesto.gasto.ejercicios': '{n} ejercicios, no un año',
    'presupuesto.gasto.intro.total': 'El total de arriba es {todo}:',
    'presupuesto.gasto.intro.todo': 'todo lo adjudicado en contratos, no solo obras',
    'presupuesto.gasto.intro.obrasPct': 'las obras son el {pct} %',
    'presupuesto.gasto.intro.grueso': 'el grueso',
    'presupuesto.gasto.intro.resto':
      'y el resto son servicios de ámbito municipal, suministros y otros —el desglose completo está en «{pestana}».',
    'presupuesto.gasto.intro.periodo':
      'Y es de {periodo}, no de un solo ejercicio: puesto sin periodo al lado de un presupuesto anual se lee mucho mayor de lo que es.',
    'presupuesto.gasto.intro.noRepartido': 'No es un volumen repartido:',
    'presupuesto.gasto.intro.mayorConcesion':
      'el mayor contrato —una concesión de {importe}— se lleva él solo el {pct} % del total, porque una concesión se adjudica por todo su plazo de una vez.',
    'presupuesto.gasto.intro.mayor':
      'el mayor contrato —{importe}— se lleva él solo el {pct} % del total.',
    'presupuesto.gasto.intro.situados':
      'Solo se sitúan los contratos cuyo título nombra una zona, y ahí sí predominan las obras ({pct} %). Tamaño del círculo = € adjudicado en la zona · ámbar cuando la mitad o más es recuperación DANA.',
    'presupuesto.gasto.intro.situadosSinPct':
      'Solo se sitúan los contratos cuyo título nombra una zona. Tamaño del círculo = € adjudicado en la zona · ámbar cuando la mitad o más es recuperación DANA.',
    'presupuesto.gasto.soloDana': 'Solo DANA',
    'presupuesto.gasto.pestana.explorar': 'Explorar contratos',
    'presupuesto.gasto.pestana.contratistas': '¿Quién recibe el dinero?',
    'presupuesto.gasto.pestana.tipos': 'Tipos de contrato',
    'presupuesto.gasto.pestanas.aria': 'Vistas de los contratos',
    'presupuesto.gasto.mapa.aria': 'Mapa interactivo de los contratos municipales por zona',
    'presupuesto.gasto.mapa.ariaVacio': 'Mapa de los contratos municipales por zona',
    'presupuesto.gasto.mapa.vacio': 'Aún no hay contratos situables en el periodo seleccionado.',
    'presupuesto.gasto.contratos.uno': '{n} contrato',
    'presupuesto.gasto.contratos.varios': '{n} contratos',
    'presupuesto.gasto.tiempo.reproducir': 'Reproducir línea de tiempo',
    'presupuesto.gasto.tiempo.pausar': 'Pausar línea de tiempo',
    'presupuesto.gasto.tiempo.aria': 'Línea de tiempo de los contratos situados',
    'presupuesto.gasto.cobertura.conPeriodo':
      'De {total} adjudicados en contratos (sin IVA) {periodo} —suma acumulada de {n} ejercicios, no de un año—, {situado} ({pct}%) se pueden situar en el mapa.',
    'presupuesto.gasto.cobertura.sinPeriodo':
      'De {total} adjudicados en contratos (sin IVA), {situado} ({pct}%) se pueden situar en el mapa.',
    'presupuesto.gasto.cobertura.aLoLargo': 'a lo largo de {periodo}',
    'presupuesto.gasto.cobertura.resto':
      'El resto de ese importe adjudicado son contratos cuyo título no nombra una zona (servicios, suministros y obras sin lugar citado): no se inventa una ubicación. Un contrato que cita dos zonas suma en ambas, pero cuenta una sola vez aquí.',
    'presupuesto.gasto.zona.todas': '← todas las zonas',
    'presupuesto.gasto.buscar': 'Buscar contrato o empresa…',
    'presupuesto.gasto.filtro.zona': 'Filtrar por zona',
    'presupuesto.gasto.filtro.zonas': 'Todas las zonas',
    'presupuesto.gasto.filtro.tipo': 'Filtrar por tipo',
    'presupuesto.gasto.filtro.tipos': 'Todo tipo',
    'presupuesto.gasto.resultado.uno': 'resultado',
    'presupuesto.gasto.resultado.varios': 'resultados',
    'presupuesto.gasto.resultado.pagina': '{desde}–{hasta}, página {pagina} de {paginas}',
    'presupuesto.gasto.comprometido': 'son dinero comprometido (adjudicado o formalizado).',
    // La cifra de esa fila es el presupuesto base de licitación, no el importe
    // por el que se firmó, porque la fuente no publica el segundo. Se avisa
    // sólo ahí: en una fila sin adjudicar la pastilla de estado ya lo dice.
    'presupuesto.gasto.sinAdjudicacion': 'importe de licitación',
    'contrato.corregido': 'Estado corregido: el registro municipal lo publica como',
    'contrato.corregido.fuente': 'ver la Plataforma de Contratación',
    'presupuesto.gasto.fueraDeCifras.uno':
      'El otro consta en el registro público pero no cuenta en las cifras de arriba:',
    'presupuesto.gasto.fueraDeCifras.varios':
      'Los otros {n} constan en el registro público pero no cuentan en las cifras de arriba:',
    'presupuesto.gasto.listado': 'listado de contratos',
    'presupuesto.gasto.razonesSociales': '{n} razones sociales',
    'presupuesto.gasto.contratistas.resumen':
      'Las cinco primeras suman {n} de cada 100 €, y la mayor, ella sola, {mayor}. En total son {total} adjudicatarios.',
    'presupuesto.gasto.contratistas.adjudicado': 'Es lo adjudicado, no lo pagado.',
    'presupuesto.gasto.contratistas.ventas':
      'Incluye {n} ventas de parcelas, en las que el Ayuntamiento cobra en vez de pagar.',
    'presupuesto.gasto.contratistas.compra': 'compró al Ayuntamiento: pagó, no cobró',
    'presupuesto.gasto.dana': 'Recuperación DANA ≈ {pct}% del importe adjudicado.',
    'presupuesto.subvenciones.eyebrow': 'BDNS · {municipales} convocatorias municipales',
    'presupuesto.subvenciones.eyebrow.recibidas': ' · {n} concesiones al Ayuntamiento',
    'presupuesto.subvenciones.recibidas.titulo': 'Concedidas al Ayuntamiento',
    'presupuesto.subvenciones.recibidas.texto':
      '{n} concesiones al NIF del Ayuntamiento (P4621600H){span}, en {conv} convocatorias: {importe} concedidos. Es lo concedido; los pagos son otro registro de la BDNS, y una convocatoria puede dar varias concesiones. La BDNS no devuelve por el NIF concesiones anteriores a {desde}. Las más recientes:',
    'presupuesto.subvenciones.titulo': 'Subvenciones · Base Nacional',
    'presupuesto.subvenciones.fuente': 'Datos reales de MinHac BDNS · pap.hacienda.gob.es',
    'presupuesto.obras.eyebrow': 'Urbanismo · infraestructuras',
    'presupuesto.obras.titulo': 'Obras de infraestructura · fichas municipales 2019–2024',
    'presupuesto.obras.intro':
      '{n} obras publicadas por el Ayuntamiento en fichas oficiales: {renove} actuaciones del Plan RENOVE de adecuación de viales (ejecutadas 2023–2024) y {feder} obras de 2019–2020 cofinanciadas con el FEDER de la Comunitat Valenciana 2014–2020.',
    'presupuesto.obras.intro.soloFeder':
      '{n} obras publicadas por el Ayuntamiento en fichas oficiales: {feder} obras de 2019–2020 cofinanciadas con el FEDER de la Comunitat Valenciana 2014–2020.',
    'presupuesto.obras.ultimas': 'Últimas fichas publicadas: feb 2024',
    'presupuesto.obras.ejecutadas': 'obras ya ejecutadas · no refleja obras posteriores',
    'presupuesto.obras.renove': 'Plan RENOVE',
    'presupuesto.obras.baja': 'baja',
    'presupuesto.obras.adj': 'adjudicado',
    'presupuesto.obras.previsto': 'previsto',
    'presupuesto.obras.meses': '{n} meses',
    'presupuesto.obras.inicio': 'inicio {fecha}',
    'presupuesto.obras.ejecucion': 'ejecución {fecha}',
    'presupuesto.obras.verFicha': 'Ver ficha ↗',
    'presupuesto.obras.fuente':
      'Fuente: Ayuntamiento de Riba-roja de Túria — Portal de Transparencia («obras de infraestructuras en curso») y página del Plan RENOVE de adecuación de viales.',
    'presupuesto.obras.listado': 'listado de obras',
    'presupuesto.menores.eyebrow': 'Contratación · vía directa',
    'presupuesto.menores.titulo': 'Contratos menores: {n} de {total}, {importe}',
    'presupuesto.menores.intro':
      'El contrato menor se adjudica {sinLicitacion}. Son el {pct} % de los contratos adjudicados o firmados y{importe}: muchos expedientes y poca parte del dinero.',
    'presupuesto.menores.intro.sinLicitacion': 'sin licitación ni publicidad previa',
    'presupuesto.menores.intro.importe': 'el {pct} % del importe',
    'presupuesto.menores.peso':
      'Ese segundo porcentaje depende mucho del denominador — una sola concesión de {importe}, adjudicada de una vez por todo su plazo, es el {cuota} % de todo lo contratado; apartándola, los menores serían el {sin} %.',
    'presupuesto.menores.iva':
      'Todas las cifras van {sinIva}, porque así define el techo el art. 118 de la Ley 9/2017 —{obras} en obras, {servicios} en servicios y suministros.',
    'presupuesto.menores.iva.sinIva': 'sin IVA',
    'presupuesto.menores.sobreTecho': '{n} por encima del techo del art. 118',
    'presupuesto.menores.frente': 'frente a',
    'presupuesto.menores.marca':
      'La marca «contrato menor» la pone el portal de contratación, no nosotros, y una etiqueta equivocada en origen se parece exactamente a un incumplimiento. Esto mide la distancia al límite legal y la publica; llamarlo infracción es un paso que no da un programa.',
    'presupuesto.menores.sinTecho': '{n} sin techo declarado para su tipo de contrato',
    'presupuesto.menores.sinImporte': '{n} sin importe neto publicado',
    'presupuesto.menores.sinComparar':
      '{lista}: no se comparan con el límite, en vez de darlos por dentro.',
    'presupuesto.menores.anulados':
      'Otros {n} venían marcados como menores y no llegaron a contrato —quedaron desiertos o se deshizo la adjudicación—: no cuentan como gasto ni se les mide el techo.',
    'presupuesto.menores.norma': 'Ley 9/2017, art. 118',
    'presupuesto.deuda.titular.igual': 'Sin cambio en {anio}',
    'presupuesto.deuda.titular.sube': 'Sube en {anio}',
    'presupuesto.deuda.titular.baja': 'Baja en {anio}',
    'presupuesto.deuda.titular.sigueSubiendo': 'Sube por {ordinal} año seguido',
    'presupuesto.deuda.titular.sigueBajando': 'Baja por {ordinal} año seguido',
    'presupuesto.deuda.titular.subioYBaja': 'Subió en {anterior} y en {anio} baja',
    'presupuesto.deuda.titular.bajoYSube': 'Bajó en {anterior} y en {anio} vuelve a subir',
    'presupuesto.deuda.titular.subioAniosYBaja': 'Subió {cardinal} años seguidos, y en {anio} baja',
    'presupuesto.deuda.titular.bajoAniosYSube':
      'Bajó {cardinal} años seguidos, y en {anio} vuelve a subir',
    'presupuesto.deuda.ordinal.2': 'segundo',
    'presupuesto.deuda.ordinal.3': 'tercer',
    'presupuesto.deuda.ordinal.4': 'cuarto',
    'presupuesto.deuda.ordinal.5': 'quinto',
    'presupuesto.deuda.ordinal.6': 'sexto',
    'presupuesto.deuda.ordinal.7': 'séptimo',
    'presupuesto.deuda.ordinal.otro': '{n}º',
    'presupuesto.deuda.cardinal.2': 'dos',
    'presupuesto.deuda.cardinal.3': 'tres',
    'presupuesto.deuda.cardinal.4': 'cuatro',
    'presupuesto.deuda.cardinal.5': 'cinco',
    'presupuesto.deuda.cardinal.6': 'seis',
    'presupuesto.deuda.cardinal.7': 'siete',
    'presupuesto.deuda.cardinal.otro': '{n}',
    'presupuesto.lede':
      'El ayuntamiento abrió el año con {inicial} de crédito, lo amplió en {mod} durante el ejercicio —un {pct} % más— y ejecutó {ejecutado}.',
    'presupuesto.lede.dominanteCero':
      ' Casi toda la ampliación, el {cuota} %, fue a {capitulo}, un capítulo que había empezado en cero.',
    // El cero de arriba sólo cuando las DOS fuentes lo abren en cero. Si no, se
    // dice de quién es, como el pie de «Capítulo a capítulo» (misma lectura,
    // `ceroDelDominante`).
    'presupuesto.lede.dominanteCeroDiscrepan':
      ' Casi toda la ampliación, el {cuota} %, fue a {capitulo}, que el estado de ejecución del propio Ayuntamiento abre en cero y el presupuesto remitido a CONPREL con {conprel}.',
    'presupuesto.lede.dominanteCeroSinConprel':
      ' Casi toda la ampliación, el {cuota} %, fue a {capitulo}, que el estado de ejecución del propio Ayuntamiento abre en cero y del que el presupuesto remitido a CONPREL no trae cifra.',
    'presupuesto.lede.dominanteCeroSinContraste':
      ' Casi toda la ampliación, el {cuota} %, fue a {capitulo}, que el estado de ejecución del propio Ayuntamiento abre en cero.',
    'presupuesto.lede.dominante': ' Casi toda la ampliación, el {cuota} %, fue a {capitulo}.',
    'presupuesto.lede.soloAprobado':
      'El presupuesto aprobado para {year} según el Ministerio de Hacienda es de {gastos} de gastos. Lo ejecutado aparece más abajo en cuanto el Ayuntamiento publica su estado de ejecución.',
    // Estado distinto del anterior: el listado municipal SÍ está publicado, pero
    // su crédito definitivo no es la suma de inicial y modificaciones. Decir
    // «en cuanto lo publique» ahí sería falso, y es justo el estado para el que
    // se escribió `cuadra`.
    'presupuesto.lede.sinCuadre':
      'El presupuesto aprobado para {year} según el Ministerio de Hacienda es de {gastos} de gastos. El estado de ejecución que publica el propio Ayuntamiento no cuadra consigo mismo este ejercicio: sus cuatro magnitudes van más abajo, una a una y sin sumarlas por él.',
    'presupuesto.lede.soloAprobado.sinTotal':
      'CONPREL, la fuente del Ministerio de Hacienda, no trae el total de gastos aprobado para {year}. Lo ejecutado aparece más abajo en cuanto el Ayuntamiento publica su estado de ejecución.',
    'presupuesto.lede.sinCuadre.sinTotal':
      'CONPREL, la fuente del Ministerio de Hacienda, no trae el total de gastos aprobado para {year}. El estado de ejecución que publica el propio Ayuntamiento no cuadra consigo mismo este ejercicio: sus cuatro magnitudes van más abajo, una a una y sin sumarlas por él.',
    'presupuesto.tres':
      'Esta página distingue en todo momento tres cosas que suelen confundirse: lo **aprobado**, lo **definitivo** tras modificaciones y lo **ejecutado**.',
    'presupuesto.tres.link': 'Cómo se leen los tres ↓',
    'presupuesto.meta':
      '{gastos} de gastos aprobados para {year} según CONPREL · {porHab} por habitante · {hab} habitantes · actualizado {fecha}',
    'presupuesto.meta.sinTotal':
      'CONPREL no trae el total de gastos aprobados para {year} · {hab} habitantes · actualizado {fecha}',
    // «En breve» de /metodologia: cada respuesta es una regla ya escrita en la
    // página, dicha en corto. Sin plazos ni cifras: viven en la regla.
    'metodologia.enBreve.titulo': 'En breve',
    'metodologia.enBreve.intro':
      'Cómo trabajamos, en cinco preguntas. Cada respuesta enlaza a la regla completa.',
    'metodologia.enBreve.saltar': 'Ir a las reglas completas ↓',
    'metodologia.enBreve.ver': 'Leer la regla ↓',
    'metodologia.enBreve.recorrido': 'El recorrido de un dato',
    'metodologia.enBreve.paso.1': 'Fuente pública',
    'metodologia.enBreve.paso.2': 'Con su fecha',
    'metodologia.enBreve.paso.3': 'Revisión',
    'metodologia.enBreve.paso.4': 'Publicado con enlace',
    'metodologia.enBreve.paso.5': 'Rectificable',
    'metodologia.enBreve.fuentes.pregunta': '¿De dónde salen los datos?',
    'metodologia.enBreve.fuentes.frase':
      'De fuentes oficiales —el propio Ayuntamiento, los ministerios, la Plataforma de Contratación, el BOE—, de datos abiertos como OpenStreetMap, de la prensa, citada como prensa, y de las quejas de los vecinos. La página de datos lista cada fuente con la fecha de su última lectura.',
    'metodologia.enBreve.fuentes.ver': 'Ver todas las fuentes →',
    'metodologia.enBreve.maquina.pregunta': '¿Lo publica una máquina?',
    'metodologia.enBreve.maquina.frase':
      'A veces, y con reglas. Un hallazgo o una promesa que afirme algo de un cargo concreto lleva siempre la firma de alguien del equipo. Por regla general, una máquina sólo publica sola lo que retira algo ya publicado, o lo nuevo que no nombra a ningún cargo y tiene su acierto medido. Los procesos que aún no cumplen esa regla se nombran en ella.',
    'metodologia.enBreve.comprobar.pregunta': '¿Cómo compruebo lo que decís?',
    'metodologia.enBreve.comprobar.frase':
      'Cada afirmación enlaza el documento del que sale, para que lo compruebes tú. Una promesa se atribuye con las palabras literales del partido, nunca con el titular de una noticia.',
    'metodologia.enBreve.nota.pregunta': '¿Ponéis nota al Ayuntamiento?',
    'metodologia.enBreve.nota.frase':
      'No. No clasificamos partidos ni puntuamos al Ayuntamiento ni a ningún concejal: los datos van sin juicio. Cuando concluimos algo, lo firma un editor con su nombre, aparte y con derecho de réplica.',
    'metodologia.enBreve.error.pregunta': '¿Y si os equivocáis?',
    'metodologia.enBreve.error.frase':
      'Cualquier persona, colectivo o partido puede pedir una rectificación, por GitHub o por correo. Tiene plazos fijos, los mismos del aviso legal.',
    // El índice de /metodologia y la frase con que abre cada apartado. Las frases se
    // escriben a mano y las revisa una persona, como el resto del contrato: no llevan
    // plazos ni cifras (tests/metodologia-indice.test.jsx).
    'metodologia.indice': 'En esta página',
    'metodologia.indice.apartados': '{n} apartados',
    'metodologia.indice.volver': 'Índice ↑',
    'metodologia.indice.aviso':
      'Cada apartado abre con lo esencial en una frase. Lo que vale es el texto entero, que va debajo.',
    'metodologia.enUnaFrase': 'En una frase',
    'metodologia.grupo.reglas': 'Reglas generales',
    'metodologia.grupo.datos': 'Datos y fuentes',
    'metodologia.grupo.cargos': 'Personas y cargos',
    'metodologia.grupo.plenos': 'Plenos y declaraciones',
    'metodologia.grupo.promesas': 'Promesas',
    'metodologia.grupo.quejas': 'Quejas',
    'metodologia.grupo.eficiencia': 'Eficiencia y laboratorio',
    'metodologia.grupo.correcciones': 'Correcciones y réplica',
    'metodologia.seccion.principios': 'Qué hacemos y qué no',
    'metodologia.seccion.politica-automatizacion': 'Qué se publica sin revisión',
    'metodologia.seccion.fuentes-auditadas': 'Fuentes auditadas',
    'metodologia.seccion.gasto-por-concejalia': 'Cómo se asigna un contrato',
    'metodologia.seccion.mapa-del-gasto': 'Mapa del gasto',
    'metodologia.seccion.corporacion': 'La lista de la corporación',
    'metodologia.seccion.mudanza-portal': 'La mudanza del portal',
    'metodologia.seccion.a-quien-se-pregunta': 'A quién se pregunta',
    'metodologia.seccion.encaje': 'Encaje declarado',
    'metodologia.seccion.biografias': 'Biografías',
    'metodologia.seccion.verificacion-declaraciones': 'Del discurso al contraste',
    'metodologia.seccion.trinquete-veredictos': 'El trinquete',
    'metodologia.seccion.citas-transcripcion': 'Citas marcadas',
    'metodologia.seccion.citas-contraste': 'Citas sin respaldo',
    'metodologia.seccion.plazos-vencidos': 'Votos y plazos vencidos',
    'metodologia.seccion.estados': 'Qué significa cada estado',
    'metodologia.seccion.limites-motor': 'Límites del motor',
    'metodologia.seccion.auto-curacion-promesas': 'Qué se auto-publica',
    'metodologia.seccion.camino-de-una-queja': 'Cómo llega una queja',
    'metodologia.seccion.relacion-quejas-contratos': 'Quejas y contratos',
    'metodologia.seccion.eficiencia': 'Cuánto cuesta cada servicio',
    'metodologia.seccion.opinion-editor': 'La opinión del editor',
    'metodologia.seccion.frontera': 'La frontera',
    'metodologia.seccion.coste-esperado': 'El coste esperado',
    'metodologia.seccion.ciudad': 'La ciudad gemela',
    'metodologia.seccion.laboratorio-prensa': 'Laboratorio de prensa',
    'metodologia.seccion.rectificacion': 'Cómo pedir una rectificación',
    'metodologia.seccion.politica-correcciones': 'Política de correcciones',
    'metodologia.frase.principios':
      'Somos neutrales entre partidos, cada promesa se atribuye con una cita literal y su fuente, y cualquiera puede pedir una corrección.',
    'metodologia.frase.politica-automatizacion':
      'Como regla, una máquina puede retirar o suavizar lo publicado, pero no publicar algo nuevo sin una precisión medida ni nombrar a un cargo sin firma humana; las excepciones se dicen abajo.',
    'metodologia.frase.fuentes-auditadas':
      'Aquí están las fuentes públicas con las que se cotejan las afirmaciones, con lo que aporta cada una y sus límites.',
    'metodologia.frase.gasto-por-concejalia':
      'Cada contrato se asigna a un área por el código CPV principal que declara el expediente, y si los códigos declarados no nombran ninguna, queda sin asignar.',
    'metodologia.frase.mapa-del-gasto':
      'Un contrato sólo va al mapa cuando su título, o el objeto de su licitación, nombra un lugar concreto que sabemos localizar; el gasto sin lugar citado no se reparte.',
    'metodologia.frase.corporacion':
      'Cuando la web municipal va por detrás de lo que acordó el Pleno, corregimos la lista de cargos con una entrada firmada que cita el acta, nunca de forma automática.',
    'metodologia.frase.mudanza-portal':
      'Cuando el ayuntamiento mudó su portal, nuestra lista de cargos se quedó unos días sin actualizar y se estrecharon las formas de contactar, y lo contamos sin acusar a nadie.',
    'metodologia.frase.a-quien-se-pregunta':
      'El buscador de cargos dice qué área lleva un asunto según un vocabulario curado, a quién preguntar y no quién responde de cada caso, y nunca adivina.',
    'metodologia.frase.encaje':
      'Cruzamos lo que cada concejal con delegación declara en su CV con la materia de sus áreas, sin puntuar, sin ordenar y sin decir nada de cómo gestiona.',
    'metodologia.frase.biografias':
      'Lo que un cargo publica sobre sí mismo es el punto de partida, no la fuente: se contrasta con documentos que no controla, y la vida privada sin relación con el cargo no entra.',
    'metodologia.frase.verificacion-declaraciones':
      'Cotejamos automáticamente lo dicho en el pleno con contratos, subvenciones y promesas cuando la declaración trae con qué; luego una máquina sólo puede rebajar un veredicto, y subirlo lo firma una persona.',
    'metodologia.frase.trinquete-veredictos':
      'Cada etapa mueve un veredicto en un solo sentido, ninguna automática lo refuerza, y un veredicto que afirma algo nombra contra qué se comprobó, salvo la retractación de un curador.',
    'metodologia.frase.citas-transcripcion':
      'Las citas de hallazgos y declaraciones salen de una transcripción automática: si no constan en un texto fiable las marcamos, si no constan en ninguno no se publican, y no las reescribimos por nuestra cuenta.',
    'metodologia.frase.citas-contraste':
      'Una puerta editorial decide si una afirmación se enseña con sus datos, como no contrastada o se retiene, y lo que se retiene es la cita, no lo que se dijo.',
    'metodologia.frase.plazos-vencidos':
      'Cada voto dice de qué fuente salen su resultado y su desglose, y un compromiso con fecha que vence sin evidencia de ejecución lleva un aviso que no cambia ningún estado.',
    'metodologia.frase.estados':
      'Cada estado exige algo distinto para publicarse, y ni documentada ni en verificación afirman un incumplimiento.',
    'metodologia.frase.limites-motor':
      'El motor no auto-publica veredictos fuertes ni lo que nombra a un cargo, no asigna incumplimientos, no inventa citas y no puntúa partidos.',
    'metodologia.frase.auto-curacion-promesas':
      'Sin revisión sólo se publica lo que supera un umbral de confianza, queda anclado a su fuente y no nombra a ningún cargo, rotulado como automático; «parcial», «cumplida» y los incumplimientos nunca se publican solos.',
    'metodologia.frase.camino-de-una-queja':
      'Publicar una queja no la lleva al ayuntamiento: llega cuando entra en su registro, y el plazo legal para responder cuenta desde esa fecha.',
    'metodologia.frase.relacion-quejas-contratos':
      'Si coincide con la queja en zona y materia, el contrato se muestra sin revisión; sólo en zona, o en materia y fechas, espera a un curador, y ninguna coincidencia afirma que la resuelva.',
    'metodologia.frase.eficiencia':
      'Cuando lo que declara el ayuntamiento lo permite, dividimos el coste de cada servicio entre sus unidades, lo comparamos con municipios parecidos del mismo modo de gestión y no publicamos ninguna nota nuestra.',
    'metodologia.frase.opinion-editor':
      'Los datos no ponen nota; la opinión del editor sí juzga, rotulada como opinión, firmada por una persona, con cada hecho enlazado y sin cifra, escala ni ranking.',
    'metodologia.frase.frontera':
      'La puntuación de la frontera sale de un modelo con decisiones nuestras dentro, así que publicamos el método entero y no nombramos a ningún otro municipio.',
    'metodologia.frase.ciudad':
      'El pueblo dibujado sale de datos públicos; los tejados, los árboles, el tráfico y la gente son ilustración.',
    'metodologia.frase.coste-esperado':
      'Compara los servicios en gestión directa con lo esperable para la población del municipio; es un modelo, no una fuente citable, y sigue las mismas reglas que la frontera.',
    'metodologia.frase.laboratorio-prensa':
      'Cotejamos con datos públicos lo que afirma la prensa cuando la afirmación trae con qué, la fuente primaria siempre gana y que no haya datos no significa que sea falso.',
    'metodologia.frase.rectificacion':
      'Escríbenos con el identificador afectado y la fuente que propones, y te contestamos si aceptamos, si necesitamos más evidencia o si lo rechazamos con motivo público.',
    'metodologia.frase.politica-correcciones':
      'Cada corrección de un hallazgo deja una fila pública que no se borra, y lo que no debe seguir publicado no se reproduce en ella.',
    // «En breve»: la primera capa de /presupuesto, en el registro de quien no
    // sabe qué es una obligación reconocida. `[[clave|texto]]` es un término
    // del glosario (src/glosario.js) y se pinta como botón con su definición.
    'presupuesto.enBreve.titulo': 'En breve',
    'presupuesto.enBreve.intro':
      'Lo esencial, en pocas preguntas. Cada respuesta enlaza a la sección que la demuestra.',
    'presupuesto.enBreve.saltar': 'Saltar a todos los datos ↓',
    'presupuesto.enBreve.ver': 'Ver el detalle ↓',
    'presupuesto.enBreve.limite.pregunta': '¿Cuánto dinero tenía para gastar en {year}?',
    'presupuesto.enBreve.porVecino': '{x} por vecino',
    'presupuesto.enBreve.limite.frase':
      'Su presupuesto era de {inicial} y durante el año se le añadieron {mod}. Es un [[creditoDefinitivo|tope del presupuesto]], no un gasto.',
    'presupuesto.enBreve.limite.frase.porVecino':
      'Su presupuesto era de {inicial} ({inicialVecino} por vecino) y durante el año se le añadieron {mod} ({modVecino} por vecino). Es un [[creditoDefinitivo|tope del presupuesto]], no un gasto.',
    'presupuesto.enBreve.limite.inicial': 'Presupuesto · {x}',
    'presupuesto.enBreve.limite.mod': 'Añadido · {x}',
    'presupuesto.enBreve.limite.figura':
      'Barra: {inicial} de presupuesto más {mod} añadidos, en total {definitivo}.',
    'presupuesto.enBreve.limite.dosFuentes':
      'El Ministerio de Hacienda (CONPREL) da otra cifra de partida para {year}: {conprel}. Las dos fuentes no cuadran y no elegimos una.',
    'presupuesto.enBreve.limite.dosFuentes.porVecino':
      'El Ministerio de Hacienda (CONPREL) da otra cifra de partida para {year}: {conprel}, {conprelVecino} por vecino. Las dos fuentes no cuadran y no elegimos una.',
    // Con el año sin cerrar, la cifra de partida del Ayuntamiento es la de una hoja
    // de mitad de año: en 2025 la de junio partía de 37,6 M€ y la del cierre, de
    // los 41,6 M€ de CONPREL al céntimo. No es un desacuerdo entre fuentes.
    'presupuesto.enBreve.limite.dosFuentes.enCurso':
      'El Ministerio de Hacienda (CONPREL) da otra cifra de partida para {year}: {conprel}. El año no ha cerrado y la del Ayuntamiento aún puede cambiar; no elegimos una.',
    'presupuesto.enBreve.limite.dosFuentes.enCurso.porVecino':
      'El Ministerio de Hacienda (CONPREL) da otra cifra de partida para {year}: {conprel}, {conprelVecino} por vecino. El año no ha cerrado y la del Ayuntamiento aún puede cambiar; no elegimos una.',
    'presupuesto.enBreve.aprobado.pregunta': '¿Cuánto dinero tiene para gastar en {year}?',
    'presupuesto.enBreve.aprobado.frase':
      'Es el presupuesto aprobado según el Ministerio de Hacienda: un [[creditoDefinitivo|tope]], no un gasto. Cuánto se ha gastado aparecerá cuando el Ayuntamiento publique su estado de ejecución.',
    'presupuesto.enBreve.gastado.pregunta': '¿Cuánto ha gastado?',
    'presupuesto.enBreve.gastado.cifraNota': '{n} de cada 100 €',
    'presupuesto.enBreve.gastado.frase':
      'De cada 100 € que podía gastar en {year}, [[obligacionesReconocidas|gastó]] {n}.',
    'presupuesto.enBreve.gastado.fin': 'Datos a {fecha}, cierre del ejercicio.',
    'presupuesto.enBreve.gastado.fecha': 'Datos a {fecha}.',
    'presupuesto.enBreve.gastado.nota':
      '«Gastado» son las facturas y gastos que el Ayuntamiento ya ha dado por buenos. Lo pagado puede ser menos.',
    'presupuesto.enBreve.gastado.barra': 'Gastado · {pct} %',
    'presupuesto.enBreve.gastado.avance': 'Año transcurrido',
    'presupuesto.enBreve.gastado.figura':
      'Barra: gastado el {pct} % de lo que podía gastar; marca del año transcurrido al {avance} %.',
    'presupuesto.enBreve.gastado.figuraSinAvance':
      'Barra: gastado el {pct} % de lo que podía gastar.',
    'presupuesto.enBreve.enQue.pregunta': '¿En qué se ha ido?',
    'presupuesto.enBreve.enQue.mayoria': 'La mayor parte fue a {a} y a {b}.',
    'presupuesto.enBreve.enQue.primero': 'Lo que más se llevó fue {a}, seguido de {b}.',
    'presupuesto.enBreve.enQue.uno': 'Todo lo gastado fue a {a}.',
    'presupuesto.enBreve.enQue.dominante':
      'En {capitulo} había {definitivo} presupuestados y se gastó {ejecutado}.',
    'presupuesto.enBreve.enQue.resto': 'Resto',
    'presupuesto.enBreve.enQue.figura': 'Reparto de lo gastado: {lista}.',
    'presupuesto.enBreve.cap.1': 'Sueldos del personal',
    'presupuesto.enBreve.cap.2': 'Compras y servicios del día a día',
    'presupuesto.enBreve.cap.3': 'Intereses de la deuda',
    'presupuesto.enBreve.cap.4': 'Ayudas y aportaciones a otras entidades',
    'presupuesto.enBreve.cap.5': 'Fondo de contingencia',
    'presupuesto.enBreve.cap.6': 'Obras e inversiones',
    'presupuesto.enBreve.cap.7': 'Aportaciones para inversiones de otros',
    'presupuesto.enBreve.cap.8': 'Préstamos y depósitos',
    'presupuesto.enBreve.cap.9': 'Devolución de préstamos',
    // «¿Hay algo raro?»: sólo con una anomalía que la fuente misma muestra.
    'presupuesto.enBreve.rareza.pregunta': '¿Hay algo raro?',
    'presupuesto.enBreve.rareza.cifraNota': 'de diferencia',
    'presupuesto.enBreve.rareza.sobra':
      'El presupuesto de {year} que el Ayuntamiento rindió al Ministerio de Hacienda no cuadra: los ingresos superan a los gastos en {dif}.',
    'presupuesto.enBreve.rareza.falta':
      'El presupuesto de {year} que el Ayuntamiento rindió al Ministerio de Hacienda no cuadra: los gastos superan a los ingresos en {dif}.',
    'presupuesto.enBreve.rareza.nota':
      'Un presupuesto se aprueba sin déficit inicial, y la regla vale en los dos sentidos: tampoco debería sobrar.',
    // Los títulos con los que se pliega cada sección de la lectura experta
    // (components/Lecturas.jsx). Sin cifras: son lo único que se ve plegado.
    'presupuesto.seccion.aprobado': 'Lo aprobado: en qué se gasta y de dónde vienen los ingresos',
    'presupuesto.seccion.deuda': 'Lo que debe el Ayuntamiento',
    'presupuesto.seccion.rendicion': 'Cuándo se aprueban y se rinden las cuentas',
    'presupuesto.seccion.menores': 'Contratos menores',
    'presupuesto.seccion.obras': 'Obras de infraestructura',
    'presupuesto.seccion.ted': 'Contratos sobre el umbral europeo',
    'presupuesto.enBreve.deuda.pregunta': '¿Debe dinero?',
    'presupuesto.enBreve.deuda.frase':
      'Es la [[deudaViva|deuda viva]] al cierre de {year}, según el Ministerio de Hacienda.',
    'presupuesto.enBreve.deuda.comparacion':
      'Debe más que {p} de cada 100 ayuntamientos de la lista del Ministerio. Pero {cero} de cada 100 no deben nada, así que la comparación dice poco por sí sola.',
    'presupuesto.enBreve.deuda.sinDeuda': 'Sin deuda · {n} de 100',
    'presupuesto.enBreve.deuda.nosotros': 'Riba-roja',
    'presupuesto.enBreve.deuda.figura':
      '100 ayuntamientos: {cero} no deben nada; Riba-roja debe más que {p}.',
    'presupuesto.enBreve.barrio.titulo': '¿Qué se ha contratado en mi barrio?',
    'presupuesto.enBreve.barrio.frase':
      'Ojo: de cada 100 € contratados, sólo {n} van a contratos que nombran un barrio. Que tu barrio no salga en el mapa no quiere decir que allí no se haya contratado nada.',
    'presupuesto.enBreve.barrio.menosDeUno':
      'Ojo: de cada 100 € contratados, menos de 1 va a contratos que nombran un barrio. Que tu barrio no salga en el mapa no quiere decir que allí no se haya contratado nada.',
    'presupuesto.enBreve.barrio.elige': 'Elige tu barrio',
    'presupuesto.enBreve.barrio.placeholder': 'Elige…',
    'presupuesto.enBreve.barrio.opcion': '{nombre} · {n} contratos',
    'presupuesto.enBreve.barrio.opcion.uno': '{nombre} · 1 contrato',
    'presupuesto.enBreve.barrio.otro': 'Mi barrio no aparece',
    'presupuesto.enBreve.barrio.ver': 'Ver sus contratos',
    'presupuesto.enBreve.barrio.otro.titulo': 'No podemos situar contratos en tu barrio',
    'presupuesto.enBreve.barrio.otro.frase':
      'Ningún contrato publicado nombra en su título un lugar que podamos situar con seguridad en tu barrio. Preferimos no poner un punto en el mapa a ponerlo mal.',
    'presupuesto.enBreve.barrio.otro.queja': 'Avisar de un problema en tu calle',
    'presupuesto.enBreve.barrio.otro.todos': 'Ver todos los contratos del municipio',
    'presupuesto.gasto.zona.desconocida':
      'El enlace pide el barrio «{barrio}», que no está entre los que nombran los contratos. Elige uno en la lista o en el mapa.',
    'presupuesto.enBreve.barrio.figura': 'De cada 100 € contratados, {n} nombran un barrio.',
    'glosario.rotulo': 'Glosario',
    'glosario.oficial': 'Nombre oficial: {nombre}',
    'glosario.cerrar': 'Cerrar la definición',
    'glosario.creditoDefinitivo.termino': 'Crédito definitivo',
    'glosario.creditoDefinitivo.def':
      'Lo máximo que el Ayuntamiento puede gastar en el año: lo aprobado al principio más lo añadido después. Es un tope, no un gasto.',
    'glosario.obligacionesReconocidas.termino': 'Obligaciones reconocidas',
    'glosario.obligacionesReconocidas.def':
      'Facturas y gastos que el Ayuntamiento ya ha dado por buenos y tiene que pagar. Es la única cifra del presupuesto que es gasto. No es lo mismo que lo pagado.',
    'glosario.costeEfectivo.termino': 'Coste efectivo',
    'glosario.costeEfectivo.def':
      'Lo que el Ayuntamiento declara al Ministerio de Hacienda que le costó prestar un servicio en un año. No es todo su gasto ni un dato de calidad.',
    'glosario.cantidadSinRemedir.termino': 'Cantidad sin remedir',
    'glosario.cantidadSinRemedir.def':
      'Una cantidad de servicio (toneladas, metros, puntos de luz) que el Ayuntamiento declara igual, decimal a decimal, año tras año. Si no se vuelve a medir, el coste por unidad sólo sigue al gasto.',
    'glosario.entrega.termino': 'Entrega',
    'glosario.entrega.def':
      'El envío anual obligatorio de estos datos al Ministerio, antes del 1 de noviembre (artículo 116 ter de la Ley de Bases de Régimen Local).',
    'glosario.deudaViva.termino': 'Deuda viva',
    'glosario.deudaViva.def':
      'Lo que el Ayuntamiento debe a bancos y otras entidades al cerrar el año. No es el programa «Deuda pública» del presupuesto, que es lo que se aparta cada año para pagarla.',
    'glosario.correccion.termino': 'Corrección',
    'glosario.correccion.def':
      'Una nota fechada que añadimos al final de una pieza ya publicada cuando la cambiamos, y que explica qué cambió. Unas arreglan un error; otras precisan una frase o añaden un dato que faltaba. Una misma nota puede recoger varios cambios hechos a la vez.',
    'glosario.parteResolutiva.termino': 'Parte resolutiva',
    'glosario.parteResolutiva.def':
      'La parte del orden del día que el pleno vota: propuestas de acuerdo, mociones, ordenanzas. Que un punto esté en ella no dice cómo acabó: se puede aprobar, rechazar, retirar o dejar para otra sesión.',
    'glosario.dacionDeCuenta.termino': 'Dación de cuenta',
    'glosario.dacionDeCuenta.def':
      'Un punto en el que el gobierno municipal informa al pleno: de sus decretos, de un informe, de datos que la ley le obliga a comunicar. No se vota.',
    'glosario.ruegosYPreguntas.termino': 'Ruegos y preguntas',
    'glosario.ruegosYPreguntas.def':
      'El último turno del pleno ordinario: los grupos y sus concejales piden algo al gobierno municipal (ruegos) o le preguntan (preguntas). No se vota.',
    'glosario.mocion.termino': 'Moción',
    'glosario.mocion.def':
      'Una propuesta que se lleva directamente al pleno, casi siempre de un grupo municipal: suele pedir al gobierno municipal que haga algo, o fijar una postura del Ayuntamiento. Se vota.',
    'glosario.reconocimientoExtrajudicial.termino': 'Reconocimiento extrajudicial de crédito',
    'glosario.reconocimientoExtrajudicial.def':
      'El pleno aprueba pagar facturas de gastos que se hicieron sin seguir antes el trámite del gasto, o sin crédito en el presupuesto del año en que se hicieron. Sin esa aprobación no se pueden pagar.',
    'glosario.sinDictaminar.termino': 'Sin dictaminar',
    'glosario.sinDictaminar.def':
      'El punto llega al pleno sin pasar antes por la comisión informativa, donde los grupos estudian los asuntos antes de cada pleno. Para tomar un acuerdo sobre él, el pleno tiene que ratificar antes que entre en el orden del día.',
    'glosario.urgencia.termino': 'Asunto de urgencia',
    'glosario.urgencia.def':
      'Un asunto que no estaba en el orden del día con que se convocó el pleno y que se presenta por razones de urgencia. El pleno vota primero si lo debate; sólo si lo acepta se trata.',
    'glosario.sindicDeGreuges.termino': 'Síndic de Greuges',
    'glosario.sindicDeGreuges.def':
      'El defensor del pueblo de la Comunitat Valenciana. Atiende gratis las quejas de cualquier persona contra una administración valenciana, ayuntamientos incluidos, por ejemplo cuando no contesta. Sus resoluciones recomiendan o recuerdan deberes legales; no obligan.',
    'glosario.consellDeTransparencia.termino': 'Consell de Transparència',
    'glosario.consellDeTransparencia.def':
      'El órgano valenciano que resuelve las reclamaciones de transparencia: las de quien pide información pública a una administración valenciana, ayuntamientos incluidos, y no la obtiene.',
    'glosario.ctbg.termino': 'Consejo de Transparencia y Buen Gobierno',
    'glosario.ctbg.def':
      'El órgano estatal de transparencia. Una reclamación de transparencia contra un ayuntamiento valenciano no va a él, sino al Consell de Transparència.',
    'glosario.sindicaturaDeComptes.termino': 'Sindicatura de Comptes',
    'glosario.sindicaturaDeComptes.def':
      'El órgano de control externo de la Comunitat Valenciana: audita, después de gastado el dinero, si las cuentas del sector público valenciano, ayuntamientos incluidos, y su gestión se ajustan a la ley.',
    'glosario.oposicion.termino': 'Oposición',
    'glosario.oposicion.def':
      'Uno o varios exámenes abiertos a quien cumpla los requisitos de la convocatoria. Las plazas son para quien saca mejor nota. Es la forma habitual de conseguir una plaza fija.',
    'glosario.concurso.termino': 'Concurso',
    'glosario.concurso.def':
      'Se puntúan los méritos —años trabajados, títulos, cursos— con un baremo que fijan las bases, sin examen. En el concurso-oposición hay examen, y a quien lo aprueba se le suman los méritos.',
    'glosario.bolsaDeTrabajo.termino': 'Bolsa de trabajo',
    'glosario.bolsaDeTrabajo.def':
      'Una lista ordenada de personas que han pasado una selección. El Ayuntamiento las llama por turno cuando necesita cubrir un puesto por un tiempo: una baja, una vacante mientras se convoca la plaza, un refuerzo. Estar en la bolsa no es tener plaza.',
    'glosario.adjudicado.termino': 'Importe de adjudicación',
    'glosario.adjudicado.def':
      'El importe por el que se adjudica un contrato, aquí sin IVA. No es dinero pagado por el Ayuntamiento: lo que acabe pagándose puede ser otra cifra, en una concesión paga el vecino y en una venta cobra el Ayuntamiento.',
    'glosario.licitacion.termino': 'Licitación',
    'glosario.licitacion.def':
      'La llamada a presentar ofertas para un contrato. Suele hacerse con un anuncio público; en algunos sistemas se invita a empresas ya admitidas por un anuncio anterior. Que se publique no asegura que compitan varias: a veces se presenta una sola.',
    'glosario.contratoMenor.termino': 'Contrato menor',
    'glosario.contratoMenor.def':
      'Un contrato que la ley deja adjudicar directamente, sin anuncio público, por debajo de 40.000 € sin IVA en obras y de 15.000 € en servicios y suministros (artículo 118 de la Ley 9/2017). Hasta 2018 los límites eran más altos. La etiqueta la pone el registro, y algunos contratos la llevan por encima del límite.',
    'glosario.negociadoSinPublicidad.termino': 'Procedimiento negociado sin publicidad',
    'glosario.negociadoSinPublicidad.def':
      'Se adjudica sin anuncio público previo, tratando directamente con una o varias empresas. Hoy la ley sólo lo permite en casos tasados, como una licitación sin ofertas válidas, una sola empresa capaz o una urgencia imprevisible (artículo 168 de la Ley 9/2017); hasta 2018 también se podía por importe. En el registro municipal también llevan esta etiqueta contratos de emergencia.',
    'glosario.concesion.termino': 'Concesión de servicios',
    'glosario.concesion.def':
      'Una empresa gestiona un servicio durante años y asume el riesgo de explotarlo; lo habitual es que cobre a quien lo usa, no al Ayuntamiento. En la del agua, el importe es lo que se calcula que facturará en todo el plazo, no un gasto anual.',
    'glosario.lote.termino': 'Lote',
    'glosario.lote.def':
      'Cada parte de un contrato que se adjudica por separado. Un mismo expediente puede tener varios lotes, y pueden ir a empresas distintas o a la misma; en esta web cada lote cuenta como un contrato.',
    'glosario.ute.termino': 'Unión temporal de empresas (UTE)',
    'glosario.ute.def':
      'Varias empresas que se presentan juntas a un contrato y responden juntas de él, sin crear una empresa nueva.',
    'glosario.pliego.termino': 'Pliego',
    'glosario.pliego.def':
      'Los documentos con las reglas de un contrato: qué se pide, cómo se puntúan las ofertas y qué obligaciones tendrá quien lo gane. Se aprueban antes de licitar y después, salvo errores materiales, no se pueden cambiar sin volver atrás. Un contrato menor no los necesita.',
    'glosario.lpacap.termino': 'Ley de Procedimiento Administrativo (LPACAP)',
    'glosario.lpacap.def':
      'La Ley 39/2015, que regula cómo tramita una administración lo que le piden. Si ninguna norma dice otro plazo, tiene tres meses para contestar a una solicitud desde que entra en su registro.',
    'glosario.ispa.termino': 'ISPA',
    'glosario.ispa.def':
      'El sistema con el que la Administración del Estado (Información Salarial de Puestos de la Administración) recoge cada año las retribuciones del personal de comunidades autónomas y entidades locales y lo que percibieron los cargos electos locales. De cada cargo publica lo percibido en un año, en una sola cifra que suma sueldo, asistencias y otras cantidades fijas.',
    'glosario.rpt.termino': 'Relación de puestos de trabajo (RPT)',
    'glosario.rpt.def':
      'El documento que enumera cada puesto de trabajo del Ayuntamiento con sus funciones, los requisitos para ocuparlo y sus retribuciones complementarias. Lo aprueba el pleno, y se modifica cuando se crea, se suprime o se cambia un puesto. No es la plantilla, que cuenta las plazas que caben en el presupuesto de cada año.',
    'glosario.bop.termino': 'Boletín Oficial de la Provincia (BOP)',
    'glosario.bop.def':
      'El periódico oficial de la provincia de València, que edita la Diputación. Los ayuntamientos publican en él los anuncios que la ley les obliga a hacer públicos: ordenanzas, presupuestos, convocatorias de empleo, sueldos de los cargos, plazos de alegaciones.',
    'glosario.dedicacion.termino': 'Dedicación exclusiva o parcial',
    'glosario.dedicacion.def':
      'El régimen por el que un concejal o el alcalde cobra un sueldo del Ayuntamiento por dedicarse al cargo, a tiempo completo (exclusiva) o a tiempo parcial, y queda dado de alta en la Seguridad Social. El pleno decide qué cargos la tienen y cuánto cobran. Quien no tiene ninguna de las dos no cobra un sueldo: sólo puede cobrar la cantidad que el pleno fije por cada sesión a la que asiste.',
    'glosario.oep.termino': 'Oferta de empleo público (OEP)',
    'glosario.oep.def':
      'La lista de plazas vacantes que el Ayuntamiento aprueba cada año para cubrirlas con personal nuevo. Se publica en el boletín oficial y obliga a convocar esas plazas.',
    'glosario.pms.termino': 'Patrimonio municipal del suelo (PMS)',
    'glosario.pms.def':
      'Los terrenos, y el dinero que se obtiene de venderlos o explotarlos, que el Ayuntamiento debe guardar aparte del resto de sus bienes. La ley sólo permite gastarlos en fines tasados, sobre todo vivienda protegida y otros usos de interés social que fije la normativa urbanística.',
    'glosario.rof.termino': 'Reglamento de organización y funcionamiento (ROF)',
    'glosario.rof.def':
      'Las reglas de cómo funcionan el pleno, la Junta de Gobierno y los demás órganos del Ayuntamiento: cómo se convoca una sesión, cómo se debate, cómo se vota. Con estas siglas se conoce el reglamento estatal de 1986. Cada ayuntamiento puede aprobar además el suyo propio en pleno, por mayoría absoluta; el estatal se aplica en lo que no regulan ni ese ni la ley valenciana de régimen local.',
    'glosario.pef.termino': 'Plan económico-financiero (PEF)',
    'glosario.pef.def':
      'El plan que la ley exige a una administración cuando sus cuentas no cumplen alguno de tres límites: el objetivo de estabilidad presupuestaria, el de deuda pública o la regla de gasto. Dice con qué medidas volverá a cumplirlos en el año en curso y el siguiente. Es una medida de corrección, no una sanción. En un ayuntamiento lo aprueba el pleno, que después conoce cada año el informe de Intervención sobre cómo se cumple.',
    'glosario.parteInformativa.termino': 'Parte informativa',
    'glosario.parteInformativa.def':
      'La parte del orden del día en la que no se adoptan acuerdos: se da cuenta al pleno de decretos de Alcaldía, informes y datos que la ley obliga a comunicarle. Es una de las vías por las que el pleno controla al gobierno municipal. De lo que se da cuenta no se vota.',
    'glosario.memoriaJustificativa.termino': 'Memoria justificativa',
    'glosario.memoriaJustificativa.def':
      'El documento con que el órgano de contratación explica, al abrir un contrato, por qué lo necesita, qué procedimiento elige y con qué criterios lo adjudicará. Forma parte del expediente y, salvo en los contratos menores, se publica en el perfil del contratante.',
    'glosario.estabilizacion.termino': 'Estabilización',
    'glosario.estabilizacion.def':
      'Procesos extraordinarios de la Ley 20/2021 para convertir en fijas plazas que llevaban años cubiertas por personal temporal. Están abiertos a cualquiera que cumpla los requisitos, pero puntúa mucho la experiencia en ese tipo de plaza. La ley obligaba a convocarlos antes de que acabara 2022 y a terminarlos antes de que acabara 2024.',
    'presupuesto.fuentes.title': 'Dos fuentes, dos presupuestos aprobados',
    'presupuesto.fuentes.conprel': 'CONPREL · Ministerio de Hacienda',
    'presupuesto.fuentes.municipal': 'Estado de ejecución del propio Ayuntamiento',
    'presupuesto.fuentes.diferencia': 'Diferencia sin explicar',
    'presupuesto.fuentes.nota':
      'Las dos son oficiales y **no se reconcilian aquí**: no consta el motivo de la diferencia, y elegir una sería inventar el puente entre dos fuentes públicas. Cada cifra de esta página dice de cuál viene.',
    'presupuesto.cascada.eyebrow':
      'Ejecución presupuestaria · {year}{periodo} · del crédito inicial a lo ejecutado',
    'presupuesto.cascada.periodo': ' · {t}º trimestre',
    'presupuesto.cascada.title': 'El presupuesto creció un {pct} % dentro del año',
    'presupuesto.cascada.title.sinCuadre': 'Del crédito inicial a lo ejecutado',
    'presupuesto.cascada.inicial': 'Crédito inicial aprobado',
    'presupuesto.cascada.inicial.nota': 'lo que aprobó el pleno · estado de ejecución',
    'presupuesto.cascada.mod': 'Modificaciones de crédito',
    'presupuesto.cascada.mod.nota': '+{pct} % sobre el inicial, durante el ejercicio',
    'presupuesto.cascada.definitivo': 'Presupuesto definitivo',
    'presupuesto.cascada.definitivo.nota': 'inicial + modificaciones',
    'presupuesto.cascada.ejecutado': 'Ejecutado',
    'presupuesto.cascada.ejecutado.nota': 'obligaciones reconocidas netas · {pct} % del definitivo',
    'presupuesto.cascada.noCuadra':
      'El listado municipal declara un definitivo que no es la suma de inicial y modificaciones ({suma}); se publican las cuatro cifras tal cual y se retira el porcentaje de crecimiento.',
    'presupuesto.callout.denominador':
      '**El «{pctDef} % ejecutado» es un cociente sobre el presupuesto definitivo.** Sobre el crédito inicial, lo ejecutado es el {pctIni} %. Cada cifra responde a una pregunta distinta: cuánto se ejecutó del crédito inicial, y cuánto de lo que se acabó autorizando.',
    'presupuesto.callout.asimetria.entro':
      '**Entró {mucho}más de lo que salió.** De ingresos se ejecutó el {pctIng} % —{ingEj}— frente al {pctGas} % de gastos: {gasEj}. La asimetría entre esos dos porcentajes es el dato, no cada uno por su lado.',
    'presupuesto.callout.asimetria.salio':
      '**Salió más de lo que entró.** De gastos se ejecutó el {pctGas} % —{gasEj}— frente al {pctIng} % de ingresos: {ingEj}. La asimetría entre esos dos porcentajes es el dato, no cada uno por su lado.',
    'presupuesto.callout.mucho': 'mucho ',
    'presupuesto.cap.eyebrow': 'Capítulo a capítulo · {year}',
    'presupuesto.cap.title': 'Dónde se amplió el crédito y dónde se ejecutó',
    'presupuesto.cap.leyenda.inicial': 'crédito inicial',
    'presupuesto.cap.leyenda.ampliacion': 'ampliación',
    'presupuesto.cap.leyenda.ejecutado': 'ejecutado',
    'presupuesto.cap.nota.cero': 'crédito inicial 0 €',
    'presupuesto.cap.nota.cuota': '{cuota} % de toda la ampliación',
    // Dos frases para el capítulo que abre en cero, y la diferencia es de quién
    // es el cero. Esta página publica DOS presupuestos aprobados del mismo
    // ejercicio: cuando el otro también abre el capítulo en cero, el crédito no
    // estaba en ninguno y la frase puede decirlo. Cuando no —2025, Inversiones
    // reales—, decirlo en singular elige una fuente sin nombrarla.
    'presupuesto.cap.pie.cero':
      '**{capitulo} abrió el ejercicio con 0 € y acabó con {definitivo}** —el {cuota} % de toda la ampliación—, de los que se ejecutó el {pct} %. Un capítulo que empieza en cero y recibe todo su crédito durante el ejercicio no es una desviación de ejecución: ese crédito no estaba en ninguno de los dos presupuestos aprobados que publica esta página.',
    'presupuesto.cap.pie.ceroDiscrepan':
      '**{capitulo} abrió el ejercicio con 0 € y acabó con {definitivo}** —el {cuota} % de toda la ampliación—, de los que se ejecutó el {pct} %. Ese cero es el del estado de ejecución del propio Ayuntamiento: **el presupuesto que se remitió a CONPREL le da {conprel} de crédito inicial a ese mismo capítulo**. Las dos fuentes son oficiales y no se reconcilian, así que parte de lo que aquí figura como ampliación ya estaba aprobado en la otra.',
    'presupuesto.cap.pie.ceroSinConprel':
      '**{capitulo} abrió el ejercicio con 0 € y acabó con {definitivo}** —el {cuota} % de toda la ampliación—, de los que se ejecutó el {pct} %. Ese cero es el del estado de ejecución del propio Ayuntamiento; **el presupuesto que se remitió a CONPREL no trae dato de ese capítulo**, así que no se puede decir si ese crédito ya estaba aprobado en la otra fuente.',
    // Sin CONPREL del mismo ejercicio no hay segundo presupuesto que nombrar:
    // «ninguno de los dos» afirmaría algo de uno que la página no ha cotejado.
    'presupuesto.cap.pie.ceroSinContraste':
      '**{capitulo} abrió el ejercicio con 0 € y acabó con {definitivo}** —el {cuota} % de toda la ampliación—, de los que se ejecutó el {pct} %. Ese cero es el del estado de ejecución del propio Ayuntamiento, y no hay presupuesto remitido a CONPREL del mismo ejercicio con el que cotejarlo.',
    'presupuesto.cap.pie.dominante':
      '**{capitulo} se llevó el {cuota} % de toda la ampliación**: de {inicial} a {definitivo}, de los que se ejecutó el {pct} %.',
    'presupuesto.cap.pie.cociente':
      ' El porcentaje de la derecha es ejecutado ÷ definitivo: obligaciones reconocidas netas.',
    // El año en curso (`esCierre`, scraper/budget-execution.ts): mientras el
    // estado de ejecución no es el del 31 de diciembre, la página dice lo mismo
    // en presente. «Gastó» o «acabó con» de un primer trimestre afirmaría un
    // cierre que no ha llegado.
    'presupuesto.eyebrow.enCurso': 'Hacienda pública · ejercicio {year} · en curso',
    'presupuesto.lede.enCurso':
      'El ayuntamiento abrió {year} con {inicial} de crédito y en lo que va de año lo ha ampliado en {mod} —un {pct} % más—. A {fecha} lleva ejecutados {ejecutado}: el año todavía no ha terminado.',
    'presupuesto.lede.conprelAnterior':
      ' El presupuesto aprobado que publica el Ministerio de Hacienda todavía es el de {year}: sus cifras van más abajo, con su año.',
    'presupuesto.lede.dominante.enCurso':
      ' Casi toda la ampliación, el {cuota} %, ha ido a {capitulo}.',
    'presupuesto.lede.dominanteCero.enCurso':
      ' Casi toda la ampliación, el {cuota} %, ha ido a {capitulo}, un capítulo que había empezado en cero.',
    'presupuesto.lede.dominanteCeroDiscrepan.enCurso':
      ' Casi toda la ampliación, el {cuota} %, ha ido a {capitulo}, que el estado de ejecución del propio Ayuntamiento abre en cero y el presupuesto remitido a CONPREL con {conprel}.',
    'presupuesto.lede.dominanteCeroSinConprel.enCurso':
      ' Casi toda la ampliación, el {cuota} %, ha ido a {capitulo}, que el estado de ejecución del propio Ayuntamiento abre en cero y del que el presupuesto remitido a CONPREL no trae cifra.',
    'presupuesto.lede.dominanteCeroSinContraste.enCurso':
      ' Casi toda la ampliación, el {cuota} %, ha ido a {capitulo}, que el estado de ejecución del propio Ayuntamiento abre en cero.',
    'presupuesto.cascada.title.enCurso': 'El presupuesto ha crecido un {pct} % en lo que va de año',
    'presupuesto.callout.denominador.enCurso':
      '**El «{pctDef} % ejecutado» es un cociente sobre el presupuesto definitivo.** Sobre el crédito inicial, lo ejecutado es el {pctIni} %. Cada cifra responde a una pregunta distinta: cuánto se ha ejecutado del crédito inicial, y cuánto de lo que se ha autorizado hasta ahora.',
    'presupuesto.cap.pie.cero.enCurso':
      '**{capitulo} abrió el ejercicio con 0 € y lleva {definitivo}** —el {cuota} % de toda la ampliación—, de los que se ha ejecutado el {pct} %. Un capítulo que empieza en cero y recibe su crédito durante el ejercicio no es una desviación de ejecución: ese crédito no estaba en ninguno de los dos presupuestos aprobados que publica esta página.',
    'presupuesto.cap.pie.ceroDiscrepan.enCurso':
      '**{capitulo} abrió el ejercicio con 0 € y lleva {definitivo}** —el {cuota} % de toda la ampliación—, de los que se ha ejecutado el {pct} %. Ese cero es el del estado de ejecución del propio Ayuntamiento: **el presupuesto que se remitió a CONPREL le da {conprel} de crédito inicial a ese mismo capítulo**. Las dos fuentes son oficiales y no se reconcilian, así que parte de lo que aquí figura como ampliación ya estaba aprobado en la otra.',
    'presupuesto.cap.pie.ceroSinConprel.enCurso':
      '**{capitulo} abrió el ejercicio con 0 € y lleva {definitivo}** —el {cuota} % de toda la ampliación—, de los que se ha ejecutado el {pct} %. Ese cero es el del estado de ejecución del propio Ayuntamiento; **el presupuesto que se remitió a CONPREL no trae dato de ese capítulo**, así que no se puede decir si ese crédito ya estaba aprobado en la otra fuente.',
    'presupuesto.cap.pie.ceroSinContraste.enCurso':
      '**{capitulo} abrió el ejercicio con 0 € y lleva {definitivo}** —el {cuota} % de toda la ampliación—, de los que se ha ejecutado el {pct} %. Ese cero es el del estado de ejecución del propio Ayuntamiento, y no hay presupuesto remitido a CONPREL del mismo ejercicio con el que cotejarlo.',
    'presupuesto.cap.pie.dominante.enCurso':
      '**{capitulo} se ha llevado el {cuota} % de toda la ampliación**: de {inicial} a {definitivo}, de los que se ha ejecutado el {pct} %.',
    'presupuesto.enBreve.limite.pregunta.enCurso': '¿Cuánto dinero tiene para gastar en {year}?',
    'presupuesto.enBreve.limite.frase.enCurso':
      'Su presupuesto es de {inicial} y en lo que va de año se le han añadido {mod}. Es un [[creditoDefinitivo|tope del presupuesto]], no un gasto.',
    'presupuesto.enBreve.limite.frase.enCurso.porVecino':
      'Su presupuesto es de {inicial} ({inicialVecino} por vecino) y en lo que va de año se le han añadido {mod} ({modVecino} por vecino). Es un [[creditoDefinitivo|tope del presupuesto]], no un gasto.',
    'presupuesto.enBreve.gastado.frase.enCurso':
      'De cada 100 € que puede gastar en {year}, lleva [[obligacionesReconocidas|gastados]] {n}.',
    'presupuesto.enBreve.gastado.fecha.enCurso': 'Datos a {fecha}: el año todavía no ha terminado.',
    'presupuesto.enBreve.gastado.figura.enCurso':
      'Barra: gastado hasta ahora el {pct} % de lo que puede gastar; marca del año transcurrido al {avance} %.',
    'presupuesto.enBreve.gastado.figuraSinAvance.enCurso':
      'Barra: gastado hasta ahora el {pct} % de lo que puede gastar.',
    'presupuesto.enBreve.enQue.mayoria.enCurso': 'La mayor parte ha ido a {a} y a {b}.',
    'presupuesto.enBreve.enQue.primero.enCurso': 'Lo que más se ha llevado es {a}, seguido de {b}.',
    'presupuesto.enBreve.enQue.uno.enCurso': 'Todo lo gastado ha ido a {a}.',
    'presupuesto.enBreve.enQue.dominante.enCurso':
      'En {capitulo} hay {definitivo} presupuestados y se llevan gastados {ejecutado}.',
    'presupuesto.cap.fuente':
      'Fuente: Ayuntamiento de Riba-roja · estados de ejecución presupuestaria{fecha}.',
    'presupuesto.cap.fecha': ' · listado a {fecha}',
    'presupuesto.econ.eyebrow': 'Gastos aprobados {year} · CONPREL · en qué',
    'presupuesto.econ.title': 'En qué prevé gastarse el dinero público',
    'presupuesto.econ.cero':
      'El capítulo {code}, {label}, está aprobado a 0 € y por eso no tiene barra. Se deja dicho en vez de omitirlo.',
    'presupuesto.econ.ceroVarios':
      'Los capítulos {lista} están aprobados a 0 € y por eso no tienen barra. Se dejan dichos en vez de omitirlos.',
    'presupuesto.econ.cero.y': 'y',
    'presupuesto.econ.sinDato':
      'CONPREL no trae el importe del capítulo {code}, {label}. Sin dato en la fuente: no se pinta barra ni se cuenta como 0 €.',
    'presupuesto.econ.sinDatoVarios':
      'CONPREL no trae el importe de los capítulos {lista}. Sin dato en la fuente: no se pintan barras ni se cuentan como 0 €.',
    'presupuesto.econ.sinTotal':
      'CONPREL no trae el total de gastos de este ejercicio: las barras se comparan entre sí y no se da porcentaje sobre un total que no consta.',
    'presupuesto.ing.sinTotal':
      'CONPREL no trae el total de ingresos de este ejercicio: las barras se comparan entre sí y no se da porcentaje sobre un total que no consta.',
    'presupuesto.ing.eyebrow': 'Ingresos aprobados {year} · CONPREL · de dónde',
    'presupuesto.ing.title': 'De dónde vienen los ingresos municipales',
    'presupuesto.descuadre':
      '**Este presupuesto no cuadra en la fuente del ministerio:** atribuye {ingresos} de ingresos frente a {gastos} de gastos, {dif} de diferencia. Un presupuesto general se aprueba **sin déficit inicial** (art. 165.4 del texto refundido de la Ley de Haciendas Locales) y la exigencia vale en los dos sentidos: tampoco debería sobrar. En ese mismo fichero, otras entidades cuadran al céntimo. No es un remanente ni un colchón: es un descuadre, y no sabemos si está en lo que remitió el ayuntamiento o en cómo lo publica el ministerio.',
    'presupuesto.prog.eyebrow': 'Gastos aprobados {year} · clasificación por programas · para qué',
    'presupuesto.prog.title': 'Los mismos {total} repartidos por finalidad',
    'presupuesto.prog.title.sinTotal': 'Los gastos aprobados, repartidos por finalidad',
    'presupuesto.prog.sinDato':
      'CONPREL no trae el importe de {lista}. Sin dato en la fuente: no se pinta barra ni se cuenta como 0 €.',
    'presupuesto.prog.nota':
      'Otro corte del mismo dinero, no otro dinero: la económica dice «en qué», esta dice «para qué». No se cruzan entre sí.',
    'presupuesto.prog.deuda':
      'El programa «Deuda pública» ({importe}) es lo que se aparta este ejercicio para atender la deuda. No es el saldo vivo de más abajo —{deuda}— y las dos cifras no se suman.',
    // Las seis áreas de gasto de la Orden EHA/3565/2008 (anexo I), glosadas
    // con lo que cada una agrupa según esa misma orden.
    'presupuesto.prog.glosa.deuda': 'lo que se aparta este año para atenderla',
    'presupuesto.prog.glosa.basicos':
      'seguridad, urbanismo y vivienda, bienestar comunitario, medio ambiente',
    'presupuesto.prog.glosa.social': 'pensiones, servicios sociales, fomento del empleo',
    'presupuesto.prog.glosa.preferentes': 'sanidad, educación, cultura, deporte',
    'presupuesto.prog.glosa.economico':
      'agricultura, industria, comercio, turismo, transporte, infraestructuras',
    'presupuesto.prog.glosa.general':
      'órganos de gobierno, servicios generales, administración financiera',
    'presupuesto.deuda.eyebrow': 'Endeudamiento · saldo a 31 de diciembre',
    'presupuesto.deuda.saldo': 'deuda viva a 31/12/{year}',
    'presupuesto.deuda.desde': 'Desde {anio}: {delta}',
    'presupuesto.deuda.nota1':
      'Es el saldo que el Ayuntamiento debía al cerrar el ejercicio. **No es el programa «Deuda pública» del presupuesto**{importe}, que es lo que se aparta cada año para atenderla: son dos cifras distintas y no se suman.',
    'presupuesto.deuda.nota1.importe': ' —{x} en {year}—',
    'presupuesto.deuda.nota2':
      'Riba-roja queda **por encima del {percentil} %** de los {n} ayuntamientos de la entrega —de los que **{aCero} declaran cero deuda**—, así que la mediana del reparto es {mediana} y el percentil dice poco por sí solo. El p90 de la entrega está en {p90}.',
    'presupuesto.deuda.noPublicados':
      'Sin entrega publicada todavía: {lista}. La serie se corta ahí porque el Ministerio aún no ha publicado ese ejercicio, no porque no haya deuda.',
    'presupuesto.deuda.fuente': 'Ministerio de Hacienda · deuda viva EE.LL.',
    'presupuesto.rendicion.eyebrow': 'Rendición de cuentas · Plataforma del Tribunal de Cuentas',
    'presupuesto.rendicion.titulo.enPlazo':
      'La Cuenta General de {ej} se envió el {fecha}, antes del {limite}',
    'presupuesto.rendicion.titulo.fuera':
      'La Cuenta General de {ej} se envió el {fecha}, {n} días después del {limite}',
    'presupuesto.rendicion.titulo.unDia':
      'La Cuenta General de {ej} se envió el {fecha}, un día después del {limite}',
    'presupuesto.rendicion.titulo.diaLimite':
      'La Cuenta General de {ej} se envió el {fecha}, el mismo día que la ley pone como límite',
    'presupuesto.rendicion.titulo.pendiente':
      'La plataforma aún no registra el envío de la Cuenta General de {ej}; el plazo acaba antes del {limite}',
    'presupuesto.rendicion.titulo.sinFecha':
      'La plataforma no publica cuándo se envió la Cuenta General de {ej}',
    'presupuesto.rendicion.rendidas': '{a} de {n}',
    'presupuesto.rendicion.rendidas.pie': 'ejercicios con la cuenta rendida, {desde}–{hasta}',
    'presupuesto.rendicion.tabla':
      'Fechas de aprobación y envío de la Cuenta General por ejercicio',
    'presupuesto.rendicion.col.ejercicio': 'Ejercicio',
    'presupuesto.rendicion.col.presupuesto': 'Presupuesto aprobado',
    'presupuesto.rendicion.col.pleno': 'Cuenta aprobada por el Pleno',
    'presupuesto.rendicion.col.envio': 'Cuenta enviada',
    'presupuesto.rendicion.enPlazo': 'en plazo',
    'presupuesto.rendicion.dias': '+{n} días',
    'presupuesto.rendicion.dia': '+1 día',
    'presupuesto.rendicion.diaLimite': 'el día límite',
    'presupuesto.rendicion.pendiente': 'plazo abierto',
    'presupuesto.rendicion.sinFecha': 'sin fecha',
    'presupuesto.rendicion.recuento':
      'Con fecha publicada, en plazo: presupuesto {pres} de {presDe} · aprobación de la cuenta {pleno} de {plenoDe} · envío {envio} de {envioDe}.',
    'presupuesto.rendicion.recuento.sinFecha':
      ' {n} fechas que la plataforma no publica quedan fuera del recuento.',
    'presupuesto.rendicion.nota.porque':
      '**Por qué importa.** Presentar la Cuenta General ante la Sindicatura de Comptes es requisito para recibir el Fondo de Cooperación Municipal de la Generalitat ({ley}).',
    'presupuesto.rendicion.nota.porque.ley': 'Ley 5/2021, art. 4.2',
    'presupuesto.rendicion.nota.fechas':
      '**Las fechas son las que el Ayuntamiento registra en la plataforma.** Sólo se contrastan tres, las de los actos a los que la ley pone plazo. La liquidación y el informe de la Comisión Especial de Cuentas también tienen plazo, pero para otro acto —confeccionarla, someter la cuenta a informe—, así que su fecha no prueba ni el cumplimiento ni el retraso: están en la página de cada ejercicio, enlazada desde el año.',
    'presupuesto.rendicion.nota.antesDe':
      'La ley dice «antes del día»: una fecha que cae en el mismo día límite ya cuenta fuera de plazo, y los días se cuentan desde esa fecha.',
    'presupuesto.rendicion.fuente':
      'Plataforma de Rendición de Cuentas · consulta del Ayuntamiento',
    'presupuesto.puente.contratos':
      'Los contratos, las obras y las subvenciones tienen su propia página: se acumulan a lo largo de varios ejercicios y no se comparan con el presupuesto de un año.',
    'presupuesto.puente.contratos.enlace': 'Ver contratos →',
    // /contratos. «En breve»: la primera capa, en el registro de quien no sabe qué
    // es un negociado. Toda cifra va en un {marcador}: la deriva
    // `scraper/en-breve-contratos`, el catálogo sólo pone las palabras.
    'contratos.entradilla':
      'Qué contrata el Ayuntamiento, a quién se lo adjudica y cuánto sin convocatoria abierta. También las obras publicadas, los anuncios europeos y las subvenciones.',
    'contratos.enBreve.intro':
      'Lo esencial, en pocas preguntas. Cada respuesta enlaza a la sección que la demuestra. Sólo cuenta lo publicado en el registro de contratos: lo que no llega a él no está aquí.',
    'contratos.enBreve.cuanto.pregunta': '¿Cuánto se ha contratado?',
    'contratos.enBreve.cuanto.cifraNota': 'adjudicado sin IVA',
    'contratos.enBreve.cuanto.frase':
      '{n} contratos [[adjudicado|adjudicados]] entre {desde} y {hasta}: es la suma de {k} ejercicios, no lo de un año.',
    'contratos.enBreve.cuanto.fraseSinPeriodo': '{n} contratos adjudicados.',
    'contratos.enBreve.cuanto.sinImporte': 'De ellos, {n} no publican su importe y no suman.',
    'contratos.enBreve.cuanto.ventas':
      '{n} son ventas de parcelas: ahí el Ayuntamiento cobra, no paga.',
    'contratos.enBreve.cuanto.mayorConcesion':
      '[[concesion|Una sola concesión]], de {importe}, es el {pct} % de esa suma. Es su valor estimado por todo el plazo, no un gasto anual, y no sale del presupuesto municipal: lo paga el vecino en su factura.',
    'contratos.enBreve.cuanto.lotes': 'Cada [[lote|lote]] cuenta como un contrato.',
    'contratos.enBreve.cuanto.mayor': 'Un solo contrato, de {importe}, es el {pct} % de esa suma.',
    'contratos.enBreve.aQuien.pregunta': '¿A quién se le adjudica?',
    'contratos.enBreve.aQuien.cifra': '{n} de cada 100 €',
    'contratos.enBreve.aQuien.cifraNota': 'a cinco empresas',
    'contratos.enBreve.aQuien.frase':
      'La mayor, ella sola, suma {mayor} de cada 100 €. En total son {total} adjudicatarios.',
    'contratos.enBreve.aQuien.salvedad':
      'Suma lo adjudicado en años distintos y por plazos distintos, también lo ya acabado o resuelto: dice dónde se concentró lo adjudicado, no quién cobra cada año.',
    'contratos.enBreve.aQuien.figura':
      'Cinco empresas suman {n} de cada 100 € adjudicados; el resto de adjudicatarios, {resto}.',
    'contratos.enBreve.aQuien.cinco': 'Cinco empresas: {n}',
    'contratos.enBreve.aQuien.resto': 'El resto: {n}',
    'contratos.enBreve.sinConcurso.pregunta': '¿Cuánto se adjudica sin concurso?',
    'contratos.enBreve.sinConcurso.cifra': '{n} de cada 100',
    'contratos.enBreve.sinConcurso.cifraNota': 'contratos',
    'contratos.enBreve.sinConcurso.frase':
      'De {de} contratos adjudicados, {n} fueron sin [[licitacion|convocatoria abierta]]: {menores} [[contratoMenor|contratos menores]] y {negociados} [[negociadoSinPublicidad|negociados sin publicidad]].',
    'contratos.enBreve.sinConcurso.dana': 'De los negociados, {n} son por la DANA.',
    'contratos.enBreve.sinConcurso.importe': 'Por importe son el {pct} %.',
    'contratos.enBreve.sinConcurso.importeSinElMayor':
      'Por importe son el {pct} %; apartando el mayor contrato, el {sin} %.',
    'contratos.enBreve.sinConcurso.salvedad':
      'La ley permite estas vías en ciertos casos. Esta cifra no dice si cada contrato se ajusta a ella, ni que en los demás hubiera competencia: mide cuánto se adjudica sin convocatoria abierta.',
    'contratos.seccion.sinConvocatoria': 'Sin convocatoria abierta',
    'contratos.sinConvocatoria.titulo': 'Sin convocatoria abierta: {n} de {de}',
    'contratos.sinConvocatoria.intro':
      'Los contratos que se adjudican sin un anuncio abierto a cualquier empresa: los contratos menores y los negociados sin publicidad. Los derivados de un acuerdo marco no cuentan, porque su licitación sí se publicó.',
    'contratos.sinConvocatoria.via': 'Vía',
    'contratos.sinConvocatoria.contratos': 'Contratos',
    'contratos.sinConvocatoria.importe': 'Importe sin IVA',
    'contratos.sinConvocatoria.menores': 'Contratos menores',
    'contratos.sinConvocatoria.negociados': 'Negociados sin publicidad',
    'contratos.sinConvocatoria.dana': 'de ellos, por la DANA',
    'contratos.sinConvocatoria.total': 'Sin convocatoria abierta',
    'contratos.sinConvocatoria.todos': 'Todos los adjudicados',
    'contratos.sinConvocatoria.cuota': 'Son {n} de cada 100 contratos adjudicados.',
    'contratos.sinConvocatoria.competencia':
      'Que haya convocatoria tampoco asegura competencia: a algunas se presenta una sola empresa.',
    'contratos.sinConvocatoria.gestion': 'Contratos con una sola oferta →',
    'contratos.pie.presupuesto': 'Presupuesto →',
    'contratos.pie.gestion': 'Plazos y concurrencia →',
    'presupuesto.contra.eyebrow': 'Contratación y subvenciones',
    'presupuesto.contra.title': 'Contratos, obras, anuncios y convocatorias',
    'presupuesto.contra.intro':
      'El presupuesto se aprueba y se ejecuta cada año; la contratación se acumula a lo largo de varios ejercicios. Así que **estos cuatro recuentos no son el reparto de un presupuesto anual**: cada uno lleva el periodo que abarca, salvo las obras, cuyas fichas no traen todas fecha. Cada tarjeta cuenta desde su propia fuente y abre la suya: sólo la de contratos menores se mide **sobre los contratos adjudicados y sin IVA**, con los mismos predicados que las fichas de abajo.',
    'presupuesto.contra.menores': 'Contratos menores',
    'presupuesto.contra.menores.nota':
      'de {adj} adjudicados{span} · {importe} sin IVA: el {pctN} % de los expedientes y el {pctImporte} % del importe',
    'presupuesto.contra.menores.link': 'Vía directa ↓',
    'presupuesto.contra.obras': 'Obras publicadas',
    'presupuesto.contra.obras.nota':
      'fichas municipales · {renove} del Plan RENOVE y {feder} del FEDER, ya ejecutadas',
    'presupuesto.contra.obras.link': 'Fichas ↓',
    'presupuesto.contra.ted': 'Umbral europeo · TED',
    'presupuesto.contra.ted.nota': 'anuncios{span} · {valued} con importe, {total}',
    'presupuesto.contra.ted.mayor': ', el {pct} % en un solo anuncio',
    'presupuesto.contra.ted.link': 'Anuncios ↓',
    'presupuesto.contra.bdns': 'Subvenciones · BDNS',
    'presupuesto.contra.bdns.nota': 'convocatorias municipales en la Base Nacional{span}',
    'presupuesto.contra.bdns.recibidas':
      ' · y {n} concesiones al Ayuntamiento{span}, {importe} concedidos',
    'presupuesto.contra.bdns.link': 'Convocatorias ↓',
    'presupuesto.pie.fuentes.a': 'Fuentes: presupuesto aprobado de ',
    'presupuesto.pie.fuentes.conprel': 'CONPREL, Ministerio de Hacienda ↗',
    'presupuesto.pie.fuentes.b': ' · estado de ejecución del Ayuntamiento de Riba-roja · ',
    'presupuesto.pie.fuentes.deuda': 'deuda viva de EE.LL. ↗',
    'presupuesto.pie.fuentes.rendicion': 'Plataforma de Rendición de Cuentas ↗',
    'presupuesto.pie.fuentes.c': '. Snapshot del {fecha}.',
    'presupuesto.pie.eficiencia': 'Coste de los servicios →',
    'presupuesto.pie.datos': 'Datos abiertos →',
    'presupuesto.pie.metodologia': 'Metodología →',
    'cargos.detalle.ficha.eyebrow': 'Portal de transparencia',
    'cargos.detalle.ficha.title': 'Su ficha biográfica oficial',
    'cargos.detalle.ficha.note':
      'Documento publicado por el propio Ayuntamiento. Nunca se enlaza la ficha de otra persona: si el cruce es ambiguo, no se enseña ninguna.',
    'cargos.detalle.ficha.cobertura': 'fichas publicadas',
    'cargos.detalle.ficha.enlace': 'Datos biográficos (PDF)',
    'cargos.detalle.ficha.sin.title': 'El Ayuntamiento no publica su ficha.',
    'cargos.detalle.ficha.sin.body':
      'La página de la Corporación Municipal enlaza un CV en PDF junto a cada concejal; junto a este escaño no hay ninguno.',
    'cargos.detalle.ficha.sin.ausente':
      'Tampoco figuraba en la página que el portal usaba hasta septiembre de 2026: este sitio la leyó {lecturas} veces entre el {primera} y el {ultima}, y en ninguna enlazaba el de este escaño. De antes no hay copia —esa página no está en el Internet Archive—, y una ausencia sin registro no es una retirada.',
    'cargos.detalle.ficha.sin.presente':
      'La página que el portal usaba hasta septiembre de 2026 sí lo enlazaba: figuraba en las {lecturas} lecturas que este sitio hizo de ella entre el {primera} y el {ultima}.',
    'cargos.detalle.mandato.eyebrow': 'Respaldo electoral',
    'cargos.detalle.mandato.title': 'Con cuántos votos llegó su lista',
    'cargos.detalle.mandato.municipales': 'municipales',
    'cargos.detalle.mandato.note':
      'Porcentaje de la candidatura, no de la persona: en las municipales se vota lista cerrada.',
    'cargos.detalle.mandato.abstencion': 'abstención',
    'cargos.detalle.pago.eyebrow': 'Retribución · acuerdo plenario',
    'cargos.detalle.pago.title': 'Qué cobra por el cargo',
    'cargos.detalle.pago.sinDedicacion':
      'Sin dedicación retribuida en el acuerdo de la corporación. Percibe, en su caso, asistencias por sesión, que no constan en esta fuente.',
    'cargos.detalle.pago.fuente': 'Fuente: acuerdo plenario de retribuciones.',
    'cargos.detalle.pago.antiguedad':
      'Incluye {antiguedad} de antigüedad personal, que va con quien ocupa el cargo y no con el cargo; sin ella, {base}.',
    // Ni cifra ni «sin dedicación»: si el fichero no se ha podido leer, no
    // sabemos qué cobra, y decirlo es lo único cierto.
    'cargos.detalle.pago.noDisponible':
      'No se ha podido cargar el acuerdo de retribuciones, así que aquí no consta qué cobra por el cargo. Esto no significa que no tenga dedicación.',
    'cargos.detalle.area.eyebrow': 'Contratación de sus áreas',
    'cargos.detalle.area.title': 'Dinero adjudicado en las concejalías que hoy dirige',
    'cargos.detalle.area.titleRango':
      'Dinero adjudicado entre {desde} y {hasta} en las concejalías que hoy dirige',
    // Un solo año dice que TODOS sus contratos son de ese año, no que se miró sólo
    // ese: «Dinero adjudicado en 2019» junto a «sumados a lo largo de todo el
    // periodo» se leía como dos periodos distintos (revisión lectora, 29-10-2026).
    'cargos.detalle.area.titleAnio':
      'Dinero adjudicado en las concejalías que hoy dirige: todos los contratos son de {anio}',
    'cargos.detalle.area.titleAnioConFecha':
      'Dinero adjudicado en las concejalías que hoy dirige: los contratos con fecha son de {anio}',
    'cargos.detalle.area.intro':
      'Importes adjudicados en las áreas de las que hoy es responsable, sumados a lo largo de todo el registro, las dirigiera quien las dirigiera: no es la contratación de su mandato. Es contratación de la concejalía, no de la persona: los contratos los adjudica el órgano de contratación del Ayuntamiento.',
    'cargos.detalle.area.note':
      'Solo contratos ya adjudicados y de categoría atribuible a un área; la cifra se queda corta antes que asignar un responsable equivocado.',
    'cargos.detalle.stat.areasDelegadas': 'Áreas delegadas',
    'cargos.detalle.stat.partyPromises': 'Promesas · partido',
    'cargos.detalle.stat.agendaItems': 'Puntos del pleno · áreas',
    'cargos.detalle.stat.noDisponible': 'No se ha podido cargar; no es un cero.',
    'cargos.detalle.stat.quejas': 'Quejas pendientes',
    'cargos.detalle.portfolios.eyebrow': 'Áreas asignadas',
    'cargos.detalle.portfolios.sinFicha': 'Sin ficha de área en /departamentos: {lista}',
    'cargos.card.departamentos': 'Departamentos',
    'cargos.card.departamentos.mas': '+{n} más',
    'cargos.intro':
      'Quiénes forman la corporación, qué áreas lleva cada cual, qué cobran por el cargo según el acuerdo plenario y la estadística del ministerio, qué declara su CV para las áreas que dirigen y qué quejas les llegan.',
    // Un centinela nunca es un valor: sin correo en la fuente no se pinta el
    // buzón de nadie más, y sin retrato en la fuente las iniciales dicen por qué.
    'cargos.card.sinCorreo': 'sin correo publicado',
    'cargos.card.sinRetrato': 'sin retrato en la fuente',
    'cargos.card.altaDesde': 'Toma de posesión ante el Pleno el {fecha}',
    'cargos.card.hastaF': 'Concejala hasta el {fecha}',
    'cargos.card.hastaM': 'Concejal hasta el {fecha}',
    'cargos.card.acta': 'acta ↗',
    'cargos.card.alcalde': 'Alcalde',
    'cargos.card.alcaldesa': 'Alcaldesa',
    'cargos.card.biografia': 'Biografía →',
    'cargos.card.biografia.title': 'Informe biográfico del agente periodista de CivicPulse',
    // El buzón compartido se CUENTA en la lista de cargos, no se teclea: once
    // cargos comparten el de alcaldía y seis el del grupo del PP, y bajo una
    // cara un mostrador compartido se lee como la línea directa de esa persona.
    'cargos.card.buzonCompartido': '· buzón compartido por {n} cargos',
    'cargos.baja.renuncia': 'renuncia al acta',
    'cargos.baja.fallecimiento': 'fallecimiento',
    'cargos.baja.perdida-condicion': 'pérdida de la condición de concejal',
    // La segunda línea del sello sólo existe cuando hay correcciones: se deriva
    // del fichero, no se escribe, para que no pueda quedarse vieja.
    // «Lista de cargos», nunca «padrón»: para cualquier vecino el padrón es el
    // censo de habitantes (auditoría de las dos lecturas, §3).
    'cargos.corporacion.eyebrow': 'Corporación Municipal',
    'cargos.corporacion.raspado': 'lista de cargos de ribarroja.es · actualizada el {fecha}',
    // Una frase por número, y los cambios contados con su propia palabra: decía
    // «1 corrección(es) documentada(s)… 1 baja(s) y 0 alta(s)».
    'cargos.corporacion.correcciones.una':
      'Una corrección documentada: la página del ayuntamiento todavía no recoge {cambios} que el Pleno ya acordó; se aplica con el acta al lado.',
    'cargos.corporacion.correcciones':
      '{n} correcciones documentadas: la página del ayuntamiento todavía no recoge {cambios} que el Pleno ya acordó; se aplican con el acta al lado.',
    'cargos.corporacion.baja.una': 'una baja',
    'cargos.corporacion.bajas': '{n} bajas',
    'cargos.corporacion.alta.una': 'un alta',
    'cargos.corporacion.altas': '{n} altas',
    'cargos.corporacion.correccionesLink': 'cómo se corrige la lista',
    'cargos.cargando': 'Cargando la lista de cargos…',
    'cargos.error': 'No se pudo cargar la lista de cargos.',
    // La lectura vecinal (auditoría de las dos lecturas, §3). Las cifras salen de
    // `scraper/en-breve-cargos`; aquí sólo se eligen las palabras.
    'cargos.enBreve.titulo': 'En breve',
    'cargos.enBreve.intro':
      'Lo esencial, en pocas preguntas. Cada respuesta enlaza a la sección que la demuestra.',
    'cargos.enBreve.saltar': 'Saltar a todos los datos ↓',
    'cargos.enBreve.sueldos.pregunta': '¿Cuánto cobran?',
    'cargos.enBreve.sueldos.cifra': '{n} de {total}',
    'cargos.enBreve.sueldos.cifraNota': 'con [[dedicacion|sueldo fijado por el pleno]]',
    'cargos.enBreve.sueldos.frase':
      'Cobran entre {minimo} y {maximo} € brutos al año, según el puesto. Los otros {sin} cobran por cada sesión a la que asisten.',
    'cargos.enBreve.sueldos.nota': 'Importes de {anio}, fijados por el pleno el {fecha}.',
    // El cuadro de retribuciones separa la antigüedad personal del sueldo del
    // cargo; sin esta frase, el importe mayor se leería como el del cargo.
    'cargos.enBreve.sueldos.antiguedad':
      'El más alto incluye {antiguedad} € de antigüedad personal.',
    'cargos.enBreve.sueldos.ancla': 'Las retribuciones, cifra a cifra ↓',
    'cargos.enBreve.fiscalizan.pregunta': '¿Quién vigila al gobierno?',
    'cargos.enBreve.fiscalizan.cifra': '{n} de {total}',
    'cargos.enBreve.fiscalizan.cifraNota': 'sin áreas delegadas',
    'cargos.enBreve.fiscalizan.frase':
      'No dirigen ningún área: votan en el pleno y tienen derecho a preguntar al gobierno.',
    'cargos.enBreve.fiscalizan.partidos': 'Son de {n} partidos: {lista}.',
    'cargos.enBreve.fiscalizan.partido': 'Todos son de {partido}.',
    'cargos.enBreve.fiscalizan.ancla': 'Quién fiscaliza ↓',
    // El buscador (decisión D3). Nombra a quien tiene el área, que es a quien se
    // pregunta, con la salvedad en la misma respuesta; sin área, el registro
    // general, nunca una conjetura.
    'cargos.enBreve.buscador.pregunta': '¿A quién le pregunto por…?',
    'cargos.enBreve.buscador.asunto': 'Sobre «{tema}»:',
    'cargos.enBreve.buscador.frase':
      'Escribe un asunto y te decimos qué área lo lleva y quién la tiene hoy.',
    'cargos.enBreve.buscador.etiqueta': 'Asunto',
    'cargos.enBreve.buscador.ejemplos': 'Por ejemplo: {ejemplos}',
    'cargos.enBreve.buscador.lleva': 'Lo lleva {quien}, en el área «{cargo}».',
    'cargos.enBreve.buscador.llevan': 'Lo llevan {quien}, en el área «{cargo}».',
    'cargos.enBreve.buscador.razon': 'La atribución la hacemos nosotros. {razon}',
    'cargos.enBreve.buscador.competencia':
      'Es a quien se pregunta: tener un área delegada no es responder de cada caso.',
    'cargos.enBreve.buscador.escribele': 'Escríbele:',
    'cargos.enBreve.buscador.congelado':
      'Es del área «{cargo}». Durante el periodo electoral no ponemos aquí el nombre de quien la lleva: está en «Quién dirige qué».',
    'cargos.enBreve.buscador.sinTitular':
      'Hoy no podemos decir quién lo lleva: el área «{cargo}» ya no figura en la lista de cargos.',
    'cargos.enBreve.buscador.sinAsignar':
      'Ningún concejal tiene delegada esta área: pregunta en el registro general.',
    'cargos.enBreve.buscador.varios': '¿Cuál de estos?',
    'cargos.enBreve.buscador.ninguno':
      'No lo tenemos en la lista. Las áreas de cada concejal están en «Quién dirige qué».',
    'cargos.enBreve.buscador.ancla': 'Las áreas de cada concejal ↓',
    'cargos.bajas.title': 'Ya no forman parte de la corporación',
    'cargos.bajas.note':
      'Se conservan con su fecha de cese y el acta que la recoge. Nada en presente —retribución, áreas, quejas, encaje— se pinta sobre quien ya no ocupa el escaño.',
    // Lo que ISPA suma es lo percibido por los electos: ni las cuotas
    // empresariales, ni el personal eventual, ni las asignaciones a grupos.
    // Llamarlo «coste de la corporación» era la palabra equivocada sobre la
    // cifra correcta, la misma clase de defecto que «crédito» por «gastado».
    'cargos.ispa.total': 'retribuciones y asistencias de los {n} electos · [[ispa|ISPA]] {year}',
    'cargos.ispa.totalNota':
      'No incluye las cuotas empresariales a la Seguridad Social, el personal eventual ni la asignación a los grupos políticos.',
    // Sólo se pinta si la fila del alcalde trae `antiguedadEuros`, y las tres
    // cifras salen de ella: el pasaje del acta que el validador exige escribe
    // base, antigüedad y total. Dice por qué la nómina del ISPA y el total del
    // cuadro no se comparan de frente, y cuál es la cifra del cargo.
    'cargos.ispa.trienios':
      'El ISPA da una sola cifra por fila, sin desglose, y no dice si la suya incluye antigüedad, así que sus {ispa} no tienen con qué compararse de frente: los {total} del cuadro llevan la antigüedad dentro, y los {base} del cargo son de otro año.',
    'cargos.hero.mandato': 'mandato {m}',
    // Quién gobierna y quién fiscaliza se DERIVA de las áreas delegadas, no del
    // nombre de un partido: la frase tiene que aguantar una coalición, un
    // cambio de cartera y a un concejal que deja el grupo de gobierno.
    'cargos.hero.lead':
      'El pleno tiene {total} escaños. {partido} suma {nGob} y se reparte todas las áreas delegadas; los {nOpo} restantes no dirigen ninguna, y ese es su papel: fiscalizar, no gestionar.',
    'cargos.hero.leadVarios':
      'El pleno tiene {total} escaños. {nGob} se reparten todas las áreas delegadas; los {nOpo} restantes no dirigen ninguna, y ese es su papel: fiscalizar, no gestionar.',
    // Nunca «la corporación cuesta X»: lo que el ISPA suma es lo PERCIBIDO por
    // los electos, sin cuotas empresariales, personal eventual ni asignación a
    // los grupos. Es la palabra equivocada sobre la cifra correcta, la misma
    // clase de defecto que «crédito» por «gastado» — y ya se corrigió una vez.
    // {n} son las filas del ISPA de ese año, no el padrón de hoy: quien entró
    // en 2025 no cobró en 2024, y quien cobró en 2024 puede haberse ido.
    'cargos.hero.coste':
      'En {year}, los {n} electos de ese año percibieron {importe} entre retribuciones y asistencias, y ninguno cobró cero.',
    'cargos.hero.fichas': 'Fichas biográficas oficiales en el portal: {n} de {total}',
    'cargos.composicion.title': 'Composición del pleno · {n} escaños',
    'cargos.composicion.gobiernan': 'con áreas delegadas · gobiernan',
    'cargos.composicion.fiscalizan': 'sin áreas delegadas · fiscalizan',
    'cargos.retri.eyebrow': 'Retribuciones · los {n}, ninguno a cero',
    // Sin el reparto cuadrado o con una fila a cero, el rótulo no lo afirma.
    'cargos.retri.eyebrowBase': 'Retribuciones · ISPA {year}',
    'cargos.retri.title': 'Qué cobra la corporación, y de dónde sale cada cifra',
    // La antigüedad va con la persona, no con el cargo. Las cifras salen de la
    // fila de dedicaciones.json (antiguedadEuros), nunca de este texto.
    'cargos.retri.antiguedadBadge': '· incluye {antiguedad} de antigüedad personal',
    'cargos.retri.tramoAntiguedad':
      'Incluye {antiguedad} de antigüedad personal de quien lo ocupa; sin ella, {base}.',
    'cargos.retri.tramoAntiguedadVarios':
      'Incluyen {antiguedad} de antigüedad personal de quienes ocupan estos cargos.',
    'cargos.retri.notaAntiguedad':
      '; de ellos, {antiguedad} son antigüedad personal, que va con quien ocupa el cargo y no con el cargo',
    // El techo, hecho visible: si el reparto no reconstruye el total que el
    // propio analizador calculó, la página retira los subtotales en vez de
    // publicar una aritmética que nadie ha comprobado.
    'cargos.retri.noCuadra':
      'El reparto entre dedicación y asistencias no reconstruye el total publicado, así que los subtotales de cada columna se retiran hasta que cuadren. La cabecera sigue siendo la cifra del ministerio.',
    'cargos.retri.fijadoPor': '· dedicación {dedicacion}, fijada en el acuerdo',
    // Nunca «sin datos» ni un hueco: el régimen SÍ consta en el acuerdo. Lo que
    // no consta es cuánto cobra cada cual, porque las filas del ISPA no llevan
    // nombre — y por eso el importe vive en el reparto, no en la tarjeta.
    'cargos.retri.asistenciasCargo': 'asistencias por sesión',
    'cargos.retri.asistenciasCargoNota': '· sin dedicación, según el acuerdo',
    'cargos.retri.acuerdo': 'acuerdo',
    // Mientras el fichero llega, o si falla, la tarjeta no sabe nada: ni cifra
    // ni «sin dedicación», que es una afirmación sobre la persona.
    'cargos.retri.cargando': 'retribución · cargando…',
    'cargos.retri.noDisponible': 'retribución no disponible',
    'cargos.retri.noDisponibleNota':
      '· no se ha podido cargar el acuerdo; no significa «sin dedicación»',
    'cargos.gobierno.eyebrow': 'Gobierno · {n} concejales con áreas delegadas',
    'cargos.gobierno.title': 'Quién dirige qué',
    'cargos.gobierno.areas': 'Áreas delegadas · {n}',
    'cargos.oposicion.eyebrow': 'Oposición · {n} concejales sin áreas delegadas',
    'cargos.oposicion.title': 'Quién fiscaliza',
    'cargos.oposicion.nota':
      'Su tarjeta está vacía de gestión por institución, no por falta de datos. Lo que sí tienen es voto en el pleno y derecho a preguntar.',
    // La lista de los 21 en la lectura vecinal: cara, nombre, partido y lo que
    // lleva cada uno; la oposición, rotulada una vez.
    'cargos.lista.titulo': 'Los {n} concejales',
    'cargos.lista.intro':
      'Quién gobierna y qué áreas lleva cada uno, y quién no gobierna. Cada nombre abre su ficha.',
    'cargos.lista.saltar': 'Las tarjetas completas ↓',
    'cargos.lista.gobiernan': 'Gobiernan · {n}',
    'cargos.lista.noGobiernan': 'No gobiernan · {n} · sin áreas delegadas',
    'cargos.lista.lleva': 'Lleva: {areas}',
    // La plantilla vivía aquí; ahora está en /empleo-publico y queda esta línea.
    'cargos.plantilla.puntero':
      'La plantilla municipal —las personas que trabajan en el Ayuntamiento, que no son cargos electos— está en',
    // La fecha del acuerdo se DERIVA de dedicaciones.json, no se teclea: un
    // «07/07/2023» escrito aquí sobrevive al mandato que nombra.
    'cargos.fuentes':
      'Fuentes: corporación y fotografías de ribarroja.es · retribuciones fijadas en el acuerdo de pleno de {acuerdo} · importes percibidos del ISPA, Ministerio de Hacienda y Función Pública. Lista de cargos actualizada el {fecha}.',
    'cargos.detalle.baja.banner':
      'Ya no forma parte de la corporación: {motivo}. El Pleno tomó razón el {fecha}.',
    'cargos.detalle.baja.fuente': 'Fuente',
    'cargos.detalle.portfolios.title': 'Concejalías que gestiona',
    'cargos.detalle.promesas.eyebrow': 'Atribución al partido',
    'cargos.detalle.promesas.title': 'Promesas del partido',
    'cargos.detalle.promesas.viewAll': 'Ver todas las promesas →',
    'cargos.detalle.promesas.empty': 'Sin promesas documentadas de este partido.',
    // Ni «0» ni «sin promesas» cuando el fichero no llegó: eso no se sabe.
    'cargos.detalle.promesas.noDisponible':
      'No se ha podido cargar el registro de promesas; no significa que el partido no tenga ninguna.',
    'cargos.detalle.promesas.more': 'Ver {n} promesas más →',
    'cargos.detalle.agenda.eyebrow': 'Puntos de orden del día',
    'cargos.detalle.agenda.title': 'Puntos del pleno relacionados con sus áreas',
    'cargos.detalle.agenda.empty': 'Sin puntos registrados que se relacionen con sus áreas.',
    'cargos.detalle.agenda.noDisponible':
      'No se ha podido cargar el orden del día de los plenos; no significa que no haya puntos.',
    'cargos.detalle.agenda.more': '+ {n} puntos anteriores',
    'cargos.detalle.agenda.more.uno': '+ 1 punto anterior',
    'cargos.detalle.quejas.eyebrow': 'Canal ciudadano',
    'cargos.detalle.quejas.title': 'Quejas que el canal le asigna por categoría',
    'cargos.detalle.biografia': 'Biografía →',
    'cargos.detalle.biografia.title': 'Informe biográfico del agente periodista de CivicPulse',
    'cargos.detalle.atribucion': 'Atribución.',
    'cargos.detalle.quejas.viewAll': 'Ver canal completo →',
    'cargos.detalle.quejas.empty': 'Sin quejas asignadas actualmente.',
    'cargos.detalle.methodology': 'Las promesas se atribuyen al partido, no a personas.',
    'cargos.detalle.agenda.nota':
      'Se eligen por tema, con las áreas que tiene hoy. El orden del día no siempre dice qué concejalía propone un punto: el tema se deduce del departamento que figura en él o de las palabras del título. Varios cargos comparten tema: si el título no empieza por un departamento, el punto puede ser de otra concejalía. No se cuentan los que encabeza un departamento que este cargo no lleva, ni las mociones, que las presentan los grupos, ni las sesiones anteriores al {fecha}, cuando se constituyó esta corporación.',
    'cargos.detalle.agenda.nota.residuos':
      'Tampoco la recogida de residuos: ninguna delegación la menciona por su nombre, y eso no quiere decir que nadie se encargue de ella.',
    'cargos.detalle.methodology.link': 'Leer metodología →',

    'encaje.eyebrow': 'Encaje declarado',
    'encaje.field.formacion': 'Formación',
    // «Empleos», y el alcance dicho debajo: sólo se compara la «Carrera
    // profesional» de la biografía. «Experiencia» a secas, junto a «sin relación
    // declarada», negaba áreas que la persona llevó en el mandato anterior.
    'encaje.field.experiencia': 'Empleos',
    'encaje.experiencia.alcance':
      '«Empleos» no cuenta lo que la biografía recoge como carrera política; tampoco, si las hubo, las áreas de mandatos anteriores.',
    'encaje.value.relacionada': 'relacionada',
    'encaje.value.sin-relacion-declarada': 'sin relación declarada',
    'encaje.value.no-consta': 'no consta',
    // El conector que ACOTA la credencial a las áreas donde se le encontró
    // relación, y sólo cuando no las alcanza todas. Sin él, la ficha imprime el
    // título y nada más, y quien lo lea puede darlo por bueno para todas las
    // delegaciones — incluidas aquellas en las que el curador expresamente no lo
    // encontró. Es cromo, así que se traduce; los títulos y los puestos que van
    // detrás no, porque son el texto literal del CV de una persona.
    //
    // Dice «solo en» y a continuación NOMBRES. Nunca «solo en 4 de 7»: eso es la
    // nota que esta sección existe para no dar.
    'encaje.card.soloEn': 'solo en',
    // De qué se sostiene LO CITADO. Una frase, no un distintivo repetido:
    // mientras todas las evaluaciones de la ficha coinciden se dice una vez.
    //
    // El sujeto es «lo que aquí se cita», nunca la ficha entera. Decía «todo lo
    // anterior» y alcanzaba también a las evaluaciones que no citan nada: sobre
    // ésas no se comprobó corroboración alguna, así que negarla afirmaba un
    // resultado que nadie midió. Una ausencia no es un hallazgo — la misma
    // distinción que separa «no consta» de «sin relación declarada».
    //
    // «sin-clasificar» no tiene texto a propósito: el validador publicado lo
    // rechaza, y darle copia sería preparar sitio para lo que no debe salir.
    'encaje.respaldo.autodeclarada':
      'Lo que aquí se cita procede del CV que publica la propia persona; ninguna fuente independiente lo corrobora.',
    'encaje.respaldo.corroborada':
      'Lo que aquí se cita lo respalda además alguna fuente independiente de la persona.',
    'encaje.respaldo.discrepancia-documentada':
      'Lo que aquí se cita arrastra una discrepancia documentada sin resolver.',
    'encaje.respaldo.mark.autodeclarada': 'autodeclarada',
    'encaje.respaldo.mark.corroborada': 'corroborada',
    'encaje.respaldo.mark.discrepancia-documentada': 'discrepancia documentada',
    // Contra qué se comparó, cuando NADA en la ficha cita nada.
    //
    // Las frases de arriba hablan de «lo que aquí se cita», así que sin una sola
    // cita ninguna es cierta y la ficha se quedaba con dos etiquetas negativas y
    // ninguna procedencia: dos «sin relación declarada» sueltos se leen como un
    // hallazgo que ningún componente afirma. Ésta dice contra qué se comparó sin
    // decir nada de citas que no existen — y en particular NO niega corroboración
    // alguna, porque donde no se citó nada no se comprobó nada.
    'encaje.card.sinCita':
      'Lo que se compara es el CV que la propia persona declara y el ayuntamiento publica; aquí no se cita ninguna de sus entradas, así que no hay referencia cuyo respaldo describir.',
    'encaje.aviso.label': 'Advertencia de la biografía',
    // El mismo aviso, cuando la superficie NO enseña el texto literal de la
    // biografía sino la frase fija de más abajo — que la escribe este sitio, no
    // la biografía. La etiqueta sigue al contenido: se atribuye a la biografía
    // sólo lo que se cita entre comillas.
    'encaje.aviso.label.ficha': 'Advertencia sobre esta ficha',
    'encaje.aviso.contradice': 'contradicción sin resolver',
    'encaje.aviso.corrobora': 'otra fuente lo confirma',
    'encaje.aviso.matiza': 'matiz',
    // No dice «puede referirse a un área que ya no lleva»: `check:relations`
    // (areafit-officials) garantiza que cada fila juzga un área que la persona
    // lleva HOY, así que esa frase no podía ser cierta. Lo que sí cambió es el
    // reparto con el que se escribió la biografía.
    'encaje.aviso.area':
      'Sus áreas delegadas cambiaron durante el mandato. Esta fila juzga un área que lleva hoy; la biografía se escribió con el reparto anterior.',
    'encaje.card.gaps': 'qué falta',
    'encaje.card.law': 'qué exige la ley',
    'encaje.sinDelegacion.label': 'Sin delegación de área',
    'encaje.sinDelegacion.note':
      'No dirige ninguna concejalía, así que no hay área con la que comparar. El bloque en blanco refleja quién gobierna, no quién está formado.',
    // Las dos frases que /cargos repetía en cada tarjeta, dichas una vez en la
    // cabeza de su sección; la tarjeta se queda con la etiqueta o con la marca
    // (auditoría de las dos lecturas, §3, punto 2). «Lo que citan las tarjetas»
    // y no «las tarjetas»: una tarjeta que no cita nada no se comprobó contra
    // nada, y conserva su propia frase de qué se comparó.
    'encaje.sinDelegacion.seccion':
      'No dirigen ninguna concejalía, así que en «Encaje declarado» no hay área con la que comparar. El bloque en blanco refleja quién gobierna, no quién está formado.',
    'encaje.seccion.autodeclarada':
      'En «Encaje declarado», lo que citan las tarjetas procede del CV que publica la propia persona; ninguna fuente independiente lo corrobora.',
    'encaje.card.marca.autodeclarada': 'CV declarado por la persona',
    'encaje.sinRevisar.label': 'Todavía sin revisar',
    'encaje.sinRevisar.note':
      'Dirige un área y aún no hemos revisado qué formación y experiencia declara. El hueco es nuestro, no suyo: no dice nada de esta persona, sólo que todavía no hemos hecho el trabajo.',
    'encaje.matrix.title': 'Qué declara para cada área que dirige',
    'encaje.matrix.intro':
      'Área por área, si la formación y los empleos que declara en su CV publicado guardan relación con la materia. No es una calificación: no hay nota, ni suma, ni orden. «No consta» significa que la fuente publicada no lo recoge.',
    'encaje.matrix.dept': 'Ver departamento',
    'encaje.matrix.signed': 'Revisado y firmado por',
    'encaje.ley.eyebrow': 'Requisitos legales',
    'encaje.ley.title': 'Qué exige la ley para cada puesto',
    'encaje.ley.titulacion': 'Titulación exigida',
    'encaje.ley.ninguna': 'ninguna',

    'departamentos.eyebrow': 'Rendición de cuentas',
    'departamentos.title': 'Departamentos · compromisos y plazos',
    'departamentos.subtitle':
      'Seguimiento por concejalía de los acuerdos aprobados en pleno y las promesas con plazo. Las votaciones transcritas son el hecho primario; las promesas son secundarias.',
    // Las dos reglas que la portada decía de pasada. La de las quejas es por
    // concejalía, como la aplica lib/department-stats: una vez registrada una,
    // cuentan todas las no cerradas; no «cada queja desde que se registra».
    'departamentos.reglas':
      'La casilla «{casilla}» de una concejalía sale con «—» hasta que al menos una de sus quejas ha llegado al registro del Ayuntamiento: hasta entonces no le debe ninguna respuesta. Un plazo vencido se señala como aviso; nunca cambia el estado de un acuerdo ni de una promesa.',
    'departamentos.card.responsable': 'Responsable',
    'departamentos.card.sinResponsable': 'Sin concejal asignado',
    'departamentos.card.votes': 'Votos',
    'departamentos.card.aprobados': 'Aprobados',
    'departamentos.card.vencidos': 'Plazos vencidos',
    'departamentos.card.sinPlazoFechado': 'sin plazo fechado',
    'departamentos.card.deConPlazo': 'de {n} con plazo fechado',
    'departamentos.card.verResponsable': 'Ver responsable',
    'departamentos.card.contratacion': 'Contratación',
    'departamentos.sinConcejalia': 'sin concejalía asignada',
    'departamentos.plazoVencido': 'plazo vencido',
    'departamentos.card.contratos': 'contratos',
    'departamentos.card.promesas': 'Promesas',
    'departamentos.card.quejas': 'Quejas abiertas',
    'departamentos.card.declaraciones': 'Declaraciones cotejadas',
    'departamentos.card.sinContraste': 'sin contraste',
    'departamentos.card.sinVotoTranscrito': 'sin voto transcrito',
    'departamentos.detalle.back': '← Todos los departamentos',
    'departamentos.detalle.compromisos': 'Compromisos plenarios',
    'departamentos.detalle.promesas': 'Promesas electorales',
    'departamentos.detalle.agendas': 'Puntos debatidos sin voto transcrito',
    'departamentos.detalle.quejas': 'Quejas ciudadanas activas',
    'departamentos.detalle.declaraciones.eyebrow': 'Declaraciones en pleno',
    'departamentos.detalle.declaraciones.title':
      'Lo que se dijo en pleno sobre los temas de esta área',
    'departamentos.detalle.declaraciones.aviso':
      'Las pronunció cualquier grupo municipal, no necesariamente quien dirige el área: se agrupan por tema, no por quien habla.',
    'departamentos.detalle.declaraciones.vacio':
      'Todavía no hay declaraciones cotejadas con un documento sobre los temas de esta área.',
    'departamentos.detalle.barra.titulo': 'Contraste con los datos',
    'departamentos.detalle.barra.resto': 'cotejadas · {total} en total',
    // La leyenda de la barra: los veredictos son `declaraciones.veredicto.*`.
    'departamentos.detalle.barra.sinContraste': 'Sin contraste',
    'departamentos.detalle.empty.votes':
      'Todavía no hemos transcrito ninguna votación de esta concejalía. Cuando se transcriba alguna, aparecerá aquí.',
    'departamentos.detalle.error.votes':
      'No se han podido cargar las votaciones; no significa que no haya ninguna transcrita.',
    'departamentos.detalle.empty.promesas': 'Sin promesas registradas para esta concejalía.',
    'departamentos.detalle.empty.quejas': 'Sin quejas ciudadanas activas para esta concejalía.',
    'plazo.vencido': 'plazo vencido · sin evidencia de ejecución',
    'plazo.hint':
      'Fecha de compromiso superada sin que se haya registrado evidencia de ejecución. El estado editorial NO cambia automáticamente.',
    'departamentos.plazosVencidos': 'plazos vencidos',

    // Accessibility chrome
    'a11y.skipToContent': 'Saltar al contenido',
    'a11y.secciones': 'Secciones',
    'a11y.editorialLabel': 'El Mirador · boletín cívico',
    'a11y.mainLabel': 'Mapa y boletín',
    'a11y.kpiLabel': 'Indicadores del municipio',

    // Landing ("El Mirador"). These ARE chrome under the policy above — the
    // column's own section bands and calls to action, not scraped data — but
    // until Aug 2026 none of them went through t(), so switching to Valencià
    // changed 8 of 376 lines on the page and every editorial heading stayed
    // in Castilian.
    'landing.masthead.kicker': 'CivicPulse · Boletín',
    'landing.masthead.title': 'El Mirador',
    'landing.masthead.tagline': 'Diario cívico · Riba-roja de Túria',
    // La frase canónica de docs/DESCRIPCION.md («One-liner ES»), tal cual.
    'landing.masthead.proposito':
      'CivicPulse enseña quién dirige tu ayuntamiento, qué hace y cuánto cuesta — con una fuente para cada cifra.',
    // La sesión de un pleno en «En breve» (/plenos): plantillas que se rellenan
    // con el dato, nunca una cifra escrita. Las claves llevan `landing.` porque
    // nacieron en el resumen de la portada, retirado el 02-11-2026.
    'landing.enBreve.pleno.sinPuntos': 'Todavía no hemos recogido su orden del día.',
    'landing.enBreve.pleno.votos': 'Hemos transcrito {n} votaciones de esa sesión.',
    'landing.enBreve.pleno.votos.una': 'Hemos transcrito una votación de esa sesión.',
    'landing.enBreve.pleno.sinVotos': 'Todavía no hemos transcrito ninguna de sus votaciones.',
    'landing.enBreve.pleno.aviso': 'Puede haber más: sólo contamos las que hemos transcrito.',
    'landing.queja.kicker': 'Voz ciudadana · canal directo',
    'landing.queja.title': 'Denuncia un bache en 10 segundos.',
    'landing.queja.body1': 'Abre el bot de Telegram, envía',
    'landing.queja.body2':
      ', adjunta foto y ubicación. Si 10 vecinos la apoyan, entra al Registro Electrónico del Ayuntamiento como solicitud oficial. Reloj legal público, sin coste, sin datos personales publicados.',
    'landing.queja.cta': 'Abrir el bot →',
    'landing.queja.privacy': 'Cómo protegemos tus datos',
    'landing.section.reportajes': 'Reportajes · CivicPulse',
    'landing.section.pleno': 'Pleno municipal',
    'landing.section.promesas': 'Seguimiento de promesas',
    'landing.section.rendicion': 'Rendición de cuentas por concejalía',
    'landing.section.prensa': 'Prensa',
    'landing.section.contratos': 'Contratos adjudicados',
    // The counter above this line is an accumulation; the list below it is the
    // four most recent awards. Without the period between them the pair reads
    // as one summer's spending.
    'landing.contratos.acumulado': 'Acumulado',
    'landing.contratos.recientes': 'abajo, las últimas adjudicaciones',
    // La ficha de PLACSP que abre cada fila TITULA el presupuesto base y
    // esconde la adjudicación detrás de «Ver detalle de la adjudicación». Sin
    // nombrar la magnitud, el lector que comprobaba la cita encontraba otro
    // número y no tenía forma de saber cuál era cuál.
    'landing.contratos.importes': 'importe adjudicado, sin IVA',
    // El recuento y la suma de al lado describen conjuntos distintos: el primero
    // cuenta los contratos firmados y la segunda sólo los que publican importe.
    // La diferencia no es cero euros, es un importe que la fuente no da.
    'landing.contratos.sinImporte': '{n} sin importe publicado',
    'landing.contratos.lote.conBase':
      'Lote {n} de {total}{exp}. El enlace abre la ficha del expediente entero, cuyo presupuesto base es {base}.',
    'landing.contratos.lote.deTotal':
      'Lote {n} de {total}{exp}. El enlace abre la ficha del expediente entero, no la de este lote.',
    'landing.contratos.lote.simple':
      'Lote {n}{exp}. El enlace abre la ficha del expediente entero, no la de este lote.',
    'landing.contratos.lote.sinNumero':
      'Uno de varios contratos que comparten expediente{exp}. El enlace abre su ficha entera, no la de este contrato.',
    'landing.section.empleo': 'Empleo · Agència de Col·locació',
    'landing.section.eventos': 'Próximos eventos',
    'landing.section.participa': 'Participación ciudadana',
    'landing.reportajes.all': 'Todos los reportajes →',
    'landing.reportajes.piece': 'pieza',
    'landing.reportajes.pieces': 'piezas',
    // Una frase, no un rótulo en mayúsculas: «9 CORRECCIONES PUBLICADAS» en rojo
    // se leía como «se equivocó nueve veces». El término abre el glosario y
    // abarca «publicada»: suelta tras el botón, se leía igual en valencià.
    'reportajes.correcciones.una': 'Con 1 [[correccion|corrección publicada]]',
    'reportajes.correcciones': 'Con {n} [[correccion|correcciones publicadas]]',
    'reportajes.correcciones.aviso.una': 'Una corrección publicada, del {fecha}',
    'reportajes.correcciones.aviso.varias': '{n} correcciones publicadas · la última, del {fecha}',
    'reportajes.correcciones.aviso.verUna': 'verla al final ↓',
    'reportajes.correcciones.aviso.verVarias': 'todas al final ↓',
    'reportajes.correcciones.titulo': 'Correcciones',
    'reportajes.correcciones.entrada': 'Corrección · {fecha}.',
    'landing.alcalde.role': 'Alcalde',
    'landing.empleo.all': 'Ver todas las ofertas →',
    'landing.contratos.todos': 'Ver todos los contratos →',
    'landing.promesas.blurb':
      'Compromisos públicos documentados, cada uno con su cita y la fuente que la recoge: el documento oficial o la noticia.',
    // «del partido de la alcaldía», no «del que gobierna»: el padrón no
    // registra pactos de gobierno (`promesasPorPartido`, src/scraper/en-breve-portada.ts).
    'landing.promesas.delAlcaldia': '{n} promesas del partido de la alcaldía ({partido})',
    'landing.promesas.delAlcaldia.una': '1 promesa del partido de la alcaldía ({partido})',
    'landing.promesas.porPartido': '{n} promesas, por partido:',
    'landing.promesas.cta': 'Ver todas las promesas →',
    'landing.rendicion.blurb':
      'Reúne por concejalía los votos de pleno, las promesas electorales y las quejas del canal.',
    'landing.rendicion.cta': 'Ver por departamento →',
    'landing.rendicion.cobertura': '{total} concejalías; en {n} consta quién la lleva.',
    'landing.rendicion.total': '{total} concejalías.',
    'landing.escanos': 'escaños',
    'landing.titulares': 'titulares',
    'landing.medios': 'medios',
    'landing.ofertas': 'ofertas',
    // Lo que la portada escribía a mano fuera del catálogo (#38): la tira de
    // indicadores, el bloque del alcalde, las notas de la columna y la cabecera.
    // Las cifras siguen en es-ES en los dos idiomas.
    'landing.kpi.poblacion': 'Población',
    'landing.kpi.poblacionAnio': 'Población {anio}',
    'landing.kpi.poblacion.sub': 'en 10 años · INE',
    'landing.kpi.poblacion.subSinDato': 'INE Padrón',
    'landing.kpi.presupuesto': 'Presupuesto',
    'landing.kpi.presupuestoAnio': 'Presupuesto {anio}',
    // La tira habla en palabras de vecino; lo exacto y la fuente, en el `title`
    // de cada celda (`*.titulo`).
    'landing.kpi.presupuesto.definitivo': 'tope de gasto',
    'landing.kpi.presupuesto.ejec': 'gastado el {pct} %',
    'landing.kpi.presupuesto.ejecFecha': 'gastado el {pct} % a {fecha}',
    'landing.kpi.presupuesto.aprobado': 'aprobado · Ministerio de Hacienda',
    'landing.kpi.presupuesto.titulo':
      '{valor} de crédito definitivo en {anio}, de los que se han gastado {ejecutado}. Estado de ejecución del Ayuntamiento.',
    'landing.kpi.presupuesto.tituloAprobado':
      '{valor} aprobados para {anio}, según la base CONPREL del Ministerio de Hacienda.',
    'landing.kpi.sinDato': 'sin dato',
    'landing.kpi.personal': 'Para el personal',
    'landing.kpi.personal.sub': 'del presupuesto {anio}',
    'landing.kpi.personal.titulo':
      '{valor} del capítulo 1, gastos de personal, de los {total} del presupuesto {anio}.',
    'landing.kpi.contratos': 'Contratos adjudicados',
    'landing.kpi.contratos.sub': '{n} en {anios}, sumados',
    'landing.kpi.contratos.subSinAnios': '{n}, sumados',
    'landing.kpi.contratos.titulo':
      '{total}: la suma de los contratos adjudicados en {anios} que publican su importe. Gobierto y Plataforma de Contratación del Sector Público.',
    'landing.kpi.paro': 'Paro',
    'landing.kpi.paroPeriodo': 'Paro · {periodo}',
    'landing.kpi.paro.sub': 'respecto al mes anterior · SEPE',
    'landing.kpi.paro.subDesde': 'respecto a {periodo} · SEPE',
    'landing.kpi.paro.subSinPrevio': 'paro registrado · SEPE',
    'landing.kpi.pleno': 'Último pleno',
    'landing.kpi.pleno.sesiones': '{n} sesiones',
    'landing.alcalde.promesas': 'promesas',
    'landing.alcalde.promesas.title': 'Promesas documentadas del partido {grupo}',
    'landing.alcalde.puntos': 'puntos en pleno',
    'landing.alcalde.puntos.title':
      'Puntos del orden del día relacionados con las áreas del alcalde, en esta corporación y sin contar mociones',
    'landing.alcalde.gobierno': 'Gobierno municipal',
    // «tope del presupuesto», y la cifra exacta en el title. «tope de gasto» ponía «gasto» pegado al crédito
    // definitivo sin una palabra de previsión al lado, y la comprobación de
    // magnitudes (src/scraper/magnitudes-fiscales.ts) lo señaló.
    'landing.alcalde.tope': 'tope del presupuesto {anio}',
    'landing.alcalde.definitivo.title':
      '{valor} de crédito definitivo en {anio} —lo aprobado más las modificaciones de crédito—, de los que se han gastado {ejecutado} (obligaciones reconocidas). Estado de ejecución del Ayuntamiento.',
    'landing.alcalde.gastados': 'gastados',
    'landing.alcalde.gastadosA': 'gastados a {fecha}',
    'landing.alcalde.aprobado': 'presupuesto aprobado {anio}',
    'landing.alcalde.aprobado.title':
      '{valor} de presupuesto de gastos aprobado para {anio}, según CONPREL (Ministerio de Hacienda). No es lo gastado.',
    'landing.alcalde.contratos': 'contratos adjudicados',
    'landing.alcalde.contratosEn': 'contratos adjudicados en {anios}',
    'landing.alcalde.sumados': 'sumados',
    'landing.alcalde.contratos.title':
      '{total}: la suma de los contratos adjudicados en {anios} que publican su importe, no sólo los de este mandato. Gobierto y Plataforma de Contratación del Sector Público.',
    'landing.alcalde.contratos.titleSinAnios':
      '{total}: la suma de los contratos adjudicados que publican su importe, no sólo los de este mandato. Gobierto y Plataforma de Contratación del Sector Público.',
    'landing.alcalde.subvenciones': 'subvenciones concedidas',
    'landing.alcalde.subvencionesEn': 'subvenciones concedidas en {anios}',
    'landing.alcalde.subvenciones.title':
      'Subvenciones concedidas por el Ayuntamiento (registro BDNS)',
    'landing.promesas.congelado': 'LOREG · congelado',
    'landing.topbar.edicion': 'ed. mañana',
    'landing.empleo.cierra': 'cierra {fecha}',
    'landing.contratos.sinCategoria': 'Contrato',
    'landing.contratos.sinAdjudicatario': 'Sin adjudicatario',
    'landing.contratos.concesion':
      'Concesión: el importe es el valor estimado por todo su plazo, no un gasto anual.',
    'landing.contratos.concesionAnios':
      'Concesión: el importe es el valor estimado por todo su plazo —{anios} años—, no un gasto anual.',
    'landing.prensa.oficial': 'Oficial',
    'landing.prensa.oficial.title': 'Fuente primaria · Ayuntamiento',
    'landing.participa.aviso': 'aviso',
  },

  // Valencià (estàndard oficial — Acadèmia Valenciana de la Llengua / GVA)
  ca: {
    'nav.inicio': 'Inici',
    'nav.cambios': 'Novetats',
    'nav.cargos': 'Càrrecs',
    'nav.presup': 'Pressupost',
    'nav.contratos': 'Contractes',
    'nav.plenos': 'Plens',
    'nav.promesas': 'Promeses',
    'nav.departamentos': 'Departaments',
    'nav.hallazgos': 'Troballes',
    'nav.reportajes': 'Reportatges',
    'nav.declaraciones': 'Declaracions',
    'nav.datos': 'Dades',
    'nav.quejas': 'Queixes',
    'nav.empleo': 'Ocupació',
    'nav.empleoPublico': 'Ocupació pública',
    'nav.eficiencia': 'Eficiència',
    'nav.gestion': 'Gestió',
    'eficiencia.eyebrow': 'Ajuntament · cost efectiu dels serveis',
    'eficiencia.title': 'Quant costa i què se n\u2019obté?',
    'eficiencia.enBreve.titulo': 'En resum',
    'eficiencia.enBreve.intro':
      "L'essencial del panell, en poques preguntes. Cada resposta enllaça amb la secció que la demostra.",
    'eficiencia.enBreve.saltar': 'Anar al llibre dels serveis ↓',
    'eficiencia.enBreve.ver': 'Vore el detall ↓',
    'eficiencia.enBreve.coste.pregunta': 'Quant costen els serveis?',
    'eficiencia.enBreve.coste.nota': '{n} serveis · {anio}',
    'eficiencia.enBreve.coste.frase':
      "És el [[costeEfectivo|cost]] que l'Ajuntament declara al Ministeri per {n} serveis en {anio}. No és tot el que gasta: és el que diu que li va costar prestar cadascun.",
    'eficiencia.enBreve.coste.resto': 'Resta de serveis',
    'eficiencia.enBreve.bien.pregunta': 'Ho fan bé?',
    'eficiencia.enBreve.bien.cifra': '{n} de {de}',
    'eficiencia.enBreve.bien.cifraNota': 'quantitats repetides',
    'eficiencia.enBreve.bien.frase':
      'Amb estes dades no es pot saber: el Ministeri no demana cap dada de qualitat del servei.',
    'eficiencia.enBreve.bien.razon':
      "I hi ha una altra raó: {n} de les {de} quantitats que l'Ajuntament declara [[cantidadSinRemedir|es repetixen iguals]] any rere any, així que el cost per unitat només seguix la despesa.",
    'eficiencia.enBreve.bien.ejemplo':
      'Per exemple, {valor} {unidad} de {servicio}, idèntiques des de {desde}.',
    'eficiencia.enBreve.bien.figura':
      'Les {unidad} declarades per a {servicio}: {valor} cada any, de {desde} a {hasta}.',
    'eficiencia.enBreve.entregas.pregunta': 'Rendix comptes a temps?',
    'eficiencia.enBreve.entregas.cifra': '{presentadas} de {obligatorias}',
    'eficiencia.enBreve.entregas.frase':
      'Va presentar {presentadas} de les {obligatorias} [[entrega|entregues]] obligatòries al Ministeri. La de {faltan}, no.',
    'eficiencia.enBreve.entregas.todas':
      'Va presentar les {obligatorias} [[entrega|entregues]] obligatòries al Ministeri.',
    'eficiencia.enBreve.entregas.figura':
      '{presentadas} de {obligatorias} entregues presentades; la que falta va buida.',
    'eficiencia.enBreve.preguntas.pregunta': 'A qui li ho pregunte?',
    'eficiencia.enBreve.preguntas.cifraNota': 'preguntes registrades',
    'eficiencia.enBreve.preguntas.frase':
      'Hem deixat {n} preguntes registrades, dirigides a institucions i mai a persones. Qualsevol resposta es publicarà íntegra.',
    'eficiencia.enBreve.preguntas.nota':
      'Qui té delegada cada competència és a «Costa · aconseguix · respon», servei a servei.',
    'opinion.rotulo': "Opinió de l'editor · signada",
    'opinion.firma': 'Signa {nombre}, {rol} · {fecha}',
    'opinion.hechos': 'Els fets en què es basa',
    'opinion.noSabemos': 'El que no sabem',
    'opinion.contacto': 'Abans de publicar-la',
    'opinion.contacto.enviado':
      'Vam enviar este text a {nombres} el {fecha} ({canal}) i vam esperar {dias} dies la seua resposta abans de publicar-lo.',
    'opinion.contacto.sinRespuesta':
      'Sense resposta en el termini. Si arriba, es publicarà ací íntegra.',
    'opinion.replicas': 'Rèpliques',
    'opinion.fuente': 'font',
    'opinion.correcciones': 'Corregida {n} vegades · vore què va canviar',
    'opinion.correcciones.una': 'Corregida una vegada · vore què va canviar',
    'opinion.antes': 'Abans deia:',
    'opinion.retirada.corregida': 'Motiu corregit el {fecha}.',
    'opinion.retirada': 'Opinió retirada el {fecha} · vore per què',
    'opinion.replicaVia': 'Dret de rèplica:',
    'opinion.avisoLegal': 'avís legal',
    'avisoLegal.enBreve.titulo': 'En breu',
    'avisoLegal.enBreve.corregir.pregunta': 'Vols corregir alguna cosa o respondre?',
    'avisoLegal.enBreve.corregir.antes': 'Escriu a',
    'avisoLegal.enBreve.corregir.despues': '; no cal cap compte.',
    'avisoLegal.enBreve.corregir.enlace': 'Com es tramita ↓',
    'avisoLegal.enBreve.datos.pregunta': 'Vols que retirem les teues dades?',
    'avisoLegal.enBreve.datos.olvidar': 'Si vas enviar una queixa, envia al bot',
    'avisoLegal.enBreve.datos.codigo': 'amb el seu codi (Q-…), o',
    'avisoLegal.enBreve.datos.borrar':
      'per a retirar-les totes i esborrar la teua identitat del bot.',
    'avisoLegal.enBreve.datos.otros':
      "Si ets càrrec i vols retirar la teua foto o la teua empremta de veu, o si una dada teua apareix en una queixa d'altri o en la seua foto, escriu a",
    'avisoLegal.enBreve.datos.enlace': "Què s'esborra i què hi queda ↓",
    'avisoLegal.enBreve.quien.pregunta': "Qui respon d'aquest web?",
    'avisoLegal.enBreve.quien.antes': 'El seu mantenidor, que signa el projecte amb el seu nom a',
    'avisoLegal.enBreve.quien.despues':
      "i assumeix la responsabilitat editorial del que s'hi publica.",
    'avisoLegal.enBreve.quien.enlace': 'Identitat ↓',
    'opinion.comoSeHace': 'com s’escriu una opinió ací',
    'eficiencia.eiel.titulo': "El que l'enquesta declara en mal estat",
    'eficiencia.eiel.intro':
      "La fase {fase} de l'enquesta declara en mal estat estes {cosa} de titular municipal. És el que anota l'enquesta: no és un mesurament ni una auditoria.",
    'eficiencia.eiel.intro.una':
      "La fase {fase} de l'enquesta declara en mal estat esta {cosa} de titular municipal. És el que anota l'enquesta: no és un mesurament ni una auditoria.",
    'eficiencia.eiel.ninguna':
      'La fase {fase} no declara cap {cosa} de titular municipal en mal estat.',
    'eficiencia.eiel.sinNombre': 'Sense nom llegible a la font',
    'eficiencia.eiel.entidad': 'entitat',
    'eficiencia.eiel.cosa.zonasVerdes.una': 'zona verda',
    'eficiencia.eiel.cosa.zonasVerdes': 'zones verdes',
    'eficiencia.eiel.cosa.deportivas.una': 'instal·lació esportiva',
    'eficiencia.eiel.cosa.deportivas': 'instal·lacions esportives',
    'eficiencia.eiel.replica':
      "Si l'Ajuntament o l'entitat que elabora l'enquesta consideren que una declaració no reflectix l'estat actual, poden demanar la rectificació pel canal de l'avís legal.",
    'eficiencia.replica.rotulo': 'Rèplica · {institucion}',
    'eficiencia.replica.recibida': 'Rebuda el {fecha}',
    'eficiencia.replica.periodo': 'Xifra contestada: {periodo}',
    'eficiencia.replica.fuente': 'Font de la rèplica',
    'eficiencia.replica.entera': 'Llegir la rèplica sencera',
    'eficiencia.replica.plegar': 'Plegar la rèplica',
    'eficiencia.replica.de.ayuntamiento': 'Ajuntament',
    'eficiencia.replica.de.intervencion': 'Intervenció municipal',
    'eficiencia.replica.de.concesionario': 'Empresa concessionària',
    'eficiencia.replica.de.ministerio': 'Ministeri',
    'eficiencia.ccr.eyebrow': 'Costa · aconseguix · respon',
    'eficiencia.ccr.titulo': "El que costa, el que s'aconseguix i qui respon",
    'eficiencia.ccr.intro':
      "Primer els serveis amb un resultat publicat; la resta, davall. Cada frase diu de quin any a quin any mesura, i cada comparació usa el grup de la seua pròpia font; les columnes no es dividixen entre si: que una puge no explica que l'altra baixe. El judici és teu.",
    'eficiencia.ccr.col.cuesta': 'Costa',
    'eficiencia.ccr.resto': 'Els altres {n} serveis: cost i qui respon, sense resultat publicat',
    'eficiencia.ccr.col.consigue': 'Aconseguix',
    'eficiencia.ccr.col.responde': 'Respon',
    'eficiencia.ccr.rotulo.nuestro': 'Riba-roja',
    'eficiencia.ccr.rotulo.grupo': 'Mediana de municipis semblants',
    'eficiencia.ccr.rotulo.mandato': 'Mandat actual',
    'eficiencia.ccr.rotulo.base': 'Índex: {base} = 100',
    'eficiencia.ccr.rotulo.sinDato': 'Sense dada',
    'eficiencia.ccr.basePropia':
      'Esta fila compara des de {base}, i les altres des de {resto} o després: ací {resto} va ser un any baix, en el cost i en les infraccions, i començar-hi faria paréixer majors les dos pujades.',
    'eficiencia.ccr.coste.sube':
      'De {base} a {fin}, el cost per unitat puja un {pct} % en euros constants.',
    'eficiencia.ccr.coste.baja':
      'De {base} a {fin}, el cost per unitat baixa un {pct} % en euros constants.',
    'eficiencia.ccr.coste.igual':
      'De {base} a {fin}, el cost per unitat es manté en euros constants.',
    'eficiencia.ccr.grupo.sube': 'En els municipis semblants, de {base} a {fin}, puja un {pct} %.',
    'eficiencia.ccr.grupo.baja': 'En els municipis semblants, de {base} a {fin}, baixa un {pct} %.',
    'eficiencia.ccr.grupo.igual': 'En els municipis semblants, de {base} a {fin}, es manté.',
    'eficiencia.ccr.coste.sinSerie': 'No hi ha prou sèrie de cost des de 2021.',
    'eficiencia.ccr.coste.cantidad':
      "La quantitat entre la qual es dividix no és la mateixa els dos anys: l'Ajuntament va declarar {a} en {base} i {b} en {fin}.",
    'eficiencia.ccr.coste.precio':
      'És un preu, no un rendiment: que puge no diu si el servei és millor o pitjor.',
    'eficiencia.ccr.coste.congelado':
      "Compte: l'Ajuntament declara la mateixa quantitat de servei des de {desde}, així que el cost per unitat seguix el cost total. No se sap si hi ha més servei o només més despesa.",
    'eficiencia.ccr.coste.congeladoSinAnio':
      "Compte: l'Ajuntament repetix la mateixa quantitat de servei en cada entrega, així que el cost per unitat seguix el cost total.",
    'eficiencia.ccr.resultado.sin':
      "El Ministeri no demana cap resultat d'este servei, i no hem trobat cap altra font.",
    'eficiencia.ccr.resultado.sube': 'De {base} a {fin}, la xifra puja un {pct} %.',
    'eficiencia.ccr.resultado.baja': 'De {base} a {fin}, la xifra baixa un {pct} %.',
    'eficiencia.ccr.resultado.igual': 'De {base} a {fin}, la xifra es manté.',
    'eficiencia.ccr.resultado.puntos.sube':
      'De la fase {base} a la fase {fin}, la xifra puja {pp} punts percentuals.',
    'eficiencia.ccr.resultado.puntos.baja':
      'De la fase {base} a la fase {fin}, la xifra baixa {pp} punts percentuals.',
    'eficiencia.ccr.resultado.puntos.igual':
      'De la fase {base} a la fase {fin}, la xifra es manté.',
    'eficiencia.ccr.resultado.puntos.vuelve':
      'La fase {fin} dona la mateixa xifra que la fase {base}, amb altres xifres entremig.',
    'eficiencia.ccr.resultado.unaFase':
      "La xifra és de la fase {fase}: no n'hi ha cap altra amb què comparar-la.",
    'eficiencia.ccr.resultado.soloFase':
      'La xifra és de la fase {fase}; esta fila només compara fases des de {base}.',
    'eficiencia.ccr.resultado.unAnio':
      'Només hi ha un any publicat ({periodo}): sense sèrie no hi ha direcció.',
    'eficiencia.ccr.resultado.pares':
      'El valor és major que el de {p} de cada 100 municipis semblants ({n} amb dada).',
    'eficiencia.ccr.resultado.sinSerieGrupo':
      "Dels municipis semblants només tenim l'últim any, no la seua evolució.",
    'eficiencia.ccr.resultado.sinPares': 'Esta xifra no es compara amb altres municipis.',
    'eficiencia.ccr.resultado.serieGrupo':
      'La línia grisa és la mediana dels mateixos {n} municipis semblants tots els anys: els que tenen dada en cada un.',
    'eficiencia.ccr.responde.competencia': 'Competència delegada',
    'eficiencia.ccr.responde.loreg': 'Els noms no es publiquen durant el període electoral.',
    'eficiencia.ccr.responde.sinAsignar': 'Cap delegació esmenta este servei.',
    'eficiencia.ccr.responde.antes':
      'Abans del {desde}, quan va començar este mandat, no donem el nom de ningú: encara no hem incorporat el decret de delegació del mandat anterior.',
    'eficiencia.ccr.responde.promesas': 'El que va prometre el govern municipal',
    'eficiencia.ccr.responde.sinPromesa': 'No consta cap promesa sobre este servei a /promesas.',
    'eficiencia.intro':
      'El que cada servei municipal va costar, dividit pel que va produir, i on queda això entre municipis valencians de mida semblant. No hi ha nota global ni rànquing: cada indicador va amb la seua font, la seua manera de gestió i els seus advertiments.',
    'eficiencia.cobertura.titulo': 'Què cobreix aquesta pàgina',
    'eficiencia.cobertura.conRatio': 'amb cost i unitat declarats',
    'eficiencia.cobertura.concesion': 'en concessió (el cost no el suporta l\u2019ajuntament)',
    'eficiencia.cobertura.sinUnidad': 'sense unitat física declarada',
    'eficiencia.cobertura.sinCoste': 'sense cost utilitzable',
    'eficiencia.cobertura.noSePresta': 'no es presten',
    'eficiencia.pares.ver': 'Veure els municipis comparats',
    'eficiencia.pares.nota':
      'Només es compara amb municipis que presten el servei de la MATEIXA manera de gestió i que declaren les dues xifres.',
    'eficiencia.pares.municipio': 'Municipi',
    'eficiencia.pares.poblacion': 'Població',
    'eficiencia.pares.valor': 'Cost unitari',
    'eficiencia.tier.input': 'preu',
    'eficiencia.tier.carga': 'càrrega de treball',
    'eficiencia.tier.output': 'producte',
    'eficiencia.tier.outcome': 'resultat',
    'eficiencia.pares.atipico': 'a més de {n} vegades de la mediana',
    'eficiencia.competencia.eyebrow': 'Competència delegada',
    'eficiencia.competencia.editorial': "L'atribució la fem nosaltres — per què",
    'eficiencia.competencia.nota.editorial':
      "El salt de l'àrea al servei el fem nosaltres, no l'ajuntament amb les seues paraules.",
    'eficiencia.competencia.nota.literal':
      'El càrrec esmenta este servei amb les paraules del mateix ajuntament, així que la línia va tal qual.',
    'eficiencia.competencia.nota.sirve': 'Servix per a saber',
    'eficiencia.competencia.nota.aQuien': 'a qui preguntar',
    'eficiencia.competencia.nota.cifra': ': no diu que la xifra siga de ningú.',
    'eficiencia.competencia.nota.costeYEstado':
      ": no diu que el cost ni l'estat declarat siguen de ningú.",
    'eficiencia.competencia.nota.costeYCalidad':
      ': no diu que el cost ni la qualitat declarada del servei siguen de ningú.',
    'eficiencia.competencia.decreto.republicado': 'Republicat del',
    'eficiencia.competencia.decreto.enlace': "decret de delegació d'àrees",
    'eficiencia.competencia.decreto.fecha': ', de {fecha}',
    'eficiencia.competencia.firmada': 'atribució signada el {fecha}',
    'eficiencia.competencia.quien': "Qui respon d'esta àrea",
    'eficiencia.empty': 'Encara no hi ha indicadors calculats.',
    'eficiencia.subnav.aria': 'Seccions de la pàgina',
    'eficiencia.subnav.lectura': 'Lectura',
    'eficiencia.subnav.cobertura': 'Cobertura',
    'eficiencia.subnav.servicios': 'Serveis',
    'eficiencia.subnav.declaracion': 'Declaració',
    'eficiencia.subnav.hallazgos': 'Troballes',
    'eficiencia.subnav.preguntas': 'Preguntes',
    'eficiencia.preguntas.titulo': 'Preguntes registrades',
    'eficiencia.preguntas.porque': 'Es pregunta perquè:',
    'eficiencia.preguntas.verBase': 'veure la xifra →',
    'eficiencia.preguntas.replica':
      'Dret de rèplica obert per a les institucions destinatàries — la via:',
    'eficiencia.preguntas.replicaLink': 'avís legal',
    'empleoPublico.eyebrow': 'Ajuntament · processos selectius',
    'empleoPublico.title': 'Ocupació pública',
    'empleoPublico.intro1':
      'Processos selectius del mateix Ajuntament de Riba-roja de Túria — oposicions, borses de treball i estabilització. Diferent de les ofertes de l’Agència de Col·locació (veure ',
    'empleoPublico.intro2':
      '). Fonts: el portal municipal i, per als terminis de sol·licituds, el BOE i el BOP de València.',
    'empleoPublico.empty': 'No hi ha processos selectius publicats ara mateix.',
    'empleoPublico.comoSeEntra.titulo': 'Com s’entra a treballar a l’Ajuntament?',
    'empleoPublico.comoSeEntra.intro':
      'Amb un procés selectiu, que l’Ajuntament convoca i publica amb les seues bases. Estes són les paraules dels seus títols:',
    'empleoPublico.comoSeEntra.internos':
      'Alguns no estan oberts a qualsevol: la promoció interna i la millora d’ocupació són per a qui ja té plaça a l’Ajuntament, i la comissió de serveis, per a funcionaris, d’ací o d’una altra administració, que passen a ocupar un lloc per un temps.',
    'empleoPublico.procesos.titulo': 'Els processos que publica l’Ajuntament',
    'empleoPublico.procesos.sinEstado':
      'La pàgina de l’Ajuntament només dona el títol de cada procés: no diu quins continuen oberts.',
    'empleoPublico.procesos.comoContamos':
      'Quan el termini de sol·licituds es compta des del BOE o del BOP de València, el butlletí en publica la regla: quants dies dura i des de quina publicació es compten. Amb eixa regla i el calendari de dies inhàbils de l’Ajuntament l’hem calculat en {n} dels {total} processos; el dels altres no el donem, i cadascun diu per què. Un termini de sol·licituds tancat no vol dir que el procés haja acabat: després vénen les llistes d’admesos, les proves i els nomenaments.',
    'empleoPublico.plazo.rango': 'Sol·licituds del {desde} al {hasta}',
    'empleoPublico.plazo.desde': 'Sol·licituds des del {desde}',
    'empleoPublico.plazo.sinCalendario':
      'El seu últim dia és entre el {noAntes} i el {noDespues}: no en donem l’exacte perquè ens falta el calendari de dies inhàbils de {anio}.',
    'empleoPublico.plazo.sinCalendarioCerrado':
      'Va tancar entre el {noAntes} i el {noDespues}: no en donem el dia exacte perquè ens falta el calendari de dies inhàbils de {anio}.',
    'empleoPublico.plazo.fuenteBoe': 'BOE de {fecha}',
    'empleoPublico.plazo.fuenteBop': 'BOP de València núm. {numero}, de {fecha}',
    'empleoPublico.plazo.abierto': 'Termini obert',
    'empleoPublico.plazo.cerrado': 'Termini tancat',
    'empleoPublico.plazo.porAbrir': 'Termini encara no obert',
    'empleoPublico.plazo.noLocalizado':
      'No hem localitzat el seu termini de sol·licituds: per a saber-lo cal obrir la seua pàgina.',
    'empleoPublico.plazo.ambiguo':
      'No en donem el termini: el butlletí de les seues bases és també el d’un altre procés, i no sabem quin dels terminis publicats és el seu.',
    'empleoPublico.plazo.variosPlazos':
      'No en donem el termini: els seus documents porten a més d’un termini de sol·licituds diferent.',
    'empleoPublico.plazo.sinRegla':
      'Hem localitzat el seu anunci, però no la regla del seu termini de sol·licituds.',
    'empleoPublico.plazo.sinLeer':
      'Hui no hem pogut llegir els seus documents, així que no en donem el termini.',
    'empleoPublico.plazo.reabierto':
      'No en donem el termini: l’Ajuntament va acordar reobrir-lo, i no hem calculat el nou.',
    'empleoPublico.plazo.reabiertoDocumento': 'El document que el reobri',
    'empleoPublico.plazo.regla': 'La regla del butlletí, literal',
    'empleoPublico.bolsas.vigentes1':
      'L’Ajuntament publica en una altra pàgina les borses que dona per vigents, cadascuna amb la seua data: ',
    'empleoPublico.bolsas.vigentesEnlace': 'estat de les borses de treball vigents',
    'empleoPublico.bolsas.vigentes2':
      '. Que una borsa estiga vigent no vol dir que admeta sol·licituds.',
    'empleoPublico.tipo.oposicion': 'Places i llocs',
    'empleoPublico.tipo.bolsa': 'Borses de treball',
    'empleoPublico.tipo.estabilizacion': 'Estabilització',
    'empleoPublico.tipo.otro': 'Altres processos',
    'empleoPublico.plantilla.pregunta': 'Quanta gent treballa a l’Ajuntament?',
    'empleoPublico.plantilla.personasFrase':
      'L’any {anio} treballaven {n} persones a l’Ajuntament.',
    'empleoPublico.plantilla.plazasFrase':
      'La plantilla aprovada per a {anio} suma {n} places de funcionari i de personal laboral, cobertes o vacants.',
    'empleoPublico.plantilla.unas': 'unes {n}',
    'empleoPublico.plantilla.noSeRestan':
      'No es poden restar: una xifra compta persones i l’altra llocs, són d’anys diferents, i els llocs no inclouen el personal eventual.',
    'empleoPublico.plantilla.title': 'Plantilla municipal',
    'empleoPublico.plantilla.personas': 'persones empleades',
    'empleoPublico.plantilla.plazas': 'places autoritzades',
    'empleoPublico.plantilla.mujeres': 'dones',
    'empleoPublico.plantilla.hombres': 'hòmens',
    'empleoPublico.plantilla.fuenteSexo':
      'El desglossament per sexe és l’última xifra publicada, i la seua font és un periòdic comarcal, no l’ajuntament:',
    'nav.laboratorio': 'Laboratori',
    'nav.prensa': 'Premsa',
    'nav.nosotros': 'Qui som',
    'nav.despiece': 'Despiece (dev)',
    'nav.agentes': 'Periodistes',
    'nav.frontera': 'Frontera',
    'nav.ciudad': 'Ciutat bessona',
    'nav.costeEsperado': 'Cost esperat',
    'nav.cobertura': 'Cobertura',
    'nav.section': 'Navegació',
    'nav.curator': 'Curator (dev)',
    'nav.grupo.gobierno': 'Govern',
    'nav.grupo.gobierno.lede': 'qui decideix',
    'nav.grupo.dinero': 'Diners',
    'nav.grupo.dinero.lede': 'quant, en què i a qui',
    'nav.grupo.vigilancia': 'Vigilància',
    'nav.grupo.vigilancia.lede': 'què canvia i què s’acara',
    'nav.grupo.ciudadania': 'Ciutadania',
    'nav.grupo.ciudadania.lede': 'què pots fer',
    'nav.grupo.laboratorio': 'Laboratori',
    'nav.grupo.laboratorio.lede': 'dades i experiments',
    'vivo.cerrar': 'Tancar el detall',
    'vivo.wmo.0': 'Serè',
    'vivo.wmo.1': 'Majoritàriament serè',
    'vivo.wmo.2': 'Parcialment ennuvolat',
    'vivo.wmo.3': 'Ennuvolat',
    'vivo.wmo.45': 'Boira',
    'vivo.wmo.48': 'Boira gelada',
    'vivo.wmo.51': 'Plugim lleu',
    'vivo.wmo.53': 'Plugim',
    'vivo.wmo.55': 'Plugim intens',
    'vivo.wmo.61': 'Pluja lleu',
    'vivo.wmo.63': 'Pluja',
    'vivo.wmo.65': 'Pluja intensa',
    'vivo.wmo.71': 'Neu lleu',
    'vivo.wmo.73': 'Neu',
    'vivo.wmo.75': 'Neu intensa',
    'vivo.wmo.80': 'Xàfecs',
    'vivo.wmo.81': 'Xàfecs forts',
    'vivo.wmo.82': 'Xàfec violent',
    'vivo.wmo.95': 'Tempesta',
    'vivo.wmo.96': 'Tempesta amb calamarsa',
    'vivo.wmo.56': 'Plugim gelat lleu',
    'vivo.wmo.57': 'Plugim gelat intens',
    'vivo.wmo.66': 'Pluja gelada lleu',
    'vivo.wmo.67': 'Pluja gelada intensa',
    'vivo.wmo.77': 'Neu granulada',
    'vivo.wmo.85': 'Xàfecs de neu lleus',
    'vivo.wmo.86': 'Xàfecs de neu forts',
    'vivo.wmo.99': 'Tempesta amb calamarsa forta',
    'vivo.wmo.variable': 'Variable',
    'vivo.aqi.buena': 'Bona',
    'vivo.aqi.razonable': 'Raonable',
    'vivo.aqi.moderada': 'Moderada',
    'vivo.aqi.mala': 'Dolenta',
    'vivo.aqi.muyMala': 'Molt dolenta',
    'vivo.aqi.extrema': 'Extremadament dolenta',
    'vivo.aqi.sinDato': 'sense lectura',
    'vivo.hoy.chip': 'Hui · {t}° · L9 {m}',
    'vivo.hoy.chip.sinTiempo': 'Hui · L9 {m}',
    'vivo.hoy.chip.sinMetro': 'Hui · {t}°',
    'vivo.hoy.chip.solo': 'Hui',
    'vivo.hoy.espera': '{m} min',
    'vivo.hoy.ahora': 'ara',
    'vivo.hoy.manana': '{m} min (demà)',
    'vivo.fila.hoy': 'Hui',
    'vivo.fuente.transcrita': 'FGV · fgv.es (horari transcrit)',
    'vivo.hoy.aria': 'El temps, l’aire i el metro d’hui — obrir el detall',
    'vivo.hoy.titulo': 'Hui a Riba-roja',
    'vivo.hoy.tiempo': 'Temps',
    'vivo.hoy.aire': 'Aire',
    'vivo.hoy.metro': 'Metro',
    'vivo.fila.sensacion': 'Sensació tèrmica',
    'vivo.fila.humedad': 'Humitat',
    'vivo.fila.viento': 'Vent',
    'vivo.fila.lluvia': 'Prob. pluja (hui)',
    'vivo.fila.amanece': 'Eixida del sol',
    'vivo.fila.anochece': 'Posta de sol',
    'vivo.fila.manana': 'Demà',
    'vivo.fila.proximo': 'Pròxim tren',
    'vivo.fila.faltan': 'Falten',
    'vivo.fila.sentido': 'Sentit',
    'vivo.fila.estacion': 'Estació',
    'vivo.fila.fuente': 'Font',
    'vivo.aire.serie': 'PM₂.₅ · últimes 24 h',
    'vivo.fuente.tiempo': 'Open-Meteo · actualitzat cada 10 min',
    'vivo.fuente.aire': 'Open-Meteo Air Quality · EAQI (EEA) · actualitzat cada 15 min',
    'vivo.metro.manana': '{hora} (demà)',
    'vivo.metro.hacia': 'Cap a {destino}',
    'vivo.metro.estacion': '{estacion} (terminal)',
    'vivo.metro.aviso':
      'Prem qualsevol estació de la L9 al mapa per a veure els pròxims trens en els dos sentits.',
    'vivo.metro.oficial': 'Veure l’horari oficial →',
    'vivo.horario.transcrito': 'Horari transcrit de fgv.es',
    'vivo.horario.valido': '{fuente} · vàlid fins a {fecha}',
    'vivo.horario.referencia': '{fuente} · horari de REFERÈNCIA, no vigent; confirma-ho en fgv.es',
    'nav.grupo.proyecto': 'Sobre CivicPulse',
    'nav.desc.cambios': 'El que ha canviat en els últims dies',
    'nav.desc.cargos': 'Regidors, àrees i retribucions',
    'nav.desc.presup': 'L’aprovat, l’executat i el deute',
    'nav.desc.contratos': 'Què es contracta, a qui i quant sense concurs',
    'nav.desc.eficiencia': 'Cost unitari dels serveis, respecte a municipis de mida semblant',
    'nav.desc.gestion': 'Terminis de pagament, concurrència en contractes i execució',
    'nav.desc.plenos': 'Sessions, ordres del dia i votacions',
    'nav.desc.promesas': 'Compromisos per partit, cadascun amb la seua font',
    'nav.desc.departamentos': 'Acords i terminis, regidoria a regidoria',
    'nav.desc.hallazgos': 'Fitxes sobre el que s’ha dit en el ple, amb els seus documents',
    'nav.desc.reportajes': 'Investigacions llargues, cada afirmació amb la seua font',
    'nav.desc.declaraciones': 'El que s’afirma en el ple, acarat amb dades obertes quan es pot',
    'nav.desc.datos': 'Tot el que alimenta el web, descarregable',
    'nav.desc.quejas': 'Les queixes veïnals, agregades i anònimes',
    'nav.desc.empleo': 'Ofertes de l’Agència de Col·locació',
    'nav.desc.empleoPublico': 'Oposicions i borses de l’Ajuntament',
    'nav.desc.laboratorio': 'Els experiments, i què mesura cadascun',
    'nav.desc.prensa': 'Afirmacions de premsa enfront de les dades públiques',
    'nav.desc.frontera': 'Anàlisi envolupant de dades, i el que no mesura',
    'nav.desc.ciudad': 'El poble dibuixat amb dades públiques, i els seus comptes',
    'nav.desc.costeEsperado': 'Quin cost caldria esperar segons la població',
    'nav.desc.cobertura': 'Què podem comprovar i què no',
    'nav.desc.agentes': 'Informes d’un agent d’IA, revisats abans de publicar',
    'laboratorio.indice.lede':
      'Ací provem mètodes. Res d’això és una nota sobre ningú: cada experiment diu què mesura i què no pot mesurar.',
    'laboratorio.pregunta.prensa': 'El que publica la premsa local coincideix amb les dades?',
    'laboratorio.pregunta.frontera': 'Es pot dir si Riba-roja és eficient?',
    'laboratorio.pregunta.ciudad': 'Què va gastar l’Ajuntament cada any, i on està cada servei?',
    'laboratorio.pregunta.costeEsperado': 'Gasta Riba-roja més del normal per a la seua grandària?',
    'laboratorio.pregunta.cobertura': 'Quina part del que es diu al ple podem comprovar?',
    'laboratorio.pregunta.agentes': 'Biografies dels càrrecs',
    'laboratorio.pregunta.datos': 'Amb quines dades treballa el web?',
    'laboratorio.pregunta.salud': 'Estan al dia les dades?',
    'laboratorio.salud.nombre': 'Salut del laboratori',
    'laboratorio.salud.desc':
      'Quan es va actualitzar cada fitxer de dades, segons el seu propi termini',
    // /laboratorio/prensa (LaboratorioPrensa.jsx) y la prosa que le calcula
    // src/lib/press-lab.js. Lo que el medio publicó —titular, síntesis, cita, nombre
    // del medio o del verificador— sigue en su idioma.
    'ciudad.antetitulo': 'Laboratori · experiment',
    'ciudad.titulo': 'Ciutat bessona',
    'ciudad.entrada':
      'Riba-roja de Túria en tres dimensions, amb el que va entrar i el que va eixir de l’Ajuntament cada any i en quins serveis es va gastar.',
    'ciudad.entrada.que': 'Què és dada i què és dibuix',
    'ciudad.entrada.detalle':
      'És un experiment. Els edificis, els carrers, el relleu, els usos del sòl, la zona inundada i els comptes ixen de dades públiques; teulades, arbres, trànsit i gent són dibuix, i els monuments, els ponts i les estacions són models fets a mà.',
    'ciudad.arranque': 'Per on començar',
    'ciudad.arranque.cole': 'Veure l’entrada a l’escola',
    'ciudad.arranque.educacion': 'Quant es va gastar en Educació',
    'ciudad.arranque.ia': 'Què va fer distint el model',
    'ciudad.arranque.cerrar': 'Llevar els suggeriments',
    'ciudad.resumen.anio': 'gastats en {anio}',
    'ciudad.resumen.donde': 'El que està encés diu on, no quant, i pot faltar algun lloc.',
    'ciudad.resumen.colegios':
      'Els col·legis públics són de la Generalitat; l’Ajuntament manté els seus edificis.',
    'ciudad.resumen.detalle': 'Veure el detall',
    'ciudad.resumen.quitar': 'Apagar',
    'ciudad.escena.dedo': 'Toca la ciutat per a moure-la amb un dit',
    'ciudad.escena': 'La ciutat i els comptes d’un any',
    'ciudad.sinCuentas':
      'No s’han pogut carregar els comptes, així que no es mostra cap xifra. Prova a recarregar la pàgina.',
    'ciudad.anio': 'Any',
    'ciudad.habitantes': 'Habitants',
    'ciudad.entro': 'Va entrar',
    'ciudad.salio': 'Va eixir',
    'ciudad.provisional':
      'Provisional: el Ministeri ho publica com a avanç, no com a tancament definitiu.',
    'ciudad.provisional.corto': 'provisional',
    'ciudad.reproducir': 'Reproduir els anys',
    'ciudad.pausar': 'Pausar',
    'ciudad.verTabla': 'Veure els comptes en taula',
    'ciudad.panel.boton': 'Despesa per serveis',
    'ciudad.panel.titulo': 'En què es va gastar en {anio}',
    'ciudad.panel.cerrar': 'Tancar el panell',
    'ciudad.panel.parte':
      'La barra és la part de cada servei en el que es va gastar eixe any en els quinze. No compta el que queda fora dels serveis.',
    'ciudad.sinImporte': 'sense import en eixe exercici',
    'ciudad.fuera': 'Fora dels serveis',
    'ciudad.dinero':
      'El que va entrar i el que va eixir rares vegades coincidixen. El que va entrar inclou préstecs i drets que encara no s’han cobrat, i una subvenció pot arribar un any i gastar-se en un altre. La diferència no és un dèficit ni un superàvit.',
    'ciudad.prestamos': 'En {anio}, {importe} del que va entrar van ser préstecs, que cal tornar.',
    'ciudad.tramo.unAnio':
      'No compares els serveis de {anio} amb els d’altres anys: va canviar la manera d’anotar la despesa.',
    'ciudad.tramo.varios':
      'No compares els serveis de {desde}–{hasta} amb els d’altres anys: va canviar la manera d’anotar la despesa. Dins d’eixos anys, mira l’avís de cada servei.',
    'ciudad.tabla.titulo': 'Els comptes, any a any',
    'ciudad.tabla.magnitudes':
      '«Va entrar» són els drets reconeguts nets i «Va eixir», les obligacions reconegudes netes: el que l’Ajuntament va reconéixer eixe any que li devien i que devia. Són els comptes de l’Ajuntament, sense les seues empreses ni altres organismes.',
    'ciudad.tabla.pie':
      'Els anys van agrupats: els serveis només es comparen dins del mateix grup.',
    'ciudad.tabla.agrupacion':
      'L’agrupació en serveis és de CivicPulse, no del Ministeri ni de l’Ajuntament.',
    'ciudad.tabla.region': 'Taula dels comptes',
    'ciudad.tabla.concepto': 'Concepte',
    'ciudad.tabla.totales': 'Totals',
    'ciudad.tabla.prestamos': 'Del que va entrar, préstecs',
    'ciudad.tabla.noConsta': 'no consta',
    'ciudad.tabla.servicios': 'Serveis',
    'ciudad.tabla.remanente': 'El que quedava en tancar l’any',
    'ciudad.tabla.remanente.nota':
      '«El que quedava en tancar l’any» no són diners en caixa: compta el que faltava per cobrar i descompta el que faltava per pagar.',
    'ciudad.mandos': 'Llum, capes i vista',
    'ciudad.luz': 'Llum',
    'ciudad.luz.ahora': 'La llum d’ara',
    'ciudad.luz.dia': 'Dia',
    'ciudad.luz.tarde': 'Capvespre',
    'ciudad.luz.noche': 'Nit',
    'ciudad.capas': 'Capes',
    'ciudad.capas.relieve': 'Relleu',
    'ciudad.capas.inundacion': 'Zona inundada a l’octubre de 2024',
    'ciudad.capas.vida': 'Trànsit i gent (il·lustració)',
    'ciudad.vista': 'Vista',
    'ciudad.vista.acerca': 'Acostar',
    'ciudad.vista.aleja': 'Allunyar',
    'ciudad.vista.casco': 'Nucli urbà',
    'ciudad.vista.todo': 'Tot el terme',
    'ciudad.creditos.mapa': 'Mapa © col·laboradors de',
    'ciudad.creditos.edificios':
      'Edificis: elaboració pròpia a partir de dades de la D.G. del Catastro',
    'ciudad.creditos.relieve': 'Relleu: IGN, CC BY 4.0 scne.es',
    'ciudad.creditos.inundacion': 'Inundació: CC BY 4.0 Generalitat, Institut Cartogràfic Valencià',
    'ciudad.ilustracion.corta':
      'Teulades, arbres, trànsit i gent són il·lustració; els monuments, models fets a mà',
    'ciudad.escena.teclas': 'Dibuix de la ciutat. Amb el focus ací, les fletxes mouen el mapa.',
    'ciudad.escena.cargando': 'Dibuixant la ciutat…',
    'ciudad.escena.lista':
      'Ciutat dibuixada amb els edificis de hui que el Cadastre data fins a {anio}, més els que no tenen data.',
    'ciudad.escena.fallo': 'No s’ha pogut dibuixar la ciutat. Els comptes estan complets ací baix.',
    'ciudad.escena.sinTarjeta':
      'Este navegador no pot usar una targeta gràfica, així que no hem dibuixat la ciutat. Si la dibuixes de tota manera, la pàgina pot quedar-se parada uns segons. Els comptes estan complets ací baix.',
    'ciudad.escena.forzar': 'Dibuixar la ciutat de tota manera',
    'ciudad.escena.perdida': 'El navegador ha tancat el dibuix de la ciutat.',
    'ciudad.escena.repetir': 'Tornar a dibuixar-la',
    'ciudad.donde.ninguno': 'Esta despesa no té un lloc en el mapa.',
    'ciudad.donde.calles':
      'Encesos en el mapa: els carrers residencials, els de vianants i altres vies menors de Riba-roja. Diu on, no quant. El mapa no diu de qui és cada carrer.',
    'ciudad.donde.parques':
      'Encesos en el mapa: els parcs que cauen sencers dins del terme. Diu on, no quant. El mapa no diu de qui és cada parc.',
    'ciudad.donde.lugares':
      'Encesos en el mapa: els edificis municipals d’este servei que hem pogut comprovar. Pot faltar-ne algun. Diu on, no quant.',
    'ciudad.donde.colegios':
      'Els col·legis públics són de la Generalitat; l’Ajuntament manté els seus edificis. El conservatori i l’escola infantil són municipals.',
    'ciudad.inundacion.nota':
      'Zona inundada a l’octubre de 2024, segons la Generalitat Valenciana (publicada per l’Institut Cartogràfic Valencià). No indica danys en un edifici.',
    'ciudad.ficha.cerrar': 'Tancar la fitxa',
    'ciudad.ficha.uso': 'Ús',
    'ciudad.ficha.plantas': 'Plantes, en la part més alta',
    'ciudad.ficha.artistica': 'Versió artística: no és la seua forma exacta.',
    'ciudad.ficha.modelo':
      'Model fet a mà sobre la planta del Cadastre o la vista aèria, mirant fotografies. Les altures i els detalls són estimats: no servix per a mesurar.',
    'ciudad.uso.residencial': 'Vivenda',
    'ciudad.uso.agrario': 'Agrari',
    'ciudad.uso.industrial': 'Industrial',
    'ciudad.uso.oficinas': 'Oficines',
    'ciudad.uso.comercio': 'Comerç',
    'ciudad.uso.publico': 'Serveis públics',
    'ciudad.uso.noConsta': 'ús no consta',
    'ciudad.limites.titulo': 'El que esta pàgina no pot dir-te',
    'ciudad.limites.gasto':
      'Quant es va gastar en un servei no diu com va funcionar. El mapa mostra on està cada servei, no quant es gasta en cada lloc.',
    'ciudad.limites.edificios':
      'Falten els edificis que s’han derrocat i les peces molt menudes. Els que no tenen any en el Cadastre es veuen en un altre to des del principi.',
    'ciudad.limites.propiedad':
      'Les formes estan simplificades i no tenen valor cadastral. No servixen per a mesurar una parcel·la ni per a saber de qui és.',
    'ciudad.limites.ilustracion':
      'Teulades, finestres, arbres, fanals, passos de zebra, trànsit i gent són il·lustració. Les altures suposen uns 3 metres per planta, i almenys 7 en les naus. Els monuments, els ponts i les estacions es dibuixen igual tots els anys: esta pàgina no diu quan van canviar.',
    'ciudad.limites.monumentos':
      'L’església, el castell, l’Ajuntament, els dos ponts, l’antiga estació i les dos parades de metro són models fets a mà mirant fotografies i la vista aèria. Les altures estan estimades i poden fallar en uns quants metres. L’aqüeducte de Porxinos és un dibuix, sense mesures. Les cases del voltant ixen del Cadastre.',
    'ciudad.fuentes.titulo': 'Fonts i llicències',
    'ciudad.fuentes.cuentas': 'Comptes i població.',
    'ciudad.fuentes.edificios': 'Edificis.',
    'ciudad.fuentes.calles': 'Carrers i vies.',
    'ciudad.fuentes.suelo': 'Usos del sòl.',
    'ciudad.fuentes.lugares': 'Llocs municipals.',
    'ciudad.fuentes.lugares.donde': 'En quina font oficial consta cadascun',
    'ciudad.fuentes.relieve': 'Relleu.',
    'ciudad.fuentes.inundacion': 'Zona inundada.',
    'ciudad.fuentes.hitos': 'Monuments i edificis singulars.',
    'ciudad.fuentes.hitos.fotos': 'Fotografies que es van mirar, sense reproduir-ne cap',
    'ciudad.fuentes.consultado': 'Consultat el {dia}.',
    'ciudad.ia.modo.dia': 'Un dia a Riba-roja',
    'ciudad.vista.urbanizaciones': 'Urbanitzacions',
    'ciudad.escena.fallo.dia':
      'No s’ha pogut dibuixar la ciutat. Els horaris estan complets ací baix.',
    'ciudad.escena.sinTarjeta.dia':
      'Este navegador no pot usar una targeta gràfica, així que no hem dibuixat la ciutat. Si la dibuixes de tota manera, la pàgina pot quedar-se parada uns segons. Els horaris estan complets ací baix.',
    'ciudad.ahora.titulo': 'Ara a Riba-roja:',
    'ciudad.ahora.boton': 'Ara',
    'ciudad.ahora.tiempo': 'temps estimat per Open-Meteo',
    'ciudad.ahora.festivo': 'festiu, {nombre}',
    'ciudad.ahora.urgencias': 'urgències 24 h',
    'ciudad.ahora.corriente': 'El que toca ara mateix segons els horaris publicats per a un {dia}.',
    'ciudad.ahora.limite':
      'No és un seguiment: no sap de retards, avaries, obres ni dels dies sense classe que fixa cada municipi.',
    'ciudad.ahora.esFestivo':
      'Hui és festiu ({nombre}): només mostrem el que té horari publicat per a hui.',
    'ciudad.ahora.vacaciones':
      'Hui no hi ha classe: són vacances escolars. No mostrem les escoles.',
    'ciudad.ahora.sinClase':
      'No tenim l’horari de classe d’estes dates, així que no mostrem les escoles.',
    'ciudad.ahora.otraHora':
      'Algun centre té hui un horari especial, i és el que mostrem. La seua fitxa ho explica.',
    'ciudad.ahora.sinCalendario':
      'No tenim el calendari de festius d’enguany: no sabem si hui ho és.',
    'ciudad.ahora.sinLimpieza': 'Hui és festiu i no hem trobat si el calendari de neteja es manté.',
    'ciudad.ahora.tabla':
      'La taula és la d’un {dia} normal. Hui hi ha canvis: els diu el panell del dibuix.',
    'ciudad.ahora.festivo.anioNuevo': 'Any Nou',
    'ciudad.ahora.festivo.reyes': 'Epifania del Senyor',
    'ciudad.ahora.festivo.sanJose': 'Sant Josep',
    'ciudad.ahora.festivo.viernesSanto': 'Divendres Sant',
    'ciudad.ahora.festivo.lunesPascua': 'Dilluns de Pasqua',
    'ciudad.ahora.festivo.sanVicente': 'Sant Vicent Ferrer',
    'ciudad.ahora.festivo.trabajo': 'Festa del Treball',
    'ciudad.ahora.festivo.cristo': 'Santíssim Crist dels Afligits',
    'ciudad.ahora.festivo.comunitat': 'Dia de la Comunitat Valenciana',
    'ciudad.ahora.festivo.hispanidad': 'Festa Nacional d’Espanya',
    'ciudad.ahora.festivo.todosSantos': 'Tots Sants',
    'ciudad.ahora.festivo.constitucion': 'Dia de la Constitució',
    'ciudad.ahora.festivo.inmaculada': 'Immaculada Concepció',
    'ciudad.ahora.festivo.navidad': 'Nativitat del Senyor',
    'ciudad.ahora.conCambios': 'El que toca ara mateix. Hui hi ha canvis sobre un {dia} normal.',
    'ciudad.ahora.detalle': 'Què es mostra i què no',
    'ciudad.ahora.festivoMetro': 'El metro porta l’horari que FGV publica per a hui.',
    'ciudad.ahora.festivoBus':
      'El Metrobús 134A porta el del diumenge, i el 134N ix els divendres, els dissabtes i les vespres de festiu. L’arRIBAbús i el CONectametro del nucli no circulen en festiu.',
    'ciudad.ahora.festivoResto':
      'Dels altres autobusos, de la neteja i de quasi tots els centres no hem trobat horari de festiu, així que no els mostrem. Sí el que atén les 24 hores i els centres que diuen què fan hui.',
    'ciudad.ahora.otroMetro':
      'Hui el metro no porta l’horari d’un dia normal, sinó el que FGV publica per a esta data.',
    'ciudad.ahora.visperaFestivo':
      'Demà és festiu: esta matinada circula el Metrobús 134N, el nocturn.',
    'ciudad.dia.intro':
      'Amb «Ara», el rellotge va amb el dia i l’hora de Riba-roja; si el mous, mostra una setmana normal. Són els horaris que publiquen l’Ajuntament, FGV, l’autoritat del transport i cada centre. És un horari, no un seguiment en directe: no sap de retards, avaries ni obres.',
    'ciudad.dia.escena': 'La ciutat, hora a hora',
    'ciudad.dia.creditos':
      'Horaris: Ajuntament, FGV, ATMV, Generalitat i Consorci València Interior',
    'ciudad.dia.reloj': 'Dia i hora',
    'ciudad.dia.andar': 'Posar el rellotge en marxa',
    'ciudad.dia.parar': 'Parar el rellotge',
    'ciudad.dia.hora': 'Hora',
    'ciudad.dia.semana': 'Dia de la setmana',
    'ciudad.dia.iniciales': 'dl dt dc dj dv ds dg',
    'ciudad.dia.ritmo': 'Ritme',
    'ciudad.dia.ritmo.real': 'Real',
    'ciudad.dia.ritmo.1': 'Lent',
    'ciudad.dia.ritmo.4': 'Normal',
    'ciudad.dia.ritmo.15': 'Ràpid',
    'ciudad.dia.capas': 'Què es veu en el mapa',
    'ciudad.dia.capa.transporte': 'Transport',
    'ciudad.dia.capa.limpieza': 'Neteja',
    'ciudad.dia.capa.centros': 'Centres',
    'ciudad.dia.panel': 'Què passa a esta hora',
    'ciudad.dia.verTabla': 'Veure els horaris en taula',
    'ciudad.dia.volver': 'Tornar als centres',
    'ciudad.dia.normal': 'Setmana normal, amb curs i sense festius.',
    'ciudad.dia.entrada':
      'Hora d’entrada o d’eixida: {colegios}. L’hora la publica el col·legi; la gent, els cotxes i els autobusos escolars són il·lustració. Es dibuixen en els carrers més pròxims al centre de l’edifici: no assenyalen l’entrada ni on espera ningú.',
    'ciudad.dia.entrada.corta':
      'Entren o ixen de classe. La gent, els cotxes i els autobusos escolars són il·lustració, i el seu lloc també.',
    'ciudad.dia.entrada.ver': 'Veure {colegio}',
    'ciudad.dia.salidas': 'Pròximes eixides',
    'ciudad.dia.desde': 'Des de {parada}',
    'ciudad.dia.sinDibujo': 'No es veuen en el mapa',
    'ciudad.dia.disputa': '{texto} (una altra pàgina oficial diu una altra cosa)',
    'ciudad.dia.desdeOtra': '{hora} (des de {parada})',
    'ciudad.dia.noHayMas': 'hui no n’hi ha més',
    'ciudad.dia.noCircula': 'este dia no circula',
    'ciudad.dia.estimada':
      'En cada parada, el vehicle del dibuix està a l’hora publicada. Entre dos parades, el seu lloc és una estimació. En el Metrobús, també l’hora de les parades intermèdies. Els cartells del CONectametro aconsellen estar en la parada cinc minuts abans.',
    'ciudad.dia.raro': 'El que cal saber d’estos horaris',
    'ciudad.dia.metroCaducado':
      'No mostrem trens: l’horari de metro que tenim regia fins al {dia}.',
    'ciudad.dia.falta.metro': 'No s’ha pogut carregar l’horari del metro.',
    'ciudad.dia.falta.horarios':
      'No s’han pogut carregar els horaris d’autobusos, neteja i centres.',
    'ciudad.dia.falta.recorridos':
      'No s’han pogut carregar els recorreguts: els horaris hi són, però no es dibuixen autobusos, carrers ni centres.',
    'ciudad.dia.toca': 'Hui toca',
    'ciudad.dia.noToca': 'Este dia no hi ha cap zona en el calendari.',
    'ciudad.dia.tarea.limpieza': 'Neteja de carrers',
    'ciudad.dia.tarea.poda': 'Recollida de poda',
    'ciudad.dia.tarea.enseres': 'Recollida de mobles i trastos',
    'ciudad.dia.sinPunto': 'Sense un lloc segur en el mapa, i per això sense dibuixar: {nombres}.',
    'ciudad.dia.aviso': 'Només amb avís previ al {telefono}.',
    'ciudad.dia.vispera':
      'La poda i els mobles es trauen al carrer la vesprada anterior, no eixe dia. El calendari diu «sobre las 21:00h»; un altre cartell municipal, la poda a partir de les 18:00 i els mobles de 18:00 a 20:00.',
    'ciudad.dia.limpieza.nota':
      'De la neteja de carrers, l’Ajuntament publica el dia i el nom de la zona, no l’hora ni el recorregut. Els carrers es coloregen tot el dia i fins on arriba cada zona és aproximat. El camió de neteja del dibuix és il·lustració.',
    'ciudad.dia.centros': 'Centres i servicis',
    'ciudad.dia.abiertoHasta': 'obert fins a les {hora}',
    'ciudad.dia.abre': 'obri a les {hora}',
    'ciudad.dia.cerrado': 'ja ha tancat',
    'ciudad.dia.noAbre': 'este dia no obri',
    'ciudad.dia.operativa': 'operativa 24 hores',
    'ciudad.dia.urgencias': 'urgències 24 h; cita prèvia en persona: {texto}',
    'ciudad.dia.todos': 'tots els dies',
    'ciudad.dia.deA': 'de {de} a {a}',
    'ciudad.dia.fuera': 'Està a {municipio}, no a Riba-roja.',
    'ciudad.dia.sinSitio': 'No està assenyalat en el mapa.',
    'ciudad.dia.escuela':
      'L’hora és la del col·legi. La gent, els cotxes i els autobusos escolars que es dibuixen són il·lustració: no compten alumnat ni diuen per on passa cap autobús. Es dibuixen en els carrers més pròxims al centre de l’edifici: no assenyalen l’entrada ni on espera ningú.',
    'ciudad.dia.rige': 'Este horari regix fins al {dia}.',
    'ciudad.dia.otra': 'Una altra pàgina oficial dona un horari diferent:',
    'ciudad.dia.comprobado': 'Copiat a mà el {dia}.',
    'ciudad.dia.comprobado.sinFecha': 'Copiat a mà el {dia}. El document no diu de quan és.',
    'ciudad.dia.copiado':
      'Horaris d’autobusos, neteja i centres copiats a mà el {dia}. Poden haver canviat.',
    'ciudad.dia.caducados': 'Horaris caducats',
    'ciudad.dia.caducado':
      '{nombre}: l’horari que tenim regia fins al {dia}, així que no es mostra.',
    'ciudad.dia.nota.pou-1715':
      'CONectametro, de dilluns a divendres: l’eixida de les 17:15 és des de Pou d’Escoto, i en la de les 17:01 des del metro el cartell deixa en blanc l’arribada a Mas d’Escoto.',
    'ciudad.dia.nota.sabado-1755':
      'CONectametro, els dissabtes: en el viatge de les 17:41 el cartell imprimix les 17:55 en Casa Cultura, després de l’hora de la parada següent. Pareix una errada i no mostrem eixa hora.',
    'ciudad.dia.nota.cadencia':
      'Metrobús 134A: l’horari publica eixides i freqüències. Les hores de les parades intermèdies les hem calculades i poden variar un o dos minuts. En festiu circula l’horari del diumenge, i en vespra de festiu hi ha altres eixides de matinada, que no mostrem.',
    'ciudad.dia.nota.nocturno':
      'Metrobús 134N, nocturn: circula «divendres, dissabtes i vespres de festius». Ho llegim com la matinada del divendres al dissabte i la del dissabte al diumenge.',
    'ciudad.dia.nota.cortos':
      'arRIBAbús: el viatge que ix de PLV a les 7:05 acaba en l’Auditori a les 7:42, sense arribar al metro, i el que ix del metro a les 11:00 acaba en la Residencial Reva a les 11:27.',
    'ciudad.dia.nota.105a':
      'La web de l’Ajuntament encara mostra l’horari anterior, el de la línia 105A. Usem el de l’autoritat del transport (ATMV).',
    'ciudad.dia.nota.secretaria': 'És l’horari d’atenció de la secretaria, no el de les classes.',
    'ciudad.dia.nota.estudio':
      'Està en La Botaia, al carrer Santander, 1. Tanca el 24, 25 i 31 de desembre i l’1 i 6 de gener. El 5 de gener obri de 8:30 a 14:30.',
    'ciudad.dia.nota.parque':
      'Tanca el 24, 25 i 31 de desembre i l’1 i 6 de gener, i pot tancar algun altre dia.',
    'ciudad.dia.nota.cita':
      'Les hores són les de demanar cita prèvia en persona. El centre publica les urgències a banda: 24 hores.',
    'ciudad.dia.nota.registro':
      'Està al carrer Rellotge Vell, 8. Els divendres es deixa de donar número a les 13:30. Per a donar-se d’alta o canviar dades en el padró cal cita prèvia, en el 96 277 00 62.',
    'ciudad.dia.nota.omic': 'Amb cita prèvia, al carrer Garelli i Pastor, 9.',
    'ciudad.dia.nota.cementerio':
      'El 24, 25 i 31 de desembre i l’1, 5 i 6 de gener obri de 8:00 a 13:00. El cartell anomena este horari «de tardor-hivern»; que acabe amb l’hivern ho suposem nosaltres.',
    'ciudad.dia.enlace.farmacias': 'Farmàcies de guàrdia, en la web de l’Ajuntament',
    'ciudad.dia.enlace.quemas': 'Pla local de cremes, en la web de l’Ajuntament',
    'ciudad.dia.sin': 'El que no hem trobat',
    'ciudad.dia.sin.retrasos': 'Retards, avaries i canvis del dia: esta pàgina no els seguix.',
    'ciudad.dia.sin.colegios':
      'Els altres col·legis: no hem trobat un horari de classes d’este curs.',
    'ciudad.dia.sin.institutos': 'Els instituts: no hem trobat el seu horari de classes complet.',
    'ciudad.dia.sin.conservatorio': 'Conservatori: no hem trobat el seu horari.',
    'ciudad.dia.sin.rehabilitacion': 'Centre de rehabilitació: no hem trobat un horari actual.',
    'ciudad.dia.sin.guardia':
      'Guàrdia Civil i Protecció Civil: no hem trobat el seu horari d’atenció.',
    'ciudad.dia.sin.bomberos':
      'Bombers: no hem trobat un document que diga quin parc atén el municipi.',
    'ciudad.dia.sin.basura': 'Camió del fem: no hem trobat dies, hores ni recorregut.',
    'ciudad.dia.sin.casco':
      'Neteja del nucli urbà: el cartell anomena les urbanitzacions i Mas d’Escoto, no la resta del nucli.',
    'ciudad.dia.sin.jardineria': 'Jardineria i reg de parcs: no hem trobat dies ni torns.',
    'ciudad.dia.sin.riego': 'Reg dels camps: no hem trobat torns.',
    'ciudad.dia.sin.deporte': 'Piscina i poliesportius: no hem trobat el seu horari.',
    'ciudad.dia.sin.mercadillo': 'Mercat ambulant: no hem trobat un horari actual.',
    'ciudad.dia.tabla.titulo': 'Els horaris d’un {dia}',
    'ciudad.dia.tabla.intro':
      'Tot el que es veu en el dibuix i el que no es dibuixa. El dia es canvia en el rellotge de dalt. Obri una línia per a veure l’hora en cada parada.',
    'ciudad.dia.tabla.metro': 'Metro: a quina hora ix de cada estació, per línia i destinació',
    'ciudad.dia.tabla.estacion': 'Estació',
    'ciudad.dia.tabla.linea': 'Línia',
    'ciudad.dia.tabla.horas': 'Eixides',
    'ciudad.dia.tabla.paradas': 'L’hora en cada parada; un guió, si eixe viatge no hi passa',
    'ciudad.dia.tabla.centros': 'Quan obri cada lloc i d’on ix l’horari',
    'ciudad.dia.tabla.sitio': 'Lloc',
    'ciudad.dia.tabla.hoy': 'El {dia}',
    'ciudad.dia.tabla.semana': 'Tota la setmana',
    'ciudad.dia.tabla.fuente': 'Font',
    'ciudad.dia.fuentes': 'D’on ixen els horaris',
    'ciudad.dia.fuentes.metro': 'El metro ix de les dades obertes de',
    'ciudad.dia.fuentes.osm': 'Els recorreguts, les parades i els carrers, de',
    'ciudad.dia.fuentes.osm.fecha': 'Dades del {dia}.',
    'ciudad.dia.limites.normal':
      'En moure el rellotge, el dia és d’una setmana normal: no hi ha els festius, les vagues, les obres ni agost. En festiu canvien el metro i el Metrobús, l’arRIBAbús només circula els dies laborables i el CONectametro del nucli no circula ni en diumenge ni en festiu.',
    'ciudad.dia.limites.estimado':
      'Entre dos parades, el lloc de cada tren i cada autobús és una estimació. Els trens de la línia 2 i els autobusos a les urbanitzacions, als polígons i el nocturn estan en la taula i no es dibuixen.',
    'ciudad.dia.limites.zonas':
      'Les zones de neteja són els noms dels cartells posats sobre carrers d’OpenStreetMap; cap document que hàgem vist diu on acaba cadascuna.',
    'ciudad.dia.limites.copiado':
      'Els horaris d’autobusos, neteja i centres es copien a mà el dia que s’indica i poden haver canviat després.',
    'ciudad.dia.limites.escuela':
      'La gent, els cotxes i els autobusos grocs de l’hora dels col·legis són il·lustració. En tots els col·legis es dibuixen les mateixes figures, en els carrers més pròxims al centre de l’edifici: no assenyalen l’entrada ni on espera ningú.',
    'ciudad.ia.modos': 'Quina ciutat veus',
    'ciudad.ia.modo.real': 'Ciutat real',
    'ciudad.ia.modo.ia': 'Ciutat amb IA',
    'ciudad.ia.cargando': 'Carregant el repartiment del model…',
    'ciudad.ia.veda':
      'La ciutat amb IA es retira durant el període electoral. Esta és la ciutat real.',
    'ciudad.ia.fallo': 'No s’ha pogut carregar la ciutat amb IA. Esta és la ciutat real.',
    'ciudad.ia.entrada':
      'Un model de llenguatge ha repartit entre els serveis els mateixos diners que l’Ajuntament va gastar cada any en compres, contractes i ajudes. És un model concret, no «la IA». El dibuix, els habitants, el que va entrar i el que va eixir són els de la ciutat real: només canvia eixe repartiment. Les torres mostren els dos, servei a servei.',
    'ciudad.ia.fija':
      'Són dos repartiments dels mateixos diners, no una nota a l’Ajuntament. No sabem si la ciutat estaria millor o pitjor.',
    'ciudad.ia.panel.boton': 'Què va fer distint',
    'ciudad.ia.panel.titulo': 'Què va fer distint el model',
    'ciudad.ia.dif.periodo': 'Període',
    'ciudad.ia.dif.otroAnio': 'Tria un altre any, o tots, per a veure en què diferixen.',
    'ciudad.ia.dif.frase':
      'En {anio}, els dos repartiments diferixen en {movido} dels {repartido} que va repartir el model en compres, contractes i ajudes.',
    'ciudad.ia.dif.frase.todos':
      'Sumant any a any de {desde} a {hasta}, els dos repartiments diferixen en {movido} dels {repartido} que va repartir el model.',
    'ciudad.ia.dif.ojo':
      'Tindre més o menys que amb l’Ajuntament no diu si el model ho va pujar o ho va baixar.',
    'ciudad.ia.dif.ojo.mas':
      'En {servicio} posa {dif} més que l’Ajuntament i, així i tot, ho va baixar: partia de {partida}.',
    'ciudad.ia.dif.ojo.menos':
      'En {servicio} posa {dif} menys que l’Ajuntament i, així i tot, ho va pujar: partia de {partida}.',
    'ciudad.ia.dif.ojo.mas.todos':
      'En {servicio} posa {dif} més que l’Ajuntament i, així i tot, ho va deixar per davall del seu punt de partida en {baja} dels {n} anys.',
    'ciudad.ia.dif.ojo.menos.todos':
      'En {servicio} posa {dif} menys que l’Ajuntament i, així i tot, ho va deixar per damunt del seu punt de partida en {sube} dels {n} anys.',
    'ciudad.ia.dif.ayto': 'Ajuntament',
    'ciudad.ia.dif.bloque': 'Un bloc, {importe}',
    'ciudad.ia.dif.marco': 'D’on partia el model',
    'ciudad.ia.dif.mas': 'Més que l’Ajuntament',
    'ciudad.ia.dif.menos': 'Menys que l’Ajuntament',
    'ciudad.ia.dif.igual': 'Igual que l’Ajuntament',
    'ciudad.ia.dif.subio':
      'Partia de {partida} i ho va pujar a {central}. L’Ajuntament va gastar {real}.',
    'ciudad.ia.dif.bajo':
      'Partia de {partida} i ho va baixar a {central}. L’Ajuntament va gastar {real}.',
    'ciudad.ia.dif.quedo':
      'Partia de {partida} i ho va deixar igual. L’Ajuntament va gastar {real}.',
    'ciudad.ia.dif.entra': 'Comença este any, amb l’import de l’Ajuntament.',
    'ciudad.ia.dif.anios':
      'De {n} anys, per damunt del seu punt de partida en {sube} i per davall en {baja}.',
    'ciudad.ia.dif.partida.todos':
      'El punt de partida de cada any és el repartiment del model l’any anterior, aplicat als diners d’eixe any; el primer ix del repartiment de 2014. Si el total creix, un servei pot quedar per davall i tindre més euros que abans.',
    'ciudad.ia.dif.depende':
      'En alguna de les altres passades, la diferència amb l’Ajuntament ix al revés.',
    'ciudad.ia.dif.falta': 'Sense import en {anio}: {lista}.',
    'ciudad.ia.dif.resta':
      'Cada llista suma menys que la xifra de dalt: dins d’un servei, els anys de més i els de menys es resten.',
    'ciudad.ia.dif.leer': 'Com llegir-ho',
    'ciudad.ia.dif.que':
      'Els {repartido} són només compres, contractes i ajudes: {parte} de cada 100 € que va gastar l’Ajuntament en {anio}. «Va eixir» ho inclou tot, també els sous i les inversions.',
    'ciudad.ia.dif.que.todos':
      'Els {repartido} són només compres, contractes i ajudes. Els sous i les inversions no es repartixen ací. Dalt, «Va eixir» és només de {anio} i ho inclou tot.',
    'ciudad.ia.dif.dinero':
      'Les torres són diners, no resultats: els carrers i els parcs es dibuixen igual en les dos ciutats. El seu lloc diu de quin servei són, no on es gasta.',
    'ciudad.ia.dif.una':
      'Es mostra una passada sencera del model, la més pròxima al mig de les {pasadas}, no una mitjana. Part d’una diferència pot vindre de com s’anotava la despesa en 2014.',
    'ciudad.ia.dif.prueba':
      'A banda, i sense comparar amb l’Ajuntament, provem amb les {pasadas} passades si el model s’aparta cap a un mateix costat del que donaria deixar el repartiment de 2014 com estava, i més lluny del que arribaria l’atzar.',
    'ciudad.ia.dif.volver': 'Tots els serveis',
    'ciudad.ia.dif.horquilla': 'En les {pasadas} passades, el model li dona entre {bajo} i {alto}.',
    'ciudad.ia.dif.motivos': 'El motiu i la frase del model són de cada any. Tria’n un:',
    'ciudad.ia.dif.soloEsto': 'Només compres, contractes i ajudes: sense sous ni inversions.',
    'ciudad.ia.dif.suelta':
      'Este servei no té un lloc en el mapa: les seues torres van en la fila de la vora del poble.',
    'ciudad.ia.dif.detalle': 'Sense canviar res, i límits',
    'ciudad.ia.dif.sinTope': 'Este any no va tocar cap límit de les nostres regles.',
    'ciudad.ia.dif.movio': 'Eixe any el model va moure {importe} d’uns serveis a uns altres.',
    'ciudad.ia.dif.repite':
      'Si haguera repetit {reparto}, els dos repartiments diferirien en {importe}.',
    'ciudad.ia.dif.repite.tambien':
      'Si haguera repetit {reparto}, els dos repartiments diferirien quasi el mateix, {importe}.',
    'ciudad.ia.dif.repartoSuyo': 'el seu repartiment de {antes}',
    'ciudad.ia.dif.reparto2014': 'el de l’Ajuntament en 2014',
    'ciudad.ia.dif.propio':
      'El model no partix del que va gastar l’Ajuntament, sinó del seu propi repartiment de l’any anterior. El primer, el de 2015, partix del repartiment de l’Ajuntament en 2014. Transporte comença en 2016, amb l’import de l’Ajuntament.',
    'ciudad.ia.dif.anotado':
      'Part de la diferència pot vindre de com s’anotava la despesa en 2014.',
    'ciudad.ia.cuenta.ver': 'Veure els tres passos en les torres',
    'ciudad.ia.cuenta.parar': 'Parar',
    'ciudad.ia.cuenta.entera': 'Veure la fitxa sencera',
    'ciudad.ia.cuenta.partida': 'El model partia de {importe}',
    'ciudad.ia.cuenta.subio': 'El model ho va pujar {importe}',
    'ciudad.ia.cuenta.bajo': 'El model ho va baixar {importe}',
    'ciudad.ia.cuenta.quedo': 'El model ho va deixar igual',
    'ciudad.ia.cuenta.ayto': 'L’Ajuntament va gastar {importe}',
    'ciudad.ia.todas.ver': 'Veure {anio} en les torres',
    'ciudad.ia.todas.lista': 'Veure la llista sencera',
    'ciudad.ia.todas.titulo': 'Tots els serveis',
    'ciudad.ia.todas.partida': 'D’on partia el model',
    'ciudad.ia.todas.de2014': 'Del repartiment de l’Ajuntament en 2014, amb els diners de 2015',
    'ciudad.ia.todas.deAntes': 'Del seu propi repartiment de {antes}, amb els diners de {anio}',
    'ciudad.ia.todas.entra': '{lista} comença eixe any, amb l’import de l’Ajuntament',
    'ciudad.ia.todas.hizo': 'Què va fer eixe any: va canviar {importe} de servei',
    'ciudad.ia.todas.quitoA': 'Primer, el que va llevar a {n} serveis',
    'ciudad.ia.todas.dioA': 'Després, el que va donar a {n} serveis',
    'ciudad.ia.todas.parte': 'És el {parte} % del que va repartir.',
    'ciudad.ia.todas.parte.menos': 'No arriba a l’1 % del que va repartir.',
    'ciudad.ia.todas.yMas': '{mayor} i {n} més ({importe})',
    'ciudad.ia.todas.cintas': 'Les cintes i el munt van ampliats; les torres, no.',
    'ciudad.ia.todas.ayto': 'Què va gastar l’Ajuntament',
    'ciudad.ia.todas.difieren': 'Els dos repartiments difereixen en {importe}.',
    'ciudad.ia.todas.ahora':
      'Ara es compara amb l’Ajuntament, no amb el punt de partida del model. El buit és la diferència.',
    'ciudad.ia.todas.monton': '{importe} per a repartir',
    'ciudad.ia.todas.quito': 'el model va llevar {importe}',
    'ciudad.ia.todas.dio': 'el model va donar {importe}',
    'ciudad.ia.todas.masQue': '{importe} més en el model',
    'ciudad.ia.todas.menosQue': '{importe} menys en el model',
    'ciudad.ia.paso.partida': 'D’on partia el model: {importe}',
    'ciudad.ia.paso.antes.modelo':
      'És el que li tocaria si el model repetira el seu repartiment de {antes} amb els diners de {anio}. En {antes} li va donar {previo}.',
    'ciudad.ia.paso.antes.2014':
      'És el que li tocaria si es repetira el repartiment de l’Ajuntament en 2014 amb els diners de 2015. En 2014 l’Ajuntament va gastar {previo}.',
    'ciudad.ia.paso.antes.entra':
      'És el que li tocaria si es repetira el repartiment de {antes} amb els diners de {anio}. En {antes}, quan comença, va tindre l’import de l’Ajuntament: {previo}.',
    'ciudad.ia.paso.subio': 'Què va fer eixe any: ho va pujar {paso}, fins a {importe}',
    'ciudad.ia.paso.bajo': 'Què va fer eixe any: ho va baixar {paso}, fins a {importe}',
    'ciudad.ia.paso.quedo': 'Què va fer eixe any: ho va deixar igual, en {importe}',
    'ciudad.ia.paso.aun.mas':
      'Així i tot rep més que en {antes} ({previo}), perquè en {anio} hi va haver més diners per a repartir.',
    'ciudad.ia.paso.aun.menos':
      'Així i tot rep menys que en {antes} ({previo}), perquè en {anio} hi va haver menys diners per a repartir.',
    'ciudad.ia.paso.igual.mas':
      'Igual que el seu punt de partida. Rep més que en {antes} perquè en {anio} hi va haver més diners per a repartir.',
    'ciudad.ia.paso.igual.menos':
      'Igual que el seu punt de partida. Rep menys que en {antes} perquè en {anio} hi va haver menys diners per a repartir.',
    'ciudad.ia.paso.frente':
      'Si parla de pujar, baixar o mantindre, és respecte al seu punt de partida, no respecte a l’Ajuntament.',
    'ciudad.ia.paso.hecho.2021':
      'Li vam dir que des de l’any anterior hi havia una pandèmia. L’Ajuntament ja feia mesos que hi responia.',
    'ciudad.ia.paso.hecho.2025':
      'Li vam dir que a l’octubre de l’any anterior una inundació va afectar el municipi.',
    'ciudad.ia.paso.ayto': 'Què va gastar l’Ajuntament: {importe}',
    'ciudad.ia.paso.da.mas': 'El model li dona {dif} més que l’Ajuntament.',
    'ciudad.ia.paso.da.menos': 'El model li dona {dif} menys que l’Ajuntament.',
    'ciudad.ia.paso.da.igual': 'El model li dona el mateix que l’Ajuntament.',
    'ciudad.ia.paso.noDicho': 'No li vam dir quant va gastar l’Ajuntament en este servei eixe any.',
    'ciudad.ia.paso.partida.todos': 'D’on partia el model cada any',
    'ciudad.ia.paso.entro':
      'Este servei comença en {anio}, amb l’import de l’Ajuntament. Després, cada any partix del que va tindre l’anterior, aplicat als diners d’eixe any.',
    'ciudad.ia.paso.hizo.todos': 'Què va fer cada any',
    'ciudad.ia.paso.ayto.todos': 'Què va gastar l’Ajuntament de {desde} a {hasta}: {importe}',
    'ciudad.ia.paso.suma.mas': 'El model li dona {central} en total: {dif} més que l’Ajuntament.',
    'ciudad.ia.paso.suma.menos':
      'El model li dona {central} en total: {dif} menys que l’Ajuntament.',
    'ciudad.ia.paso.suma.igual': 'El model li dona el mateix en total.',
    'ciudad.ia.verTabla': 'Veure els dos repartiments en taula',
    'ciudad.ia.hecho.2014':
      'En 2014 no decidix el model: les dos ciutats comencen iguals, amb el que va gastar l’Ajuntament eixe any.',
    'ciudad.ia.hecho.2020':
      'La pandèmia va començar al març de 2020. El que va gastar l’Ajuntament eixe any ja inclou la seua resposta. Al model se li conta en 2021.',
    'ciudad.ia.hecho.2021':
      'Al model se li diu que des de l’any anterior hi ha una pandèmia. L’Ajuntament ja feia mesos que hi responia.',
    'ciudad.ia.hecho.2024':
      'La inundació va ser el 29 d’octubre de 2024. El que va gastar l’Ajuntament eixe any ja inclou la seua resposta. Al model se li conta en 2025.',
    'ciudad.ia.hecho.2025':
      'Al model se li diu que a l’octubre de l’any anterior una inundació va afectar el municipi.',
    'ciudad.ia.entra': 'comença amb l’import de l’Ajuntament',
    'ciudad.ia.igual': 'igual que l’Ajuntament',
    'ciudad.ia.noConsta': 'no consta',
    'ciudad.ia.sinValida':
      'En {anio} no va valdre cap de les tres respostes d’esta passada: el repartiment es queda en el seu punt de partida.',
    'ciudad.ia.col.servicio': 'Servei',
    'ciudad.ia.col.ayuntamiento': 'Ajuntament, només compres, contractes i ajudes',
    'ciudad.ia.col.modelo': 'Model',
    'ciudad.ia.col.partida': 'Punt de partida del model',
    'ciudad.ia.col.diferencia': 'Model menys Ajuntament',
    'ciudad.ia.col.inercia': 'Si s’haguera deixat el repartiment de 2014 com estava',
    'ciudad.ia.col.bajo': 'La passada que menys li dona',
    'ciudad.ia.col.alto': 'La passada que més li dona',
    'ciudad.ia.col.parteReal': 'Part en l’Ajuntament',
    'ciudad.ia.col.parteModelo': 'Part en el model',
    'ciudad.ia.col.pares': 'Part en municipis de població semblant',
    'ciudad.ia.col.sale': 'Què ix, 2015–2025',
    'ciudad.ia.col.mediana': 'Passada del mig, en punts',
    'ciudad.ia.col.extremos': 'La que menys / la que més',
    'ciudad.ia.col.signo': 'Passades que van a eixe costat',
    'ciudad.ia.col.azar': 'On cauen 95 de cada 100 repartiments a l’atzar',
    'ciudad.ia.col.alcance': 'Fins on es pot arribar',
    'ciudad.ia.col.topes': 'Repartiments en què va tocar un límit',
    'ciudad.ia.col.limpias': 'Només passades sense errades',
    'ciudad.ia.col.sale2020': 'Què ix, 2015–2020',
    'ciudad.ia.col.mediana2020': 'Passada del mig, 2015–2020',
    'ciudad.ia.col.azar2020': 'On cauen 95 de cada 100 repartiments a l’atzar, 2015–2020',
    'ciudad.ia.col.alcance2020': 'Fins on es pot arribar, 2015–2020',
    'ciudad.ia.motivo': 'Motiu que va triar de la nostra llista: {motivo}.',
    'ciudad.ia.motivo.sin-cambios': 'es queda en el seu punt de partida',
    'ciudad.ia.motivo.obligacion': 'té serveis mínims',
    'ciudad.ia.motivo.poblacion': 'ha canviat el nombre d’habitants',
    'ciudad.ia.motivo.recuperar': 'torna cap al que tenia abans',
    'ciudad.ia.motivo.liberar-dinero': 'deixa diners per a un altre servei',
    'ciudad.ia.motivo.menos-prioritario': 'altres serveis van per davant',
    'ciudad.ia.motivo.prevenir': 'evita una despesa posterior',
    'ciudad.ia.motivo.atender-necesidad': 'atén una necessitat dels veïns',
    'ciudad.ia.motivo.hecho-del-ejercicio': 'respon al fet que se li conta d’eixe any',
    'ciudad.ia.motivo.limite': 'voldria moure’l més, però toca el seu límit',
    'ciudad.ia.motivo.otro': 'cap dels de la llista',
    'ciudad.ia.tope.paso-abajo': 'Va baixar tot el que les nostres regles deixen baixar en un any.',
    'ciudad.ia.tope.paso-arriba': 'Va pujar tot el que les nostres regles deixen pujar en un any.',
    'ciudad.ia.tope.suelo':
      'Va arribar al mínim que les nostres regles guarden als serveis amb parts obligatòries.',
    'ciudad.ia.frase': 'El que va escriure el model, en castellà:',
    'ciudad.ia.titulo': 'Què va fer el model amb els mateixos diners',
    'ciudad.ia.titular.iguales':
      'Les passades ixen quasi iguals entre si: no es prova cap direcció.',
    'ciudad.ia.titular.mas':
      'Respecte a deixar el repartiment de 2014 com estava, el model tendix a donar més a {lista}.',
    'ciudad.ia.titular.menos':
      'Respecte a deixar el repartiment de 2014 com estava, tendix a donar menys a {lista}.',
    'ciudad.ia.titular.resto': 'No passen la nostra prova: {n}.',
    'ciudad.ia.titular.ninguna': 'Cap servei passa la nostra prova ({n} provats).',
    'ciudad.ia.titular.sinProbar': 'Serveis que no es proven: {n}.',
    'ciudad.ia.titular.unanimes':
      'En {n} dels que no la passen, les {pasadas} passades van al mateix costat, però la del mig no arriba més lluny d’on cauen 95 de cada 100 repartiments a l’atzar.',
    'ciudad.ia.titular.alBorde':
      'A menys d’una dècima de punt d’eixe límit: {lista}. Amb una altra tirada de l’atzar podria haver eixit un altre resultat.',
    'ciudad.ia.lado.mas': 'a més',
    'ciudad.ia.lado.menos': 'a menys',
    'ciudad.ia.reserva.periodo': 'no es manté si només es miren 2015–2020',
    'ciudad.ia.reserva.fallos': 'no es manté sense les passades amb errades',
    'ciudad.ia.movidas':
      'Els comptes publicats d’estos anys han canviat després del repartiment: {anios}. Ací es mostren els que es van repartir.',
    'ciudad.ia.anio.titulo': 'Els dos repartiments de {anio}',
    'ciudad.ia.anio.region': 'Taula dels dos repartiments d’un any',
    'ciudad.ia.anio.nota':
      'Esta taula porta només compres, contractes i ajudes: {parte} de cada 100 € que va gastar l’Ajuntament en {anio}. En la ciutat real, la xifra de cada servei inclou també els seus sous i les seues inversions, així que no es pot comparar amb les d’ací. El model partix del repartiment de 2014 i la manera d’anotar la despesa va canviar en 2015 i en 2019: part d’una diferència pot vindre d’ací. Les columnes de la passada que menys i la que més no sumen el total, perquè cada servei ix d’una passada distinta.',
    'ciudad.ia.direcciones.titulo': 'Què es repetix i què no',
    'ciudad.ia.direcciones.region': 'Taula de direccions per servei',
    'ciudad.ia.direcciones.nota':
      'Li vam demanar el mateix repartiment {pasadas} vegades. Cada vegada és una passada. Ací no es compara amb l’Ajuntament, sinó amb deixar el repartiment de 2014 com estava. Un punt és 1 € de cada 100 dels que es repartixen, de mitjana en tots els anys. Només parlem d’una direcció si almenys huit de cada deu passades van al mateix costat, si en cada una de les tres maneres de preguntar ho fa la majoria i si la passada del mig queda fora d’on cauen 95 de cada 100 dels {azar} repartiments fets a l’atzar amb els mateixos límits. És exigent: no passar-la no vol dir que el model no es moga, ni que ho faça sense orde. Si l’atzar ja porta un servei al mateix costat en 85 de cada 100 repartiments, no el provem. El signe pot ser el contrari al de la taula de dalt, que compara amb l’Ajuntament: un servei pot rebre del model menys que amb el repartiment de 2014 i més que de l’Ajuntament.',
    'ciudad.ia.causa.mas': 'més que deixant el repartiment de 2014',
    'ciudad.ia.causa.menos': 'menys que deixant el repartiment de 2014',
    'ciudad.ia.causa.iguales': 'no es prova: les passades ixen quasi iguals',
    'ciudad.ia.causa.un-lado': 'no es prova: l’atzar ja l’espenta a un costat',
    'ciudad.ia.causa.quieta': 'no passa la prova: la passada del mig no es mou',
    'ciudad.ia.causa.pocas': 'no passa la prova: poques passades van al mateix costat',
    'ciudad.ia.causa.redaccion': 'no passa la prova: depén de com es pregunta',
    'ciudad.ia.causa.azar': 'no passa la prova: no arriba més lluny que l’atzar',
    'ciudad.ia.pruebas.titulo': 'Què canvia si es pregunta d’una altra manera',
    'ciudad.ia.pruebas.region': 'Taula de les proves',
    'ciudad.ia.pruebas.nota':
      'La passada del mig, en punts respecte a deixar el repartiment de 2014 com estava, i entre parèntesis la que menys i la que més. Són poques passades: una diferència que queda entre la que menys i la que més de la primera columna no diu res. Amb altres límits, a més, es pot arribar més prop o més lluny.',
    'ciudad.ia.pruebas.principal': 'Les que es mostren ({n} passades)',
    'ciudad.ia.pruebas.con-nombre': 'Amb el nom del municipi i els anys ({n} passades)',
    'ciudad.ia.pruebas.medio-paso': 'Amb la mitat de marge cada any ({n} passades)',
    'ciudad.ia.pruebas.doble-paso': 'Amb el doble de marge cada any ({n} passades)',
    'ciudad.ia.como.titulo': 'Com es va fer',
    'ciudad.ia.como.pasadas':
      'En cada una de les {pasadas} passades el model va repartir onze anys seguits, cada un sobre el seu propi repartiment de l’any anterior. Del que va fer l’Ajuntament després de 2014 només veu el total de cada any i Transport, que comença en 2016 amb l’import real. De {decisiones} repartiments, {primera} van valdre a la primera.',
    'ciudad.ia.como.fallos':
      'Els que es van quedar sense una resposta vàlida són {n}: eixe any seguix en el seu punt de partida.',
    'ciudad.ia.como.sinFallos': 'Tots van acabar amb una resposta vàlida.',
    'ciudad.ia.como.central':
      'La ciutat que es mostra és una passada sencera, no una mitjana: la més pròxima al mig de les {pasadas}.',
    'ciudad.ia.como.centralLimpia':
      'Es va triar entre les que no van tindre cap errada, que són {n}.',
    'ciudad.ia.como.centralFallo':
      'Cap va eixir sense errades, així que té algun any sense resposta vàlida, i es diu en eixe any.',
    'ciudad.ia.como.distancia':
      'Entre dos passades fetes amb la mateixa manera de preguntar canvien de servei, de mitjana, {pasadas} € de cada 100. Entre dos repartiments a l’atzar, {azar} €.',
    'ciudad.ia.como.frases':
      'El model va escriure una frase per servei i any. {firma} les va llegir el {dia}: se’n publiquen {publicadas} i se’n queden fora {retenidas}.',
    'ciudad.ia.como.sinFrases':
      'El model va escriure també una frase per servei i any. No es publiquen, perquè ningú les ha revisades.',
    'ciudad.ia.como.ficha':
      'Model {modelo}, amb la versió {programa} del seu programa, entre el {desde} i el {hasta}.',
    'ciudad.ia.como.fichaUnDia':
      'Model {modelo}, amb la versió {programa} del seu programa, el {desde}.',
    'ciudad.ia.como.metodo': 'El mètode complet, en la metodologia',
    'ciudad.ia.limites.titulo': 'El que esta comparació no pot dir-te',
    'ciudad.ia.limites.tercio':
      'Només es repartixen compres, contractes i ajudes. Els sous, les inversions i el deute són els mateixos en les dos ciutats. També la quota del consorci de bombers, les transferències a altres administracions i les prestacions al personal.',
    'ciudad.ia.limites.atado':
      'Part d’eixos diners estava lligada a contractes firmats o a subvencions amb destí fix. Els comptes no diuen quina, així que el model mou diners que potser no es podien moure.',
    'ciudad.ia.limites.reglas':
      'Quant pot canviar un servei cada any ho decidim nosaltres, no la llei. On arriba el model depén en part d’això.',
    'ciudad.ia.limites.modelo':
      'És un sol model, preguntat de tres maneres. Un altre podria repartir d’una altra forma.',
    'ciudad.ia.limites.sabe':
      'El model sap menys que un ajuntament: no coneix els contractes, les queixes ni més urgències que les dos que se li conten.',
    'ciudad.ia.limites.memoria':
      'No se li diu de quin municipi ni de quins anys es tracta, però ha llegit sobre eixa època i pot reconéixer-la.',
    'ciudad.ia.limites.programa':
      'El programa del model afig pel seu compte la data del dia en què es va llançar. Amb una inundació «a l’octubre», eixa data dona una pista del lloc en l’últim any.',
    'ciudad.ia.limites.reaccion':
      'El total de cada any és el que va gastar l’Ajuntament. En 2020 i en 2024 eixe total ja inclou el que va fer davant de la pandèmia i la inundació.',
    'ciudad.ia.limites.peticion':
      'Les tres maneres de preguntar demanen un repartiment «que servisca als veïns». Això pot afavorir els serveis de tracte directe enfront de l’administració.',
    'ciudad.ia.limites.colegios':
      'En les nostres regles, Educació no té cap mínim garantit, encara que l’Ajuntament ha de mantindre els edificis dels col·legis públics.',
    'ciudad.ia.limites.anotacion':
      'La manera d’anotar la despesa va canviar en eixos anys. El model partix de com s’anotava en 2014, i part d’una diferència pot vindre d’ahí.',
    'ciudad.ia.limites.gobierno':
      'El període coincidix amb una mateixa alcaldia, que va començar el 13 de juny de 2015: de 2015 només li correspon una part. Es partix del repartiment que va deixar la corporació anterior en 2014. Això compara dos maneres de repartir, no a qui va repartir.',
    'ciudad.ia.anio.pares':
      'Els municipis de població semblant són els de 15.000 a 40.000 habitants de les províncies d’Alacant, Castelló i València: en {anio}, {n}. En cada servei és la part del municipi que queda enmig, així que tampoc suma 100.',
    'ciudad.ia.reserva.sinLimpias': 'no hi ha cap passada sense errades amb què comprovar-ho',
    'ciudad.ia.limites.arrastre':
      'El que se li conta al model en 2021 arrossega als anys següents, perquè cada any partix de l’anterior. Per això la taula repetix el resultat només amb 2015–2020.',
    'ciudad.ia.limites.avance':
      'Els comptes de {anios} són un avanç: el Ministeri no ha publicat encara els definitius.',
    'ciudad.ia.descarga': 'Descàrrega:',
    'ciudad.ia.descarga.pasadas': 'totes les passades, amb els seus imports i motius',
    'ciudad.ia.descarga.resumen': 'el que mostra esta pàgina',
    'laboratorio.prensa.cargando': 'Carregant el laboratori…',
    'laboratorio.prensa.eyebrow': 'Observatori de mitjans · Riba-roja de Túria',
    'laboratorio.prensa.titulo': 'Laboratori de verificació de premsa',
    'laboratorio.prensa.intro':
      'De cada titular sobre Riba-roja se n’extrauen les afirmacions i s’intenta contrastar-les amb les dades públiques (contractes PLACSP i TED, subvencions BDNS, padró INE, atur SEPE, BOE) i el catàleg de promeses. {veredictos} Els indicadors de fiabilitat de cada titular s’inspiren en el {trust}, una xarxa internacional de mitjans que defineix què ha de mostrar una notícia perquè el lector puga jutjar si és fiable. La triangulació, que agrupa per títol els titulars de diferents mitjans sobre una mateixa història, seguix l’estil de {bellingcat}, un col·lectiu que investiga amb fonts obertes.',
    'laboratorio.prensa.datos': 'Laboratori',
    'laboratorio.prensa.experimento': 'És un dels experiments del {laboratorio}.',
    'laboratorio.prensa.experimento.enlace': 'laboratori',
    'laboratorio.prensa.kpi.monitorizados': 'Titulars monitoritzats',
    'laboratorio.prensa.kpi.ventana': 'últims 30 dies',
    'laboratorio.prensa.kpi.ventana.fuera': 'últims 30 dies · {n}\u00a0fora\u00a0del\u00a0feed',
    'laboratorio.prensa.kpi.auditados': 'Articles auditats',
    'laboratorio.prensa.kpi.auditados.pie': 'amb ≥1 afirmació analitzada · últims 30 dies',
    'laboratorio.prensa.kpi.verificacion': 'Taxa de verificació',
    'laboratorio.prensa.kpi.verificacion.pie': '{v} de {n} afirmacions · últims 30 dies',
    'laboratorio.prensa.kpi.discrepancia': 'Taxa de discrepància',
    'laboratorio.prensa.kpi.discrepancia.pie': '{c} de {n} resoltes · últims 30 dies',
    'laboratorio.prensa.kpi.triangulacion': 'Triangulació',
    'laboratorio.prensa.kpi.triangulacion.pie':
      'històries en ≥3 mitjans, agrupades per títol: no reconeix la mateixa notícia contada amb altres paraules ni en l’altra llengua',
    'laboratorio.prensa.kpi.editoriales': 'Troballes editorials',
    'laboratorio.prensa.kpi.editoriales.pie': 'signades per una persona',
    'laboratorio.prensa.kpi.editoriales.pie.auto': 'signades per una persona · i {n} automàtiques',
    'laboratorio.prensa.kpi.automaticos': 'Troballes automàtiques',
    'laboratorio.prensa.kpi.automaticos.pie':
      'distintes, en {n} publicacions d’un procés automàtic · sense revisió humana',
    'laboratorio.prensa.filtro.medio': 'Mitjà:',
    'laboratorio.prensa.filtro.medio.aria': 'Filtra per mitjà',
    'laboratorio.prensa.filtro.todos': 'Tots',
    'laboratorio.prensa.filtro.veredicto': 'Veredicte:',
    'laboratorio.prensa.filtro.veredicto.aria': 'Filtra per veredicte',
    'laboratorio.prensa.contador': '{v} de {n} · finestra de 30 dies',
    'laboratorio.prensa.recuento':
      '{con} amb afirmacions · {descartados} descartats per l’extractor · {pendientes} encara sense processar',
    'laboratorio.prensa.vacio.eyebrow': 'Sense resultats',
    'laboratorio.prensa.vacio.filtro': 'No hi ha articles que coincidisquen amb el filtre',
    'laboratorio.prensa.vacio.ventana': 'No hi ha articles en els últims {n} dies',
    'laboratorio.prensa.vacio.prueba': 'Prova amb un altre mitjà o amb un altre veredicte. ',
    // La pastilla de cada veredicto: VERDICT_LABEL y ESTADO_LABEL (press-lab.js) leen
    // de aquí su castellano.
    'laboratorio.prensa.estado.verificado': 'Verificat',
    'laboratorio.prensa.estado.parcial': 'Parcial',
    'laboratorio.prensa.estado.contradicho': 'Discrepa',
    'laboratorio.prensa.estado.sin-datos': 'Sense registre',
    'laboratorio.prensa.estado.promesa-repetida': 'Promesa repetida',
    'laboratorio.prensa.estado.no-cotejada': 'No acarada',
    'laboratorio.prensa.sinCotejadas': 'sense afirmacions acarades',
    'laboratorio.prensa.fueraDelFeed': 'FORA DEL FEED',
    'laboratorio.prensa.fueraDelFeed.title':
      'Este article ja no apareix en el feed del mitjà; la fitxa es reconstruïx a partir de les declaracions que li auditem',
    'laboratorio.prensa.oficial': 'OFICIAL',
    'laboratorio.prensa.oficial.title':
      'Nota de premsa d’una administració, no cobertura periodística independent',
    'laboratorio.prensa.sintesis': 'Síntesi automàtica · sense revisió humana',
    'laboratorio.prensa.sinRegistroExtraccion':
      'L’extractor no va traure cap afirmació d’este titular. No és el mateix que no en tinga.',
    'laboratorio.prensa.masAfirmaciones': '+{n} afirmacions més en este article',
    'laboratorio.prensa.comparada': 'Cobertura comparada · {n} mitjans: {medios}',
    'laboratorio.prensa.comparada.oficial': ' · a més, nota de premsa oficial: {fuentes}',
    'laboratorio.prensa.original': 'Veure l’original ↗',
    'laboratorio.prensa.original.muerto': 'Veure l’original ⚠︎',
    'laboratorio.prensa.original.muerto.title':
      'Esta URL va tornar 4xx/5xx en l’última auditoria — usa la instantània de Wayback del costat',
    'laboratorio.prensa.archivo.title': 'Instantània de l’Internet Archive · {fecha}',
    'laboratorio.prensa.archivo.title.sinFecha': 'Instantània de l’Internet Archive',
    'laboratorio.prensa.replica': 'Sol·licitar el dret de rèplica →',
    'laboratorio.prensa.trust.localCoverage': 'Cobertura local',
    'laboratorio.prensa.trust.datedArticle': 'Data verificable',
    'laboratorio.prensa.trust.municipalSourceMatch': 'Coincideix amb dades municipals',
    'laboratorio.prensa.trust.corroboratedAcrossOutlets': 'Cobertura creuada',
    'laboratorio.prensa.trust.factualClaimsPresent': 'Afirmacions contrastables',
    'laboratorio.prensa.trust.titulo': 'Indicador del Trust Project · {indicador}',
    'laboratorio.prensa.trust.titulo.sinComprobar':
      'Indicador del Trust Project · {indicador} · sense comprovar: {motivo}',
    'laboratorio.prensa.trust.sinComprobar': ' · sense comprovar',
    'laboratorio.prensa.trust.sinComprobar.municipalSourceMatch':
      'cap afirmació d’este titular no s’ha acarat amb les dades municipals',
    'laboratorio.prensa.trust.sinComprobar.corroboratedAcrossOutlets':
      'no s’ha trobat esta història en un altre mitjà independent. L’agrupació per títol no reconeix la mateixa notícia contada amb altres paraules o en l’altra llengua, així que no trobar-la no vol dir que no n’hi haja; una nota de premsa d’una administració no compta com un altre mitjà',
    'laboratorio.prensa.trust.sinComprobar.factualClaimsPresent':
      'este titular no té un resultat de l’extractor: no ha passat per ell, el model no va respondre o les seues afirmacions no es publiquen',
    'laboratorio.prensa.trust.sinComprobar.otro': 'no hi ha dada',
    'laboratorio.prensa.medios.eyebrow': 'Cobertura de comprovació',
    'laboratorio.prensa.medios.titulo': 'Mitjans monitoritzats (últims 30 dies)',
    'laboratorio.prensa.medios.vacio':
      'Sense mitjans amb prou cobertura per a una taula de fiabilitat.',
    'laboratorio.prensa.medios.aria': 'Cobertura de comprovació per mitjà',
    'laboratorio.prensa.medios.col.medio': 'Mitjà',
    'laboratorio.prensa.medios.col.articulos': 'Articles',
    'laboratorio.prensa.medios.col.verificado': 'Verificat',
    'laboratorio.prensa.medios.col.discrepa': 'Discrepa',
    'laboratorio.prensa.medios.oficial.title':
      'Font institucional: notes de premsa d’una administració',
    'laboratorio.prensa.medios.cotejadas.una': '{v} de {n} acarada',
    'laboratorio.prensa.medios.cotejadas': '{v} de {n} acarades',
    'laboratorio.prensa.medios.sinCotejar': '{n} sense acarar',
    'laboratorio.prensa.medios.resto': 'i {medios} · {articulos}',
    'laboratorio.prensa.medios.resto.medio.uno': '{n} mitjà més',
    'laboratorio.prensa.medios.resto.medio': '{n} mitjans més',
    'laboratorio.prensa.medios.verPrimeros': 'Veure només els {n} primers',
    'laboratorio.prensa.medios.verTodos': 'Veure els {n} mitjans',
    'laboratorio.prensa.lagunas.eyebrow': 'Llacunes de cobertura',
    'laboratorio.prensa.lagunas.titulo': 'El que la premsa local no està seguint',
    'laboratorio.prensa.lagunas.regla':
      'Un punt del ple o una promesa compta com a seguit si un titular d’un mitjà independent comparteix amb el seu títol almenys dues paraules significatives; el nom del municipi, les fórmules de tràmit, les notes de premsa d’una administració i els anuncis no compten.',
    'laboratorio.prensa.lagunas.cruzados':
      'S’han encreuat {titulares} de mitjans independents dels últims {dias} dies —sense anuncis ni notes de premsa oficials— amb {asuntos}.',
    'laboratorio.prensa.lagunas.tramites.uno':
      '{n} punt de l’ordre del dia és un tràmit (acta anterior, relació de resolucions, precs i preguntes) i no s’examina.',
    'laboratorio.prensa.lagunas.tramites':
      '{n} punts de l’ordre del dia són tràmits (acta anterior, relació de resolucions, precs i preguntes) i no s’examinen.',
    'laboratorio.prensa.lagunas.otrasPalabras':
      'Una notícia contada amb altres paraules, o en valencià, pot eixir ací com a llacuna.',
    'laboratorio.prensa.lagunas.sinCandidatos':
      'No hi va haver plens ni promeses noves en els últims 14 dies, així que no hi ha res a comparar amb la cobertura.',
    'laboratorio.prensa.lagunas.sinLagunas': 'Sense llacunes detectades en els últims 14 dies.',
    'laboratorio.prensa.lagunas.pleno': 'Ple',
    'laboratorio.prensa.lagunas.promesa': 'Promesa',
    'laboratorio.prensa.lagunas.mas': '+{n} més',
    'laboratorio.prensa.factcheck.eyebrow': 'Verificacions externes',
    'laboratorio.prensa.factcheck.titulo': 'Fact-checkers de tercers',
    'laboratorio.prensa.factcheck.ultima': ' Última consulta: {fecha}.',
    'laboratorio.prensa.factcheck.mas': '+{n} verificacions més',
    'laboratorio.prensa.hallazgos.firmados.uno': '{n} signada',
    'laboratorio.prensa.hallazgos.firmados': '{n} signades',
    'laboratorio.prensa.hallazgos.automaticos.uno': '{n} automàtica',
    'laboratorio.prensa.hallazgos.automaticos': '{n} automàtiques',
    'laboratorio.prensa.hallazgos.lotes.uno': '{n} troballa sense revisió humana',
    'laboratorio.prensa.hallazgos.lotes': '{n} troballes sense revisió humana',
    'laboratorio.prensa.hallazgos.automatico': 'Automàtica, sense revisió humana',
    'laboratorio.prensa.hallazgos.firmado': 'Signada per una persona curadora',
    'laboratorio.prensa.hallazgos.veces': ' · publicada {n} vegades des del {fecha}',
    'laboratorio.prensa.hallazgos.mas': '+{n} troballes més',
    'laboratorio.prensa.politica':
      '**Política editorial.** Els veredictes verificat/discrepa contrasten dades municipals públiques amb les afirmacions del mitjà citat. Mai no atribuïm opinió a periodistes individuals; només a la línia institucional del mitjà. {enlace}',
    'laboratorio.prensa.politica.enlace': 'Llegir la metodologia →',
    // Las cuentas con su plural, para la prosa de press-lab.js.
    'laboratorio.prensa.n.titular.uno': '{n} titular',
    'laboratorio.prensa.n.titular': '{n} titulars',
    'laboratorio.prensa.n.titularMonitorizado.uno': '{n} titular monitoritzat',
    'laboratorio.prensa.n.titularMonitorizado': '{n} titulars monitoritzats',
    'laboratorio.prensa.n.afirmacion.uno': '{n} afirmació',
    'laboratorio.prensa.n.afirmacion': '{n} afirmacions',
    'laboratorio.prensa.n.articulo.uno': '{n} article',
    'laboratorio.prensa.n.articulo': '{n} articles',
    'laboratorio.prensa.n.asunto.uno': '{n} assumpte',
    'laboratorio.prensa.n.asunto': '{n} assumptes',
    'laboratorio.prensa.enumera': '{lista} i {ultimo}',
    // La frase de cada tarjeta sin afirmaciones, por desenlace del extractor.
    'laboratorio.prensa.libro.extraido':
      'L’extractor va traure afirmacions d’este titular, però el filtre editorial d’esta pàgina no en publica cap.',
    'laboratorio.prensa.libro.descartado-en-triaje':
      'L’extractor va llegir el titular i no hi va veure res a contrastar; el cos no es va arribar a llegir. No és el mateix que no en tinga.',
    'laboratorio.prensa.libro.sin-afirmaciones':
      'L’extractor va revisar este titular i no en va traure cap afirmació. No és el mateix que no en tinga.',
    'laboratorio.prensa.libro.llm-no-disponible':
      'L’extractor no el va poder processar: el model no va respondre. Es tornarà a intentar.',
    'laboratorio.prensa.libro.nuncaVisto': 'Este titular encara no ha passat per l’extractor.',
    // El aviso cuando nada se ha resuelto (`avisoSinVeredicto`).
    'laboratorio.prensa.aviso.pendiente.titulo': 'Extracció pendent.',
    'laboratorio.prensa.aviso.pendiente.texto':
      'S’estan monitoritzant {titulares}, però encara no se n’ha extret cap afirmació, així que les taxes no tenen res a mesurar.',
    'laboratorio.prensa.aviso.tasas':
      'Per això no hi ha taxa de discrepància —no hi ha res resolt entre què dividir— i la de verificació marca el 0 % que li correspon.',
    'laboratorio.prensa.aviso.extraidas': '{afirmaciones} de {articulos}',
    'laboratorio.prensa.aviso.cotejo': 'S’han extret {extraidas}, {cotejo}.',
    'laboratorio.prensa.aviso.parcial.titulo': 'Encara no hi ha res resolt.',
    'laboratorio.prensa.aviso.parcial.texto':
      '{cotejo} Cap no ha quedat confirmada ni desmentida: {parciales}, i una coincidència parcial no compta com a resolta. {tasas}',
    'laboratorio.prensa.aviso.sinVeredictos.titulo': 'Encara sense veredictes.',
    'laboratorio.prensa.aviso.sinVeredictos.texto':
      '{cotejo} Cap no ha arribat a un veredicte que la confirme o la desmentisca. {tasas}',
    'laboratorio.prensa.parcialesMarcadas':
      'el verificador n’ha marcat {n} com a «{etiqueta}» (dades relacionades, però no idèntiques)',
    'laboratorio.prensa.cotejo.ninguna': 'però encara no se n’ha acarat cap amb cap dada',
    'laboratorio.prensa.cotejo.municipales': '{n} amb dades municipals',
    'laboratorio.prensa.cotejo.soloPromesas': '{n} només amb el catàleg de promeses',
    'laboratorio.prensa.cotejo.otras': '{n} només amb fonts que no són municipals',
    'laboratorio.prensa.cotejo.frase': 'i d’elles s’han acarat {cuantas} —{desglose}—',
    'laboratorio.prensa.cotejo.todas': 'totes',
    'laboratorio.prensa.cotejo.resto.una': '; l’altra no s’ha buscat en cap dada',
    'laboratorio.prensa.cotejo.resto': '; les altres {n} no s’han buscat en cap dada',
    // La entradilla: cuántas afirmaciones llegan a un veredicto (`fraseVeredictos`).
    'laboratorio.prensa.veredictos.sinAfirmaciones':
      'Encara no hi ha afirmacions analitzades; quan n’hi haja, ací baix eixiran les taxes que diuen quantes arriben a un veredicte.',
    'laboratorio.prensa.veredictos.cola': 'no compten una coincidència parcial com a resolta.',
    'laboratorio.prensa.veredictos.parcialSinResueltas':
      'De moment cap no ha quedat confirmada ni desmentida: {parciales}, i la taxa d’ací baix no compta una coincidència parcial com a resolta.',
    'laboratorio.prensa.veredictos.parcialConResueltas':
      'De {afirmaciones}, {resueltas} i {parciales}. Les taxes d’ací baix diuen en quin sentit, i {cola}',
    'laboratorio.prensa.veredictos.resueltas.una': '{n} ha quedat confirmada o desmentida',
    'laboratorio.prensa.veredictos.resueltas': '{n} han quedat confirmades o desmentides',
    'laboratorio.prensa.veredictos.ninguna':
      'De moment cap no ha arribat a un veredicte que la confirme o la desmentisca, i així ho diu la taxa d’ací baix.',
    'laboratorio.prensa.veredictos.todas':
      'Totes han arribat a un veredicte; les taxes d’ací baix diuen en quin sentit.',
    'laboratorio.prensa.veredictos.mitad':
      'La meitat arriba a un veredicte i l’altra meitat torna sense res que la confirme ni la desmentisca: les taxes d’ací baix ho detallen.',
    'laboratorio.prensa.veredictos.mayoriaSin':
      'La majoria torna sense res que les confirme ni les desmentisca: les taxes d’ací baix diuen quantes van arribar a un veredicte.',
    'laboratorio.prensa.veredictos.mayoriaCon':
      'La majoria arriba a un veredicte: les taxes d’ací baix diuen quantes, i en quin sentit.',
    // El carril de verificaciones externas (`fraseFactcheck`).
    'laboratorio.prensa.factcheck.noConsta':
      'No consta quines fonts de verificació es van consultar: l’última passada no ho va registrar, així que una llista buida ací no diu res.',
    'laboratorio.prensa.factcheck.ninguna':
      'No es va poder consultar cap de les {n} fonts de verificació ({caidas}): que ací no n’aparega cap no vol dir que no n’hi haja.',
    'laboratorio.prensa.factcheck.sinMotivo': 'sense motiu registrat',
    'laboratorio.prensa.factcheck.unica': 'Es va consultar l’única font, {nombres}',
    'laboratorio.prensa.factcheck.todas': 'Es van consultar les {n} fonts —{nombres}—',
    'laboratorio.prensa.factcheck.algunas': 'Es van consultar {ok} de {n} fonts —{nombres}—',
    'laboratorio.prensa.factcheck.sinRevisiones.una': 'no va tornar cap revisió',
    'laboratorio.prensa.factcheck.sinRevisiones': 'no van tornar cap revisió',
    'laboratorio.prensa.factcheck.examinadas.una': '{n} revisió examinada',
    'laboratorio.prensa.factcheck.examinadas': '{n} revisions examinades',
    'laboratorio.prensa.factcheck.ningunaSobre': 'cap sobre Riba-roja de Túria',
    'laboratorio.prensa.factcheck.sobre': '{n} sobre Riba-roja de Túria',
    'laboratorio.prensa.factcheck.fallo':
      ' {fuente} no es va poder consultar ({motivo}): el que haja publicat no s’ha mirat.',
    // El puente entre la tabla por medio y «Titulares monitorizados» (`puenteTablaMedios`).
    'laboratorio.prensa.puente.todos.uno': 'La taula compta l’únic titular monitoritzat.',
    'laboratorio.prensa.puente.todos': 'La taula compta els {titulares}.',
    'laboratorio.prensa.puente.fuera':
      'La taula compta {titulares} del feed: els {monitorizados} monitoritzats menys {fuera} en el feed, que no hi entren.',
    'laboratorio.prensa.puente.fuera.uno': '1 que ja no està',
    'laboratorio.prensa.puente.fuera.varios': '{n} que ja no estan',
    'laboratorio.prensa.puente.distinto':
      'La taula suma {titulares} del feed, comptats en l’última passada; el recompte de dalt, {monitorizados}, es fa en obrir la pàgina amb la seua pròpia finestra de 30 dies{fuera}',
    'laboratorio.prensa.puente.distinto.fuera': ' i inclou {n} fora del feed.',
    'laboratorio.prensa.cadencia':
      'L’extracció i l’acarament d’afirmacions, les síntesis i les troballes automàtiques es fan una vegada per setmana, els dilluns, o a mà; els indicadors de cada titular, la triangulació i les llacunes de cobertura es recalculen cada nit amb els titulars nous.',
    'nav.desc.curator': 'Taula de curació (només en desenvolupament)',
    'nav.desc.despiece': 'D’on ix cada dada (només en desenvolupament)',
    'secciones.indice': 'Índex',
    'secciones.indice.titulo': 'Totes les seccions',
    'secciones.queja': 'Posar una queixa',
    'secciones.queja.nota': '(obri Telegram en una altra pestanya)',

    // Reportatges (índex de peces long-form)
    'reportajes.eyebrow': 'CivicPulse · investigacions de dades',
    'reportajes.title': 'Reportatges',
    'reportajes.intro':
      'Peces llargues a partir del registre públic: xifres congelades en el moment de la publicació i cada afirmació amb la seua font.',
    'reportajes.read': 'Llegir el reportatge →',
    'reportajes.indice': 'En aquesta peça',
    'reportajes.indice.apartados': '{n} apartats',
    'reportajes.mas': 'Més reportatges',
    'reportajes.claves.titulo': 'El que hem trobat',
    'reportajes.claves.irA': 'Anar a l’apartat {num}, que ho explica',
    'reportajes.claves.enFicha': 'Entre el que hem trobat',
    'reportajes.lectura': '{n} min de lectura',
    'reportajes.todos': 'Tots els reportatges →',
    'reportajes.solicitud.titulo': 'Aquestes preguntes les pots fer tu',
    'reportajes.solicitud.explica':
      "Qualsevol persona pot demanar aquesta informació a l'Ajuntament, sense explicar per a què (arts. 12 i 17 de la Llei 19/2013). El botó copia un escrit a punt per a apegar: ompli les teues dades on hi ha els claudàtors. Es presenta identificant-te a la seu electrònica (amb certificat digital o un altre mitjà que admeta) o al Registre d'Entrada. L'Ajuntament té un mes per a resoldre, ampliable a un altre si ho justifica el volum o la complexitat i t'ho notifica; el termini compta des que la rep l'òrgan que l'ha de resoldre (art. 20.1). Si et contesta, pots enviar-nos la resolució, amb les teues dades d'identificació ratllades, a {correo}; només es publica després que la revise qui manté el projecte, i mai amb les teues dades.",
    'reportajes.solicitud.parcial': "L'escrit recull {n} de les {total} preguntes.",
    'reportajes.solicitud.parcial.noInformativa':
      "En queden fora les que demanen una valoració o una intenció, o parteixen d'una afirmació d'aquesta peça, que en un escrit que signes tu seria teua.",
    'reportajes.solicitud.parcial.yaPedida':
      'Les que aquest projecte ja ha demanat en un altre reportatge no hi van, per a no duplicar aquella sol·licitud.',
    'reportajes.solicitud.copiar': 'Copiar el text de la sol·licitud',
    'reportajes.solicitud.copiado': 'Copiat',
    'reportajes.solicitud.noCopiado':
      "No s'ha pogut copiar: el text és ací baix, per a seleccionar-lo a mà.",
    'reportajes.solicitud.ver': 'Veure el text complet',

    // Empleo (ofertes d’ocupació · Agència de Col·locació)
    'empleo.eyebrow': 'Agència de Col·locació · ADL',
    'empleo.title': 'Ofertes d’ocupació',
    'empleo.intro':
      'Ofertes actives publicades per l’Agència de Col·locació (ADL) de l’Ajuntament de Riba-roja de Túria. L’agència intermedia ocupació per a tota la comarca, així que inclou llocs fora del municipi.',
    'empleo.openOffers': 'ofertes obertes',
    'empleo.closingSoon': 'tanquen prompte',
    'empleo.searchPlaceholder': 'Cerca per lloc, codi o localitat…',
    'empleo.ribaOnly': 'Només Riba-roja',
    'empleo.sortBy': 'Ordenar per',
    'empleo.sortDeadline': 'Tancament d’inscripció',
    'empleo.sortPublished': 'Data de publicació',
    'empleo.error': 'No s’han pogut carregar les ofertes.',
    'empleo.empty': 'No hi ha ofertes que coincidisquen amb el filtre.',
    'empleo.sourceNote':
      'Font: ribaocupacio.portalemp.com (Agència de Col·locació · Ajuntament de Riba-roja de Túria). La inscripció es fa al portal oficial.',
    'empleo.closed': 'Tancada',
    'empleo.closesToday': 'Tanca hui',
    'empleo.closesIn': 'Tanca en',
    'empleo.days': 'dies',
    // Empleo v2 — estadístiques + filtres + paginació
    'empleo.kpi.offers': 'Ofertes obertes',
    'empleo.kpi.positions': 'Llocs oferits',
    'empleo.kpi.inRiba': 'A Riba-roja',
    'empleo.card.publicada': 'publicada {fecha}',
    'empleo.kpi.closing': 'Tanquen ≤14 dies',
    'empleo.kpi.sinFiltro': '{n} sense filtre',
    'empleo.kpi.ofShown': 'de {n} mostrades',
    'empleo.kpi.vehicle': 'Demanen vehicle propi',
    'empleo.card.vehiculo': 'Demana vehicle propi',
    'empleo.frase.titulo': 'En resum',
    'empleo.frase.ninguna': 'Ara mateix no hi ha ofertes obertes.',
    'empleo.frase.abiertas': 'Hi ha {n} ofertes obertes.',
    'empleo.frase.abiertas.una': 'Hi ha una oferta oberta.',
    'empleo.frase.abiertasDe': 'Hi ha {n} ofertes obertes de les {total} que publica l’agència.',
    'empleo.frase.abiertasDe.una': 'Hi ha una oferta oberta de les {total} que publica l’agència.',
    'empleo.frase.enRiba': '{n} són per a treballar a Riba-roja.',
    'empleo.frase.enRiba.una': 'Una és per a treballar a Riba-roja.',
    'empleo.frase.enRiba.ninguna': 'Cap no és per a treballar a Riba-roja.',
    'empleo.frase.cierran': '{n} tanquen en els pròxims {dias} dies.',
    'empleo.frase.cierran.una': 'Una tanca en els pròxims {dias} dies.',
    'empleo.seccion.cifras': 'Les ofertes en xifres',
    'empleo.chart.byMonth': 'Ofertes per mes',
    'empleo.chart.byContract': 'Tipus de contracte',
    'empleo.chart.byMunicipio': 'On',
    'empleo.stats.thin': 'Poques dades',
    'empleo.chart.coverage':
      '{n} ofertes no porten municipi en la seua fitxa i queden fora d’aquest gràfic',
    'empleo.chart.coverage.enRiba':
      ' — d’elles, {enRiba} sí que diuen Riba-roja de Túria en el llistat, i són les que el recompte de dalt suma i aquest gràfic no',
    'empleo.filterMunicipio': 'Municipi',
    'empleo.allMunicipios': 'Tots els municipis',
    'empleo.filterContract': 'Tipus de contracte',
    'empleo.allContracts': 'Tots els contractes',
    'empleo.filterJornada': 'Jornada',
    'empleo.allJornadas': 'Tota jornada',
    'empleo.jornadaFull': 'Completa',
    'empleo.jornadaPart': 'Parcial',
    'empleo.filterClosing': 'Tancament',
    'empleo.closingAll': 'Qualsevol tancament',
    'empleo.closingWeek': 'Tanca esta setmana',
    'empleo.closingMonth': 'Tanca este mes',
    'empleo.results': 'ofertes',
    'empleo.clearFilters': 'Netejar filtres',
    'empleo.prev': 'Anterior',
    'empleo.next': 'Següent',
    'empleo.page': 'Pàgina',
    'empleo.card.positions': 'llocs',
    'empleo.card.occ': 'Ocupació:',
    'empleo.card.exp': 'Exp.',
    'empleo.card.more': 'Veure més',
    'empleo.card.less': 'Veure menys',
    'empleo.rss': 'Feed RSS de noves ofertes',
    'empleo.showMap': 'Veure mapa d’ofertes ▾',
    'empleo.hideMap': 'Amagar mapa ▴',
    'empleo.mapEmpty': 'Sense ofertes localitzables en el filtre actual',
    'empleo.back': 'Tornar a ofertes',
    'empleo.published': 'Publicada',
    'empleo.deadline': 'Fi inscripció',
    'empleo.workplace': 'Lloc de treball',
    'empleo.positions': 'Nre. de llocs',
    'empleo.applyCta': 'Inscriure’s al portal',
    'empleoDetail.notFound':
      'Esta oferta ja no està disponible o ha tancat el termini d’inscripció. Torna al llistat per veure les ofertes obertes.',
    'empleoDetail.section': 'Fitxa',
    'empleoDetail.generalData': 'Dades generals',
    'empleoDetail.requested': 'Perfil',
    'empleoDetail.occupations': 'Ocupacions sol·licitades',
    'empleoDetail.experience': 'Experiència',
    'empleoDetail.noDetail': 'Sense fitxa detallada disponible per a esta oferta.',

    'topbar.search': 'Cerca queixes, càrrecs, plens…',
    'topbar.menu.aria': 'Obrir menú',

    'sidebar.footer.tag': 'Dades obertes · codi obert',
    'sidebar.footer.legal': 'Avís legal',
    'sidebar.footer.method': 'Metodologia',

    'tweaks.title': 'Ajustos',
    'tweaks.close': 'tanca',
    'tweaks.density.label': 'Densitat',
    'tweaks.density.compact': 'Compacta',
    'tweaks.density.comfortable': 'Còmoda',
    'tweaks.density.spacious': 'Espaiosa',
    'tweaks.dark': 'Mode fosc',
    'tweaks.lang.label': 'Idioma',
    'tweaks.lang.es': 'Castellà',
    'tweaks.lang.ca': 'Valencià',
    'tweaks.open.aria': 'Ajustos',

    // Map (landing interactive layers)
    'map.layers.title': 'Capes del mapa',
    'map.layer.money': 'Contractes situats',
    'map.layer.obras': 'Obres 2019–2024',
    'map.layer.poi': 'Serveis',
    'map.layer.quejas': 'Queixes',
    'map.layer.flood': 'Risc d’inundació',
    'map.layer.incendios': 'Incendis forestals',
    'map.quejas.title': 'Queixes per barri',
    'map.quejas.crit': 'silenci alt',
    'map.quejas.warn': 'silenci moderat',
    'map.quejas.ok': 'majoria resoltes',
    'map.quejas.civic': 'en curs',
    'map.quejas.radius': 'radi ∝ nº de queixes',
    'map.quejas.cobertura': 'sobre {q} queixa(es) en {b} barri(s)',
    'map.quejas.escalaParcial': "la resta de nivells de l'escala no es donen hui",
    'map.quejas.coberturaDe': 'sobre {q} de {p} queixes, en {b} barri(s)',
    'map.quejas.sinBarrio': 'les altres, sense barri',
    'map.estacion.terminal': 'Terminal',
    'map.estacion.aprox': 'aprox',
    'map.estacion.sinTrenes': 'Este horari no porta trens ací ni hui ni demà.',
    'map.estacion.verEnMetrovalencia': 'veure l’horari en metrovalencia.es',
    'map.estacion.aproximado': 'Línia {linea} — horari aproximat (cada {min} min).',
    'map.estacion.linea': 'Línia {linea} — Metrovalencia (FGV).',
    'map.estacion.estimacion': 'Estimació a partir de fgv.es',
    'map.estacion.oficialLinea': 'Horari oficial {linea} →',
    'map.estacion.adif':
      'Estació sobre la línia d’Adif (ferrocarril convencional). No forma part de L9 Metrovalencia.',
    'map.estacion.adifOperador': 'Adif · Xarxa convencional',
    'map.estacion.renfe': 'Horaris de Renfe Cercanías València →',
    'map.estacion.redHorarios': 'Veure els horaris en metrovalencia.es →',
    'map.money.title': 'Contractes situats',
    'map.money.dana': 'Només DANA',
    'map.money.obras': 'Només obres',
    'map.timeline.play': 'Reproduir la línia de temps',
    'map.timeline.pause': 'Pausar la línia de temps',
    // Ver la nota del bloque castellano: el rótulo decía «obra» sobre una capa
    // que pinta todo el gasto situado. Aquí además estaba sin traducir.
    'map.money.accum': 'adjudicat acumulat',
    'map.money.detalle': 'Detall',
    'map.money.deCada100': 'El mapa només situa {n} de cada 100 € de contractes{periodo}.',
    'map.money.exacta': '{situado} situats de {total} adjudicats{periodo} · {pct} %',
    'map.money.menosDeUno': "menys d'1",
    'map.money.coverage':
      "Només els contractes el títol dels quals nomena un únic lloc, o llocs l'un dins de l'altre. La resta és sobretot serveis d'àmbit municipal —la concessió de l'aigua, la recollida de residus, la neteja viària— adjudicats per tot el seu termini.",
    'map.poi.title': 'Serveis públics',
    'map.poi.source': 'OpenStreetMap · dades obertes',
    'map.flood.title': 'Risc d’inundació',
    'map.flood.loading': 'carregant trames…',
    'map.flood.error': 'el servei de l’ICV no respon ara mateix',
    'map.incendios.title': 'Incendis forestals',
    'map.incendios.serie': 'Sèrie d’incendis',
    'map.incendios.sinIncendios': 'sense incendis',
    'map.incendios.acumulados': '{n} incendis acumulats des de {desde}',
    'map.incendios.tono.reciente': '−10 anys',
    'map.incendios.tono.medio': '10-20',
    'map.incendios.tono.antiguo': '+20 anys',
    'map.incendios.causaTitulo': 'Causa segons el part',
    'map.incendios.sobre': 'Sobre {n} parts amb causa determinada',
    'map.incendios.noConsta': '; en altres {n} no hi consta',
    'map.incendios.resumen': '{n} incendis · {desde}–{hasta} · {ha} ha',
    'map.incendios.superficie':
      'La superfície és la de cada incendi complet, no sols la part que va cremar dins del terme.',
    'map.incendios.cartografia.meses':
      'La cartografia de l’ICV arriba a {hasta}: dels últims mesos no hi ha perímetres dibuixats, ni constància ací de si hi va haver incendis.',
    'map.incendios.cartografia.anios':
      'La cartografia de l’ICV arriba a {hasta}: dels últims {n} anys no hi ha perímetres dibuixats, ni constància ací de si hi va haver incendis.',
    'map.incendios.fueraDelTermino.uno':
      'Un altre incendi ({ha} ha) consta a nom de Riba-roja, però la Generalitat el dibuixa fora del terme, així que no es pinta.',
    'map.incendios.fueraDelTermino.varios':
      'Uns altres {n} incendis ({ha} ha) consten a nom de Riba-roja, però la Generalitat els dibuixa fora del terme, així que no es pinten.',
    'map.incendios.contratosSinSituar':
      'L’ajuntament té {n} contractes que parlen d’incendis i cap no es pot situar al mapa: la prevenció es contracta per a tot el municipi i no nomena cap paratge.',
    'map.poi.categoria.educacion': 'Educació',
    'map.poi.categoria.salud': 'Salut',
    'map.poi.categoria.verde': 'Zones verdes',
    'map.poi.categoria.deporte': 'Esport',
    'map.poi.categoria.cultura': 'Cultura',
    'map.money.slider': 'Línia de temps dels contractes situats al mapa',
    'map.eventos.hoy': 'HUI A RIBA-ROJA',
    'map.eventos.manana': 'DEMÀ A RIBA-ROJA',
    'map.eventos.participa': 'participa ›',
    'participa.tipo.activity': 'Activitat',
    'participa.tipo.survey': 'Enquesta',
    'participa.tipo.other': 'Avís',
    'participa.tipo.desconocido': 'Participació',
    'tiempo.ahora': 'ara',
    'tiempo.haceMin': 'fa {n} min',
    'tiempo.haceHoras': 'fa {n} h',
    'tiempo.haceDias': 'fa {n} d',
    'contrato.relacion.zonaYMateria': 'mateixa zona i matèria',
    'contrato.relacion.zona': 'mateixa zona',
    'contrato.relacion.materiaYFechas': 'mateixa matèria i dates pròximes',
    'pleno.tipo.ordinario': 'Ordinari',
    'pleno.tipo.extraordinario': 'Extraordinari',
    'pleno.tipo.urgente': 'Urgent',
    'pleno.tipo.otro': 'Altre',
    'map.flood.nota':
      'Zones oficials de perillositat · {fuente} (Generalitat Valenciana / ICV). Tons més intensos = més risc.',

    // Globos y rótulos flotantes del mapa: ver la nota del bloque castellano.
    'map.barrio.habitantes': '{n} hab.',
    'map.barrio.osm': 'Barri OSM',
    'map.barrio.adjudicado': 'Adjudicat situat',
    'map.barrio.danaIncluida': 'inclou {importe} de recuperació DANA',
    'map.barrio.sinContratos': 'sense contractes el títol dels quals nomene el barri',
    'map.barrio.sinQuejas': 'sense queixes de veïns',
    'map.contratos.uno': 'contracte',
    'map.contratos.varios': 'contractes',
    'map.quejas.una': '{n} queixa',
    'map.quejas.varias': '{n} queixes',
    'map.lugar.street': 'Carrer / camí',
    'map.lugar.poi': 'Equipament',
    'map.lugar.urbanizacion': 'Urbanització',
    'map.lugar.barrio': 'Barri',
    'map.lugar.lote': 'Lot de: «{titulo}»',
    'map.lugar.fichaBarrio': 'Fitxa del barri: {barrio}',
    'map.lugar.fichasBarrio': 'Fitxes de barri:',
    'map.lugar.pie':
      'Només contractes el títol dels quals nomena un carrer, una zona o un equipament · PLACSP/TED',
    'map.incendio.deAnyo': 'Incendi de {anyo}',
    'map.incendio.superficie': 'superfície de l’incendi complet',
    'map.incendio.atribuido':
      'La Generalitat l’atribueix a {municipio}; el seu perímetre entra a Riba-roja.',
    'map.incendio.detectado': 'Detectat',
    'map.incendio.extinguido': 'Extingit',
    'map.incendio.sinFecha': 'sense data en el part',
    'map.incendio.causaRotulo': 'Causa',
    'map.incendio.causaNoConsta': 'no consta en el part',
    'map.incendio.reparto': 'Repartiment',
    'map.incendio.repartoHa': '{arbolada} ha arbrades · {noArbolada} ha no arbrades',
    'map.incendio.parte': 'Part {id} · {fuente}',
    'map.incendio.otroTermino': 'consta en un altre terme',
    'map.incendio.causa.intencionado': 'Intencionat',
    'map.incendio.causa.negligencia': 'Negligència o accident',
    'map.incendio.causa.rayo': 'Llamp',
    'map.incendio.causa.sinClasificar': 'Sense determinar',
    'map.obra.adjudicado': 'adjudicat',
    'map.obra.previsto': 'previst',
    'map.obra.inicio': 'inici {fecha}',
    'map.obra.ejecucion': 'execució {fecha}',
    'map.obra.baja': 'baixa {pct}%',
    'map.obra.meses': '{n} mesos',
    'map.obra.verFicha': 'Veure la fitxa ↗',

    // La tarjeta de contrato: ver la nota del bloque castellano.
    'contrato.adjudicatario': 'Adjudicatari:',
    'contrato.baja': 'Baixa d’adjudicació (adjudicació vs. licitació)',
    'contrato.sinFecha': 'sense data',
    'contrato.licitador': 'licitador',
    'contrato.licitadores': 'licitadors',
    'contrato.importeLicitacion': 'import de licitació',
    'contrato.situadoPor': 'situat per «{lugar}»',
    'contrato.quejasRelacionadas': 'Queixes ciutadanes relacionades',
    'contrato.estado.awarded': 'Adjudicat',
    'contrato.estado.formalized': 'Formalitzat',
    'contrato.estado.void': 'Desert',
    'contrato.estado.revoked': 'Renúncia',
    'contrato.estado.abandoned': 'Desistit',
    'contrato.estado.withdrawn': 'Retirat',
    'contrato.estado.annulled': 'Anul·lat',
    'contrato.estado.provisionally_awarded': 'Provisional',
    'contrato.estado.in_progress': 'En curs',
    'contrato.estado.open': 'Obert',
    'contrato.estado.evaluation': 'Valoració',
    'contrato.estado.pending': 'Pendent',
    'contrato.estado.draft': 'Esborrany',
    'contrato.estado.finalized': 'Finalitzat',
    'contrato.estado.closed': 'Tancat',
    'contrato.estado.unknown': 'Sense classificar',
    'contrato.tipo.services': 'Serveis',
    'contrato.tipo.construction': 'Obres',
    'contrato.tipo.supplies': 'Subministraments',
    'contrato.tipo.patrimonial': 'Patrimonial',
    'contrato.tipo.public_services_management': 'Gestió de serveis públics',
    'contrato.tipo.special_administrative': 'Administratiu especial',
    'contrato.tipo.other': 'Altres',
    'contrato.categoria.construction': 'Construcció',
    'contrato.categoria.environment': 'Medi ambient',
    'contrato.categoria.it': 'Informàtica',
    'contrato.categoria.health': 'Salut',
    'contrato.categoria.other': 'Altres',
    'contrato.categoria.transportation': 'Transport',
    'contrato.categoria.architecture': 'Arquitectura',
    'contrato.categoria.culture': 'Cultura',
    'contrato.categoria.legal': 'Jurídic',
    'contrato.categoria.maintenance': 'Manteniment',
    'contrato.categoria.education': 'Educació',
    'contrato.categoria.catering': 'Restauració',
    'contrato.categoria.security': 'Seguretat',
    'contrato.categoria.industry': 'Indústria',
    'contrato.categoria.energy': 'Energia',
    'contrato.categoria.agriculture': 'Agricultura',
    'contrato.categoria.textile': 'Tèxtil',
    'contrato.categoria.real_estate': 'Immobiliari',
    'contrato.categoria.audiovisual': 'Audiovisual',
    'contrato.categoria.furniture': 'Mobiliari',
    'contrato.categoria.print': 'Impremta',
    'contrato.categoria.software': 'Programari',
    'contrato.categoria.finance': 'Finances',
    'contrato.categoria.electrical': 'Material elèctric',
    'contrato.categoria.telecom': 'Telecomunicacions',
    'contrato.categoria.public_services': 'Serveis públics',
    'contrato.procedimiento.open': 'Obert',
    'contrato.procedimiento.open_simplified': 'Obert simplificat',
    'contrato.procedimiento.restricted': 'Restringit',
    'contrato.procedimiento.negotiated_without_publicity': 'Negociat sense publicitat',
    'contrato.procedimiento.negotiated_with_publicity': 'Negociat amb publicitat',
    'contrato.procedimiento.minor_contract': 'Contracte menor',
    'contrato.procedimiento.based_on_agreement': 'Basat en un acord marc',

    'common.loading': 'Carregant…',
    'common.noData': 'Sense dades',
    'common.compartirWhatsApp': 'Compartir per WhatsApp',
    'compartir.etiqueta': 'Compartir',
    'compartir.telegram': 'Compartir per Telegram',
    'compartir.copiar': 'Copiar l’enllaç',
    'compartir.copiado': 'Enllaç copiat',
    'compartir.mas': 'Més opcions',
    'fallo.titulo': 'Aquesta pàgina no s’ha pogut mostrar',
    'fallo.texto':
      'Sol passar just després de publicar una versió nova de la web: la pestanya encara tenia l’anterior. Recarregar ho arregla quasi sempre.',
    'fallo.recargar': 'Recarregar la pàgina',
    'fallo.portada': 'Anar a la portada',
    'dataAsOf.datos': 'Dades',
    'dataAsOf.sinFecha': 'sense data de generació',
    'paginacion.aria': 'Paginació del {etiqueta}',
    'paginacion.anterior.aria': 'Pàgina anterior del {etiqueta}',
    'paginacion.siguiente.aria': 'Pàgina següent del {etiqueta}',
    'paginacion.anterior': '← Anterior',
    'paginacion.siguiente': 'Següent →',

    'declaraciones.eyebrow': 'Verificació de declaracions',
    'declaraciones.title': 'Declaracions en plenari',
    'declaraciones.subtitle':
      "El que s'ha dit als plens municipals que un extractor automàtic detecta i la porta editorial deixa mostrar. El verificador només ho acara amb les dades obertes publicades (PLACSP, BDNS, promeses electorals) quan porta un import en euros, cita una obra pel seu nom o és una promesa. L'atribució, quan n'hi ha, és a nivell de grup. El veredicte de cada fila el posa un procés automàtic; si algú el va canviar després, la targeta diu qui, o que no consta. Les declaracions sense atribuir o sense dades es mantenen perquè es van fer, excepte el que la porta reté, com tota acusació sense una dada que la recolze. Portar-ne una a una troballa no la trau d'eixa porta, i la majoria de les troballes les va redactar un procés automàtic que va deixar de funcionar al novembre de 2026; les noves les signa una persona, i cada fitxa diu qui.",
    'declaraciones.stat.total': 'Total',
    'declaraciones.stat.conEvidencia': 'Acarades',
    'declaraciones.filter.verdict': 'Veredicte',
    'declaraciones.filter.bloc': 'Grup',
    'declaraciones.filter.topic': 'Tema',
    'declaraciones.filter.todas': 'Totes',
    'declaraciones.filter.todos': 'Tots',
    'declaraciones.filter.conEvidencia': 'Acarades',
    'declaraciones.filter.atribuidas': 'Atribuïdes',
    'declaraciones.filter.sinCorpus': 'Cap comparador llançat',
    'declaraciones.filter.comprobadoSinHallar': 'Comprovada, no apareix',
    'declaraciones.filter.noConsta': 'No consta què es va consultar',
    'declaraciones.filter.unEscano.uno':
      "{gruposUnEscano} té un escó: etiquetar una declaració amb el seu grup assenyalaria qui l'ocupa, així que les seues declaracions es publiquen sense grup.",
    'declaraciones.filter.unEscano.varios':
      "{gruposUnEscano} tenen un escó cadascun: etiquetar una declaració amb el seu grup assenyalaria qui l'ocupa, així que les seues declaracions es publiquen sense grup.",
    'declaraciones.filter.unEscano.porQue': 'Per què',
    'declaraciones.split.titulo': 'Per què «sense dades»',
    'declaraciones.split.cuerpo':
      'No és el mateix haver comprovat i no trobar res que no haver llançat cap comparador. El verificador només en llança un quan la declaració porta un import en euros, quan cita una obra pel seu nom o quan és una promesa; a les altres no els en llança cap. Això no diu res sobre la declaració, ni que no hi haja dades amb què contrastar-la —per a algunes n’hi ha, com el padró, l’atur o les votacions i actes de ple—: diu que encara no tenim el comparador. I de les que no consta, una revisió posterior —d’un model o d’un curador— va refer el veredicte sense deixar anotat contra què el va acarar, que tampoc és el mateix.',
    'declaraciones.split.sinCorpus': 'sense cap comparador llançat',
    'declaraciones.split.comprobadoSinHallar': 'comprovades, no apareixen',
    'declaraciones.split.noConsta': 'no consta què es va consultar',
    'declaraciones.search.placeholder': 'Cerca en el text literal…',
    'declaraciones.matchCount': 'declaracions coincideixen amb els filtres',
    'declaraciones.loadMore': 'Mostrar-ne més',
    'declaraciones.empty': 'Cap declaració coincideix amb els filtres actuals.',

    'cargos.eyebrow': 'Rendició de comptes',
    'cargos.title': 'Càrrecs i departaments',
    'plenos.eyebrow': 'Òrgans de govern',
    'plenos.title': 'Plens municipals',
    'plenos.enBreve.titulo': 'L’últim ple',
    'plenos.enBreve.intro':
      'De què va tractar l’última sessió, què en sabem de les votacions i quan toca la pròxima, en paraules planes. El títol literal de cada punt és a la pàgina de la sessió.',
    'plenos.enBreve.saltar': 'Totes les sessions ↓',
    'plenos.enBreve.tipo': 'ple {tipo}',
    'plenos.enBreve.orden.pregunta': 'Què es va portar a l’últim ple?',
    'plenos.enBreve.orden.total': 'L’ordre del dia tenia {n} punts: {partes}.',
    'plenos.enBreve.orden.total.uno': 'L’ordre del dia tenia un punt: {partes}.',
    'plenos.enBreve.parte.decidir': '{n} [[parteResolutiva|per a decidir]]',
    'plenos.enBreve.parte.informes': '{n} [[dacionDeCuenta|informes (no es voten)]]',
    'plenos.enBreve.parte.informes.uno': '1 [[dacionDeCuenta|informe (no es vota)]]',
    'plenos.enBreve.parte.otros': '{n} sense part en la convocatòria',
    'plenos.enBreve.parte.ruegos': 'el torn de [[ruegosYPreguntas|precs i preguntes]]',
    'plenos.enBreve.orden.decidir': 'Per a decidir',
    'plenos.enBreve.orden.informes': 'Informes, que no es voten',
    'plenos.enBreve.orden.otros': 'Sense part en la convocatòria',
    'plenos.enBreve.urgente': 'd’urgència',
    'plenos.enBreve.orden.ver': 'L’ordre del dia literal, a la pàgina de la sessió →',
    'plenos.enBreve.votos.pregunta': 'Què es va votar?',
    'plenos.enBreve.votos.transcrita': 'votació transcrita',
    'plenos.enBreve.votos.transcritas': 'votacions transcrites',
    'plenos.enBreve.votos.desenlace': 'Resultat: {lista}.',
    'plenos.enBreve.votos.aprobada': '1 aprovada',
    'plenos.enBreve.votos.aprobadas': '{n} aprovades',
    'plenos.enBreve.votos.rechazada': '1 rebutjada',
    'plenos.enBreve.votos.rechazadas': '{n} rebutjades',
    'plenos.enBreve.votos.otra': '1 retirada o ajornada',
    'plenos.enBreve.votos.otras': '{n} retirades o ajornades',
    'plenos.enBreve.votos.cobertura': 'Tenim votacions transcrites de {n} de les {total} sessions.',
    'plenos.enBreve.votos.reparto':
      'En {n} d’elles, qui va votar què ix de la transcripció automàtica del vídeo, sense acarar amb l’acta.',
    'plenos.enBreve.votos.reparto.todas':
      'Qui va votar què ix de la transcripció automàtica del vídeo, sense acarar amb l’acta.',
    'plenos.enBreve.video': 'Veure el vídeo de la sessió',
    'plenos.enBreve.votos.ver': 'Les votacions, a la pàgina de la sessió →',
    'plenos.enBreve.proximo.pregunta': 'Quan és el pròxim?',
    'plenos.enBreve.proximo.convocado': 'Ja és al portal de sessions de l’Ajuntament.',
    'plenos.enBreve.proximo.verSesion': 'La sessió, amb el seu ordre del dia →',
    'plenos.enBreve.proximo.sinFecha': 'Encara no en tenim la data.',
    'plenos.enBreve.proximo.regla':
      'Per a este mandat, el Ple va acordar celebrar l’ordinari el primer dilluns de cada mes a les 17.30, excepte a l’agost, i el dilluns següent si és festiu. Les dates de cada any les fixen els portaveus dels grups.',
    'plenos.enBreve.proximo.cuenta':
      'Dels {n} plens ordinaris des d’eixe acord, {lunes} van ser en dilluns i {primer}, el primer dilluns del mes.',
    'plenos.enBreve.proximo.cuenta.todos':
      'Dels {n} plens ordinaris des d’eixe acord, tots van ser en dilluns i {primer}, el primer dilluns del mes.',
    'plenos.enBreve.proximo.verAcuerdo': 'L’acord, en l’acta del {fecha} →',
    'lecturas.divisor':
      'Fins ací, l’essencial. A sota, totes les dades, per a qui les vulga comprovar.',
    'lecturas.indice': 'En esta pàgina',
    'lecturas.indice.apartados': '{n} apartats',
    'lecturas.ver': 'Veure:',
    'lecturas.esencial': 'l’essencial',
    'lecturas.todo': 'tot',
    'plenos.indice.seccion.votosYDeclaraciones': 'Votacions i declaracions',
    'plenoDetail.seccion.cifras': 'La sessió en xifres',
    'quejas.seccion.publicadas': 'Les queixes publicades',
    'quejas.seccion.bop': 'Anuncis de l’Ajuntament en el Butlletí Oficial de la Província',
    'plenos.vocabulario': 'Paraules d’este ordre del dia: {lista}.',
    'plenos.anio.titulo': 'Els plens de l’últim any',
    'plenos.anio.intro':
      'Les sessions anteriors dels últims dotze mesos i el primer que es va portar a votació en cadascuna.',
    'plenos.anio.saltar': 'Totes les sessions, amb les seues xifres ↓',
    'plenos.anio.decidir': 'Per a decidir',
    'plenos.anio.mas': 'i {n} més',
    'plenos.anio.sinOrden': 'Encara no n’hem recollit l’ordre del dia.',
    'plenos.anio.soloActa': 'Per a decidir, només l’aprovació de l’acta anterior.',
    'plenos.anio.soloInformes': 'Només informes, que no es voten.',
    'plenos.anio.nadaQueDecidir': 'Cap punt per a decidir en el seu ordre del dia.',
    'plenos.palabra.mocion': 'moció',
    'plenos.palabra.reconocimientoExtrajudicial': 'reconeixement extrajudicial',
    'plenos.palabra.sinDictaminar': 'sense dictaminar',
    'plenos.palabra.urgencia': 'd’urgència',
    'plenos.palabra.rpt': 'RPT',
    'plenos.palabra.pms': 'PMS',
    'plenos.palabra.rof': 'ROF',
    'plenos.palabra.pef': 'PEF',
    'plenoDetail.resumen.titulo': 'La sessió, en breu',
    'plenoDetail.resumen.intro':
      'El que es va portar al ple i el que hem transcrit de les seues votacions, en paraules planes. Els títols oficials, amb el seu expedient, són a la pestanya «Ordre del dia».',
    'plenoDetail.resumen.saltar': 'Les xifres de la sessió ↓',
    'plenoDetail.resumen.orden.pregunta': 'Què es va portar a este ple?',
    'plenoDetail.resumen.orden.ver': 'Els títols oficials, amb el seu expedient ↓',
    'plenoDetail.resumen.votos': 'Hem transcrit {n} votacions d’esta sessió.',
    'plenoDetail.resumen.votos.una': 'Hem transcrit una votació d’esta sessió.',
    'plenoDetail.resumen.votos.retirado': 'desglossament per grups retirat',
    'plenoDetail.resumen.votos.corregido': 'votació corregida',
    'plenoDetail.resumen.votos.ver': 'Qui va votar què, amb les seues fonts ↓',
    'plenos.indice.lede.celebradas': 'L’ajuntament ha celebrat {sesiones} des del {fecha}.',
    'plenos.indice.lede.celebradasSinFecha': 'L’ajuntament ha celebrat {sesiones}.',
    'plenos.indice.nSesiones': '{n} sessions',
    'plenos.indice.lede.cobertura':
      'D’aquestes, tenim l’ordre del dia de {agenda}, declaracions extretes de {decl} i {votos}.',
    'plenos.indice.lede.votos': 'votacions transcrites de {n}',
    'plenos.indice.lede.aviso':
      'El que esta pàgina no compta no vol dir que no passara: vol dir que encara no ho hem llegit.',
    'plenos.indice.fuenteRegmeet':
      'L’ordre del dia i el resultat de cada votació procedeixen de la pàgina de la sessió a regmeet.com, el gestor del mateix ajuntament.',
    'plenos.indice.comoSeProcesa': 'Com es processa una sessió →',
    'plenos.indice.fuente':
      'Font: actes i vídeos publicats per l’Ajuntament de Riba-roja de Túria a regmeet.com.',
    'plenos.indice.ultimaSesion': 'Última sessió recollida: {fecha}.',
    'plenos.indice.enlace.participacion': 'Participació ciutadana →',
    'plenos.indice.enlace.hallazgos': 'Troballes →',
    'plenos.indice.enlace.metodologia': 'Metodologia →',
    'plenos.indice.deTotal': '{n} de {total}',
    'plenos.indice.escalera.titulo': 'Què tenim de l’acta',
    'plenos.indice.escalera.sesiones': 'Sessions celebrades',
    'plenos.indice.escalera.orden': 'Amb l’ordre del dia extret',
    'plenos.indice.escalera.declaraciones': 'Amb declaracions extretes',
    'plenos.indice.escalera.votaciones': 'Amb votacions transcrites',
    'plenos.indice.escalera.nota': 'Els quatre graons es compten sobre les mateixes {n} sessions.',
    'plenos.indice.escalera.declSinOrden.uno':
      'una sessió té declaracions extretes sense el seu ordre del dia',
    'plenos.indice.escalera.declSinOrden.varios':
      '{n} sessions tenen declaracions extretes sense el seu ordre del dia',
    'plenos.indice.escalera.votosSinDecl.uno': 'una té votacions sense declaracions',
    'plenos.indice.escalera.votosSinDecl.varios': '{n} tenen votacions sense declaracions',
    'plenos.indice.escalera.ambas': '{a}, i {b}',
    'plenos.indice.escalera.sueltas':
      'No estan niats: {lista}. L’ordre del dia el publica regmeet i les declaracions ixen de la transcripció, així que una sessió pot tindre el segon sense el primer.',
    'plenos.indice.escalera.anidadas':
      'Hui cada graó resulta ser un subconjunt de l’anterior, però és una coincidència de la cobertura, no una garantia: l’ordre del dia el publica regmeet i les declaracions ixen de la transcripció.',
    'plenos.indice.escalera.sube':
      'La cobertura puja quan es transcriu una sessió antiga, no quan el ple es reunix.',
    'plenos.indice.columna.fecha': 'Data',
    'plenos.indice.columna.tipo': 'Tipus',
    'plenos.indice.columna.puntos': 'Punts de l’ordre del dia',
    'plenos.indice.columna.decl': 'Declaracions',
    'plenos.indice.columna.votos': 'Votacions',
    'plenos.indice.columna.hall': 'Troballes',
    'plenos.indice.celda.puntos': 'Punts',
    // «per extraure» y no «sense extraure»: a 1280 px «sense transcriure» se salía 2 px
    // de su columna y tocaba la de al lado. Miden lo mismo que el castellano.
    'plenos.indice.sinExtraer': 'per extraure',
    'plenos.indice.sinTranscribir': 'per transcriure',
    'plenos.indice.tabla.eyebrow': 'Les sessions · {n}',
    'plenos.indice.tabla.titulo': 'Una fila per sessió, de l’última a la primera',
    'plenos.indice.filtros.aria': 'Filtrar sessions',
    'plenos.indice.filtros.ver': 'Veure',
    'plenos.indice.filtro.todas': 'Totes',
    'plenos.indice.filtro.votos': 'Amb votacions',
    'plenos.indice.filtro.declaraciones': 'Amb declaracions',
    'plenos.indice.filtro.sin-orden': 'Sense ordre del dia',
    'plenos.indice.filtro.no-ordinarias': 'Extraordinàries i urgents',
    'plenos.indice.anio.deSesiones': '{n} de {total} sessions',
    'plenos.indice.filtroVacio': 'Cap sessió complix eixe filtre.',
    'plenos.indice.leyenda.puntos': 'punts de l’ordre del dia, a escala comuna',
    'plenos.indice.leyenda.sinExtraer':
      'la sessió es va celebrar; eixa part de l’acta no està processada',
    'plenos.indice.leyenda.cero': 'processada, i res publicat en eixa columna',
    'plenos.indice.leyenda.noMide': 'Cap xifra d’esta taula mesura l’activitat del ple.',
    'plenos.indice.votos.eyebrow': 'Votacions transcrites · {n} sessions de {total}',
    'plenos.indice.votos.titulo': 'De {total} votacions registrades, {aprobado} es van aprovar',
    'plenos.indice.votos.desenlace.aprobado': 'aprovat',
    'plenos.indice.votos.desenlace.rechazado': 'rebutjat',
    'plenos.indice.votos.desenlace.retirado': 'retirat',
    'plenos.indice.votos.desenlace.aplazado': 'ajornat',
    'plenos.indice.votos.desglose':
      'Els desglossaments per grup ixen d’una {transcripcion} del vídeo, no de l’acta: el resultat el publica l’ajuntament, el repartiment de vots l’inferix el sistema. Per això cadascun porta la seua procedència per separat.',
    'plenos.indice.votos.transcripcion': 'transcripció automàtica',
    'plenos.indice.votos.retirada':
      'Quan la font no sosté el que es va publicar, es retira la part que no aguanta —el registre sencer, el repartiment per grups o només el termini— i es diu, en compte de corregir-ho en silenci.',
    'plenos.indice.decl.extraidas': 'Extretes de la transcripció',
    'plenos.indice.decl.extraidas.nota': 'en {n} sessions amb transcripció',
    'plenos.indice.decl.retenidas': 'Retingudes per la porta editorial',
    'plenos.indice.decl.retenidas.nota':
      'acusacions públiques sense contrastar: no es publiquen ací',
    'plenos.indice.decl.sinProcedencia': 'Retingudes per falta de procedència',
    'plenos.indice.decl.sinProcedencia.nota':
      'el seu literal no consta en cap transcripció nostra: no es publiquen',
    'plenos.indice.decl.literal-traducido': 'Retingudes per literal traduït',
    'plenos.indice.decl.literal-traducido.nota':
      'el seu literal només consta en una transcripció que hem substituït i dona en castellà el que la transcripció publicada recull en valencià: no es publiquen',
    'plenos.indice.decl.literal-alucinado': 'Retingudes per literal amb forma d’inventat',
    'plenos.indice.decl.literal-alucinado.nota':
      'el seu literal té la forma del text que un motor de transcripció s’inventa sobre un silenci: no es publiquen',
    'plenos.indice.decl.retirada.literal-no-dicho': 'Retirades després d’escoltar la sessió',
    'plenos.indice.decl.retirada.literal-no-dicho.nota':
      'una persona va escoltar l’àudio i el seu literal no és el que es va dir: no es publiquen',
    'plenos.indice.decl.sinDatos': 'Publicades sense dades que les contrasten',
    'plenos.indice.decl.sinDatos.nota': 'ni confirmades ni desmentides',
    'plenos.indice.decl.cotejadas': 'Parcials o verificades',
    'plenos.indice.decl.cotejadas.nota': 'l’única cosa que va acarar un document municipal',
    'plenos.indice.decl.eyebrow': 'Declaracions extretes · {n} sessions',
    'plenos.indice.decl.titulo':
      '{extraidas} declaracions extretes; {cotejadas} acarades amb un document municipal',
    'plenos.indice.decl.sinDatosNota':
      'Un «sense dades» no desmentix res: diu que no hem trobat cap document municipal que en parle. Dels {sinDatos}, {sinCorpus}, {comprobado} es van comprovar sense trobar res i de {noConsta} no consta què es va consultar.',
    'plenos.indice.decl.sinCorpus': '{n} no van passar per cap comparador',
    'plenos.indice.decl.enlace': 'Verificació de declaracions, totes les sessions →',
    'plenos.indice.reparto.eyebrow': 'Repartiment per àrea · {puntos} punts de {sesiones} sessions',
    'plenos.indice.reparto.titulo': 'Quines àrees porten l’ordre del dia',
    'plenos.indice.reparto.enlace': 'Veure el panell per departament →',
    'plenos.indice.reparto.nota':
      'Són els punts de les {sesionesConOrden}, no de les {total}: una àrea amb pocs punts pot tindre molta activitat en sessions que encara no hem processat.',
    'plenos.indice.reparto.notaArea':
      'Només {con} dels {puntos} punts porten àrea assignada, així que este repartiment descriu la nostra cobertura tant com el treball del ple.',
    'plenos.indice.reparto.resto.uno':
      'Es dibuixen {dibujadas} de les {areas} àrees amb algun punt; la que falta reunix {puntos} dels {con} punts amb àrea.',
    'plenos.indice.reparto.resto.varios':
      'Es dibuixen {dibujadas} de les {areas} àrees amb algun punt; les {resto} que falten reunixen {puntos} dels {con} punts amb àrea.',
    'plenos.indice.reparto.sesionesConOrden': '{n} sessions amb l’ordre del dia extret',
    'plenos.retirada.record.uno': 'registre',
    'plenos.retirada.record.varios': 'registres',
    'plenos.retirada.breakdown.uno': 'desglossament',
    'plenos.retirada.breakdown.varios': 'desglossaments',
    'plenos.retirada.plazo.uno': 'termini',
    'plenos.retirada.plazo.varios': 'terminis',
    'plenos.retirada.frase.uno': '{lista} retirat',
    'plenos.retirada.frase.varios': '{lista} retirats',
    'promesas.eyebrow': 'Transparència electoral',
    'promesas.title': 'Promeses per partit',
    'datos.eyebrow': 'Base estadística',
    'datos.title': 'Dades obertes',
    'datos.frase.descargar':
      'Ací es poden descarregar els principals conjunts de dades que fa servir CivicPulse.',
    'datos.frase.atajo': 'Si busques una xifra concreta, es llig millor en la seua pàgina:',
    'datos.frase.o': 'o',
    'datos.catalogo.titulo': 'Catàleg de dades',
    'datos.catalogo.intro':
      'Una fila per fitxer: què compta, d’on ix, amb quina llicència es pot reutilitzar i quin codi l’escriu.',
    'datos.tabla.conjunto': 'Conjunt',
    'datos.tabla.fila': 'Què és una fila',
    'datos.tabla.contenido': 'Contingut',
    'datos.tabla.periodo': 'Període',
    'datos.periodo.sin': '{tramo}, sense {anios}',
    'datos.periodo.huecos': '{tramo}, amb buits',
    'datos.tabla.fuente': 'Font',
    'datos.tabla.licencia': 'Llicència',
    'datos.tabla.actualizado': 'Actualitzat',
    'datos.tabla.descarga': 'Descàrrega',
    'datos.tabla.codigo': 'Codi',
    'datos.tabla.esquema': 'Esquema',
    'datos.csv.nota':
      'El CSV, on n’hi ha, porta una fila per element de la llista que descriu «Què és una fila»; les llistes que van a banda no hi entren. Una cel·la amb una llista o un objecte va com a JSON, i un =, +, - o @ al principi d’un text, o després d’un punt i coma o un salt de línia, porta un apòstrof davant, perquè un full de càlcul no el prenga per una fórmula. Codificació UTF-8.',
    'datos.leyenda.titulo': 'Les llicències de la taula',
    'datos.leyenda.propia':
      'CC BY 4.0 · CivicPulse: el que produeix CivicPulse. Es pot reutilitzar per a qualsevol fi citant-lo; ho detalla l’avís legal.',
    'datos.leyenda.ley37':
      'Llei 37/2007: la reutilització de la informació del sector públic, en les condicions que fixe cada font. La web de l’Ajuntament, per exemple, només permet descarregar els seus continguts per a ús privat i sense finalitat comercial, llevat d’autorització expressa.',
    'datos.leyenda.ue':
      'Decisió 2011/833/UE: la reutilització dels documents de la Comissió Europea, que regix els anuncis de TED.',
    'datos.leyenda.prensa':
      'Sense llicència oberta: titulars de mitjans i de webs institucionals. Els drets són de qui els publica; ací es reproduïx el titular i s’enllaça.',
    'datos.leyenda.abiertas':
      'CC BY 4.0, ODbL 1.0 i CC0 1.0: les llicències obertes que publica la mateixa font.',
    'datos.licencia.propia': 'CC BY 4.0 · CivicPulse',
    'datos.licencia.ley37': 'Llei 37/2007',
    'datos.licencia.ue': 'Decisió 2011/833/UE',
    'datos.licencia.prensa': 'Sense llicència oberta',
    'datos.licencia.nota.quejas':
      'El text i la foto de cada queixa són de qui l’envia: no els llicenciem.',
    'datos.licencia.nota.promesas':
      'La cita de cada promesa és de la seua font, que s’enllaça: la llicència no la cobreix.',
    'datos.licencia.nota.ejecucion-programas': 'L’últim exercici pot ser un avanç del Ministeri.',
    'datos.fila.officials': 'Un càrrec de la corporació (els qui ja no ho són van a banda)',
    'datos.fila.budget': 'El pressupost d’un exercici: totals i capítols',
    'datos.fila.tenders':
      'Un contracte publicat, siga quin siga el seu estat (les licitacions van a banda, en el mateix fitxer)',
    'datos.fila.bdns':
      'Una convocatòria de subvenció, donada o rebuda per l’Ajuntament (les concessions van a banda, en el mateix fitxer)',
    'datos.fila.plenos': 'Una sessió de ple',
    'datos.fila.plenos-agendas': 'Una sessió de ple amb el seu ordre del dia',
    'datos.fila.empleo':
      'Una oferta d’ocupació que publica l’agència de col·locació de l’ADL; pot ser de fora del municipi',
    'datos.fila.press':
      'Un titular que nomena el municipi, d’un mitjà o d’una web institucional, amb la seua data i el seu enllaç',
    'datos.fila.participa':
      'Una publicació del portal de participació: una activitat, una enquesta o una altra',
    'datos.fila.padron': 'La sèrie de població del padró, any a any',
    'datos.fila.paro': 'Un mes d’atur registrat en el municipi',
    'datos.fila.geo':
      'Un barri o zona del municipi, amb el seu centre i, quan OpenStreetMap la dona, la seua població',
    'datos.fila.wikidata': 'Les dades del municipi a Wikidata',
    'datos.fila.promises':
      'Una promesa política, amb el seu estat i la seua evidència (les retirades van a banda)',
    'datos.fila.pleno-findings':
      'Una troballa editorial sobre el que s’ha dit en un ple (les retirades van a banda)',
    'datos.fila.pleno-votes':
      'Una votació de ple, amb el seu resultat i el seu desglossament (les retirades i les correccions van a banda)',
    'datos.fila.quejas': 'Una queixa veïnal, amb la seua categoria i el seu barri aproximat',
    'datos.fila.indicadores': 'Un indicador d’eficiència o de gestió',
    'datos.fila.coste-efectivo':
      'El cost efectiu d’un servei en un any, del municipi i dels seus parells',
    'datos.fila.pmp': 'Un trimestre del període mitjà de pagament a proveïdors',
    'datos.fila.cuenta-413':
      'El saldo d’obligacions pendents d’aplicar al pressupost en un tancament (els trimestres van a banda)',
    'datos.fila.ejecucion-programas':
      'Un exercici, amb ingressos per article i despeses per grup de programes i capítol',
    'datos.fila.ciudad-edificios':
      'Una peça d’un edifici: contorn simplificat, plantes, ús i any des de 2015',
    'datos.fila.ciudad-calles': 'Un tram de carrer, camí o via de tren',
    'datos.fila.ciudad-suelo': 'Una zona amb el seu ús: cultiu, bosc, parc, aigua…',
    'datos.fila.ciudad-relieve': 'L’altura mitjana d’una cel·la de 40 metres',
    'datos.fila.ciudad-inundacion': 'Un contorn de la zona inundada l’octubre de 2024',
    'datos.fila.ciudad-lugares':
      'Un lloc municipal o un col·legi públic que l’Ajuntament conserva, amb el servei al qual correspon',
    'datos.fila.ciudad-hitos': 'Un monument, un pont o una estació, modelat a mà',
    'datos.licencia.nota.ciudad-edificios':
      'A partir de dades de la D.G. del Catastro. Sense valor cadastral.',
    'datos.licencia.nota.ciudad-hitos':
      'La planta ix del Cadastre i de PNOA 2024 CC-BY 4.0 scne.es. Les altures són estimades.',
    'datos.fila.deuda-viva': 'Un any de deute viu, amb el repartiment dels altres ajuntaments',
    'datos.fila.ipc': 'La sèrie de l’índex de preus amb què es deflacta',
    'datos.fila.eficiencia-findings': 'Una troballa d’eficiència signada',
    'datos.fila.incendios': 'Un incendi forestal',
    'datos.fila.reciclaje':
      'La recollida selectiva d’un any en el municipi, amb el repartiment de la resta de municipis en quantils',
    'datos.fila.criminalidad': 'Un any de la sèrie de criminalitat',
    'datos.fila.agua': 'Un butlletí d’anàlisi de l’aigua de consum',
    'datos.fila.agua-pares': 'Un municipi semblant, amb els seus butlletins de l’aigua',
    'datos.fila.agua-informe-anual': 'Un any de l’informe anual de qualitat de l’aigua, per zona',
    'datos.fila.bibliotecas':
      'Les xifres de la biblioteca any a any, del municipi i dels seus parells',
    'datos.fila.dea': 'Una especificació del model de frontera, amb el seu resultat',
    'datos.fila.coste-esperado': 'Una especificació del model de cost esperat, amb el seu resultat',
    'datos.fila.procesos-selectivos': 'Un procés selectiu de l’Ajuntament',
    'datos.fila.asociaciones': 'Una entitat inscrita en el registre municipal',
    'datos.fila.obras': 'Una obra d’infraestructura',
    'datos.fila.boe': 'Un anunci o disposició del BOE que nomena el municipi',
    'datos.fila.bop': 'Un anunci del Butlletí Oficial de la Província',
    'datos.fila.budget-execution': 'Un tall de l’estat d’execució: un trimestre o el tancament',
    'datos.fila.tenders-ted': 'Un anunci en el diari de contractació de la UE',
    'datos.fila.elections': 'Una elecció, amb els seus resultats per partit',
    'datos.fila.sindicatura':
      'Un informe de fiscalització de la Sindicatura de Comptes que inclou el municipi',
    'datos.fila.rendicion-cuentas': 'Un exercici del Compte General',
    'datos.fila.sindic-expedientes':
      'Un expedient del Síndic de Greuges contra l’Ajuntament (els de veïns davant d’altres administracions van a banda)',
    'datos.fila.ctbg':
      'Una resolució d’àmbit estatal del CTBG que nomena el municipi (les reclamacions contra l’Ajuntament van al Consell de Transparència)',
    'datos.fila.consell-cv': 'Una resolució del Consell de Transparència sobre l’Ajuntament',
    'datos.fila.incendios-perimetros': 'Les geometries dels perímetres d’incendi',
    'datos.fila.civic-poi': 'Un servei públic en el mapa: un col·legi, un centre de salut…',
    'datos.fila.streets': 'Un carrer del carrerer',
    'datos.fila.metro-schedule': 'Una estació de metro del municipi, amb les seues eixides',
    'datos.fila.metro-dia': 'Un viatge de metro, amb el seu pas per les estacions del municipi',
    'datos.fila.ciudad-dia-horarios':
      'Un quadre d’autobús, una zona de neteja o recollida, o un lloc amb el seu horari',
    'datos.licencia.nota.ciudad-dia-horarios':
      'Copiat de documents oficials, que continuen sent de qui els publica. Cada fila diu de quin.',
    'datos.fila.ciudad-dia-recorridos':
      'El recorregut d’una línia d’autobús, o el punt d’una parada, una zona o un lloc',
    'presup.eyebrow': 'Hisenda pública',
    'presup.title': 'Pressupost municipal',
    'quejas.eyebrow': 'Veu ciutadana',
    'quejas.title': 'Queixes ciutadanes',
    'quejas.intro':
      'Canal públic de queixes per a Riba-roja: es presenten per Telegram, a {bot}. Des de finals de setembre de 2026, una persona revisa cada queixa abans de publicar-la ací. Cada queixa es publica amb el seu text, la seua categoria i el barri aproximat, mai amb el nom de qui l’envia ni el punt exacte. Els terminis que mesurem són els de la LPACAP i la Llei 19/2013. {panel}',
    'quejas.intro.panel': 'Salut del canal de queixes →',
    'quejas.enBreve.titulo': 'Com queixar-se i què passa després',
    'quejas.enBreve.intro':
      'El que cal saber abans de queixar-se, en paraules planes. Les queixes publicades i els registres de qui vigila l’Ajuntament són a sota.',
    'quejas.enBreve.saltar': 'Les queixes publicades ↓',
    'quejas.enBreve.como.pregunta': 'Com em queixe?',
    'quejas.enBreve.como.frase':
      'Escriu al bot de Telegram amb la teua queixa, una foto i on és. Una persona la revisa abans de publicar-la ací. Si {apoyos} veïns la recolzen, una persona voluntària la presenta en el registre electrònic de l’Ajuntament.',
    'quejas.enBreve.como.bot': 'Obrir el bot en Telegram',
    'quejas.enBreve.como.ver': 'El camí complet, en la metodologia →',
    'quejas.enBreve.plazo.pregunta': 'M’han de contestar?',
    'quejas.enBreve.plazo.figura': 'El termini d’una queixa, des que entra en el registre',
    'quejas.enBreve.plazo.paso.registro': 'Entra en el registre',
    'quejas.enBreve.plazo.paso.registro.cuando': 'Des d’eixe dia corre el termini.',
    'quejas.enBreve.plazo.paso.acuse': 'Justificant de recepció',
    'quejas.enBreve.plazo.paso.acuse.cuando': 'En {n} dies com a molt.',
    'quejas.enBreve.plazo.paso.respuesta': 'Resposta',
    'quejas.enBreve.plazo.paso.respuesta.cuando': 'En {n} mesos com a molt.',
    'quejas.enBreve.plazo.paso.sindic': 'Si no contesta',
    'quejas.enBreve.plazo.paso.sindic.cuando': 'Pots acudir al Síndic de Greuges.',
    'quejas.enBreve.plazo.frase':
      'Sí. Des que la queixa entra en el registre, l’Ajuntament té {dias} dies per a enviar el justificant de recepció i {meses} mesos per a contestar, [[lpacap|amb caràcter general]].',
    'quejas.enBreve.plazo.transparencia':
      'Si és una petició de transparència, el termini per a contestar és de {n} mesos.',
    'quejas.enBreve.plazo.transparencia.uno':
      'Si és una petició de transparència, el termini per a contestar és d’un mes.',
    'quejas.enBreve.plazo.ver': 'Els terminis i la seua base legal →',
    'quejas.enBreve.sindic.pregunta': 'I si no contesten?',
    'quejas.enBreve.sindic.cifraNota': 'expedients sobre l’Ajuntament des de {desde}',
    'quejas.enBreve.sindic.cifraNota.sinFecha': 'expedients sobre l’Ajuntament',
    'quejas.enBreve.sindic.frase':
      'Pots acudir al Síndic de Greuges, el defensor del poble de la Comunitat Valenciana. És gratuït i no et lleva altres recursos.',
    'quejas.enBreve.sindic.recomendaciones':
      'En {n} d’eixos expedients, que hem llegit un a un, el Síndic es va adreçar a l’Ajuntament per a recomanar-li alguna cosa o recordar-li els seus deures legals. El mateix Síndic en titula {falta} «falta de respuesta».',
    'quejas.enBreve.sindic.recomendaciones.sinFalta':
      'En {n} d’eixos expedients, que hem llegit un a un, el Síndic es va adreçar a l’Ajuntament per a recomanar-li alguna cosa o recordar-li els seus deures legals.',
    'quejas.enBreve.sindic.ultima': 'El més recent que hem llegit és del {fecha}: «{titulo}»',
    'quejas.enBreve.sindic.ver': 'Tots els expedients ↓',
    'quejas.cruce.eyebrow': 'Creuament de dades · sense causalitat',
    'quejas.cruce.titulo': 'Queixes i contractes situats per barri',
    'quejas.cruce.intro':
      'Per barri: nombre de queixes ciutadanes enfront del que s’ha adjudicat en contractes ja situats allí. **Les dos columnes no cobrixen el mateix període**',
    'quejas.cruce.periodos':
      ': les queixes es recullen des de {periodoQuejas} i el que està situat acumula adjudicacions de {periodoContratos}',
    'quejas.cruce.periodos.sinFechas':
      ' — el canal de queixes és molt més recent que el registre de contractació',
    'quejas.cruce.cierre':
      ', així que comparar una columna amb l’altra no mesura la resposta municipal. Són xifres de context — l’absència de contractes situats **no** implica desatenció: moltes actuacions no anomenen el lloc en el títol i per això no se situen (vore',
    'quejas.cruce.metodologia': 'metodologia',
    'quejas.cruce.col.barrio': 'Barri',
    'quejas.cruce.col.quejas': 'Queixes',
    'quejas.cruce.col.adjudicado': 'Adjudicat situat',
    'quejas.cruce.sinSituado': 'sense contractes situats',
    'quejas.cruce.pendiente':
      'Aquesta taula posa, barri a barri, les queixes al costat del que s’ha adjudicat en contractes situats allí, i es dibuixa quan hi haja queixes en almenys {minimo} barris.',
    'quejas.cruce.pendiente.n': ' De moment, n’hi ha en {n}.',
    'quejas.cruce.pendiente.ninguno': ' De moment, no n’hi ha cap situada en un barri del mapa.',
    'quejas.vigilan.titulo': 'Si l’Ajuntament no respon: qui més vigila',
    'quejas.vigilan.intro':
      'Institucions públiques que no depenen de l’Ajuntament. Cada targeta diu què fa la institució i què hi consta sobre Riba-roja en el que publica.',
    'quejas.datosTecnicos.rotulo': 'Dades tècniques',
    'quejas.datosTecnicos.copia': 'Còpia de les dades: {fecha}',
    'quejas.datosTecnicos.fuente': 'Font: {fuente}',
    'quejas.datosTecnicos.formato': 'Format: {formato}',
    'quejas.datosTecnicos.fichero': 'Fitxer complet:',
    'dashboard.eyebrow': 'Veu ciutadana · Tauler',
    'dashboard.title': 'Salut del canal de queixes',
    'dashboard.apoyos.eyebrow': 'Suports veïnals · fins a 10',
    'dashboard.apoyos.titulo': 'Queixes pendents amb més suports',
    'dashboard.intro':
      'Vista detallada del canal de queixes: en quin punt està cadascuna, per àrea municipal i per barri, i les que tenen més suports.',
    'dashboard.volver': '← Com queixar-se i quins terminis té l’Ajuntament, en Queixes ciutadanes',
    'dashboard.estados.eyebrow': 'Estat',
    'dashboard.estados.titulo': 'En quin punt està cada queixa',
    'dashboard.areas.eyebrow': 'Per àrea municipal',
    'dashboard.areas.titulo': 'Queixes per àrea',
    'dashboard.areas.intro':
      'Cada queixa s’assigna automàticament a l’àrea municipal de la seua categoria. Al costat de l’àrea figura qui la té al seu càrrec, com en Departaments.',
    'dashboard.areas.col.area': 'Àrea',
    'dashboard.areas.col.quejas': 'Queixes',
    'dashboard.areas.col.abiertas': 'Obertes',
    'dashboard.areas.col.silencios': 'Silencis',
    'dashboard.areas.leyenda':
      'Obertes: les que no estan resoltes ni tancades sense registrar. Silencis: les que han passat el termini legal sense resposta.',
    'dashboard.areas.sinArea.una': 'Una queixa no correspon a cap àrea de la llista.',
    'dashboard.areas.sinArea': '{n} queixes no corresponen a cap àrea de la llista.',
    // El chrome de /quejas y de /quejas/dashboard que se escribía a mano en la página
    // (barrido de palabras, segunda tanda). El castellano es el que pintaba la página,
    // letra a letra, salvo lo que esa tanda listó como mal escrito y se corrigió
    // después: el CTBG de «Qué publicamos y qué no», los plurales con una sola y entre
    // paréntesis, «Cargando feed…» y «snapshot». Los datos —el asunto de un expediente,
    // el título de un informe, el texto de una queja— siguen en su idioma. Un par de
    // asteriscos marca negrita (`Marcado`).
    'quejas.cargando': 'Carregant les queixes…',
    'quejas.error':
      'No s’ha pogut carregar {fichero}. Pot ser que el bot encara no haja publicat la seua primera exportació.',
    'quejas.cifras.total': 'Total de queixes',
    'quejas.cifras.total.sub': 'des de l’inici del canal',
    'quejas.cifras.resueltas': 'Resoltes',
    'quejas.cifras.pendientes': 'Pendents',
    'quejas.cifras.pendientes.sub': 'capturades + en tràmit',
    'quejas.cifras.silencios': 'Silencis + elevades',
    'quejas.cifras.silencios.sub': '>termini LPACAP · {sobre}',
    'quejas.cifras.sobreRegistradas.una': 'sobre {n} queixa registrada',
    'quejas.cifras.sobreRegistradas': 'sobre {n} queixes registrades',
    'quejas.categorias.eyebrow': 'Per categoria',
    'quejas.categorias.titulo': 'Què es comunica més',
    'quejas.barrios.eyebrow': 'Per barri',
    'quejas.barrios.titulo': 'On passa',
    'quejas.recientes.eyebrow': 'Queixes recents · feed públic',
    'quejas.recientes.titulo': 'Últimes 30 queixes',
    'quejas.recientes.vacio': 'Encara no hi ha queixes registrades.',
    'quejas.compartir': 'Queixa {id} · {categoria}',
    'quejas.plazo.desdeRegistro':
      'El termini legal corre des del registre, no des que la queixa es publica ací. El camí complet, amb els seus límits, està en {enlace}.',
    'quejas.plazo.metodologia': 'la metodologia',
    'quejas.pocas.frase':
      '{publicadas} i {registradas}; els comptadors i les llistes per tema i per barri d’aquesta pàgina apareixen a partir de {min} queixes.',
    'quejas.pocas.frase.sinRegistro':
      '{publicadas}; els comptadors i les llistes per tema i per barri d’aquesta pàgina apareixen a partir de {min} queixes.',
    'quejas.pocas.publicadas.una': 'Hi ha una queixa publicada',
    'quejas.pocas.publicadas': 'Hi ha {n} queixes publicades',
    'quejas.pocas.registradas.ninguna': 'cap registrada encara a l’Ajuntament',
    'quejas.pocas.registradas.una': 'una registrada a l’Ajuntament',
    'quejas.pocas.registradas': '{n} registrades a l’Ajuntament',
    // El estado vacío: sólo se pinta con cero quejas publicadas.
    'quejas.empty.pill': 'Canal obert · encara sense dades',
    'quejas.empty.eyebrow': 'Estat',
    'quejas.empty.canal':
      'CivicPulse opera el seu propi canal de queixes ciutadanes a través del bot de Telegram {bot}. Cada veí pot presentar una queixa en 2 minuts i seguir-ne l’estat en temps real.',
    'quejas.empty.publica':
      'Esta pàgina publica el feed agregat — categoria, barri, termini legal i estat — **mai no identifica el veí**. Les queixes amb 10 suports veïnals entren en un lot que una persona que modera les queixes presenta en el registre electrònic de l’ajuntament. Des d’eixe registre corre el termini per a respondre: tres mesos amb caràcter general, un mes si és una petició de transparència. Si venç sense resposta, es pot preparar la plantilla per a acudir al Síndic de Greuges de la Comunitat Valenciana.',
    'quejas.como.eyebrow': 'Com funciona',
    'quejas.como.titulo': 'De la queixa a l’elevació',
    'quejas.como.presenta':
      '**Presenta** la teua queixa al bot: {orden} — categoria, foto, ubicació.',
    'quejas.como.revisa':
      '**Una persona la revisa** abans de publicar-la ací: fins aleshores no és pública, i el bot t’avisa quan ho siga.',
    'quejas.como.apoyan':
      '**Els teus veïns la recolzen** amb {orden}. Amb 10 suports entra al lot oficial.',
    'quejas.como.lote':
      '**Lot setmanal a la seu**: una persona voluntària presenta les queixes verificades, signades amb la seua Cl@ve.',
    'quejas.como.plazo':
      '**3 mesos legals** (1 mes si és transparència). Base legal: art. 21.3 i 24 LPACAP.',
    'quejas.como.silencio':
      '**Silenci → Síndic de Greuges CV**: plantilla generada automàticament i pública.',
    'quejas.contrato.eyebrow': 'Contractes editorials',
    'quejas.contrato.titulo': 'Què publiquem i què no',
    'quejas.contrato.publicamos':
      'Publiquem: categoria, barri (agregat), estat, suports, àrea municipal responsable, regidor polític i, si l’adjuntes, la foto **anonimitzada automàticament** (cares i matrícules difuminades, metadades EXIF eliminades).',
    'quejas.contrato.noPublicamos':
      'No publiquem: identitat del denunciant, la foto original sense anonimitzar, lat/lng exactes, personal tècnic municipal.',
    'quejas.contrato.plazos':
      'Els terminis i les bases legals provenen del BOE. L’elevació externa és al Síndic CV i, si és una petició de transparència, al Consell de Transparència CV: una reclamació contra un ajuntament valencià no va al CTBG (art. 24.6 i disposició addicional quarta de la Llei 19/2013; art. 38 de la Llei 1/2022).',
    'quejas.contrato.ver': 'Veure {metodologia} i {aviso} per al contracte complet.',
    'quejas.contrato.metodologia': 'Metodologia',
    'quejas.contrato.aviso': 'Avís legal',
    // Quién más vigila: el Síndic, el Consell, el CTBG y la Sindicatura.
    'quejas.institucion.registro': 'Registre analitzat',
    'quejas.institucion.sentidos': '{n} sentits distints',
    'quejas.institucion.comprobado': 'Comprovat {fecha} · {enlace}',
    'quejas.sindic.eyebrow': 'Elevació externa · Síndic de Greuges CV',
    'quejas.sindic.titulo': 'Expedients del Síndic sobre Riba-roja de Túria',
    'quejas.sindic.registra':
      'El Síndic registra **{expedientes}** amb l’Ajuntament de Riba-roja de Túria com a administració investigada{periodo}, {conResolucion} amb resolució publicada{consideraciones}.',
    'quejas.sindic.expedientes.uno': '{n} expedient',
    'quejas.sindic.expedientes': '{n} expedients',
    'quejas.sindic.periodo': ' entre {desde} i {hasta}',
    'quejas.sindic.consideraciones':
      ' i {n} amb una resolució de «consideracions a l’Administració»',
    'quejas.sindic.investigada':
      '«Administració investigada» és el que diu el registre del Síndic, i no equival al fet que la resolució es dirigisca a l’Ajuntament: en un expedient de dependència les consideracions van ser per a la Conselleria i l’Ajuntament només va informar com a part.',
    'quejas.sindic.fichas':
      'Hem llegit les resolucions de consideracions una a una i hem signat **{n} fitxes**, una per cada resolució les consideracions de la qual van dirigides a l’Ajuntament. El text que reproduïm és literal.',
    'quejas.sindic.fichas.una':
      'Hem llegit les resolucions de consideracions una a una i hem signat **{n} fitxa**, la de l’única resolució les consideracions de la qual van dirigides a l’Ajuntament. El text que reproduïm és literal.',
    'quejas.sindic.noListadas.una':
      'El cercador del Síndic ja no llista una d’elles (expedient {lista}): continua publicada en el PDF que enllaça la seua fitxa, i per això la comptem.',
    'quejas.sindic.noListadas.varias':
      'El cercador del Síndic ja no llista {n} d’elles (expedients {lista}): continuen publicades en el PDF que enllaça la seua fitxa, i per això les comptem.',
    'quejas.sindic.sinFichas': 'Encara no hem signat cap fitxa pròpia sobre estos expedients.',
    'quejas.sindic.expediente': 'Exp. {n}',
    'quejas.sindic.sinResolucion': 'sense resolució publicada',
    'quejas.sindic.literal': 'El que el Síndic li va dir, literal',
    // El `sentido` de una ficha firmada: `SINDIC_SENTIDO_LABEL` (useSindic) lee de
    // aquí su castellano, como `STATE_LABEL` el de las quejas.
    'quejas.sindic.sentido.recomendacion': 'Recomanació',
    'quejas.sindic.sentido.sugerencia': 'Suggeriment',
    'quejas.sindic.sentido.recordatorio-deberes': 'Recordatori de deures legals',
    'quejas.sindic.sentido.cierre-sin-recomendacion': 'Tancament sense recomanació',
    'quejas.sindic.sentido.inadmitida': 'Inadmesa',
    'quejas.sindic.sentido.archivada': 'Arxivada',
    'quejas.sindic.mas': '+{n} expedients més en {buscador} · el llistat complet està en {fichero}',
    'quejas.sindic.mas.buscador': 'el cercador del Síndic',
    'quejas.sindic.vecinos.eyebrow':
      'Una altra pregunta · veïns de Riba-roja davant d’altres administracions',
    'quejas.sindic.vecinos.texto':
      '{n} expedients que el Síndic registra a nom de veïns d’ací però contra la Generalitat o altres ajuntaments. **No se sumen amb els de dalt**: no parlen de l’Ajuntament de Riba-roja. I no són una sèrie històrica — el cercador només associa població a l’expedient{desde}, així que la seua absència abans d’eixa data no significa que no n’hi haguera.',
    'quejas.sindic.vecinos.desde': ' des de {anio}',
    'quejas.sindic.vecinos.ultimos': ' en els últims anys',
    'quejas.sindic.pie':
      'Índex transcrit del cercador del Síndic · actualitzat {fecha}. Font: {enlace}.',
    'quejas.consell.eyebrow': 'Elevació externa · Consell de Transparència CV',
    'quejas.consell.titulo': 'Resolucions autonòmiques de transparència',
    'quejas.consell.resoluciones.uno': 'resolucions · {n} any',
    'quejas.consell.resoluciones': 'resolucions · {n} anys',
    'quejas.consell.contra': 'Contra Riba-roja',
    'quejas.consell.sinReclamaciones': 'sense reclamacions de transparència resoltes',
    'quejas.consell.fila': 'Núm. {numero} · Exp. {expediente} · {fecha}',
    'quejas.consell.cero':
      'El Consell de Transparència CV és l’òrgan autonòmic que resol reclamacions municipals de transparència (art. 24 Llei 19/2013 + Llei 1/2022). Un "0" ací és una dada en si mateixa: no s’ha elevat formalment cap silenci de l’Ajuntament de Riba-roja en el període verificat.',
    'quejas.ctbg.eyebrow': 'Elevació externa · CTBG',
    'quejas.ctbg.titulo': 'Resolucions estatals sobre Riba-roja',
    'quejas.ctbg.resoluciones': 'resolucions · {n} anys',
    'quejas.ctbg.mencionan': 'Esmenten Riba-roja',
    'quejas.ctbg.sinResoluciones': 'sense resolucions (àmbit estatal)',
    'quejas.ctbg.xlsx': 'XLSX oficial',
    'quejas.ctbg.cero':
      'El CTBG gestiona reclamacions d’àmbit estatal. Les reclamacions municipals es tramiten davant del **Consell de Transparència de la Comunitat Valenciana**. El Síndic de Greuges CV és la via general d’elevació quan l’Ajuntament no respon (3 mesos LPACAP).',
    'quejas.sindicatura.eyebrow': 'Fiscalització externa · Sindicatura de Comptes CV',
    'quejas.sindicatura.titulo': 'Auditories de l’òrgan de control extern sobre Riba-roja',
    'quejas.sindicatura.vacio':
      'Encara no consta cap fiscalització de la {enlace} que anomene Riba-roja de Túria.',
    'quejas.sindicatura.vacio.enlace': 'Sindicatura de Comptes',
    'quejas.sindicatura.especifica': 'Auditoria específica',
    'quejas.sindicatura.sectorial': 'Entitats locals',
    'quejas.sindicatura.pdf': 'PDF de la Sindicatura →',
    'quejas.sindicatura.hallazgos': '{d} deficiències · {r} recomanacions (exercicis {anios})',
    'quejas.sindicatura.recomendaciones': 'Recomanacions de la Sindicatura',
    'quejas.sindicatura.extraido':
      'Extret de l’informe signat de la Sindicatura · última auditoria específica del municipi.',
    'quejas.sindicatura.art218.titulo': 'Rendició del control intern · exercici {ejercicio}',
    'quejas.sindicatura.art218.nota': '(art. 218 · el més recent)',
    'quejas.sindicatura.art218.enPlazo': 'Va retre la informació en termini',
    'quejas.sindicatura.art218.fueraDePlazo': 'No va retre la informació en termini',
    'quejas.sindicatura.art218.acr':
      'Va comunicar acords contraris a objeccions (la Intervenció va objectar i va ser superada)',
    'quejas.sindicatura.art218.sinAcr': 'Sense acords contraris a objeccions',
    'quejas.sindicatura.art218.ofp': 'Va comunicar omissions de fiscalització prèvia',
    'quejas.sindicatura.art218.sinOfp': 'Sense omissions de fiscalització prèvia',
    'quejas.sindicatura.art218.ai': 'Va comunicar anomalies d’ingressos',
    'quejas.sindicatura.art218.sinAi': 'Sense anomalies d’ingressos',
    'quejas.sindicatura.art218.informe': 'Informe de control intern EELL {ejercicio} →',
    'quejas.sindicatura.barridos':
      'Riba-roja com a entitat auditada en {n} revisions sectorials d’entitats locals',
    'quejas.sindicatura.mostrando': 'Es mostren els {n} més recents de {total}.',
    'quejas.sindicatura.pie.una':
      '{n} auditoria específica · {menciones} mencions en total · actualitzat {fecha}. Font: {enlace}.',
    'quejas.sindicatura.pie':
      '{n} auditories específiques · {menciones} mencions en total · actualitzat {fecha}. Font: {enlace}.',
    // Los edictos del BOP.
    'quejas.bop.eyebrow': 'Edictes oficials · BOP València',
    'quejas.bop.vacio.parcial':
      'Sense anuncis de l’Ajuntament en els {leidos} butlletins del BOP que hem pogut llegir (finestra de {pedidos} dies).',
    'quejas.bop.vacio': 'Sense anuncis de l’Ajuntament en el BOP en els últims 30 dies.',
    'quejas.bop.pie.uno': '{n} anunci · comprovat {fecha} · {enlace}',
    'quejas.bop.pie': '{n} anuncis · comprovat {fecha} · {enlace}',
    'quejas.bop.oficial': 'BOP oficial',
    // /quejas/dashboard
    'dashboard.cifras.pendientes.sub': 'en tràmit o capturades',
    'dashboard.categorias.eyebrow': 'Què es comunica',
    'dashboard.categorias.titulo': 'Categories',
    'dashboard.barrios.eyebrow': 'On passa',
    'dashboard.barrios.titulo': 'Barris',
    'dashboard.urgente.eyebrow': 'Acció urgent · moderador',
    'dashboard.urgente.titulo': 'Queixes a prop del silenci administratiu o ja en silenci',
    'dashboard.urgente.intro':
      'Queixes registrades en seu que porten consumit ≥80% del termini LPACAP. Candidates per a {orden} si no arriba resposta abans del venciment — es generarà la plantilla per al Síndic de Greuges CV.',
    'dashboard.urgente.sinCalendario': ' · sense calendari de dies inhàbils de {anio}',
    'dashboard.urgente.plazo': ' · termini de {n} dies',
    'dashboard.urgente.pill.sinCalendario': 'Sense calendari',
    'dashboard.urgente.pill.silencio': 'Silenci',
    'dashboard.error': 'No s’ha pogut carregar {fichero}.',
    'dashboard.vacio.eyebrow': 'Sense dades',
    'dashboard.vacio.titulo': 'El canal està obert, encara no hi ha queixes',
    'dashboard.vacio.texto':
      'Este panell mostra mètriques quan hi haja queixes registrades. Presenta la primera via {bot} amb l’ordre {orden}.',

    'plenos.votes.heading': 'Votacions registrades',
    'plenos.votes.empty.eyebrow': 'Sense dades',
    'plenos.votes.empty.title': 'Encara no hi ha votacions registrades',

    // Claim ledger (declaracions acarades); vegeu el castellà. «Acarar» i no
    // «contrastar»: segons el DIEC, acarar és confrontar dues coses per veure'n les
    // diferències o semblances, i no diu quin resultat dona; «contrastada» es llig
    // «comprovada», i la xifra compta també les parcials. No ho torneu a canviar.
    'ledger.loadMore': 'Carrega més',
    'ledger.recuento.cotejadas.uno': '{n} acarada amb un document',
    'ledger.recuento.cotejadas.varios': '{n} acarades amb un document',
    'ledger.recuento.sinContraste': '{n} sense contrast en les dades',
    // Un grup que va signar una persona (atribucion-firmada.ts); vegeu el castellà.
    'ledger.vacio':
      'Encara no hi ha declaracions acarades amb un document municipal per a mostrar ací.',
    'cotejo.verificado.uno': '{n} verificada',
    'cotejo.verificado.varios': '{n} verificades',
    'cotejo.parcial.uno': '{n} parcial',
    'cotejo.parcial.varios': '{n} parcials',
    'cotejo.contradicho.uno': '{n} contradita',
    'cotejo.contradicho.varios': '{n} contradites',
    'cotejo.promesas.uno': '{n} promesa ja registrada',
    'cotejo.promesas.varios': '{n} promeses ja registrades',
    'ledger.firmado': 'signat',
    'ledger.firmadoTitulo': 'Grup signat per una persona, sobre el tram {tramo} de la sessió',
    'declaraciones.veredicto.verificado': 'Verificat',
    'declaraciones.veredicto.parcial': 'Parcial',
    'declaraciones.veredicto.contradicho': 'Contradit',
    'declaraciones.veredicto.sin-datos': 'Sense dades',
    'declaraciones.veredicto.promesa-repetida': 'Promesa repetida',
    'estado.encargo.biography': 'Biografia',
    'estado.encargo.investigation': 'Investigació',
    'estado.encargo.profile': 'Perfil',
    'estado.encargo.topic-deep-dive': 'Tema a fons',
    'estado.pasada.verdict-engine': 'Re-derivació del motor',
    'estado.pasada.llm-second-pass': 'Segona passada LLM',
    'estado.pasada.nli-grounding': 'Ancoratge NLI',
    'estado.pasada.nli': 'Ancoratge NLI',
    'estado.pasada.llm': 'Segona passada LLM',
    'estado.pasada.curator-downgrade': 'Retractació de curador',
    'estado.pasada.curator-upgrade': 'Pujada signada',
    'estado.especificacionEsperada.publicada': 'Publicada',
    'estado.especificacionEsperada.muestra-insuficiente': 'Mostra insuficient',
    'estado.especificacionEsperada.sin-declaracion-propia': 'Sense cost propi',
    'estado.promesa.documentada': 'Documentada',
    'estado.promesa.en-verificacion': 'En verificació',
    'estado.promesa.en-progreso': 'En progrés',
    'estado.promesa.cumplida': 'Complida',
    'estado.promesa.parcial': 'Parcial',
    'estado.promesa.no-ejecutada': 'No executada',
    'estado.promesa.inviable': 'Inviable',
    'promesas.estado.recogida':
      '«{estado}» diu que la promesa està recollida amb la seua font, no que se n’haja acreditat l’execució.',
    'promesas.estado.registrada':
      '«{estado}» diu que la promesa va quedar registrada, no que se n’haja acreditat l’execució — i la seua font ja no es pot consultar.',
    'promesas.estado.sinDocumento': 'Cap document curat n’acredita encara l’execució.',
    'promesas.motor.propone': 'El motor proposa l’estat:',
    'promesas.motor.fundamentacion': 'Fonamentació ({n} evidències):',
    'promesas.tarjeta.sinEvidencia': 'Sense evidència curada',
    'promesas.tarjeta.copiaArchivada': 'còpia arxivada ↗',
    'promesas.tarjeta.enlaceRoto': 'enllaç trencat · sense còpia arxivada',
    'declaraciones.tipo.promesa': 'Promesa',
    'declaraciones.tipo.afirmacion_numerica': 'Afirmació numèrica',
    'declaraciones.tipo.cita_obra': 'Obra citada',
    'declaraciones.tipo.cita_convenio': 'Conveni citat',
    'declaraciones.tipo.acusacion_publica': 'Acusació pública',
    'declaraciones.tipo.valoracion_politica': 'Valoració política',
    'declaraciones.tipo.afirmacion': 'Afirmació',
    'declaraciones.tema.fiscal': 'Fiscal',
    'declaraciones.tema.vivienda': 'Habitatge',
    'declaraciones.tema.movilidad': 'Mobilitat',
    'declaraciones.tema.medio-ambiente': 'Medi ambient',
    'declaraciones.tema.social': 'Acció social',
    'declaraciones.tema.cultura': 'Cultura',
    'declaraciones.tema.seguridad': 'Seguretat',
    'declaraciones.tema.empleo': 'Ocupació',
    'declaraciones.tema.urbanismo': 'Urbanisme',
    'declaraciones.tema.salud': 'Salut',
    'declaraciones.tema.transparencia': 'Transparència',
    'declaraciones.tema.educacion': 'Educació',
    'declaraciones.tema.other': 'Sense classificar',
    'declaraciones.sinAtribuir': 'sense atribuir',
    'declaraciones.procedencia.sustituida.nota':
      'Estes paraules ixen de la transcripció anterior de la sessió, que es va tornar a transcriure amb un motor millor; en la vigent, que no és més curta, no apareixen així. El motor anterior traduïa sovint al castellà el que es deia en valencià —i aleshores les xifres poden no coincidir amb el que es va dir— o ho redactava a la seua manera. La marca parla del text, no de qui va parlar, i el veredicte es va calcular sobre estes mateixes paraules.',
    'declaraciones.procedencia.sinDeterminar.nota':
      'No podem situar estes paraules en la transcripció vigent de la sessió: o no n’hi ha, o té menys paraules que la que va substituir, i aleshores la seua absència pot deure’s al canvi de motor o a un tram que la nova passada no cobreix. No afirmem cap de les dues coses.',
    'declaraciones.procedencia.dudosa.nota':
      'La transcripció vigent d’esta sessió no supera la nostra comprovació de qualitat: el text mostra errors del motor que la va produir, com ara frases repetides que ningú no va dir o passatges traduïts a una altra llengua. Amb eixe text no es pot confirmar que estes siguen les paraules que es van dir, hi apareguen o no; si la sessió té una transcripció anterior, poden eixir d’ella, d’un motor que sovint traduïa o ho redactava a la seua manera. Cal tornar a transcriure la sessió i extraure de nou les seues declaracions. La marca parla del text, no de qui va parlar.',
    'declaraciones.evidencia.una': 'evidència',
    'declaraciones.evidencia.varias': 'evidències',
    'ledger.evidencia.tender': 'Contracte',
    'ledger.evidencia.bdns': 'Subvenció BDNS',
    'ledger.evidencia.budget': 'Pressupost',
    'ledger.evidencia.promise': 'Promesa documentada',
    'ledger.evidencia.prior-claim': 'Ple anterior',
    'ledger.evidencia.factcheck': 'Verificació de premsa',
    'ledger.evidencia.boe': 'BOE',
    'ledger.evidencia.agenda': 'Ordre del dia',
    'ledger.evidencia.licitacion': 'Licitació',
    'ledger.parecido': 'semblança amb allò citat {n} · no mesura si ho confirma',
    'ledger.fuentes': 'Fonts comprovades: {fuentes}',
    'ledger.fuentes.ninguna': 'cap',
    'ledger.fuentes.noConstan': 'no consten',
    'ledger.corpus.tenders': 'contractes',
    'ledger.corpus.tenders-ted': 'contractes anunciats en TED',
    'ledger.corpus.bdns': 'subvencions (BDNS)',
    'ledger.corpus.budget': 'pressupost',
    'ledger.corpus.promises': 'promeses documentades',
    'ledger.corpus.padron': 'padró',
    'ledger.corpus.paro': 'atur registrat',
    'ledger.corpus.prior-claims': 'plens anteriors',
    'ledger.corpus.factcheck': 'verificacions de premsa',
    'ledger.corpus.boe': 'BOE',
    'ledger.corpus.plenos-agendas': 'ordres del dia dels plens',
    'ledger.registroPosterior': 'Per què se cita un registre posterior a la frase:',
    'ledger.veredicto': 'Veredicte: {verificador}',
    'verificador.llm': 'verificador LLM',
    'verificador.nli': 'verificador NLI',
    'verificador.determinista': 'verificador determinista',
    'verificador.sinAnotar': 'sense verificador anotat',
    'verificador.bajada.persona': 'corregit per un curador',
    'verificador.bajada.automatica': 'rebaixat en una revisió automàtica',
    'verificador.bajada.no-consta': 'rebaixat; no consta qui ho va decidir',
    'verificador.motivoFirmado': '{rotulo} · motiu signat per {firma}',
    'verificador.subida.firmada': 'apujat per una persona · signat per {firma}',
    'verificador.subida.sinFirma': 'apujat; no consta qui el va signar',
    'verificador.explicacionFirmada': '{rotulo} · explicació signada per {firma}',
    'ledger.resumenRetirado':
      'Explicació retirada: el verificador LLM va guardar ací una nota sobre la seua pròpia tasca.',
    'ledger.resumenSinLista':
      'Explicació retirada: el verificador LLM la va escriure sobre una llista de registres que no es va guardar, i sense eixa llista no es pot comprovar. Un «sense dades» no és un desmentiment: l’afirmació pot ser certa.',
    'ledger.cargando': 'Carregant verificacions…',
    'puente.frase': '{impreso} és {queEs}. {sujeto} {magnitud}: la xifra citada ({cifra}).',
    'puente.sujeto.expediente': 'El mateix expedient',
    'puente.sujeto.lote': 'El lot {n} del mateix expedient',
    'puente.sujeto.loteSinNumero': 'Un lot del mateix expedient',
    'puente.queEs.finalAmountNoTaxes': 'l’import d’adjudicació, sense IVA',
    'puente.queEs.initialAmountNoTaxes': 'el pressupost base de licitació, sense IVA',
    'puente.queEs.finalAmount': 'l’import d’adjudicació, amb IVA',
    'puente.queEs.initialAmount': 'el pressupost base de licitació, amb IVA',
    'puente.queEs.totalValueEur': 'el valor total que publica TED',
    'puente.queEs.award_amount_eur': 'l’import que publica la fila',
    'puente.queEs.awarded_amount': 'l’import que publica la fila',
    'puente.queEs.amount': 'l’import que publica la fila',
    'puente.magnitud.finalAmount': 'es va adjudicar per {v} amb IVA',
    'puente.magnitud.finalAmountNoTaxes': 'es va adjudicar per {v} sense IVA',
    'puente.magnitud.initialAmount': 'va eixir a licitació per {v} amb IVA',
    'puente.magnitud.initialAmountNoTaxes': 'va eixir a licitació per {v} sense IVA',
    'puente.magnitud.estimatedValue': 'té un valor estimat de {v}',
    'puente.magnitud.contractValue': 'té un valor estimat de {v}',

    // Pleno detail (/plenos/:id)
    'plenoDetail.notFound': 'Sessió no trobada',
    'plenoDetail.back': '← Tots els plens',
    'plenoDetail.tituloPestana': 'Ple del {fecha}',
    'plenoDetail.tituloPestana.vocal': 'Ple de l’{fecha}',
    'plenoDetail.summary': 'Resum',
    'plenoDetail.agenda': 'Ordre del dia',
    'plenoDetail.votes': 'Votacions',
    'plenoDetail.declarations': 'Declaracions acarades',
    'plenoDetail.findings': 'Troballes editorials',
    'plenoDetail.transcript': 'Veure transcripció',
    'plenoDetail.transcriptLoading': 'Carregant transcripció…',
    'plenoDetail.transcriptMissing': 'Transcripció no disponible per a aquesta sessió.',
    'plenoDetail.video': '▸ Veure vídeo',
    'plenoDetail.empty.agenda': 'Sense ordre del dia publicat per a aquesta sessió.',
    'plenoDetail.empty.votes':
      "Encara no hem transcrit les votacions d'aquesta sessió. No vol dir que no n'hi haguera.",
    'plenoDetail.votesPending': 'sense transcriure',
    'plenoDetail.votesTranscribed.uno': 'transcrita',
    'plenoDetail.votesTranscribed.varios': 'transcrites',
    'plenoDetail.extractionPending': 'sense extraure',
    'plenoDetail.empty.findings': 'Sense troballes editorials per a aquesta sessió.',
    'plenoDetail.agendaPending': 'sense recollir',
    'plenoDetail.agendaPendingLong': 'Ordre del dia encara no recollit per a aquesta sessió',
    'plenoDetail.empty.agendaPending':
      "Encara no hem pogut recollir l'ordre del dia d'aquesta sessió des de la seu de plens. La sessió es va celebrar; la dada falta per la nostra banda, no per la de l'Ajuntament.",
    'plenoDetail.line.agenda.uno': '{n} punt en l’ordre del dia',
    'plenoDetail.line.agenda.varios': '{n} punts en l’ordre del dia',
    'plenoDetail.line.votes.uno': '{n} votació transcrita ({aprobadas})',
    'plenoDetail.line.votes.varios': '{n} votacions transcrites ({aprobadas})',
    'plenoDetail.line.approved.uno': '{n} aprovada',
    'plenoDetail.line.approved.varios': '{n} aprovades',
    'plenoDetail.line.corregidas.uno': '{n} d’estes votacions està corregida',
    'plenoDetail.line.corregidas.varios': '{n} d’estes votacions estan corregides',
    'plenoDetail.line.declarations.uno': '{n} declaració acarada',
    'plenoDetail.line.declarations.varios': '{n} declaracions acarades',
    'plenoDetail.mix.cotejadas': 'acarades',
    'plenoDetail.mix.sinContraste': 'sense contrast',
    'plenoDetail.line.declarationsPending': 'declaracions sense extraure',
    'plenoDetail.line.findings.uno': '{n} troballa editorial',
    'plenoDetail.line.findings.varios': '{n} troballes editorials',
    'plenoDetail.empty.declarations': 'Sense declaracions contrastables per a aquesta sessió.',
    'plenoDetail.transcriptActa':
      'Text de l’acta oficial, no de l’àudio. Les marques de temps són sintètiques: l’acta és un resum ja redactat per secretaria, així que una cita literal d’ací cita l’acta, no la intervenció.',
    'plenoDetail.transcriptAudio':
      'Transcripció automàtica de l’àudio de la sessió. Pot contindre errors de reconeixement; l’acta oficial preval.',
    'plenoDetail.transcriptDefectuosa':
      'Esta transcripció no supera la nostra comprovació de qualitat: el text mostra errors del motor que la va produir, com ara frases repetides que ningú no va dir o passatges traduïts a una altra llengua. Fins que es torne a transcriure no s’ha de llegir com un registre del que es va dir, i les declaracions i les cites d’esta sessió porten la marca «transcripció defectuosa».',
    'plenoDetail.expediente': 'Exp. {expediente}',
    'plenoDetail.voto.resultado': 'Resultat',
    'plenoDetail.voto.desglose': 'Desglossament',
    'plenoDetail.voto.cotejadoContra': 'acarat amb {fuente}',
    'plenoDetail.voto.salvedadReparto': 'Qui va votar què: {nota}.',
    'plenoDetail.hallazgos.porTema': 'Agrupades pel tema de les declaracions que citen.',
    'plenoDetail.hallazgos.sinTema': 'Sense declaracions publicades que en donen el tema',
    'plenoDetail.hallazgos.gravedad': 'Per la seua gravetat: {lista}.',
    'plenoDetail.hallazgos.critical.uno': '{n} crítica',
    'plenoDetail.hallazgos.critical': '{n} crítiques',
    'plenoDetail.hallazgos.notable.uno': '{n} rellevant',
    'plenoDetail.hallazgos.notable': '{n} rellevants',
    'plenoDetail.hallazgos.informational.uno': '{n} informativa',
    'plenoDetail.hallazgos.informational': '{n} informatives',
    'plenoDetail.voto.desgloseRetirado': 'DESGLOSSAMENT PER GRUPS RETIRAT',
    'plenoDetail.voto.desgloseCorregido': 'DESGLOSSAMENT PER GRUPS CORREGIT',
    'plenoDetail.voto.resultadoCorregido': 'Resultat corregit el {fecha}: abans deia «{anterior}».',
    'plenoDetail.voto.tituloCorregido': 'Títol corregit el {fecha}: abans deia «{anterior}».',
    'pleno.desenlace.aprobado': 'Aprovat',
    'pleno.desenlace.rechazado': 'Rebutjat',
    'pleno.desenlace.retirado': 'Retirat',
    'pleno.desenlace.aplazado': 'Ajornat',
    'pleno.sentido.a_favor': 'A favor',
    'pleno.sentido.en_contra': 'En contra',
    'pleno.sentido.abstencion': 'Abstenció',
    'pleno.sentido.ausente': 'Absent',
    'pleno.seccion.apertura': 'Obertura',
    'pleno.seccion.resolutiva': 'Resolutiva',
    'pleno.seccion.informativa': 'Informativa',
    'pleno.seccion.ruegos': 'Precs i preguntes',
    'pleno.seccion.otro': '—',
    'pleno.gravedad.informational': 'Informatiu',
    'pleno.gravedad.notable': 'Rellevant',
    'pleno.gravedad.critical': 'Crític',
    'pleno.grupoNoIdentificado': 'Grup no identificat',
    'pleno.fuenteVoto.acta': 'Acta oficial',
    'pleno.fuenteVoto.regmeet': 'Portal de sessions (regmeet)',
    'pleno.fuenteVoto.transcripcion': 'Transcripció automàtica de la sessió',
    'pleno.fuenteVoto.video': 'Vídeo de la sessió',
    'pleno.fuenteVoto.transcripcion.sinCotejar':
      'transcripció automàtica, sense acarar amb cap altra font',
    'pleno.fuenteVoto.video.sinCotejar': 'llegit del vídeo, sense acarar amb cap altra font',
    'findings.card.cabecera': '{fecha} · fitxa {ficha} · editat per {editor}',
    'findings.card.replica': 'Rèplica de {grupo} · {fecha}',
    'findings.detalle.cabecera': '{fecha} · ple {pleno} · editat per {editor}',
    'findings.detalle.enlace': 'fitxa {ficha}',
    'findings.detalle.enlace.title': 'Enllaç permanent a esta troballa',
    'findings.detalle.individual.title':
      'El nom el va posar un curador, que va declarar el tram de la gravació que va escoltar',
    'findings.detalle.banda.dicho': 'El que es va dir',
    'findings.detalle.banda.cotejo': 'Amb què es va acarar',
    'findings.detalle.banda.replica': 'Dret de rèplica',
    'findings.detalle.sinLiterales': 'Esta fitxa no publica cap literal.',
    'findings.detalle.sinCotejos':
      'Esta fitxa no publica cap document acarat. Això no diu que no existisca: diu que ací no consta.',
    'findings.detalle.replica.fuente': 'Font →',
    'findings.detalle.replica.abierta':
      'Obert des de {fecha} · sense resposta. Ets el grup afectat? Contacta amb la redacció per a exercir-lo · vegeu {enlace}',
    'findings.retirada.cabecera': '{id} · ple {fecha} · retirada {retirado} · {editor}',
    'findings.retirada.recuento': '{citas} cita(es) i {documentos} document(s) acarat(s) ·',
    'findings.retirada.motivo': 'Motiu: {motivo}',
    'bitacora.resumen': 'Registre de correccions · {n}',
    'bitacora.enmendados.uno': '{n} motiu esmenat',
    'bitacora.enmendados.varios': '{n} motius esmenats',
    'bitacora.textoRetirado': 'Text retirat',
    'bitacora.textoVigente': 'Text vigent',
    'bitacora.textoSustituido':
      'Text que va posar esta correcció, vigent fins al {fecha}, quan una altra correcció el va canviar',
    'bitacora.textoRetiradoDespues':
      'Text que va posar esta correcció; la cita es va retirar el {fecha}',
    'bitacora.campo.cita': 'cita {n}',
    'bitacora.campo.citaRetirada': 'cita retirada després',
    'bitacora.campo.citaQueRetira': 'la cita que va retirar esta correcció',
    'bitacora.literalRetenido':
      'esta correcció va canviar el text d’una cita que la porta editorial reté, així que el registre no en reprodueix cap de les dues versions; en deixa l’empremta, que qualsevol amb el text pot refer:',
    'bitacora.grupoRetenido.rotulo': 'Grup d’un sol escó',
    'bitacora.grupoRetenido.texto':
      'esta correcció va canviar un text que anomenava un grup amb un sol regidor, i anomenar eixe grup és anomenar eixa persona, així que el registre no reprodueix {cual}.',
    'bitacora.grupoRetenido.ninguna': 'cap de les seues dues versions',
    'bitacora.grupoRetenido.retirada': 'el text que hi havia abans d’esta correcció',
    'bitacora.grupoRetenido.puesta': 'el text que va posar esta correcció',
    'bitacora.motivo': 'Motiu:',
    'bitacora.motivoEnmendadoEl': 'Motiu (esmenat el {fecha}):',
    'bitacora.motivoEnmendado': 'Motiu esmenat',
    'bitacora.enmienda.anterior':
      'El motiu anterior no es reprodueix; en queda l’empremta, que qualsevol amb una còpia anterior pot refer:',
    'bitacora.escanoUnico.nota':
      'Les versions que anomenaven un grup d’un sol escó continuen en el repositori públic del projecte: esta pàgina deixa de mostrar-les, no les retira.',
    'bitacora.escanoUnico.enlace': 'Per què, en la metodologia',
    'findings.refs.tipo.tender': 'contracte',
    'findings.refs.tipo.bdns': 'subvenció BDNS',
    'findings.refs.tipo.budget': 'pressupost',
    'findings.refs.tipo.promise': 'promesa',
    'findings.refs.tipo.pleno-video': 'vídeo del ple',
    'findings.refs.tipo.pleno-acta': 'acta del ple',
    'findings.refs.tipo.press': 'premsa',
    'findings.refs.tipo.document': 'document',
    'findings.refs.tipo.transcript': 'transcripció',

    'quejas.empty.title': 'El canal de queixes ciutadanes ja està obert — encara no hi ha dades',
    // Per què un càrrec no porta xifres de resposta. El termini de la LPACAP
    // corre des del registre: sense registre no hi ha resposta que comptar.
    'quejas.reloj.sinRegistro':
      'Cap queixa d’aquesta àrea ha arribat encara al registre de l’ajuntament. El termini legal corre des del registre: sense ell no hi ha resposta que comptar, ni silenci.',
    'quejas.reloj.sinRegistro.corto': 'sense registre',
    'quejas.reloj.exportIncompleto':
      'El llistat publicat no coincideix amb el recompte del bot, així que no es pot saber quines queixes van arribar al registre.',
    'quejas.reloj.exportIncompleto.corto': 'llistat parcial',
    'quejas.reloj.sinDatos': 'No s’han pogut llegir les queixes publicades.',
    'quejas.reloj.sinDatos.corto': 'sense dades',
    'quejas.mapa.cobertura':
      'El mapa situa {nPintadas} de les {nPublicadas} queixes publicades. Les altres no tenen barri al mapa: van arribar sense ubicació, o amb una que no cau en cap dels seus barris; el nucli urbà, per exemple, no en té.',
    'quejas.mapa.coberturaParcial':
      'El mapa situa {nPintadas} de les {nPublicadas} queixes publicades. El llistat publicat no coincideix amb el recompte del bot, així que no es pot saber quantes de les altres tenen barri.',
    'quejas.mapa.coberturaDesglose':
      'El mapa situa {nPintadas} de les {nPublicadas} queixes publicades. De les altres, sense barri: {nSinBarrio}; amb un barri que el mapa no té: {nDesconocidas}.',
    'quejas.estado.capturada': 'Arreplegant suports',
    'quejas.estado.apoyada_verificada': 'Verificada',
    'quejas.estado.registrada': 'Registrada en seu',
    'quejas.estado.notificada_10d': 'Justificant rebut',
    'quejas.estado.en_tramite': 'En tràmit',
    'quejas.estado.resuelta': 'Resolta',
    'quejas.estado.silencio_negativo': 'Silenci administratiu',
    'quejas.estado.escalada_sindic': 'Elevada al Síndic',
    'quejas.estado.cerrada_no_registrada': 'Tancada sense registrar',
    'quejas.categoria.via_publica': 'Via pública',
    'quejas.categoria.limpieza': 'Neteja',
    'quejas.categoria.zonas_verdes': 'Zones verdes',
    'quejas.categoria.alumbrado': 'Enllumenat',
    'quejas.categoria.trafico': 'Trànsit',
    'quejas.categoria.mobiliario_urbano': 'Mobiliari urbà',
    'quejas.categoria.ruido': 'Soroll',
    'quejas.categoria.agua_saneamiento': 'Aigua i sanejament',
    'quejas.categoria.transporte': 'Transport',
    'quejas.categoria.transparencia': 'Transparència',
    'quejas.categoria.urbanismo': 'Urbanisme',
    'quejas.categoria.accesibilidad': 'Accessibilitat',
    'quejas.categoria.seguridad': 'Seguretat',
    'quejas.categoria.cultura': 'Cultura',
    'quejas.categoria.educacion': 'Educació',
    'quejas.categoria.servicios_sociales': 'Serveis socials',
    'quejas.categoria.medio_ambiente': 'Medi ambient',
    'quejas.categoria.residuos': 'Residus',
    'quejas.categoria.comercio': 'Comerç',
    'quejas.categoria.fiestas': 'Festes',
    'quejas.categoria.vivienda': 'Habitatge',
    'quejas.categoria.agricultura': 'Agricultura',
    'quejas.categoria.mayores': 'Majors',
    'quejas.categoria.juventud': 'Joventut',
    'quejas.categoria.turismo': 'Turisme',
    'quejas.categoria.salud': 'Salut',
    'quejas.categoria.deportes': 'Esports',
    'quejas.categoria.igualdad': 'Igualtat',
    'quejas.categoria.bienestar_animal': 'Benestar animal',
    'quejas.categoria.otros': 'Altres',
    'quejas.detalle.volver': '← Feed de queixes',
    'quejas.detalle.eyebrow': 'Queixa ciutadana · {id}',
    'quejas.detalle.compartir': 'Queixa {id} · {categoria} · {estado}',
    'quejas.detalle.apoyos': '{n} suports',
    'quejas.detalle.responsable': 'Responsable polític',
    'quejas.detalle.texto.eyebrow': 'Text de la queixa',
    'quejas.detalle.texto.titulo':
      'Detall ciutadà (literal, llevat de les dades personals retirades)',
    'quejas.detalle.foto.eyebrow': 'Imatge adjunta',
    'quejas.detalle.foto.titulo': 'Foto ciutadana (anonimitzada)',
    'quejas.detalle.foto.alt': 'Imatge de la queixa anonimitzada automàticament',
    'quejas.detalle.foto.pie':
      '🔒 Imatge anonimitzada automàticament · cares i matrícules difuminades abans de publicar. Si la vas enviar tu i hi veus dades personals, escriu {olvidar} al bot per a retirar-la; si hi apareixes, demana que la retiren des de l’{aviso}.',
    'quejas.detalle.foto.avisoLegal': 'avís legal',
    'quejas.detalle.relacion.eyebrow': 'Relació per zona i matèria · no causal',
    'quejas.detalle.relacion.titulo': 'Possibles actuacions municipals relacionades',
    'quejas.detalle.relacion.nota':
      'Contractes municipals que coincideixen amb esta queixa en {zona} i/o {materia}. La coincidència {no} implica que el contracte resolga el problema — és una relació de context, no causal.',
    'quejas.detalle.relacion.zona': 'zona',
    'quejas.detalle.relacion.materia': 'matèria',
    'quejas.detalle.relacion.no': 'no',
    'quejas.detalle.relacion.pastilla':
      'Relació determinista i verificable — coincidència de zona i/o matèria',
    'quejas.detalle.relacion.verContrato': 'Veure el contracte a contrataciondelestado.es →',
    'quejas.detalle.relacion.adjudicado': 'Adjudicat el {fecha}',
    'quejas.detalle.reloj.eyebrow': 'Rellotge legal',
    'quejas.detalle.reloj.titulo': 'Termini LPACAP en curs',
    'quejas.detalle.reloj.registrada': 'Registrada',
    'quejas.detalle.reloj.plazoMaximo': 'Termini màxim',
    'quejas.detalle.reloj.meses': '{n} mesos',
    'quejas.detalle.reloj.mes': '1 mes',
    'quejas.detalle.reloj.restantes': 'Dies restants',
    'quejas.detalle.reloj.excedidos': 'Dies excedits',
    'quejas.detalle.reloj.ultimoDia': 'Últim dia',
    'quejas.detalle.reloj.prorrogado': 'prorrogat: el {dia} és inhàbil (art. 30.5 LPACAP)',
    'quejas.detalle.reloj.oPrimerHabil': '{dia} o el primer dia hàbil següent',
    'quejas.detalle.reloj.sinCalendario':
      "Falta el calendari de dies inhàbils de {anio}, i sense ell no se sap si l'últim dia es prorroga (art. 30.5 LPACAP). Fins que s'afegisca, este rellotge no compta els dies ni dona el termini per vençut.",
    'quejas.detalle.reloj.asiento': 'Assentament en seu',
    'quejas.detalle.historial.eyebrow': 'Fet i per fer',
    'quejas.detalle.historial.titulo': 'El camí d’aquesta queixa',
    'quejas.detalle.camino.ahora': 'Ara',
    'quejas.detalle.camino.pendiente': 'Pendent',
    'quejas.detalle.camino.apoyos.ahora': 'Arreplegant suports: en té {n} de {umbral}',
    'quejas.detalle.camino.apoyos.detalle':
      'Amb {umbral} suports passa a la llista que una persona voluntària presenta en el registre de l’Ajuntament, en lots setmanals.',
    'quejas.detalle.camino.registro': 'Entrada en el registre de l’Ajuntament',
    'quejas.detalle.camino.registro.ahora': 'Llesta per a presentar en el registre de l’Ajuntament',
    'quejas.detalle.camino.registro.detalle':
      'Des que entra en el registre corre el termini per a contestar.',
    'quejas.detalle.camino.respuesta': 'Contestació de l’Ajuntament',
    'quejas.detalle.camino.respuesta.detalle':
      'Té {acuse} dies per a justificar la recepció i {plazo} per a contestar, des del registre.',
    'quejas.detalle.camino.respuesta.detalle.transparencia':
      'Té {plazo} per a contestar, des del registre.',
    'quejas.detalle.camino.sindic': 'Si no contesta a temps: el Síndic de Greuges',
    'quejas.detalle.camino.sindic.ahora': 'Es pot acudir al Síndic de Greuges',
    'quejas.detalle.camino.sindic.detalle': 'És gratuït i no lleva altres recursos.',
    'quejas.detalle.camino.consell':
      'Si no contesta a temps: una reclamació al Consell de Transparència',
    'quejas.detalle.camino.consell.ahora': 'Es pot reclamar al Consell de Transparència',
    'quejas.detalle.camino.cerrada': 'Tancada sense presentar en el registre',
    'quejas.detalle.hito.capturada': 'Enviada al bot de CivicPulse',
    'quejas.detalle.hito.capturada.detalle': 'Per Telegram · barri {barrio}',
    'quejas.detalle.hito.verificada': 'Verificada per la comunitat',
    'quejas.detalle.hito.verificada.detalle':
      '{n} suports veïnals · llindar del lot setmanal assolit',
    'quejas.detalle.hito.registrada': 'Registrada en la seu electrònica',
    'quejas.detalle.hito.registrada.detalle':
      'Assentament {asiento} · inici del rellotge legal ({plazo})',
    'quejas.detalle.hito.silencio': 'Silenci administratiu negatiu',
    'quejas.detalle.hito.silencio.detalle': 'Termini legal vençut · art. 24 LPACAP',
    'quejas.detalle.hito.sindic': 'Elevada al Síndic de Greuges CV',
    'quejas.detalle.hito.sindic.detalle': 'Llei 2/2021 · resolucions públiques',
    'quejas.detalle.hito.resuelta': 'Resolta',
    'quejas.detalle.replica.eyebrow': 'Dret de rèplica oficial',
    'quejas.detalle.replica.titulo': 'Resposta de l’Ajuntament',
    'quejas.detalle.replica.fuente': 'Font primària →',
    'quejas.detalle.acciones.eyebrow': 'Accions',
    'quejas.detalle.acciones.titulo': 'Què pots fer?',
    'quejas.detalle.acciones.apoyar': 'Donar suport:',
    'quejas.detalle.acciones.apoyar.texto': 'escriu {comando} al xat del bot de Telegram.',
    'quejas.detalle.acciones.sindic': 'Presentar una queixa al Síndic:',
    'quejas.detalle.acciones.responder': 'Respondre com a responsable públic:',
    'quejas.detalle.acciones.responder.texto':
      'contacta amb la redacció tal com s’indica en {aviso}.',
    'quejas.detalle.noEncontrada.eyebrow': 'No trobada',
    'quejas.detalle.noEncontrada.titulo': 'Queixa {id}',
    'quejas.detalle.noEncontrada.texto':
      'Esta queixa no apareix en les dades publicades ara. Pot ser que s’haja arxivat o que l’identificador siga incorrecte.',
    'quejas.detalle.noEncontrada.volver': '← Tornar al feed públic',
    'dashboard.empty.title': 'El canal està obert, encara no hi ha queixes',

    'cambios.eyebrow': 'Esta setmana a Riba-roja',
    'cambios.title': 'Novetats',
    'cambios.intro':
      'El que ha canviat en els últims {dias} dies en les fonts que llegim: plens, contractes adjudicats, subvencions, el portal de participació, el canal de queixes i la premsa.',
    'cambios.ventana': '{n} dies',
    'cambios.kind.pleno': 'Ple municipal',
    'cambios.kind.licitacion': 'Contracte adjudicat',
    'cambios.kind.subvencion': 'Subvenció',
    'cambios.kind.participa': 'Participació ciutadana',
    'cambios.kind.queja': 'Queixa ciutadana',
    'cambios.kind.prensa': 'Premsa',
    'cambios.n.uno': '1 canvi',
    'cambios.n': '{n} canvis',
    'cambios.mas': 'I {n} més en esta finestra.',
    'cambios.total.uno': 'Total: 1 canvi · finestra de {dias} dies',
    'cambios.total': 'Total: {n} canvis · finestra de {dias} dies',
    'cambios.vacio':
      'No hi ha cap targeta per a mostrar en esta finestra. Prova d’ampliar-la a 14 o 30 dies.',
    'cambios.contrato.adjudicataria': 'Adjudicat a {nombre}',
    'importe.sinIva': '{importe} sense IVA',
    'importe.noPublicado': 'import no publicat',
    'cambios.contrato.tituloOficial': 'Títol oficial: {titulo}',
    'cambios.prensa.enSitios': 'En {n} llocs:',
    'cambios.compartir.queja': 'Queixa {id} · {categoria}',
    'cambios.sesion.ordinario': 'Sessió ordinària',
    'cambios.sesion.extraordinario': 'Sessió extraordinària',
    'cambios.sesion.urgente': 'Sessió urgent',
    'cambios.sesion.municipal': 'Sessió municipal',
    'cambios.frase.titulo': 'En una frase',
    'cambios.frase.hechos': 'En els últims {dias} dies, l’Ajuntament {lista}.',
    'cambios.frase.hecho.pleno.uno': 'va celebrar 1 ple',
    'cambios.frase.hecho.pleno': 'va celebrar {n} plens',
    'cambios.frase.hecho.licitacion.uno': 'va adjudicar 1 contracte',
    'cambios.frase.hecho.licitacion': 'va adjudicar {n} contractes',
    'cambios.frase.hecho.subvencion.uno': 'va obrir 1 convocatòria de subvencions',
    'cambios.frase.hecho.subvencion': 'va obrir {n} convocatòries de subvencions',
    'cambios.frase.hecho.participa.uno': 'va publicar 1 entrada en el seu portal de participació',
    'cambios.frase.hecho.participa': 'va publicar {n} entrades en el seu portal de participació',
    'cambios.frase.noConsta': 'No hi consta {lista} en els últims {dias} dies.',
    'cambios.frase.ni': ' ni ',
    'cambios.frase.ninguno.pleno': 'cap ple',
    'cambios.frase.ninguno.licitacion': 'cap contracte adjudicat',
    'cambios.frase.ninguno.subvencion': 'cap convocatòria municipal de subvencions',
    'cambios.frase.ninguno.participa': 'cap entrada en el portal de participació',
    'cambios.frase.sinDatos': 'Sense dades de {fuente} des del {fecha}.',
    'cambios.frase.sinDatos.nunca': 'No s’han pogut llegir les dades de {fuente}.',
    'cambios.frase.fuente.pleno': 'plens',
    'cambios.frase.fuente.licitacion': 'contractes',
    'cambios.frase.fuente.subvencion': 'subvencions',
    'cambios.frase.fuente.participa': 'participació',
    'cambios.frase.fuente.queja': 'queixes',
    'cambios.frase.fuente.prensa': 'premsa',
    'cambios.frase.quejas.ninguna':
      'En el canal de queixes de CivicPulse no n’hi ha cap d’enviada en estos dies.',
    'cambios.frase.quejas.una':
      'En el canal de queixes de CivicPulse n’hi ha 1 d’enviada en estos dies.',
    'cambios.frase.quejas':
      'En el canal de queixes de CivicPulse n’hi ha {n} d’enviades en estos dies.',
    'cambios.frase.prensa.ninguna': 'Cap notícia que mencione Riba-roja en estos dies.',
    'cambios.frase.prensa.una': 'Hi ha 1 notícia que menciona Riba-roja.',
    'cambios.frase.prensa': 'Hi ha {n} notícies que mencionen Riba-roja.',
    'cambios.frase.prensa.municipal.una': ' Una és del web de l’Ajuntament.',
    'cambios.frase.prensa.municipal': ' {n} són del web de l’Ajuntament.',

    'cargos.detalle.notFound': 'Regidor/a no trobat/da.',
    'hallazgo.volver': '← Totes les troballes',
    'hallazgo.cabecera.automatica': 'Redacció automàtica',
    'hallazgo.cabecera.editorial': 'Verificació editorial',
    'hallazgo.noEncontrado': 'Troballa no trobada',
    'hallazgo.noEncontradoTexto':
      'Aquest enllaç no correspon a cap troballa publicada ni retirada.',
    'hallazgo.retirado': 'Troballa retirada',
    'hallazgo.retiradoTexto':
      'Es va publicar i després es va retirar. No es reprodueix el que deia: en queda l’empremta de la retirada, amb el motiu.',
    'hallazgo.errorCarga': 'No s’han pogut carregar les troballes',
    'hallazgo.metodologia': 'Com es redacten i es corregeixen les troballes',
    'hallazgos.area.filtered': 'Filtrat per àrea',
    'hallazgos.area.clear': 'veure tots',
    'hallazgos.area.note':
      "Troballes les declaracions de les quals es classifiquen en esta àrea. L'atribució de cada troballa és al GRUP polític que va parlar, mai a una persona concreta.",
    'hallazgos.lista.cabecera.automatica': 'Redacció automàtica · {maquina} de {total}',
    'hallazgos.lista.titulo': 'Troballes sobre declaracions en ple',
    'hallazgos.lista.intro':
      'Cada troballa pren una o més afirmacions literals d’un ple i les situa en el seu context documental (contractes, subvencions, pressupost, promeses). Fins a l’agost de 2026 les redactava un procés automàtic amb regles fixes, llevat de les que porten la firma d’una persona; des del novembre eixe procés ja no funciona, i una de nova la signa una persona; el peu de cada fitxa diu qui la va editar, i un nom com «auto-curation-v1» significa que el text el va escriure una màquina. Cada fitxa llista els documents amb què s’ha acarat —ho corroboren o no— i dona dret de rèplica literal al grup afectat.',
    'hallazgos.lista.eficiencia':
      'Esta pàgina verifica **declaracions en ple**. Les troballes sobre **quant costa cada servei** —que no citen ningú perquè no les va dir ningú: ixen de les xifres que l’ajuntament remet al ministeri— es publiquen al costat de les dades de què ixen, en {enlace}.',
    'hallazgos.lista.eficiencia.enlace': 'eficiència',
    'hallazgos.lista.cifra.total': 'Total de troballes',
    'hallazgos.lista.cifra.critical': 'Crítiques',
    'hallazgos.lista.cifra.notable': 'Rellevants',
    'hallazgos.lista.cifra.informational': 'Informatives',
    'hallazgos.lista.filtro.severidad': 'Gravetat',
    'hallazgos.lista.filtro.todas': 'totes',
    'hallazgos.lista.filtro.grupo': 'Grup',
    'hallazgos.lista.filtro.todos': 'tots',
    'hallazgos.lista.filtro.pleno': 'Ple',
    'hallazgos.lista.vacia':
      'Encara no hi ha troballes editorials publicades. El flux de curació és: extraure declaracions → verificar-les contra dades → promoure-les a troballa.',
    'hallazgos.lista.ninguno': 'Cap no coincideix amb els filtres actuals.',
    'hallazgos.lista.pleno': 'Ple · {fecha}',
    'hallazgos.lista.retirados.titulo': 'Troballes retirades · {n}',
    'hallazgos.lista.retirados.texto':
      'Publicades i després retirades. No es reprodueix el que deien: cadascuna es va retirar pel que deia —el seu motiu va davall de la seua empremta—, així que republicar el text ací tornaria a la web exactament allò que la retirada lleva. En queda l’empremta — {sha256} de l’original, per si algú en conserva una còpia i vol comprovar que coincideix.',
    'hallazgos.lista.como.titulo': 'Com s’escriu una troballa.',
    'hallazgos.lista.como.texto':
      'Fins a l’agost de 2026, un procés automàtic agrupava les afirmacions extretes de les transcripcions del ple, les acarava amb la base documental municipal i redactava el títol i el resum amb regles fixes{cuantas}. Eixe procés ja no funciona: una troballa nova l’escriu i la signa una persona. El peu de cada fitxa diu qui la va editar, i un nom com «auto-curation-v1» significa que el text el va escriure una màquina, no una persona. Els grups afectats poden respondre amb una cita literal per la {enlace}.',
    'hallazgos.lista.como.cuantas':
      ': de les {total} publicades, **{maquina} les signa una màquina**',
    'hallazgos.lista.como.enlace': 'via de rectificació',
    'hallazgos.lista.como.metodologia': 'Llegiu la metodologia →',
    'hallazgos.lista.transcripciones':
      '**Cites i transcripcions.** Diverses sessions es van transcriure una segona vegada amb un motor millor. Dels {quotes} literals publicats ací, **{enVigente}** apareixen en la transcripció vigent de la seua sessió; **{soloEnSustituida}** només en la que es va substituir, i {sinDeterminar} no es poden situar en cap de les dues{dudosas}. Tots, llevat dels {enVigente} primers, porten la seua marca al costat. No reescrivim cap cita pel nostre compte. {enlace}',
    'hallazgos.lista.transcripciones.dudosas':
      '; uns altres **{n}** són de sessions la transcripció vigent de les quals és defectuosa',
    'hallazgos.lista.transcripciones.enlace': 'Què vol dir cada marca →',
    'hallazgos.lista.contraste':
      '**Cites i dades municipals.** Les afirmacions que sostenen estes cites s’acaren automàticament amb les dades de l’ajuntament. De les {citasConClaim} d’ací, l’acarament va trobar alguna dada sobre **{shown}**; per a **{toggle}** no va trobar res que les confirme ni que les desmentisca, i unes altres **{hidden}** són acusacions públiques sense eixe contrast, que en {enlace} no es publiquen. Porten la seua marca al costat: que una acusació no tinga contrast no la declara falsa, i per si sol no retira res.',
    'hallazgos.lista.contraste.registro': 'el registre de declaracions',
    'hallazgos.lista.contraste.retiradas':
      'El que sí que s’ha retirat és a dalt, en les **{n}** fitxes que es van quedar sense cap cita publicable.',
    'hallazgos.lista.contraste.enlace': 'Per què es publiquen ací →',
    'findings.refs.crossChecked': 'Documents acarats',
    'findings.refs.crossChecked.nota':
      'Aquests documents es van acarar amb les cites: ser a la llista no diu que les confirmen.',
    'findings.refs.provenance': 'Procedència de les cites',
    'findings.refs.contradiction': 'Documents que contradiuen',
    'findings.refs.ficha': 'fitxa {ficha}',
    'findings.refs.date.award': 'adjudicació',
    'findings.refs.date.formalized': 'formalització',
    'findings.refs.date.start': 'inici',
    'findings.refs.date.opened': "obertura d'ofertes",
    'findings.refs.date.submission': 'termini de presentació',
    'findings.refs.date.session': 'sessió',
    'findings.refs.date.none': 'sense data publicada',
    'findings.refs.date.noneTitle':
      "El registre públic d'este document no publica cap data utilitzable. No vol dir que siga recent.",
    'findings.refs.status.cancelled': 'sense contracte',
    'findings.refs.status.cancelledTitle':
      "El procediment va acabar sense contracte: es va anul·lar, se'n va desistir o va quedar desert. L'ajuntament no el va arribar a signar.",
    'findings.refs.status.committed': 'adjudicat',
    'findings.refs.status.committedTitle':
      'El registre publica este expedient com a adjudicat o formalitzat: hi ha contracte.',
    'findings.refs.status.in-flight': 'en licitació',
    'findings.refs.status.in-flightTitle':
      "L'expedient continua en marxa: publicat, en avaluació o amb adjudicació només provisional. Encara no hi ha contracte ferm.",
    'findings.refs.status.none': 'sense estat',
    'findings.refs.status.noneTitle':
      "El registre públic d'este document no publica cap estat utilitzable. No vol dir que s'anul·lara ni que se signara.",
    'findings.citas.cita': 'Cita',
    'findings.citas.lista': '{inicio} i {ultima}',
    'findings.citas.rotulo.una': 'Cita {lista}',
    'findings.citas.rotulo.varias': 'Cites {lista}',
    'findings.citas.sujeto.una': 'la cita {lista}',
    'findings.citas.sujeto.varias': 'les cites {lista}',
    'findings.citas.deLaFicha': '{citas} de la fitxa {ficha}',
    'findings.citas.sinAtribuir': 'sense atribuir',
    'findings.citas.retenida.rotulo': 'Literal retingut',
    'findings.citas.retenida.estaCita': 'esta cita',
    'findings.citas.retenida.laFicha': 'La fitxa',
    'findings.citas.retenida.laFichaDe': 'La fitxa {ficha}',
    'findings.citas.retenida.pie':
      '{cual} és una acusació que el verificador no ha pogut contrastar amb cap registre municipal, així que la fitxa no en reprodueix el literal, i la mateixa porta la reté en el registre de declaracions. No diem que siga falsa: diem que no consta.',
    'findings.citas.retenida.atribuye': '{laFicha} atribueix {cual} a {grupo}.',
    'findings.citas.retenida.sinGrupo': '{laFicha} no atribueix {cual} a cap grup.',
    'findings.citas.procedencia.sustituida.chip': 'no consta en la transcripció revisada',
    'findings.citas.procedencia.sustituida.title':
      'La sessió es va transcriure de nou amb un motor millor i estes paraules no apareixen en el text nou.',
    'findings.citas.procedencia.sustituida.nota.una':
      'Sessió retranscrita amb un motor millor. {sujeto} consta en la transcripció anterior i no en la vigent, que no té menys paraules: la literalitat entre cometes és la del primer transcriptor i no està confirmada contra el millor text disponible. Tornar-la a ancorar és feina d’una persona; ací no es reescriu sola.',
    'findings.citas.procedencia.sustituida.nota.varias':
      'Sessió retranscrita amb un motor millor. {sujeto} consten en la transcripció anterior i no en la vigent, que no té menys paraules: la literalitat entre cometes és la del primer transcriptor i no està confirmada contra el millor text disponible. Tornar-la a ancorar és feina d’una persona; ací no es reescriu sola.',
    'findings.citas.procedencia.sinDeterminar.chip': 'no ho hem pogut comprovar',
    'findings.citas.procedencia.sinDeterminar.title':
      'No podem dir si estes paraules van canviar en tornar a transcriure o si el tram no està cobert.',
    'findings.citas.procedencia.sinDeterminar.nota':
      'La transcripció vigent d’esta sessió és més curta que la que va substituir, així que l’absència de les paraules de {sujeto} pot deure’s al canvi de motor o a un tram que la nova passada no cobreix. No afirmem cap de les dues coses.',
    'findings.citas.procedencia.dudosa.chip': 'transcripció defectuosa',
    'findings.citas.procedencia.dudosa.title':
      'La transcripció vigent d’esta sessió no supera la nostra comprovació de qualitat: cal tornar-la a transcriure.',
    'findings.citas.procedencia.dudosa.nota.una':
      'La transcripció vigent d’esta sessió no supera la nostra comprovació de qualitat: el text mostra errors del motor que la va produir, com ara frases repetides que ningú no va dir o passatges traduïts a una altra llengua. {sujeto} no s’hi pot acarar: que les paraules hi apareguen o no no confirma la literalitat entre cometes. Cal tornar a transcriure la sessió; no reescrivim la cita pel nostre compte. La marca parla del text, no de qui va parlar.',
    'findings.citas.procedencia.dudosa.nota.varias':
      'La transcripció vigent d’esta sessió no supera la nostra comprovació de qualitat: el text mostra errors del motor que la va produir, com ara frases repetides que ningú no va dir o passatges traduïts a una altra llengua. {sujeto} no s’hi poden acarar: que les paraules hi apareguen o no no confirma la literalitat entre cometes. Cal tornar a transcriure la sessió; no reescrivim les cites pel nostre compte. La marca parla del text, no de qui va parlar.',
    'findings.citas.procedencia.enlace': 'Com es comprova una cita →',
    'findings.citas.contraste.lead.una':
      '{citas} es va acarar automàticament amb la base documental municipal —la contractació des de 2017, les subvencions i les promeses publicades— i no va aparéixer cap dada que la confirme ni que la desmentisca. Això no la fa falsa: vol dir que no ho sabem — i sobre fets anteriors a eixa cobertura, que no podíem saber-ho.',
    'findings.citas.contraste.lead.varias':
      '{citas} es van acarar automàticament amb la base documental municipal —la contractació des de 2017, les subvencions i les promeses publicades— i no va aparéixer cap dada que les confirme ni que les desmentisca. Això no les fa falses: vol dir que no ho sabem — i sobre fets anteriors a eixa cobertura, que no podíem saber-ho.',
    'findings.citas.contraste.toggle.chip': 'sense contrast en les dades',
    'findings.citas.contraste.toggle.title':
      'El verificador no va trobar cap dada municipal que confirme ni desmentisca el que s’afirma ací.',
    'findings.citas.contraste.toggle.nota.una':
      'no és una acusació; en el registre de declaracions del ple ix publicada amb esta mateixa etiqueta.',
    'findings.citas.contraste.toggle.nota.varias':
      'no són acusacions; en el registre de declaracions del ple ixen publicades amb esta mateixa etiqueta.',
    'findings.citas.contraste.hidden.chip': 'acusació no contrastada',
    'findings.citas.contraste.hidden.title':
      'És una acusació pública que el verificador no va poder contrastar amb cap dada municipal. No diem que siga falsa.',
    'findings.citas.contraste.enlace': 'Què vol dir que una cita quede sense contrast →',
    'findings.citas.acusacion.laFicha': 'la fitxa',
    'findings.citas.acusacion.laFichaDe': 'la fitxa {ficha}',
    'findings.citas.acusacion.huecos.sinCitas':
      'ni en la cita, on queda a la vista el buit «{rotulo}» amb el seu motiu',
    'findings.citas.acusacion.huecos.una':
      'ni en {sujeto}, on queda a la vista el seu buit «{rotulo}» amb el seu motiu',
    'findings.citas.acusacion.huecos.varias':
      'ni en {sujeto}, on queden a la vista els seus buits «{rotulo}» amb el seu motiu',
    'findings.citas.acusacion.base.una':
      'és una acusació pública que el verificador no ha pogut contrastar. La mateixa porta que la reté en el registre de declaracions del ple la reté ací: {laFicha} no en reprodueix el literal —{huecos}, ni en el seu registre de correccions, ni en les dades de la fitxa que servix este lloc—',
    'findings.citas.acusacion.base.varias':
      'són acusacions públiques que el verificador no ha pogut contrastar. La mateixa porta que les reté en el registre de declaracions del ple les reté ací: {laFicha} no en reprodueix els literals —{huecos}, ni en el seu registre de correccions, ni en les dades de la fitxa que servix este lloc—',
    'findings.citas.acusacion.cierre.una':
      'Es reté la cita, no el que es va dir: la transcripció completa de la sessió continua publicada.',
    'findings.citas.acusacion.cierre.varias':
      'Es retenen les cites, no el que es va dir: la transcripció completa de la sessió continua publicada.',
    'findings.citas.acusacion.sinEditor':
      '{base}; el peu de la fitxa diu qui la va editar. {cierre}',
    'findings.citas.acusacion.maquina':
      '{base}, i la fitxa la va editar un procés automàtic ({quien}): és el més habitual en esta pàgina —quasi totes les fitxes les va redactar el mateix procés—, no una excepció decidida per a este cas. {cierre}',
    'findings.citas.acusacion.persona': '{base}, i la fitxa la va editar {quien}. {cierre}',
    'cargos.detalle.actividad.eyebrow': 'Activitat de les seues àrees',
    'cargos.detalle.actividad.title': "Què s'ha debatut i verificat a les seues regidories",
    'cargos.detalle.actividad.intro':
      "Xifres de les àrees que dirigeix, no de la persona. Les votacions es registren per grup polític i les declaracions s'atribueixen al grup que va parlar, mai a un regidor concret: per això s'enllacen ací en lloc de mostrar-se sota la seua fitxa.",
    'cargos.detalle.actividad.votos.uno': 'votació',
    'cargos.detalle.actividad.votos.varios': 'votacions',
    'cargos.detalle.actividad.declaraciones.uno': 'declaració acarada',
    'cargos.detalle.actividad.declaraciones.varios': 'declaracions acarades',
    'cargos.detalle.actividad.hallazgos': "troballes de l'àrea →",
    'datos.boe.eyebrow': "Butlletí Oficial de l'Estat",
    'datos.boe.intro':
      "Actes de l'Estat que anomenen Riba-roja: convenis, expropiacions, resolucions de personal o subvencions nominatives que cap font municipal publica.",
    'datos.boe.empty':
      'Sense entrades en els últims 30 dies. El rastreig cobrix només eixe període, així que això significa "res publicat este mes", no "res mai".',
    'presupuesto.ted.eyebrow': 'Contractes sobre el llindar europeu · TED',
    'presupuesto.ted.notices': 'anuncis',
    'presupuesto.ted.valued': 'amb import declarat',
    'presupuesto.ted.intro':
      "Anuncis de l'Ajuntament al Diari Oficial de la UE: els contractes que superen el llindar europeu, entre ells línies NextGenerationEU i de reconstrucció per la DANA. Complementa el feed de PLACSP, que de vegades els publica més tard.",
    'presupuesto.ted.concentracion':
      "No és un volum repartit: el major anunci s'emporta el {pct} % del total ({importe}), perquè una concessió s'adjudica per tot el seu termini d'una vegada.",
    'presupuesto.ted.note':
      "TED no publica títol descriptiu per a estos anuncis —el número ÉS l'identificador—, així que cada fila enllaça a l'original. El símbol ≈ marca els anuncis sense data exacta: l'any es recupera del número de publicació i no s'inventa un dia.",
    'presupuesto.eyebrow': 'Hisenda pública · exercici {year} · aprovat i executat',
    'presupuesto.eyebrow.aprobado': 'Hisenda pública · exercici {year} · CONPREL',
    'presupuesto.title': 'Pressupost municipal {year}',
    'presupuesto.title.sinAnio': 'Pressupost municipal',
    'presupuesto.loading': 'Carregant dades reals de MinHac (CONPREL)…',
    'presupuesto.error': "No s'ha pogut carregar el pressupost real.",
    'presupuesto.gasto.eyebrow': 'Contractació municipal · {periodo} · Gobierto/PLACSP',
    'presupuesto.gasto.eyebrow.sinPeriodo': 'Contractació municipal · Gobierto/PLACSP',
    'presupuesto.gasto.titulo': 'On van els diners dels contractes?',
    'presupuesto.gasto.adjudicadoSinIva': 'adjudicat sense IVA',
    'presupuesto.gasto.ejercicios': '{n} exercicis, no un any',
    'presupuesto.gasto.intro.total': 'El total de dalt és {todo}:',
    'presupuesto.gasto.intro.todo': 'tot el que s’ha adjudicat en contractes, no només obres',
    'presupuesto.gasto.intro.obrasPct': 'les obres són el {pct} %',
    'presupuesto.gasto.intro.grueso': 'la major part',
    'presupuesto.gasto.intro.resto':
      'i la resta són serveis d’àmbit municipal, subministraments i altres —el desglossament complet és a «{pestana}».',
    'presupuesto.gasto.intro.periodo':
      'I és de {periodo}, no d’un sol exercici: posat sense període al costat d’un pressupost anual es llig molt més gran del que és.',
    'presupuesto.gasto.intro.noRepartido': 'No és un volum repartit:',
    'presupuesto.gasto.intro.mayorConcesion':
      'el contracte més gran —una concessió de {importe}— s’emporta ell sol el {pct} % del total, perquè una concessió s’adjudica per tot el seu termini d’una vegada.',
    'presupuesto.gasto.intro.mayor':
      'el contracte més gran —{importe}— s’emporta ell sol el {pct} % del total.',
    'presupuesto.gasto.intro.situados':
      'Només se situen els contractes el títol dels quals anomena una zona, i ací sí que predominen les obres ({pct} %). Mida del cercle = € adjudicat a la zona · ambre quan la meitat o més és recuperació DANA.',
    'presupuesto.gasto.intro.situadosSinPct':
      'Només se situen els contractes el títol dels quals anomena una zona. Mida del cercle = € adjudicat a la zona · ambre quan la meitat o més és recuperació DANA.',
    'presupuesto.gasto.soloDana': 'Només DANA',
    'presupuesto.gasto.pestana.explorar': 'Explorar contractes',
    'presupuesto.gasto.pestana.contratistas': 'Qui rep els diners?',
    'presupuesto.gasto.pestana.tipos': 'Tipus de contracte',
    'presupuesto.gasto.pestanas.aria': 'Vistes dels contractes',
    'presupuesto.gasto.mapa.aria': 'Mapa interactiu dels contractes municipals per zona',
    'presupuesto.gasto.mapa.ariaVacio': 'Mapa dels contractes municipals per zona',
    'presupuesto.gasto.mapa.vacio':
      'Encara no hi ha contractes situables en el període seleccionat.',
    'presupuesto.gasto.contratos.uno': '{n} contracte',
    'presupuesto.gasto.contratos.varios': '{n} contractes',
    'presupuesto.gasto.tiempo.reproducir': 'Reproduir la línia de temps',
    'presupuesto.gasto.tiempo.pausar': 'Pausar la línia de temps',
    'presupuesto.gasto.tiempo.aria': 'Línia de temps dels contractes situats',
    'presupuesto.gasto.cobertura.conPeriodo':
      'Dels {total} adjudicats en contractes (sense IVA) {periodo} —la suma acumulada de {n} exercicis, no d’un any—, {situado} ({pct}%) es poden situar al mapa.',
    'presupuesto.gasto.cobertura.sinPeriodo':
      'Dels {total} adjudicats en contractes (sense IVA), {situado} ({pct}%) es poden situar al mapa.',
    'presupuesto.gasto.cobertura.aLoLargo': 'al llarg de {periodo}',
    'presupuesto.gasto.cobertura.resto':
      'La resta d’eixe import adjudicat són contractes el títol dels quals no anomena cap zona (serveis, subministraments i obres sense lloc citat): no s’inventa una ubicació. Un contracte que cita dues zones suma en totes dues, però compta una sola vegada ací.',
    'presupuesto.gasto.zona.todas': '← totes les zones',
    'presupuesto.gasto.buscar': 'Cerca un contracte o una empresa…',
    'presupuesto.gasto.filtro.zona': 'Filtrar per zona',
    'presupuesto.gasto.filtro.zonas': 'Totes les zones',
    'presupuesto.gasto.filtro.tipo': 'Filtrar per tipus',
    'presupuesto.gasto.filtro.tipos': 'Tots els tipus',
    'presupuesto.gasto.resultado.uno': 'resultat',
    'presupuesto.gasto.resultado.varios': 'resultats',
    'presupuesto.gasto.resultado.pagina': '{desde}–{hasta}, pàgina {pagina} de {paginas}',
    'presupuesto.gasto.comprometido': 'són diners compromesos (adjudicats o formalitzats).',
    'presupuesto.gasto.sinAdjudicacion': 'import de licitació',
    'contrato.corregido': 'Estat corregit: el registre municipal el publica com',
    'contrato.corregido.fuente': 'veure la Plataforma de Contractació',
    'presupuesto.gasto.fueraDeCifras.uno':
      'L’altre consta en el registre públic però no compta en les xifres de dalt:',
    'presupuesto.gasto.fueraDeCifras.varios':
      'Els altres {n} consten en el registre públic però no compten en les xifres de dalt:',
    'presupuesto.gasto.listado': 'llistat de contractes',
    'presupuesto.gasto.razonesSociales': '{n} raons socials',
    'presupuesto.gasto.contratistas.resumen':
      'Les cinc primeres sumen {n} de cada 100 €, i la major, ella sola, {mayor}. En total són {total} adjudicataris.',
    'presupuesto.gasto.contratistas.adjudicado': 'És allò adjudicat, no allò pagat.',
    'presupuesto.gasto.contratistas.ventas':
      'Inclou {n} vendes de parcel·les, en què l’Ajuntament cobra en lloc de pagar.',
    'presupuesto.gasto.contratistas.compra': 'va comprar a l’Ajuntament: va pagar, no va cobrar',
    'presupuesto.gasto.dana': 'Recuperació DANA ≈ {pct}% de l’import adjudicat.',
    'presupuesto.subvenciones.eyebrow': 'BDNS · {municipales} convocatòries municipals',
    'presupuesto.subvenciones.eyebrow.recibidas': ' · {n} concessions a l’Ajuntament',
    'presupuesto.subvenciones.recibidas.titulo': 'Concedides a l’Ajuntament',
    'presupuesto.subvenciones.recibidas.texto':
      '{n} concessions al NIF de l’Ajuntament (P4621600H){span}, en {conv} convocatòries: {importe} concedits. És el que s’ha concedit; els pagaments són un altre registre de la BDNS, i una convocatòria pot donar diverses concessions. La BDNS no torna pel NIF concessions anteriors a {desde}. Les més recents:',
    'presupuesto.subvenciones.titulo': 'Subvencions · Base Nacional',
    'presupuesto.subvenciones.fuente': 'Dades reals de MinHac BDNS · pap.hacienda.gob.es',
    'presupuesto.obras.eyebrow': 'Urbanisme · infraestructures',
    'presupuesto.obras.titulo': 'Obres d’infraestructura · fitxes municipals 2019–2024',
    'presupuesto.obras.intro':
      '{n} obres publicades per l’Ajuntament en fitxes oficials: {renove} actuacions del Pla RENOVE d’adequació de vials (executades 2023–2024) i {feder} obres de 2019–2020 cofinançades amb el FEDER de la Comunitat Valenciana 2014–2020.',
    'presupuesto.obras.intro.soloFeder':
      '{n} obres publicades per l’Ajuntament en fitxes oficials: {feder} obres de 2019–2020 cofinançades amb el FEDER de la Comunitat Valenciana 2014–2020.',
    'presupuesto.obras.ultimas': 'Últimes fitxes publicades: febr. 2024',
    'presupuesto.obras.ejecutadas': 'obres ja executades · no reflecteix obres posteriors',
    'presupuesto.obras.renove': 'Pla RENOVE',
    'presupuesto.obras.baja': 'baixa',
    'presupuesto.obras.adj': 'adjudicat',
    'presupuesto.obras.previsto': 'previst',
    'presupuesto.obras.meses': '{n} mesos',
    'presupuesto.obras.inicio': 'inici {fecha}',
    'presupuesto.obras.ejecucion': 'execució {fecha}',
    'presupuesto.obras.verFicha': 'Veure la fitxa ↗',
    'presupuesto.obras.fuente':
      'Font: Ajuntament de Riba-roja de Túria — Portal de Transparència («obras de infraestructuras en curso») i pàgina del Pla RENOVE d’adequació de vials.',
    'presupuesto.obras.listado': 'llistat d’obres',
    'presupuesto.menores.eyebrow': 'Contractació · via directa',
    'presupuesto.menores.titulo': 'Contractes menors: {n} de {total}, {importe}',
    'presupuesto.menores.intro':
      'El contracte menor s’adjudica {sinLicitacion}. Són el {pct} % dels contractes adjudicats o signats i{importe}: molts expedients i poca part dels diners.',
    'presupuesto.menores.intro.sinLicitacion': 'sense licitació ni publicitat prèvia',
    'presupuesto.menores.intro.importe': 'el {pct} % de l’import',
    'presupuesto.menores.peso':
      'Eixe segon percentatge depén molt del denominador — una sola concessió de {importe}, adjudicada d’una vegada per tot el seu termini, és el {cuota} % de tot el que s’ha contractat; si s’aparta, els menors serien el {sin} %.',
    'presupuesto.menores.iva':
      'Totes les xifres van {sinIva}, perquè així defineix el sostre l’art. 118 de la Llei 9/2017 —{obras} en obres, {servicios} en serveis i subministraments.',
    'presupuesto.menores.iva.sinIva': 'sense IVA',
    'presupuesto.menores.sobreTecho': '{n} per damunt del sostre de l’art. 118',
    'presupuesto.menores.frente': 'enfront de',
    'presupuesto.menores.marca':
      'La marca «contracte menor» la posa el portal de contractació, no nosaltres, i una etiqueta equivocada en origen s’assembla exactament a un incompliment. Açò mesura la distància al límit legal i la publica; anomenar-ho infracció és un pas que no fa un programa.',
    'presupuesto.menores.sinTecho': '{n} sense sostre declarat per al seu tipus de contracte',
    'presupuesto.menores.sinImporte': '{n} sense import net publicat',
    'presupuesto.menores.sinComparar':
      '{lista}: no es comparen amb el límit, en compte de donar-los per dins.',
    'presupuesto.menores.anulados':
      'Altres {n} venien marcats com a menors i no van arribar a contracte —van quedar deserts o es va desfer l’adjudicació—: no compten com a despesa ni se’ls mesura el sostre.',
    'presupuesto.menores.norma': 'Llei 9/2017, art. 118',
    'presupuesto.deuda.titular.igual': 'Sense canvis en {anio}',
    'presupuesto.deuda.titular.sube': 'Puja en {anio}',
    'presupuesto.deuda.titular.baja': 'Baixa en {anio}',
    'presupuesto.deuda.titular.sigueSubiendo': 'Puja per {ordinal} any seguit',
    'presupuesto.deuda.titular.sigueBajando': 'Baixa per {ordinal} any seguit',
    'presupuesto.deuda.titular.subioYBaja': 'Va pujar en {anterior} i en {anio} baixa',
    'presupuesto.deuda.titular.bajoYSube': 'Va baixar en {anterior} i en {anio} torna a pujar',
    'presupuesto.deuda.titular.subioAniosYBaja':
      'Va pujar {cardinal} anys seguits, i en {anio} baixa',
    'presupuesto.deuda.titular.bajoAniosYSube':
      'Va baixar {cardinal} anys seguits, i en {anio} torna a pujar',
    'presupuesto.deuda.ordinal.2': 'segon',
    'presupuesto.deuda.ordinal.3': 'tercer',
    'presupuesto.deuda.ordinal.4': 'quart',
    'presupuesto.deuda.ordinal.5': 'cinqué',
    'presupuesto.deuda.ordinal.6': 'sisé',
    'presupuesto.deuda.ordinal.7': 'seté',
    'presupuesto.deuda.ordinal.otro': '{n}é',
    'presupuesto.deuda.cardinal.2': 'dos',
    'presupuesto.deuda.cardinal.3': 'tres',
    'presupuesto.deuda.cardinal.4': 'quatre',
    'presupuesto.deuda.cardinal.5': 'cinc',
    'presupuesto.deuda.cardinal.6': 'sis',
    'presupuesto.deuda.cardinal.7': 'set',
    'presupuesto.deuda.cardinal.otro': '{n}',
    'presupuesto.lede':
      "L'ajuntament va obrir l'any amb {inicial} de crèdit, el va ampliar en {mod} durant l'exercici —un {pct} % més— i va executar {ejecutado}.",
    'presupuesto.lede.dominanteCero':
      " Quasi tota l'ampliació, el {cuota} %, va anar a {capitulo}, un capítol que havia començat en zero.",
    'presupuesto.lede.dominanteCeroDiscrepan':
      " Quasi tota l'ampliació, el {cuota} %, va anar a {capitulo}, que l'estat d'execució del propi Ajuntament obri en zero i el pressupost que es va remetre a CONPREL amb {conprel}.",
    'presupuesto.lede.dominanteCeroSinConprel':
      " Quasi tota l'ampliació, el {cuota} %, va anar a {capitulo}, que l'estat d'execució del propi Ajuntament obri en zero i del qual el pressupost que es va remetre a CONPREL no porta xifra.",
    'presupuesto.lede.dominanteCeroSinContraste':
      " Quasi tota l'ampliació, el {cuota} %, va anar a {capitulo}, que l'estat d'execució del propi Ajuntament obri en zero.",
    'presupuesto.lede.dominante': " Quasi tota l'ampliació, el {cuota} %, va anar a {capitulo}.",
    'presupuesto.lede.soloAprobado':
      "El pressupost aprovat per a {year} segons el Ministeri d'Hisenda és de {gastos} de despeses. L'executat apareix més avall quan l'Ajuntament publica el seu estat d'execució.",
    'presupuesto.lede.sinCuadre':
      "El pressupost aprovat per a {year} segons el Ministeri d'Hisenda és de {gastos} de despeses. L'estat d'execució que publica el propi Ajuntament no quadra amb si mateix este exercici: les seues quatre magnituds van més avall, una a una i sense sumar-les per ell.",
    'presupuesto.lede.soloAprobado.sinTotal':
      "CONPREL, la font del Ministeri d'Hisenda, no porta el total de despeses aprovat per a {year}. L'executat apareix més avall quan l'Ajuntament publica el seu estat d'execució.",
    'presupuesto.lede.sinCuadre.sinTotal':
      "CONPREL, la font del Ministeri d'Hisenda, no porta el total de despeses aprovat per a {year}. L'estat d'execució que publica el propi Ajuntament no quadra amb si mateix este exercici: les seues quatre magnituds van més avall, una a una i sense sumar-les per ell.",
    'presupuesto.tres':
      "Esta pàgina distingix en tot moment tres coses que solen confondre's: l'**aprovat**, el **definitiu** després de modificacions i l'**executat**.",
    'presupuesto.tres.link': 'Com es lligen els tres ↓',
    'presupuesto.meta':
      '{gastos} de despeses aprovades per a {year} segons CONPREL · {porHab} per habitant · {hab} habitants · actualitzat {fecha}',
    'presupuesto.meta.sinTotal':
      'CONPREL no porta el total de despeses aprovades per a {year} · {hab} habitants · actualitzat {fecha}',
    'metodologia.enBreve.titulo': 'En resum',
    'metodologia.enBreve.intro':
      'Com treballem, en cinc preguntes. Cada resposta enllaça amb la regla completa.',
    'metodologia.enBreve.saltar': 'Anar a les regles completes ↓',
    'metodologia.enBreve.ver': 'Llegir la regla ↓',
    'metodologia.enBreve.recorrido': "El recorregut d'una dada",
    'metodologia.enBreve.paso.1': 'Font pública',
    'metodologia.enBreve.paso.2': 'Amb la seua data',
    'metodologia.enBreve.paso.3': 'Revisió',
    'metodologia.enBreve.paso.4': 'Publicat amb enllaç',
    'metodologia.enBreve.paso.5': 'Rectificable',
    'metodologia.enBreve.fuentes.pregunta': "D'on ixen les dades?",
    'metodologia.enBreve.fuentes.frase':
      'De fonts oficials —el mateix Ajuntament, els ministeris, la Plataforma de Contractació, el BOE—, de dades obertes com OpenStreetMap, de la premsa, citada com a premsa, i de les queixes dels veïns. La pàgina de dades llista cada font amb la data de la seua última lectura.',
    'metodologia.enBreve.fuentes.ver': 'Vore totes les fonts →',
    'metodologia.enBreve.maquina.pregunta': 'Ho publica una màquina?',
    'metodologia.enBreve.maquina.frase':
      "A vegades, i amb regles. Una troballa o una promesa que afirme alguna cosa d'un càrrec concret porta sempre la firma d'algú de l'equip. Per regla general, una màquina només publica sola el que retira alguna cosa ja publicada, o el que és nou, no nomena cap càrrec i té l'encert mesurat. Els processos que encara no complixen eixa regla s'hi nomenen.",
    'metodologia.enBreve.comprobar.pregunta': 'Com comprove el que dieu?',
    'metodologia.enBreve.comprobar.frase':
      "Cada afirmació enllaça el document d'on ix, perquè ho comproves tu. Una promesa s'atribuïx amb les paraules literals del partit, mai amb el titular d'una notícia.",
    'metodologia.enBreve.nota.pregunta': "Poseu nota a l'Ajuntament?",
    'metodologia.enBreve.nota.frase':
      "No. No classifiquem partits ni puntuem l'Ajuntament ni cap regidor: les dades van sense judici. Quan concloem alguna cosa, la signa un editor amb el seu nom, a banda i amb dret de rèplica.",
    'metodologia.enBreve.error.pregunta': 'I si vos equivoqueu?',
    'metodologia.enBreve.error.frase':
      "Qualsevol persona, col·lectiu o partit pot demanar una rectificació, per GitHub o per correu. Té terminis fixos, els mateixos de l'avís legal.",
    // El índice de /metodologia y la frase con que abre cada apartado. Las frases se
    // escriben a mano y las revisa una persona, como el resto del contrato: no llevan
    // plazos ni cifras (tests/metodologia-indice.test.jsx).
    'metodologia.indice': 'En esta pàgina',
    'metodologia.indice.apartados': '{n} apartats',
    'metodologia.indice.volver': 'Índex ↑',
    'metodologia.indice.aviso':
      "Cada apartat obri amb l'essencial en una frase. El que val és el text sencer, que va davall.",
    'metodologia.enUnaFrase': 'En una frase',
    'metodologia.grupo.reglas': 'Regles generals',
    'metodologia.grupo.datos': 'Dades i fonts',
    'metodologia.grupo.cargos': 'Persones i càrrecs',
    'metodologia.grupo.plenos': 'Plens i declaracions',
    'metodologia.grupo.promesas': 'Promeses',
    'metodologia.grupo.quejas': 'Queixes',
    'metodologia.grupo.eficiencia': 'Eficiència i laboratori',
    'metodologia.grupo.correcciones': 'Correccions i rèplica',
    'metodologia.seccion.principios': 'Què fem i què no',
    'metodologia.seccion.politica-automatizacion': 'Què es publica sense revisió',
    'metodologia.seccion.fuentes-auditadas': 'Fonts auditades',
    'metodologia.seccion.gasto-por-concejalia': "Com s'assigna un contracte",
    'metodologia.seccion.mapa-del-gasto': 'Mapa de la despesa',
    'metodologia.seccion.corporacion': 'La llista de la corporació',
    'metodologia.seccion.mudanza-portal': 'La mudança del portal',
    'metodologia.seccion.a-quien-se-pregunta': 'A qui es pregunta',
    'metodologia.seccion.encaje': 'Encaix declarat',
    'metodologia.seccion.biografias': 'Biografies',
    'metodologia.seccion.verificacion-declaraciones': 'Del discurs al contrast',
    'metodologia.seccion.trinquete-veredictos': 'El trinquet',
    'metodologia.seccion.citas-transcripcion': 'Cites marcades',
    'metodologia.seccion.citas-contraste': 'Cites sense suport',
    'metodologia.seccion.plazos-vencidos': 'Vots i terminis vençuts',
    'metodologia.seccion.estados': 'Què significa cada estat',
    'metodologia.seccion.limites-motor': 'Límits del motor',
    'metodologia.seccion.auto-curacion-promesas': "Què s'autopublica",
    'metodologia.seccion.camino-de-una-queja': 'Com arriba una queixa',
    'metodologia.seccion.relacion-quejas-contratos': 'Queixes i contractes',
    'metodologia.seccion.eficiencia': 'Quant costa cada servei',
    'metodologia.seccion.opinion-editor': "L'opinió de l'editor",
    'metodologia.seccion.frontera': 'La frontera',
    'metodologia.seccion.coste-esperado': 'El cost esperat',
    'metodologia.seccion.ciudad': 'La ciutat bessona',
    'metodologia.seccion.laboratorio-prensa': 'Laboratori de premsa',
    'metodologia.seccion.rectificacion': 'Com demanar una rectificació',
    'metodologia.seccion.politica-correcciones': 'Política de correccions',
    'metodologia.frase.principios':
      "Som neutrals entre partits, cada promesa s'atribuïx amb una cita literal i la seua font, i qualsevol pot demanar una correcció.",
    'metodologia.frase.politica-automatizacion':
      "Com a regla, una màquina pot retirar o suavitzar el que s'ha publicat, però no publicar una cosa nova sense una precisió mesurada ni nomenar un càrrec sense firma humana; les excepcions es diuen davall.",
    'metodologia.frase.fuentes-auditadas':
      "Ací estan les fonts públiques amb què s'acaren les afirmacions, amb el que aporta cadascuna i els seus límits.",
    'metodologia.frase.gasto-por-concejalia':
      "Cada contracte s'assigna a una àrea pel codi CPV principal que declara l'expedient, i si els codis declarats no en nomenen cap, queda sense assignar.",
    'metodologia.frase.mapa-del-gasto':
      "Un contracte només va al mapa quan el seu títol, o l'objecte de la seua licitació, nomena un lloc concret que sabem localitzar; la despesa sense lloc citat no es repartix.",
    'metodologia.frase.corporacion':
      "Quan el web municipal va per darrere del que va acordar el Ple, corregim la llista de càrrecs amb una entrada signada que cita l'acta, mai de manera automàtica.",
    'metodologia.frase.mudanza-portal':
      "Quan l'ajuntament va mudar el seu portal, la nostra llista de càrrecs es va quedar uns dies sense actualitzar i es van estrényer les formes de contactar, i ho contem sense acusar ningú.",
    'metodologia.frase.a-quien-se-pregunta':
      'El cercador de càrrecs diu quina àrea porta un assumpte segons un vocabulari curat, a qui preguntar i no qui respon de cada cas, i mai no endevina.',
    'metodologia.frase.encaje':
      'Creuem el que cada regidor amb delegació declara en el seu CV amb la matèria de les seues àrees, sense puntuar, sense ordenar i sense dir res de com gestiona.',
    'metodologia.frase.biografias':
      'El que un càrrec publica sobre si mateix és el punt de partida, no la font: es contrasta amb documents que no controla, i la vida privada sense relació amb el càrrec no hi entra.',
    'metodologia.frase.verificacion-declaraciones':
      "Acarem automàticament el que s'ha dit en el ple amb contractes, subvencions i promeses quan la declaració porta amb què; després una màquina només pot rebaixar un veredicte, i pujar-lo ho signa una persona.",
    'metodologia.frase.trinquete-veredictos':
      "Cada etapa mou un veredicte en un sol sentit, cap d'automàtica no el reforça, i un veredicte que afirma alguna cosa nomena amb què es va comprovar, excepte la retractació d'un curador.",
    'metodologia.frase.citas-transcripcion':
      "Les cites de troballes i declaracions ixen d'una transcripció automàtica: si no consten en un text fiable les marquem, si no consten en cap no es publiquen, i no les reescrivim pel nostre compte.",
    'metodologia.frase.citas-contraste':
      'Una porta editorial decidix si una afirmació es mostra amb les seues dades, com a no contrastada o es reté, i el que es reté és la cita, no el que es va dir.',
    'metodologia.frase.plazos-vencidos':
      "Cada vot diu de quina font ixen el seu resultat i el seu desglossament, i un compromís amb data que venç sense evidència d'execució porta un avís que no canvia cap estat.",
    'metodologia.frase.estados':
      'Cada estat exigix una cosa diferent per a publicar-se, i ni documentada ni en verificació afirmen un incompliment.',
    'metodologia.frase.limites-motor':
      'El motor no autopublica veredictes forts ni el que nomena un càrrec, no assigna incompliments, no inventa cites i no puntua partits.',
    'metodologia.frase.auto-curacion-promesas':
      'Sense revisió només es publica el que supera un llindar de confiança, queda ancorat a la font i no nomena cap càrrec, retolat com a automàtic; «parcial», «complida» i els incompliments mai es publiquen sols.',
    'metodologia.frase.camino-de-una-queja':
      "Publicar una queixa no la porta a l'ajuntament: hi arriba quan entra en el seu registre, i el termini legal per a respondre compta des d'eixa data.",
    'metodologia.frase.relacion-quejas-contratos':
      'Si coincidix amb la queixa en zona i matèria, el contracte es mostra sense revisió; només en zona, o en matèria i dates, espera un curador, i cap coincidència no afirma que la resolga.',
    'metodologia.frase.eficiencia':
      "Quan el que declara l'ajuntament ho permet, dividim el cost de cada servei entre les seues unitats, ho comparem amb municipis semblants del mateix mode de gestió i no publiquem cap nota nostra.",
    'metodologia.frase.opinion-editor':
      "Les dades no posen nota; l'opinió de l'editor sí que jutja, retolada com a opinió, signada per una persona, amb cada fet enllaçat i sense xifra, escala ni rànquing.",
    'metodologia.frase.frontera':
      "La puntuació de la frontera ix d'un model amb decisions nostres a dins, així que publiquem el mètode sencer i no nomenem cap altre municipi.",
    'metodologia.frase.ciudad':
      'El poble dibuixat ix de dades públiques; les teulades, els arbres, el trànsit i la gent són il·lustració.',
    'metodologia.frase.coste-esperado':
      'Compara els serveis en gestió directa amb el que és esperable per a la població del municipi; és un model, no una font citable, i seguix les mateixes regles que la frontera.',
    'metodologia.frase.laboratorio-prensa':
      "Acarem amb dades públiques el que afirma la premsa quan l'afirmació porta amb què, la font primària sempre guanya i que no hi haja dades no significa que siga fals.",
    'metodologia.frase.rectificacion':
      "Escriu-nos amb l'identificador afectat i la font que proposes, i et contestem si acceptem, si necessitem més evidència o si ho rebutgem amb motiu públic.",
    'metodologia.frase.politica-correcciones':
      "Cada correcció d'una troballa deixa una fila pública que no s'esborra, i el que no ha de continuar publicat no s'hi reprodueix.",
    'presupuesto.enBreve.titulo': 'En resum',
    'presupuesto.enBreve.intro':
      "L'essencial, en poques preguntes. Cada resposta enllaça amb la secció que la demostra.",
    'presupuesto.enBreve.saltar': 'Botar a totes les dades ↓',
    'presupuesto.enBreve.ver': 'Vore el detall ↓',
    'presupuesto.enBreve.limite.pregunta': 'Quants diners tenia per a gastar en {year}?',
    'presupuesto.enBreve.porVecino': '{x} per veí',
    'presupuesto.enBreve.limite.frase':
      "El seu pressupost era de {inicial} i durant l'any se li van afegir {mod}. És un [[creditoDefinitivo|límit del pressupost]], no una despesa.",
    'presupuesto.enBreve.limite.frase.porVecino':
      "El seu pressupost era de {inicial} ({inicialVecino} per veí) i durant l'any se li van afegir {mod} ({modVecino} per veí). És un [[creditoDefinitivo|límit del pressupost]], no una despesa.",
    'presupuesto.enBreve.limite.inicial': 'Pressupost · {x}',
    'presupuesto.enBreve.limite.mod': 'Afegit · {x}',
    'presupuesto.enBreve.limite.figura':
      'Barra: {inicial} de pressupost més {mod} afegits, en total {definitivo}.',
    'presupuesto.enBreve.limite.dosFuentes':
      "El Ministeri d'Hisenda (CONPREL) dona una altra xifra de partida per a {year}: {conprel}. Les dues fonts no quadren i no en triem cap.",
    'presupuesto.enBreve.limite.dosFuentes.porVecino':
      "El Ministeri d'Hisenda (CONPREL) dona una altra xifra de partida per a {year}: {conprel}, {conprelVecino} per veí. Les dues fonts no quadren i no en triem cap.",
    'presupuesto.enBreve.limite.dosFuentes.enCurso':
      "El Ministeri d'Hisenda (CONPREL) dona una altra xifra de partida per a {year}: {conprel}. L'any no ha tancat i la de l'Ajuntament encara pot canviar; no en triem cap.",
    'presupuesto.enBreve.limite.dosFuentes.enCurso.porVecino':
      "El Ministeri d'Hisenda (CONPREL) dona una altra xifra de partida per a {year}: {conprel}, {conprelVecino} per veí. L'any no ha tancat i la de l'Ajuntament encara pot canviar; no en triem cap.",
    'presupuesto.enBreve.aprobado.pregunta': 'Quants diners té per a gastar en {year}?',
    'presupuesto.enBreve.aprobado.frase':
      "És el pressupost aprovat segons el Ministeri d'Hisenda: un [[creditoDefinitivo|límit]], no una despesa. Quant s'ha gastat apareixerà quan l'Ajuntament publique el seu estat d'execució.",
    'presupuesto.enBreve.gastado.pregunta': 'Quant ha gastat?',
    'presupuesto.enBreve.gastado.cifraNota': '{n} de cada 100 €',
    'presupuesto.enBreve.gastado.frase':
      'De cada 100 € que podia gastar en {year}, en va [[obligacionesReconocidas|gastar]] {n}.',
    'presupuesto.enBreve.gastado.fin': "Dades a {fecha}, tancament de l'exercici.",
    'presupuesto.enBreve.gastado.fecha': 'Dades a {fecha}.',
    'presupuesto.enBreve.gastado.nota':
      "«Gastat» són les factures i despeses que l'Ajuntament ja ha donat per bones. El que s'ha pagat pot ser menys.",
    'presupuesto.enBreve.gastado.barra': 'Gastat · {pct} %',
    'presupuesto.enBreve.gastado.avance': 'Any transcorregut',
    'presupuesto.enBreve.gastado.figura':
      "Barra: gastat el {pct} % del que podia gastar; marca de l'any transcorregut al {avance} %.",
    'presupuesto.enBreve.gastado.figuraSinAvance': 'Barra: gastat el {pct} % del que podia gastar.',
    'presupuesto.enBreve.enQue.pregunta': "En què se n'ha anat?",
    'presupuesto.enBreve.enQue.mayoria': 'La major part va anar a {a} i a {b}.',
    'presupuesto.enBreve.enQue.primero': "El que més se'n va endur va ser {a}, seguit de {b}.",
    'presupuesto.enBreve.enQue.uno': 'Tot el que es va gastar va anar a {a}.',
    'presupuesto.enBreve.enQue.dominante':
      "En {capitulo} hi havia {definitivo} pressupostats i se'n van gastar {ejecutado}.",
    'presupuesto.enBreve.enQue.resto': 'Resta',
    'presupuesto.enBreve.enQue.figura': 'Repartiment del que es va gastar: {lista}.',
    'presupuesto.enBreve.cap.1': 'Sous del personal',
    'presupuesto.enBreve.cap.2': 'Compres i serveis del dia a dia',
    'presupuesto.enBreve.cap.3': 'Interessos del deute',
    'presupuesto.enBreve.cap.4': 'Ajudes i aportacions a altres entitats',
    'presupuesto.enBreve.cap.5': 'Fons de contingència',
    'presupuesto.enBreve.cap.6': 'Obres i inversions',
    'presupuesto.enBreve.cap.7': "Aportacions per a inversions d'altres",
    'presupuesto.enBreve.cap.8': 'Préstecs i depòsits',
    'presupuesto.enBreve.cap.9': 'Devolució de préstecs',
    'presupuesto.enBreve.rareza.pregunta': 'Hi ha alguna cosa estranya?',
    'presupuesto.enBreve.rareza.cifraNota': 'de diferència',
    'presupuesto.enBreve.rareza.sobra':
      "El pressupost de {year} que l'Ajuntament va retre al Ministeri d'Hisenda no quadra: els ingressos superen les despeses en {dif}.",
    'presupuesto.enBreve.rareza.falta':
      "El pressupost de {year} que l'Ajuntament va retre al Ministeri d'Hisenda no quadra: les despeses superen els ingressos en {dif}.",
    'presupuesto.enBreve.rareza.nota':
      "Un pressupost s'aprova sense dèficit inicial, i la regla val en els dos sentits: tampoc hauria de sobrar.",
    'presupuesto.seccion.aprobado': "L'aprovat: en què es gasta i d'on vénen els ingressos",
    'presupuesto.seccion.deuda': "El que deu l'Ajuntament",
    'presupuesto.seccion.rendicion': "Quan s'aproven i es reten els comptes",
    'presupuesto.seccion.menores': 'Contractes menors',
    'presupuesto.seccion.obras': "Obres d'infraestructura",
    'presupuesto.seccion.ted': 'Contractes sobre el llindar europeu',
    'presupuesto.enBreve.deuda.pregunta': 'Deu diners?',
    'presupuesto.enBreve.deuda.frase':
      "És el [[deudaViva|deute viu]] al tancament de {year}, segons el Ministeri d'Hisenda.",
    'presupuesto.enBreve.deuda.comparacion':
      'Deu més que {p} de cada 100 ajuntaments de la llista del Ministeri. Però {cero} de cada 100 no deuen res, així que la comparació diu poc per si sola.',
    'presupuesto.enBreve.deuda.sinDeuda': 'Sense deute · {n} de 100',
    'presupuesto.enBreve.deuda.nosotros': 'Riba-roja',
    'presupuesto.enBreve.deuda.figura':
      '100 ajuntaments: {cero} no deuen res; Riba-roja deu més que {p}.',
    'presupuesto.enBreve.barrio.titulo': "Què s'ha contractat al meu barri?",
    'presupuesto.enBreve.barrio.frase':
      "Compte: de cada 100 € contractats, només {n} van a contractes que nomenen un barri. Que el teu barri no isca al mapa no vol dir que allí no s'haja contractat res.",
    'presupuesto.enBreve.barrio.menosDeUno':
      "Compte: de cada 100 € contractats, menys d'1 va a contractes que nomenen un barri. Que el teu barri no isca al mapa no vol dir que allí no s'haja contractat res.",
    'presupuesto.enBreve.barrio.elige': 'Tria el teu barri',
    'presupuesto.enBreve.barrio.placeholder': 'Tria…',
    'presupuesto.enBreve.barrio.opcion': '{nombre} · {n} contractes',
    'presupuesto.enBreve.barrio.opcion.uno': '{nombre} · 1 contracte',
    'presupuesto.enBreve.barrio.otro': 'El meu barri no apareix',
    'presupuesto.enBreve.barrio.ver': 'Vore els seus contractes',
    'presupuesto.enBreve.barrio.otro.titulo': 'No podem situar contractes al teu barri',
    'presupuesto.enBreve.barrio.otro.frase':
      'Cap contracte publicat nomena en el seu títol un lloc que puguem situar amb seguretat al teu barri. Preferim no posar un punt al mapa a posar-lo malament.',
    'presupuesto.enBreve.barrio.otro.queja': "Avisar d'un problema al teu carrer",
    'presupuesto.enBreve.barrio.otro.todos': 'Vore tots els contractes del municipi',
    'presupuesto.gasto.zona.desconocida':
      "L'enllaç demana el barri «{barrio}», que no és entre els que nomenen els contractes. Tria'n un a la llista o al mapa.",
    'presupuesto.enBreve.barrio.figura': 'De cada 100 € contractats, {n} nomenen un barri.',
    'glosario.rotulo': 'Glossari',
    'glosario.oficial': 'Nom oficial: {nombre}',
    'glosario.cerrar': 'Tancar la definició',
    'glosario.creditoDefinitivo.termino': 'Crèdit definitiu',
    'glosario.creditoDefinitivo.def':
      "El màxim que l'Ajuntament pot gastar en l'any: el que es va aprovar al principi més el que s'hi ha afegit després. És un límit, no una despesa.",
    'glosario.obligacionesReconocidas.termino': 'Obligacions reconegudes',
    'glosario.obligacionesReconocidas.def':
      "Factures i despeses que l'Ajuntament ja ha donat per bones i ha de pagar. És l'única xifra del pressupost que és despesa. No és el mateix que el que s'ha pagat.",
    'glosario.costeEfectivo.termino': 'Cost efectiu',
    'glosario.costeEfectivo.def':
      "El que l'Ajuntament declara al Ministeri d'Hisenda que li va costar prestar un servei en un any. No és tota la seua despesa ni una dada de qualitat.",
    'glosario.cantidadSinRemedir.termino': 'Quantitat sense tornar a mesurar',
    'glosario.cantidadSinRemedir.def':
      "Una quantitat de servei (tones, metres, punts de llum) que l'Ajuntament declara igual, decimal a decimal, any rere any. Si no es torna a mesurar, el cost per unitat només seguix la despesa.",
    'glosario.entrega.termino': 'Entrega',
    'glosario.entrega.def':
      "L'enviament anual obligatori d'estes dades al Ministeri, abans de l'1 de novembre (article 116 ter de la Llei de Bases de Règim Local).",
    'glosario.deudaViva.termino': 'Deute viu',
    'glosario.deudaViva.def':
      "El que l'Ajuntament deu a bancs i altres entitats en tancar l'any. No és el programa «Deute públic» del pressupost, que és el que s'aparta cada any per a pagar-lo.",
    'glosario.correccion.termino': 'Correcció',
    'glosario.correccion.def':
      "Una nota datada que afegim al final d'una peça ja publicada quan la canviem, i que explica què va canviar. Unes arreglen un error; altres precisen una frase o afegixen una dada que faltava. Una mateixa nota pot recollir diversos canvis fets alhora.",
    'glosario.parteResolutiva.termino': 'Part resolutiva',
    'glosario.parteResolutiva.def':
      "La part de l'ordre del dia que el ple vota: propostes d'acord, mocions, ordenances. Que un punt hi estiga no diu com va acabar: es pot aprovar, rebutjar, retirar o deixar per a una altra sessió.",
    'glosario.dacionDeCuenta.termino': 'Dació de compte',
    'glosario.dacionDeCuenta.def':
      "Un punt en què el govern municipal informa el ple: dels seus decrets, d'un informe, de dades que la llei l'obliga a comunicar. No es vota.",
    'glosario.ruegosYPreguntas.termino': 'Precs i preguntes',
    'glosario.ruegosYPreguntas.def':
      "L'últim torn del ple ordinari: els grups i els seus regidors demanen alguna cosa al govern municipal (precs) o li pregunten (preguntes). No es vota.",
    'glosario.mocion.termino': 'Moció',
    'glosario.mocion.def':
      "Una proposta que es porta directament al ple, quasi sempre d'un grup municipal: sol demanar al govern municipal que faça alguna cosa, o fixar una postura de l'Ajuntament. Es vota.",
    'glosario.reconocimientoExtrajudicial.termino': 'Reconeixement extrajudicial de crèdit',
    'glosario.reconocimientoExtrajudicial.def':
      "El ple aprova pagar factures de despeses que es van fer sense seguir abans el tràmit de la despesa, o sense crèdit en el pressupost de l'any en què es van fer. Sense eixa aprovació no es poden pagar.",
    'glosario.sinDictaminar.termino': 'Sense dictaminar',
    'glosario.sinDictaminar.def':
      "El punt arriba al ple sense passar abans per la comissió informativa, on els grups estudien els assumptes abans de cada ple. Per a prendre un acord sobre ell, el ple ha de ratificar abans que entre en l'ordre del dia.",
    'glosario.urgencia.termino': "Assumpte d'urgència",
    'glosario.urgencia.def':
      "Un assumpte que no estava en l'ordre del dia amb què es va convocar el ple i que es presenta per raons d'urgència. El ple vota primer si el debat; només si ho accepta es tracta.",
    'glosario.sindicDeGreuges.termino': 'Síndic de Greuges',
    'glosario.sindicDeGreuges.def':
      'El defensor del poble de la Comunitat Valenciana. Atén de franc les queixes de qualsevol persona contra una administració valenciana, ajuntaments inclosos, per exemple quan no contesta. Les seues resolucions recomanen o recorden deures legals; no obliguen.',
    'glosario.consellDeTransparencia.termino': 'Consell de Transparència',
    'glosario.consellDeTransparencia.def':
      "L'òrgan valencià que resol les reclamacions de transparència: les de qui demana informació pública a una administració valenciana, ajuntaments inclosos, i no l'obté.",
    'glosario.ctbg.termino': 'Consejo de Transparencia y Buen Gobierno',
    'glosario.ctbg.def':
      "L'òrgan estatal de transparència. Una reclamació de transparència contra un ajuntament valencià no va a ell, sinó al Consell de Transparència.",
    'glosario.sindicaturaDeComptes.termino': 'Sindicatura de Comptes',
    'glosario.sindicaturaDeComptes.def':
      "L'òrgan de control extern de la Comunitat Valenciana: audita, després de gastats els diners, si els comptes del sector públic valencià, ajuntaments inclosos, i la seua gestió s'ajusten a la llei.",
    'glosario.oposicion.termino': 'Oposició',
    'glosario.oposicion.def':
      'Un o diversos exàmens oberts a qui complisca els requisits de la convocatòria. Les places són per a qui trau millor nota. És la manera habitual d’aconseguir una plaça fixa.',
    'glosario.concurso.termino': 'Concurs',
    'glosario.concurso.def':
      'Es puntuen els mèrits —anys treballats, títols, cursos— amb un barem que fixen les bases, sense examen. En el concurs-oposició hi ha examen, i a qui l’aprova se li sumen els mèrits.',
    'glosario.bolsaDeTrabajo.termino': 'Borsa de treball',
    'glosario.bolsaDeTrabajo.def':
      'Una llista ordenada de persones que han passat una selecció. L’Ajuntament les crida per torn quan necessita cobrir un lloc per un temps: una baixa, una vacant mentre es convoca la plaça, un reforç. Estar en la borsa no és tindre plaça.',
    'glosario.adjudicado.termino': 'Import d’adjudicació',
    'glosario.adjudicado.def':
      'L’import pel qual s’adjudica un contracte, ací sense IVA. No són diners pagats per l’Ajuntament: el que acabe pagant-se pot ser una altra xifra, en una concessió paga el veí i en una venda cobra l’Ajuntament.',
    'glosario.licitacion.termino': 'Licitació',
    'glosario.licitacion.def':
      'La crida a presentar ofertes per a un contracte. Sol fer-se amb un anunci públic; en alguns sistemes es convida empreses ja admeses per un anunci anterior. Que es publique no assegura que en competisquen diverses: de vegades se’n presenta només una.',
    'glosario.contratoMenor.termino': 'Contracte menor',
    'glosario.contratoMenor.def':
      'Un contracte que la llei deixa adjudicar directament, sense anunci públic, per davall de 40.000 € sense IVA en obres i de 15.000 € en serveis i subministraments (article 118 de la Llei 9/2017). Fins al 2018 els límits eren més alts. L’etiqueta la posa el registre, i alguns contractes la porten per damunt del límit.',
    'glosario.negociadoSinPublicidad.termino': 'Procediment negociat sense publicitat',
    'glosario.negociadoSinPublicidad.def':
      'S’adjudica sense anunci públic previ, tractant directament amb una o diverses empreses. Hui la llei només ho permet en casos taxats, com una licitació sense ofertes vàlides, una sola empresa capaç o una urgència imprevisible (article 168 de la Llei 9/2017); fins al 2018 també es podia per import. En el registre municipal també porten esta etiqueta contractes d’emergència.',
    'glosario.concesion.termino': 'Concessió de serveis',
    'glosario.concesion.def':
      'Una empresa gestiona un servei durant anys i assumeix el risc d’explotar-lo; l’habitual és que cobre a qui l’usa, no a l’Ajuntament. En la de l’aigua, l’import és el que es calcula que facturarà en tot el termini, no una despesa anual.',
    'glosario.lote.termino': 'Lot',
    'glosario.lote.def':
      'Cada part d’un contracte que s’adjudica per separat. Un mateix expedient pot tindre diversos lots, i poden anar a empreses diferents o a la mateixa; en esta web cada lot compta com un contracte.',
    'glosario.ute.termino': 'Unió temporal d’empreses (UTE)',
    'glosario.ute.def':
      'Diverses empreses que es presenten juntes a un contracte i en responen juntes, sense crear una empresa nova.',
    'glosario.pliego.termino': 'Plec',
    'glosario.pliego.def':
      'Els documents amb les regles d’un contracte: què es demana, com es puntuen les ofertes i quines obligacions tindrà qui el guanye. S’aproven abans de licitar i després, llevat d’errors materials, no es poden canviar sense tornar arrere. Un contracte menor no els necessita.',
    'glosario.lpacap.termino': 'Llei de Procediment Administratiu (LPACAP)',
    'glosario.lpacap.def':
      'La Llei 39/2015, que regula com tramita una administració el que li demanen. Si cap norma no diu un altre termini, té tres mesos per a contestar a una sol·licitud des que entra en el seu registre.',
    'glosario.ispa.termino': 'ISPA',
    'glosario.ispa.def':
      'El sistema amb què l’Administració de l’Estat (Información Salarial de Puestos de la Administración) arreplega cada any les retribucions del personal de comunitats autònomes i entitats locals i el que van percebre els càrrecs electes locals. De cada càrrec publica el que es va percebre en un any, en una sola xifra que suma sou, assistències i altres quantitats fixes.',
    'glosario.rpt.termino': 'Relació de llocs de treball (RPT)',
    'glosario.rpt.def':
      'El document que enumera cada lloc de treball de l’Ajuntament amb les seues funcions, els requisits per a ocupar-lo i les seues retribucions complementàries. L’aprova el ple, i es modifica quan es crea, se suprimix o es canvia un lloc. No és la plantilla, que compta les places que caben en el pressupost de cada any.',
    'glosario.bop.termino': 'Butlletí Oficial de la Província (BOP)',
    'glosario.bop.def':
      'El periòdic oficial de la província de València, que edita la Diputació. Els ajuntaments hi publiquen els anuncis que la llei els obliga a fer públics: ordenances, pressupostos, convocatòries d’ocupació, sous dels càrrecs, terminis d’al·legacions.',
    'glosario.dedicacion.termino': 'Dedicació exclusiva o parcial',
    'glosario.dedicacion.def':
      'El règim pel qual un regidor o l’alcalde cobra un sou de l’Ajuntament per dedicar-se al càrrec, a temps complet (exclusiva) o a temps parcial, i queda donat d’alta en la Seguretat Social. El ple decidix quins càrrecs la tenen i quant cobren. Qui no té cap de les dues no cobra un sou: només pot cobrar la quantitat que el ple fixe per cada sessió a què assistix.',
    'glosario.oep.termino': 'Oferta d’ocupació pública (OEP)',
    'glosario.oep.def':
      'La llista de places vacants que l’Ajuntament aprova cada any per a cobrir-les amb personal nou. Es publica en el butlletí oficial i obliga a convocar eixes places.',
    'glosario.pms.termino': 'Patrimoni municipal del sòl (PMS)',
    'glosario.pms.def':
      'Els terrenys, i els diners que s’obtenen de vendre’ls o explotar-los, que l’Ajuntament ha de guardar a banda de la resta dels seus béns. La llei només permet gastar-los en finalitats taxades, sobretot habitatge protegit i altres usos d’interés social que fixe la normativa urbanística.',
    'glosario.rof.termino': 'Reglament d’organització i funcionament (ROF)',
    'glosario.rof.def':
      'Les regles de com funcionen el ple, la Junta de Govern i la resta d’òrgans de l’Ajuntament: com es convoca una sessió, com es debat, com es vota. Amb estes sigles es coneix el reglament estatal de 1986. Cada ajuntament pot aprovar a més el seu propi en ple, per majoria absoluta; l’estatal s’aplica en allò que no regulen ni eixe ni la llei valenciana de règim local.',
    'glosario.pef.termino': 'Pla economicofinancer (PEF)',
    'glosario.pef.def':
      'El pla que la llei exigix a una administració quan els seus comptes no complixen algun de tres límits: l’objectiu d’estabilitat pressupostària, el de deute públic o la regla de despesa. Diu amb quines mesures tornarà a complir-los en l’any en curs i en el següent. És una mesura de correcció, no una sanció. En un ajuntament l’aprova el ple, que després coneix cada any l’informe d’Intervenció sobre com es complix.',
    'glosario.parteInformativa.termino': 'Part informativa',
    'glosario.parteInformativa.def':
      'La part de l’ordre del dia en què no s’adopten acords: es dona compte al ple de decrets d’Alcaldia, informes i dades que la llei obliga a comunicar-li. És una de les vies per les quals el ple controla el govern municipal. Allò de què es dona compte no es vota.',
    'glosario.memoriaJustificativa.termino': 'Memòria justificativa',
    'glosario.memoriaJustificativa.def':
      'El document amb què l’òrgan de contractació explica, en obrir un contracte, per què el necessita, quin procediment tria i amb quins criteris l’adjudicarà. Forma part de l’expedient i, excepte en els contractes menors, es publica en el perfil de contractant.',
    'glosario.estabilizacion.termino': 'Estabilització',
    'glosario.estabilizacion.def':
      'Processos extraordinaris de la Llei 20/2021 per a convertir en fixes places que feia anys que ocupava personal temporal. Estan oberts a qualsevol que complisca els requisits, però puntua molt l’experiència en eixe tipus de plaça. La llei obligava a convocar-los abans que acabara el 2022 i a acabar-los abans que acabara el 2024.',
    'presupuesto.fuentes.title': 'Dos fonts, dos pressupostos aprovats',
    'presupuesto.fuentes.conprel': "CONPREL · Ministeri d'Hisenda",
    'presupuesto.fuentes.municipal': "Estat d'execució del propi Ajuntament",
    'presupuesto.fuentes.diferencia': 'Diferència sense explicar',
    'presupuesto.fuentes.nota':
      "Les dos són oficials i **no es reconcilien ací**: no consta el motiu de la diferència, i triar-ne una seria inventar el pont entre dos fonts públiques. Cada xifra d'esta pàgina diu de quina ve.",
    'presupuesto.cascada.eyebrow':
      "Execució pressupostària · {year}{periodo} · del crèdit inicial a l'executat",
    'presupuesto.cascada.periodo': ' · {t}r trimestre',
    'presupuesto.cascada.title': "El pressupost va créixer un {pct} % dins de l'any",
    'presupuesto.cascada.title.sinCuadre': "Del crèdit inicial a l'executat",
    'presupuesto.cascada.inicial': 'Crèdit inicial aprovat',
    'presupuesto.cascada.inicial.nota': "el que va aprovar el ple · estat d'execució",
    'presupuesto.cascada.mod': 'Modificacions de crèdit',
    'presupuesto.cascada.mod.nota': "+{pct} % sobre l'inicial, durant l'exercici",
    'presupuesto.cascada.definitivo': 'Pressupost definitiu',
    'presupuesto.cascada.definitivo.nota': 'inicial + modificacions',
    'presupuesto.cascada.ejecutado': 'Executat',
    'presupuesto.cascada.ejecutado.nota': 'obligacions reconegudes netes · {pct} % del definitiu',
    'presupuesto.cascada.noCuadra':
      "El llistat municipal declara un definitiu que no és la suma d'inicial i modificacions ({suma}); es publiquen les quatre xifres tal qual i es retira el percentatge de creixement.",
    'presupuesto.callout.denominador':
      "**El «{pctDef} % executat» és un quocient sobre el pressupost definitiu.** Sobre el crèdit inicial, l'executat és el {pctIni} %. Cada xifra respon a una pregunta distinta: quant es va executar del crèdit inicial, i quant del que es va acabar autoritzant.",
    'presupuesto.callout.asimetria.entro':
      "**Va entrar {mucho}més del que va eixir.** D'ingressos es va executar el {pctIng} % —{ingEj}— enfront del {pctGas} % de despeses: {gasEj}. L'asimetria entre eixos dos percentatges és la dada, no cadascun pel seu compte.",
    'presupuesto.callout.asimetria.salio':
      "**Va eixir més del que va entrar.** De despeses es va executar el {pctGas} % —{gasEj}— enfront del {pctIng} % d'ingressos: {ingEj}. L'asimetria entre eixos dos percentatges és la dada, no cadascun pel seu compte.",
    'presupuesto.callout.mucho': 'molt ',
    'presupuesto.cap.eyebrow': 'Capítol a capítol · {year}',
    'presupuesto.cap.title': 'On es va ampliar el crèdit i on es va executar',
    'presupuesto.cap.leyenda.inicial': 'crèdit inicial',
    'presupuesto.cap.leyenda.ampliacion': 'ampliació',
    'presupuesto.cap.leyenda.ejecutado': 'executat',
    'presupuesto.cap.nota.cero': 'crèdit inicial 0 €',
    'presupuesto.cap.nota.cuota': "{cuota} % de tota l'ampliació",
    'presupuesto.cap.pie.cero':
      "**{capitulo} va obrir l'exercici amb 0 € i va acabar amb {definitivo}** —el {cuota} % de tota l'ampliació—, dels quals es va executar el {pct} %. Un capítol que comença en zero i rep tot el seu crèdit durant l'exercici no és una desviació d'execució: eixe crèdit no estava en cap dels dos pressupostos aprovats que publica esta pàgina.",
    'presupuesto.cap.pie.ceroDiscrepan':
      "**{capitulo} va obrir l'exercici amb 0 € i va acabar amb {definitivo}** —el {cuota} % de tota l'ampliació—, dels quals es va executar el {pct} %. Eixe zero és el de l'estat d'execució del propi Ajuntament: **el pressupost que es va remetre a CONPREL li dóna {conprel} de crèdit inicial a eixe mateix capítol**. Les dos fonts són oficials i no es reconcilien, així que part del que ací figura com a ampliació ja estava aprovat en l'altra.",
    'presupuesto.cap.pie.ceroSinConprel':
      "**{capitulo} va obrir l'exercici amb 0 € i va acabar amb {definitivo}** —el {cuota} % de tota l'ampliació—, dels quals es va executar el {pct} %. Eixe zero és el de l'estat d'execució del propi Ajuntament; **el pressupost que es va remetre a CONPREL no porta dada d'eixe capítol**, així que no es pot dir si eixe crèdit ja estava aprovat en l'altra font.",
    'presupuesto.cap.pie.ceroSinContraste':
      "**{capitulo} va obrir l'exercici amb 0 € i va acabar amb {definitivo}** —el {cuota} % de tota l'ampliació—, dels quals es va executar el {pct} %. Eixe zero és el de l'estat d'execució del propi Ajuntament, i no hi ha pressupost remés a CONPREL del mateix exercici amb què acarar-lo.",
    'presupuesto.cap.pie.dominante':
      "**{capitulo} es va emportar el {cuota} % de tota l'ampliació**: de {inicial} a {definitivo}, dels quals es va executar el {pct} %.",
    'presupuesto.cap.pie.cociente':
      ' El percentatge de la dreta és executat ÷ definitiu: obligacions reconegudes netes.',
    'presupuesto.eyebrow.enCurso': 'Hisenda pública · exercici {year} · en curs',
    'presupuesto.lede.enCurso':
      "L'ajuntament va obrir {year} amb {inicial} de crèdit i en el que va d'any l'ha ampliat en {mod} —un {pct} % més—. A {fecha} porta executats {ejecutado}: l'any encara no ha acabat.",
    'presupuesto.lede.conprelAnterior':
      " El pressupost aprovat que publica el Ministeri d'Hisenda encara és el de {year}: les seues xifres van més avall, amb el seu any.",
    'presupuesto.lede.dominante.enCurso':
      " Quasi tota l'ampliació, el {cuota} %, ha anat a {capitulo}.",
    'presupuesto.lede.dominanteCero.enCurso':
      " Quasi tota l'ampliació, el {cuota} %, ha anat a {capitulo}, un capítol que havia començat en zero.",
    'presupuesto.lede.dominanteCeroDiscrepan.enCurso':
      " Quasi tota l'ampliació, el {cuota} %, ha anat a {capitulo}, que l'estat d'execució del propi Ajuntament obri en zero i el pressupost que es va remetre a CONPREL amb {conprel}.",
    'presupuesto.lede.dominanteCeroSinConprel.enCurso':
      " Quasi tota l'ampliació, el {cuota} %, ha anat a {capitulo}, que l'estat d'execució del propi Ajuntament obri en zero i del qual el pressupost que es va remetre a CONPREL no porta xifra.",
    'presupuesto.lede.dominanteCeroSinContraste.enCurso':
      " Quasi tota l'ampliació, el {cuota} %, ha anat a {capitulo}, que l'estat d'execució del propi Ajuntament obri en zero.",
    'presupuesto.cascada.title.enCurso': "El pressupost ha crescut un {pct} % en el que va d'any",
    'presupuesto.callout.denominador.enCurso':
      "**El «{pctDef} % executat» és un quocient sobre el pressupost definitiu.** Sobre el crèdit inicial, l'executat és el {pctIni} %. Cada xifra respon a una pregunta distinta: quant s'ha executat del crèdit inicial, i quant del que s'ha autoritzat fins ara.",
    'presupuesto.cap.pie.cero.enCurso':
      "**{capitulo} va obrir l'exercici amb 0 € i en porta {definitivo}** —el {cuota} % de tota l'ampliació—, dels quals s'ha executat el {pct} %. Un capítol que comença en zero i rep el seu crèdit durant l'exercici no és una desviació d'execució: eixe crèdit no estava en cap dels dos pressupostos aprovats que publica esta pàgina.",
    'presupuesto.cap.pie.ceroDiscrepan.enCurso':
      "**{capitulo} va obrir l'exercici amb 0 € i en porta {definitivo}** —el {cuota} % de tota l'ampliació—, dels quals s'ha executat el {pct} %. Eixe zero és el de l'estat d'execució del propi Ajuntament: **el pressupost que es va remetre a CONPREL li dóna {conprel} de crèdit inicial a eixe mateix capítol**. Les dos fonts són oficials i no es reconcilien, així que part del que ací figura com a ampliació ja estava aprovat en l'altra.",
    'presupuesto.cap.pie.ceroSinConprel.enCurso':
      "**{capitulo} va obrir l'exercici amb 0 € i en porta {definitivo}** —el {cuota} % de tota l'ampliació—, dels quals s'ha executat el {pct} %. Eixe zero és el de l'estat d'execució del propi Ajuntament; **el pressupost que es va remetre a CONPREL no porta dada d'eixe capítol**, així que no es pot dir si eixe crèdit ja estava aprovat en l'altra font.",
    'presupuesto.cap.pie.ceroSinContraste.enCurso':
      "**{capitulo} va obrir l'exercici amb 0 € i en porta {definitivo}** —el {cuota} % de tota l'ampliació—, dels quals s'ha executat el {pct} %. Eixe zero és el de l'estat d'execució del propi Ajuntament, i no hi ha pressupost remés a CONPREL del mateix exercici amb què acarar-lo.",
    'presupuesto.cap.pie.dominante.enCurso':
      "**{capitulo} s'ha emportat el {cuota} % de tota l'ampliació**: de {inicial} a {definitivo}, dels quals s'ha executat el {pct} %.",
    'presupuesto.enBreve.limite.pregunta.enCurso': 'Quants diners té per a gastar en {year}?',
    'presupuesto.enBreve.limite.frase.enCurso':
      "El seu pressupost és de {inicial} i en el que va d'any se li han afegit {mod}. És un [[creditoDefinitivo|límit del pressupost]], no una despesa.",
    'presupuesto.enBreve.limite.frase.enCurso.porVecino':
      "El seu pressupost és de {inicial} ({inicialVecino} per veí) i en el que va d'any se li han afegit {mod} ({modVecino} per veí). És un [[creditoDefinitivo|límit del pressupost]], no una despesa.",
    'presupuesto.enBreve.gastado.frase.enCurso':
      'De cada 100 € que pot gastar en {year}, en porta [[obligacionesReconocidas|gastats]] {n}.',
    'presupuesto.enBreve.gastado.fecha.enCurso': "Dades a {fecha}: l'any encara no ha acabat.",
    'presupuesto.enBreve.gastado.figura.enCurso':
      "Barra: gastat fins ara el {pct} % del que pot gastar; marca de l'any transcorregut al {avance} %.",
    'presupuesto.enBreve.gastado.figuraSinAvance.enCurso':
      'Barra: gastat fins ara el {pct} % del que pot gastar.',
    'presupuesto.enBreve.enQue.mayoria.enCurso': 'La major part ha anat a {a} i a {b}.',
    'presupuesto.enBreve.enQue.primero.enCurso': "El que més se n'ha endut és {a}, seguit de {b}.",
    'presupuesto.enBreve.enQue.uno.enCurso': "Tot el que s'ha gastat ha anat a {a}.",
    'presupuesto.enBreve.enQue.dominante.enCurso':
      "En {capitulo} hi ha {definitivo} pressupostats i se n'han gastat {ejecutado}.",
    'presupuesto.cap.fuente':
      "Font: Ajuntament de Riba-roja · estats d'execució pressupostària{fecha}.",
    'presupuesto.cap.fecha': ' · llistat a {fecha}',
    'presupuesto.econ.eyebrow': 'Despeses aprovades {year} · CONPREL · en què',
    'presupuesto.econ.title': 'En què preveu gastar-se els diners públics',
    'presupuesto.econ.cero':
      "El capítol {code}, {label}, està aprovat a 0 € i per això no té barra. Es deixa dit en compte d'ometre'l.",
    'presupuesto.econ.ceroVarios':
      "Els capítols {lista} estan aprovats a 0 € i per això no tenen barra. Es deixen dits en compte d'ometre'ls.",
    'presupuesto.econ.cero.y': 'i',
    'presupuesto.econ.sinDato':
      "CONPREL no porta l'import del capítol {code}, {label}. Sense dada en la font: no es pinta barra ni es compta com a 0 €.",
    'presupuesto.econ.sinDatoVarios':
      "CONPREL no porta l'import dels capítols {lista}. Sense dada en la font: no es pinten barres ni es compten com a 0 €.",
    'presupuesto.econ.sinTotal':
      "CONPREL no porta el total de despeses d'este exercici: les barres es comparen entre si i no es dona percentatge sobre un total que no consta.",
    'presupuesto.ing.sinTotal':
      "CONPREL no porta el total d'ingressos d'este exercici: les barres es comparen entre si i no es dona percentatge sobre un total que no consta.",
    'presupuesto.ing.eyebrow': "Ingressos aprovats {year} · CONPREL · d'on",
    'presupuesto.ing.title': "D'on vénen els ingressos municipals",
    'presupuesto.descuadre':
      "**Este pressupost no quadra en la font del ministeri:** atribuïx {ingresos} d'ingressos enfront de {gastos} de despeses, {dif} de diferència. Un pressupost general s'aprova **sense dèficit inicial** (art. 165.4 del text refós de la Llei d'Hisendes Locals) i l'exigència val en els dos sentits: tampoc hauria de sobrar. En eixe mateix fitxer, altres entitats quadren al cèntim. No és un romanent ni un coixí: és un desquadrament, i no sabem si està en el que va remetre l'ajuntament o en com ho publica el ministeri.",
    'presupuesto.prog.eyebrow':
      'Despeses aprovades {year} · classificació per programes · per a què',
    'presupuesto.prog.title': 'Els mateixos {total} repartits per finalitat',
    'presupuesto.prog.title.sinTotal': 'Les despeses aprovades, repartides per finalitat',
    'presupuesto.prog.sinDato':
      "CONPREL no porta l'import de {lista}. Sense dada en la font: no es pinta barra ni es compta com a 0 €.",
    'presupuesto.prog.nota':
      "Un altre tall dels mateixos diners, no uns altres diners: l'econòmica diu «en què», esta diu «per a què». No es creuen entre si.",
    'presupuesto.prog.deuda':
      "El programa «Deute públic» ({importe}) és el que s'aparta este exercici per a atendre el deute. No és el saldo viu de més avall —{deuda}— i les dos xifres no se sumen.",
    'presupuesto.prog.glosa.deuda': "el que s'aparta este any per a atendre'l",
    'presupuesto.prog.glosa.basicos':
      'seguretat, urbanisme i habitatge, benestar comunitari, medi ambient',
    'presupuesto.prog.glosa.social': "pensions, servicis socials, foment de l'ocupació",
    'presupuesto.prog.glosa.preferentes': 'sanitat, educació, cultura, esport',
    'presupuesto.prog.glosa.economico':
      'agricultura, indústria, comerç, turisme, transport, infraestructures',
    'presupuesto.prog.glosa.general':
      'òrgans de govern, servicis generals, administració financera',
    'presupuesto.deuda.eyebrow': 'Endeutament · saldo a 31 de desembre',
    'presupuesto.deuda.saldo': 'deute viu a 31/12/{year}',
    'presupuesto.deuda.desde': 'Des de {anio}: {delta}',
    'presupuesto.deuda.nota1':
      "És el saldo que l'Ajuntament devia en tancar l'exercici. **No és el programa «Deute públic» del pressupost**{importe}, que és el que s'aparta cada any per a atendre'l: són dos xifres distintes i no se sumen.",
    'presupuesto.deuda.nota1.importe': ' —{x} en {year}—',
    'presupuesto.deuda.nota2':
      "Riba-roja se situa **per damunt del {percentil} %** dels {n} ajuntaments de l'entrega —dels quals **{aCero} declaren zero deute**—, així que la mediana del repartiment és {mediana} i el percentil diu poc per si sol. El p90 de l'entrega està en {p90}.",
    'presupuesto.deuda.noPublicados':
      'Sense entrega publicada encara: {lista}. La sèrie es talla ací perquè el Ministeri encara no ha publicat eixe exercici, no perquè no hi haja deute.',
    'presupuesto.deuda.fuente': "Ministeri d'Hisenda · deute viu EE.LL.",
    'presupuesto.rendicion.eyebrow': 'Retiment de comptes · Plataforma del Tribunal de Comptes',
    'presupuesto.rendicion.titulo.enPlazo':
      'El Compte General de {ej} es va enviar el {fecha}, abans del {limite}',
    'presupuesto.rendicion.titulo.fuera':
      'El Compte General de {ej} es va enviar el {fecha}, {n} dies després del {limite}',
    'presupuesto.rendicion.titulo.unDia':
      'El Compte General de {ej} es va enviar el {fecha}, un dia després del {limite}',
    'presupuesto.rendicion.titulo.diaLimite':
      'El Compte General de {ej} es va enviar el {fecha}, el mateix dia que la llei posa com a límit',
    'presupuesto.rendicion.titulo.pendiente':
      "La plataforma encara no registra l'enviament del Compte General de {ej}; el termini acaba abans del {limite}",
    'presupuesto.rendicion.titulo.sinFecha':
      'La plataforma no publica quan es va enviar el Compte General de {ej}',
    'presupuesto.rendicion.rendidas': '{a} de {n}',
    'presupuesto.rendicion.rendidas.pie': 'exercicis amb el compte retut, {desde}–{hasta}',
    'presupuesto.rendicion.tabla': "Dates d'aprovació i enviament del Compte General per exercici",
    'presupuesto.rendicion.col.ejercicio': 'Exercici',
    'presupuesto.rendicion.col.presupuesto': 'Pressupost aprovat',
    'presupuesto.rendicion.col.pleno': 'Compte aprovat pel Ple',
    'presupuesto.rendicion.col.envio': 'Compte enviat',
    'presupuesto.rendicion.enPlazo': 'en termini',
    'presupuesto.rendicion.dias': '+{n} dies',
    'presupuesto.rendicion.dia': '+1 dia',
    'presupuesto.rendicion.diaLimite': 'el dia límit',
    'presupuesto.rendicion.pendiente': 'termini obert',
    'presupuesto.rendicion.sinFecha': 'sense data',
    'presupuesto.rendicion.recuento':
      'Amb data publicada, en termini: pressupost {pres} de {presDe} · aprovació del compte {pleno} de {plenoDe} · enviament {envio} de {envioDe}.',
    'presupuesto.rendicion.recuento.sinFecha':
      ' {n} dates que la plataforma no publica queden fora del recompte.',
    'presupuesto.rendicion.nota.porque':
      '**Per què importa.** Presentar el Compte General davant la Sindicatura de Comptes és requisit per a rebre el Fons de Cooperació Municipal de la Generalitat ({ley}).',
    'presupuesto.rendicion.nota.porque.ley': 'Llei 5/2021, art. 4.2',
    'presupuesto.rendicion.nota.fechas':
      "**Les dates són les que l'Ajuntament registra en la plataforma.** Només se'n contrasten tres, les dels actes als quals la llei posa termini. La liquidació i l'informe de la Comissió Especial de Comptes també tenen termini, però per a un altre acte —confeccionar-la, sotmetre el compte a informe—, així que la seua data no prova ni el compliment ni el retard: són a la pàgina de cada exercici, enllaçada des de l'any.",
    'presupuesto.rendicion.nota.antesDe':
      "La llei diu «antes del día»: una data que cau en el mateix dia límit ja compta fora de termini, i els dies es compten des d'eixa data.",
    'presupuesto.rendicion.fuente': "Plataforma de Rendició de Comptes · consulta de l'Ajuntament",
    'presupuesto.puente.contratos':
      'Els contractes, les obres i les subvencions tenen la seua pròpia pàgina: s’acumulen al llarg de diversos exercicis i no es comparen amb el pressupost d’un any.',
    'presupuesto.puente.contratos.enlace': 'Veure contractes →',
    'contratos.entradilla':
      'Què contracta l’Ajuntament, a qui li ho adjudica i quant sense convocatòria oberta. També les obres publicades, els anuncis europeus i les subvencions.',
    'contratos.enBreve.intro':
      'L’essencial, en poques preguntes. Cada resposta enllaça amb la secció que la demostra. Només compta allò publicat en el registre de contractes: el que no hi arriba no és ací.',
    'contratos.enBreve.cuanto.pregunta': 'Quant s’ha contractat?',
    'contratos.enBreve.cuanto.cifraNota': 'adjudicat sense IVA',
    'contratos.enBreve.cuanto.frase':
      '{n} contractes [[adjudicado|adjudicats]] entre {desde} i {hasta}: és la suma de {k} exercicis, no el d’un any.',
    'contratos.enBreve.cuanto.fraseSinPeriodo': '{n} contractes adjudicats.',
    'contratos.enBreve.cuanto.sinImporte': 'D’estos, {n} no publiquen l’import i no sumen.',
    'contratos.enBreve.cuanto.ventas':
      '{n} són vendes de parcel·les: ací l’Ajuntament cobra, no paga.',
    'contratos.enBreve.cuanto.mayorConcesion':
      '[[concesion|Una sola concessió]], de {importe}, és el {pct} % d’eixa suma. És el seu valor estimat per tot el termini, no una despesa anual, i no ix del pressupost municipal: ho paga el veí en la seua factura.',
    'contratos.enBreve.cuanto.lotes': 'Cada [[lote|lot]] compta com un contracte.',
    'contratos.enBreve.cuanto.mayor': 'Un sol contracte, de {importe}, és el {pct} % d’eixa suma.',
    'contratos.enBreve.aQuien.pregunta': 'A qui se li adjudica?',
    'contratos.enBreve.aQuien.cifra': '{n} de cada 100 €',
    'contratos.enBreve.aQuien.cifraNota': 'a cinc empreses',
    'contratos.enBreve.aQuien.frase':
      'La major, ella sola, suma {mayor} de cada 100 €. En total són {total} adjudicataris.',
    'contratos.enBreve.aQuien.salvedad':
      'Suma allò adjudicat en anys diferents i per terminis diferents, també allò ja acabat o resolt: diu on es va concentrar allò adjudicat, no qui cobra cada any.',
    'contratos.enBreve.aQuien.figura':
      'Cinc empreses sumen {n} de cada 100 € adjudicats; la resta d’adjudicataris, {resto}.',
    'contratos.enBreve.aQuien.cinco': 'Cinc empreses: {n}',
    'contratos.enBreve.aQuien.resto': 'La resta: {n}',
    'contratos.enBreve.sinConcurso.pregunta': 'Quant s’adjudica sense concurs?',
    'contratos.enBreve.sinConcurso.cifra': '{n} de cada 100',
    'contratos.enBreve.sinConcurso.cifraNota': 'contractes',
    'contratos.enBreve.sinConcurso.frase':
      'De {de} contractes adjudicats, {n} van ser sense [[licitacion|convocatòria oberta]]: {menores} [[contratoMenor|contractes menors]] i {negociados} [[negociadoSinPublicidad|negociats sense publicitat]].',
    'contratos.enBreve.sinConcurso.dana': 'Dels negociats, {n} són per la DANA.',
    'contratos.enBreve.sinConcurso.importe': 'Per import són el {pct} %.',
    'contratos.enBreve.sinConcurso.importeSinElMayor':
      'Per import són el {pct} %; apartant el contracte més gran, el {sin} %.',
    'contratos.enBreve.sinConcurso.salvedad':
      'La llei permet estes vies en certs casos. Esta xifra no diu si cada contracte s’hi ajusta, ni que en els altres hi haguera competència: mesura quant s’adjudica sense convocatòria oberta.',
    'contratos.seccion.sinConvocatoria': 'Sense convocatòria oberta',
    'contratos.sinConvocatoria.titulo': 'Sense convocatòria oberta: {n} de {de}',
    'contratos.sinConvocatoria.intro':
      'Els contractes que s’adjudiquen sense un anunci obert a qualsevol empresa: els contractes menors i els negociats sense publicitat. Els derivats d’un acord marc no compten, perquè la seua licitació sí que es va publicar.',
    'contratos.sinConvocatoria.via': 'Via',
    'contratos.sinConvocatoria.contratos': 'Contractes',
    'contratos.sinConvocatoria.importe': 'Import sense IVA',
    'contratos.sinConvocatoria.menores': 'Contractes menors',
    'contratos.sinConvocatoria.negociados': 'Negociats sense publicitat',
    'contratos.sinConvocatoria.dana': 'd’estos, per la DANA',
    'contratos.sinConvocatoria.total': 'Sense convocatòria oberta',
    'contratos.sinConvocatoria.todos': 'Tots els adjudicats',
    'contratos.sinConvocatoria.cuota': 'Són {n} de cada 100 contractes adjudicats.',
    'contratos.sinConvocatoria.competencia':
      'Que hi haja convocatòria tampoc assegura competència: a algunes es presenta una sola empresa.',
    'contratos.sinConvocatoria.gestion': 'Contractes amb una sola oferta →',
    'contratos.pie.presupuesto': 'Pressupost →',
    'contratos.pie.gestion': 'Terminis i concurrència →',
    'presupuesto.contra.eyebrow': 'Contractació i subvencions',
    'presupuesto.contra.title': 'Contractes, obres, anuncis i convocatòries',
    'presupuesto.contra.intro':
      "El pressupost s'aprova i s'executa cada any; la contractació s'acumula al llarg de diversos exercicis. Així que **estos quatre recomptes no són el repartiment d'un pressupost anual**: cadascun porta el període que abasta, llevat de les obres, les fitxes de les quals no porten totes data. Cada targeta compta des de la seua pròpia font i obri la seua: només la de contractes menors es mesura **sobre els contractes adjudicats i sense IVA**, amb els mateixos predicats que les fitxes de baix.",
    'presupuesto.contra.menores': 'Contractes menors',
    'presupuesto.contra.menores.nota':
      "de {adj} adjudicats{span} · {importe} sense IVA: el {pctN} % dels expedients i el {pctImporte} % de l'import",
    'presupuesto.contra.menores.link': 'Via directa ↓',
    'presupuesto.contra.obras': 'Obres publicades',
    'presupuesto.contra.obras.nota':
      'fitxes municipals · {renove} del Pla RENOVE i {feder} del FEDER, ja executades',
    'presupuesto.contra.obras.link': 'Fitxes ↓',
    'presupuesto.contra.ted': 'Llindar europeu · TED',
    'presupuesto.contra.ted.nota': 'anuncis{span} · {valued} amb import, {total}',
    'presupuesto.contra.ted.mayor': ', el {pct} % en un sol anunci',
    'presupuesto.contra.ted.link': 'Anuncis ↓',
    'presupuesto.contra.bdns': 'Subvencions · BDNS',
    'presupuesto.contra.bdns.nota': 'convocatòries municipals en la Base Nacional{span}',
    'presupuesto.contra.bdns.recibidas':
      ' · i {n} concessions a l’Ajuntament{span}, {importe} concedits',
    'presupuesto.contra.bdns.link': 'Convocatòries ↓',
    'presupuesto.pie.fuentes.a': 'Fonts: pressupost aprovat de ',
    'presupuesto.pie.fuentes.conprel': "CONPREL, Ministeri d'Hisenda ↗",
    'presupuesto.pie.fuentes.b': " · estat d'execució de l'Ajuntament de Riba-roja · ",
    'presupuesto.pie.fuentes.deuda': "deute viu d'EE.LL. ↗",
    'presupuesto.pie.fuentes.rendicion': 'Plataforma de Rendició de Comptes ↗',
    'presupuesto.pie.fuentes.c': '. Instantània del {fecha}.',
    'presupuesto.pie.eficiencia': 'Cost dels servicis →',
    'presupuesto.pie.datos': 'Dades obertes →',
    'presupuesto.pie.metodologia': 'Metodologia →',
    'cargos.detalle.ficha.eyebrow': 'Portal de transparència',
    'cargos.detalle.ficha.title': 'La seua fitxa biogràfica oficial',
    'cargos.detalle.ficha.note':
      "Document publicat pel mateix Ajuntament. Mai s'enllaça la fitxa d'una altra persona: si el creuament és ambigu, no se'n mostra cap.",
    'cargos.detalle.ficha.cobertura': 'fitxes publicades',
    'cargos.detalle.ficha.enlace': 'Dades biogràfiques (PDF)',
    'cargos.detalle.ficha.sin.title': "L'Ajuntament no publica la seua fitxa.",
    'cargos.detalle.ficha.sin.body':
      "La pàgina de la Corporació Municipal enllaça un CV en PDF al costat de cada regidor; al costat d'aquest escó no n'hi ha cap.",
    'cargos.detalle.ficha.sin.ausente':
      "Tampoc no figurava en la pàgina que el portal feia servir fins al setembre de 2026: aquest lloc la va llegir {lecturas} vegades (primera lectura, {primera}; última, {ultima}) i en cap no enllaçava el d'aquest escó. D'abans no n'hi ha còpia —aquella pàgina no és a l'Internet Archive—, i una absència sense registre no és una retirada.",
    'cargos.detalle.ficha.sin.presente':
      "La pàgina que el portal feia servir fins al setembre de 2026 sí que l'enllaçava: hi figurava en les {lecturas} lectures que en va fer aquest lloc (primera lectura, {primera}; última, {ultima}).",
    'cargos.detalle.mandato.eyebrow': 'Suport electoral',
    'cargos.detalle.mandato.title': 'Amb quants vots va arribar la seua llista',
    'cargos.detalle.mandato.municipales': 'municipals',
    'cargos.detalle.mandato.note':
      'Percentatge de la candidatura, no de la persona: a les municipals es vota llista tancada.',
    'cargos.detalle.mandato.abstencion': 'abstenció',
    'cargos.detalle.pago.eyebrow': 'Retribució · acord plenari',
    'cargos.detalle.pago.title': 'Què cobra pel càrrec',
    'cargos.detalle.pago.sinDedicacion':
      "Sense dedicació retribuïda en l'acord de la corporació. Percep, si escau, assistències per sessió, que no consten en esta font.",
    'cargos.detalle.pago.fuente': 'Font: acord plenari de retribucions.',
    'cargos.detalle.pago.antiguedad':
      'Inclou {antiguedad} d’antiguitat personal, que va amb qui ocupa el càrrec i no amb el càrrec; sense ella, {base}.',
    'cargos.detalle.pago.noDisponible':
      "No s'ha pogut carregar l'acord de retribucions, així que ací no consta què cobra pel càrrec. Açò no significa que no tinga dedicació.",
    'cargos.detalle.area.eyebrow': 'Contractació de les seues àrees',
    'cargos.detalle.area.title': 'Diners adjudicats a les regidories que hui dirigeix',
    'cargos.detalle.area.titleRango':
      'Diners adjudicats entre {desde} i {hasta} a les regidories que hui dirigeix',
    'cargos.detalle.area.titleAnio':
      'Diners adjudicats a les regidories que hui dirigeix: tots els contractes són del {anio}',
    'cargos.detalle.area.titleAnioConFecha':
      'Diners adjudicats a les regidories que hui dirigeix: els contractes amb data són del {anio}',
    'cargos.detalle.area.intro':
      "Imports adjudicats a les àrees de què hui és responsable, sumats al llarg de tot el registre, les dirigira qui les dirigira: no és la contractació del seu mandat. És contractació de la regidoria, no de la persona: els contractes els adjudica l'òrgan de contractació de l'Ajuntament.",
    'cargos.detalle.area.note':
      'Només contractes ja adjudicats i de categoria atribuïble a una àrea; la xifra es queda curta abans que assignar un responsable equivocat.',
    'cargos.detalle.stat.areasDelegadas': 'Àrees delegades',
    'cargos.detalle.stat.partyPromises': 'Promeses · partit',
    'cargos.detalle.stat.agendaItems': 'Punts del ple · àrees',
    'cargos.detalle.stat.noDisponible': 'No s’ha pogut carregar; no és un zero.',
    'cargos.detalle.stat.quejas': 'Queixes pendents',
    'cargos.detalle.portfolios.eyebrow': 'Àrees assignades',
    'cargos.detalle.portfolios.sinFicha': 'Sense fitxa d’àrea a /departamentos: {lista}',
    'cargos.card.departamentos': 'Departaments',
    'cargos.card.departamentos.mas': '+{n} més',
    'cargos.intro':
      'Qui forma la corporació, quines àrees porta cadascú, què cobren pel càrrec segons l’acord plenari i l’estadística del ministeri, què declara el seu CV per a les àrees que dirigeixen i quines queixes els arriben.',
    'cargos.card.sinCorreo': 'sense correu publicat',
    'cargos.card.sinRetrato': 'sense retrat a la font',
    'cargos.card.altaDesde': 'Presa de possessió davant el Ple el {fecha}',
    'cargos.card.hastaF': 'Regidora fins al {fecha}',
    'cargos.card.hastaM': 'Regidor fins al {fecha}',
    'cargos.card.acta': 'acta ↗',
    'cargos.card.alcalde': 'Alcalde',
    'cargos.card.alcaldesa': 'Alcaldessa',
    'cargos.card.biografia': 'Biografia →',
    'cargos.card.biografia.title': 'Informe biogràfic de l’agent periodista de CivicPulse',
    'cargos.card.buzonCompartido': '· bústia compartida per {n} càrrecs',
    'cargos.baja.renuncia': 'renúncia a l’acta',
    'cargos.baja.fallecimiento': 'defunció',
    'cargos.baja.perdida-condicion': 'pèrdua de la condició de regidor',
    'cargos.corporacion.eyebrow': 'Corporació Municipal',
    'cargos.corporacion.raspado': 'llista de càrrecs de ribarroja.es · actualitzada el {fecha}',
    'cargos.corporacion.correcciones.una':
      'Una correcció documentada: la pàgina de l’ajuntament encara no recull {cambios} que el Ple ja va acordar; s’aplica amb l’acta al costat.',
    'cargos.corporacion.correcciones':
      '{n} correccions documentades: la pàgina de l’ajuntament encara no recull {cambios} que el Ple ja va acordar; s’apliquen amb l’acta al costat.',
    'cargos.corporacion.baja.una': 'una baixa',
    'cargos.corporacion.bajas': '{n} baixes',
    'cargos.corporacion.alta.una': 'una alta',
    'cargos.corporacion.altas': '{n} altes',
    'cargos.corporacion.correccionesLink': 'com es corregeix la llista',
    'cargos.cargando': 'Carregant la llista de càrrecs…',
    'cargos.error': 'No s’ha pogut carregar la llista de càrrecs.',
    'cargos.enBreve.titulo': 'En resum',
    'cargos.enBreve.intro':
      "L'essencial, en poques preguntes. Cada resposta enllaça amb la secció que la demostra.",
    'cargos.enBreve.saltar': 'Botar a totes les dades ↓',
    'cargos.enBreve.sueldos.pregunta': 'Quant cobren?',
    'cargos.enBreve.sueldos.cifra': '{n} de {total}',
    'cargos.enBreve.sueldos.cifraNota': 'amb [[dedicacion|sou fixat pel ple]]',
    'cargos.enBreve.sueldos.frase':
      'Cobren entre {minimo} i {maximo} € bruts a l’any, segons el lloc. Els altres {sin} cobren per cada sessió a què assistixen.',
    'cargos.enBreve.sueldos.nota': 'Imports de {anio}, fixats pel ple el {fecha}.',
    'cargos.enBreve.sueldos.antiguedad': 'El més alt inclou {antiguedad} € d’antiguitat personal.',
    'cargos.enBreve.sueldos.ancla': 'Les retribucions, xifra a xifra ↓',
    'cargos.enBreve.fiscalizan.pregunta': 'Qui vigila el govern?',
    'cargos.enBreve.fiscalizan.cifra': '{n} de {total}',
    'cargos.enBreve.fiscalizan.cifraNota': 'sense àrees delegades',
    'cargos.enBreve.fiscalizan.frase':
      'No dirigixen cap àrea: voten en el ple i tenen dret a preguntar al govern.',
    'cargos.enBreve.fiscalizan.partidos': 'Són de {n} partits: {lista}.',
    'cargos.enBreve.fiscalizan.partido': 'Tots són de {partido}.',
    'cargos.enBreve.fiscalizan.ancla': 'Qui fiscalitza ↓',
    'cargos.enBreve.buscador.pregunta': 'A qui li pregunte per…?',
    'cargos.enBreve.buscador.asunto': 'Sobre «{tema}»:',
    'cargos.enBreve.buscador.frase':
      'Escriu un assumpte i et diem quina àrea el porta i qui la té hui.',
    'cargos.enBreve.buscador.etiqueta': 'Assumpte',
    'cargos.enBreve.buscador.ejemplos': 'Per exemple: {ejemplos}',
    'cargos.enBreve.buscador.lleva': 'El porta {quien}, en l’àrea «{cargo}».',
    'cargos.enBreve.buscador.llevan': 'El porten {quien}, en l’àrea «{cargo}».',
    'cargos.enBreve.buscador.razon': 'L’atribució la fem nosaltres. {razon}',
    'cargos.enBreve.buscador.competencia':
      'És a qui es pregunta: tindre una àrea delegada no és respondre de cada cas.',
    'cargos.enBreve.buscador.escribele': 'Escriu-li:',
    'cargos.enBreve.buscador.congelado':
      'És de l’àrea «{cargo}». Durant el període electoral no posem ací el nom de qui la porta: és en «Qui dirigix què».',
    'cargos.enBreve.buscador.sinTitular':
      'Hui no podem dir qui el porta: l’àrea «{cargo}» ja no figura en la llista de càrrecs.',
    'cargos.enBreve.buscador.sinAsignar':
      'Cap regidor té delegada esta àrea: pregunta en el registre general.',
    'cargos.enBreve.buscador.varios': 'Quin d’estos?',
    'cargos.enBreve.buscador.ninguno':
      'No el tenim en la llista. Les àrees de cada regidor són en «Qui dirigix què».',
    'cargos.enBreve.buscador.ancla': 'Les àrees de cada regidor ↓',
    'cargos.bajas.title': 'Ja no formen part de la corporació',
    'cargos.bajas.note':
      'Es conserven amb la data de cessament i l’acta que la recull. Res en present —retribució, àrees, queixes, encaix— es pinta sobre qui ja no ocupa l’escó.',
    'cargos.ispa.total': 'retribucions i assistències dels {n} electes · [[ispa|ISPA]] {year}',
    'cargos.ispa.totalNota':
      'No inclou les quotes empresarials a la Seguretat Social, el personal eventual ni l’assignació als grups polítics.',
    'cargos.ispa.trienios':
      'L’ISPA dona una sola xifra per fila, sense desglossament, i no diu si la seua inclou antiguitat, així que els seus {ispa} no tenen amb què comparar-se de front: els {total} del quadre porten l’antiguitat dins, i els {base} del càrrec són d’un altre any.',
    'cargos.hero.mandato': 'mandat {m}',
    'cargos.hero.lead':
      'El ple té {total} escons. {partido} suma {nGob} i es reparteix totes les àrees delegades; els {nOpo} restants no en dirigeixen cap, i eixe és el seu paper: fiscalitzar, no gestionar.',
    'cargos.hero.leadVarios':
      'El ple té {total} escons. {nGob} es reparteixen totes les àrees delegades; els {nOpo} restants no en dirigeixen cap, i eixe és el seu paper: fiscalitzar, no gestionar.',
    'cargos.hero.coste':
      'En {year}, els {n} electes d’aquell any van percebre {importe} entre retribucions i assistències, i cap va cobrar zero.',
    'cargos.hero.fichas': 'Fitxes biogràfiques oficials al portal: {n} de {total}',
    'cargos.composicion.title': 'Composició del ple · {n} escons',
    'cargos.composicion.gobiernan': 'amb àrees delegades · governen',
    'cargos.composicion.fiscalizan': 'sense àrees delegades · fiscalitzen',
    'cargos.retri.eyebrow': 'Retribucions · els {n}, cap a zero',
    'cargos.retri.eyebrowBase': 'Retribucions · ISPA {year}',
    'cargos.retri.title': 'Què cobra la corporació, i d’on ix cada xifra',
    'cargos.retri.antiguedadBadge': '· inclou {antiguedad} d’antiguitat personal',
    'cargos.retri.tramoAntiguedad':
      'Inclou {antiguedad} d’antiguitat personal de qui l’ocupa; sense ella, {base}.',
    'cargos.retri.tramoAntiguedadVarios':
      'Inclouen {antiguedad} d’antiguitat personal de qui ocupa estos càrrecs.',
    'cargos.retri.notaAntiguedad':
      '; d’ells, {antiguedad} són antiguitat personal, que va amb qui ocupa el càrrec i no amb el càrrec',
    'cargos.retri.noCuadra':
      'El repartiment entre dedicació i assistències no reconstruïx el total publicat, així que els subtotals de cada columna es retiren fins que quadren. La capçalera continua sent la xifra del ministeri.',
    'cargos.retri.fijadoPor': '· dedicació {dedicacion}, fixada en l’acord',
    'cargos.retri.asistenciasCargo': 'assistències per sessió',
    'cargos.retri.asistenciasCargoNota': '· sense dedicació, segons l’acord',
    'cargos.retri.acuerdo': 'acord',
    'cargos.retri.cargando': 'retribució · carregant…',
    'cargos.retri.noDisponible': 'retribució no disponible',
    'cargos.retri.noDisponibleNota':
      '· no s’ha pogut carregar l’acord; no significa «sense dedicació»',
    'cargos.gobierno.eyebrow': 'Govern · {n} regidors amb àrees delegades',
    'cargos.gobierno.title': 'Qui dirigix què',
    'cargos.gobierno.areas': 'Àrees delegades · {n}',
    'cargos.oposicion.eyebrow': 'Oposició · {n} regidors sense àrees delegades',
    'cargos.oposicion.title': 'Qui fiscalitza',
    'cargos.oposicion.nota':
      'La seua fitxa està buida de gestió per institució, no per falta de dades. El que sí que tenen és vot en el ple i dret a preguntar.',
    'cargos.lista.titulo': 'Els {n} regidors',
    'cargos.lista.intro':
      'Qui governa i quines àrees porta cadascú, i qui no governa. Cada nom obri la seua fitxa.',
    'cargos.lista.saltar': 'Les targetes completes ↓',
    'cargos.lista.gobiernan': 'Governen · {n}',
    'cargos.lista.noGobiernan': 'No governen · {n} · sense àrees delegades',
    'cargos.lista.lleva': 'Porta: {areas}',
    'cargos.plantilla.puntero':
      'La plantilla municipal —les persones que treballen a l’Ajuntament, que no són càrrecs electes— és a',
    'cargos.fuentes':
      'Fonts: corporació i fotografies de ribarroja.es · retribucions fixades en l’acord de ple de {acuerdo} · imports percebuts de l’ISPA, Ministeri d’Hisenda i Funció Pública. Llista de càrrecs actualitzada el {fecha}.',
    'cargos.detalle.baja.banner':
      'Ja no forma part de la corporació: {motivo}. El Ple en va prendre raó el {fecha}.',
    'cargos.detalle.baja.fuente': 'Font',
    'cargos.detalle.portfolios.title': 'Regidories que gestiona',
    'cargos.detalle.promesas.eyebrow': 'Atribució al partit',
    'cargos.detalle.promesas.title': 'Promeses del partit',
    'cargos.detalle.promesas.viewAll': 'Veure totes les promeses →',
    'cargos.detalle.promesas.empty': "Sense promeses documentades d'este partit.",
    'cargos.detalle.promesas.noDisponible':
      'No s’ha pogut carregar el registre de promeses; no significa que el partit no en tinga cap.',
    'cargos.detalle.promesas.more': 'Veure {n} promeses més →',
    'cargos.detalle.agenda.eyebrow': "Punts de l'ordre del dia",
    'cargos.detalle.agenda.title': 'Punts del ple relacionats amb les seues àrees',
    'cargos.detalle.agenda.empty': 'Sense punts registrats que es relacionen amb les seues àrees.',
    'cargos.detalle.agenda.noDisponible':
      'No s’ha pogut carregar l’ordre del dia dels plens; no significa que no hi haja punts.',
    'cargos.detalle.agenda.more': '+ {n} punts anteriors',
    'cargos.detalle.agenda.more.uno': '+ 1 punt anterior',
    'cargos.detalle.quejas.eyebrow': 'Canal ciutadà',
    'cargos.detalle.quejas.title': 'Queixes que el canal li assigna per categoria',
    'cargos.detalle.biografia': 'Biografia →',
    'cargos.detalle.biografia.title': 'Informe biogràfic de l’agent periodista de CivicPulse',
    'cargos.detalle.atribucion': 'Atribució.',
    'cargos.detalle.quejas.viewAll': 'Veure canal complet →',
    'cargos.detalle.quejas.empty': 'Sense queixes assignades actualment.',
    'cargos.detalle.methodology': "Les promeses s'atribueixen al partit, no a persones.",
    'cargos.detalle.agenda.nota':
      'Es trien per tema, amb les àrees que té hui. L’ordre del dia no sempre diu quina regidoria proposa un punt: el tema es dedueix del departament que hi figura o de les paraules del títol. Diversos càrrecs comparteixen tema: si el títol no comença per un departament, el punt pot ser d’una altra regidoria. No es compten els que encapçala un departament que este càrrec no porta, ni les mocions, que les presenten els grups, ni les sessions anteriors al {fecha}, quan es va constituir esta corporació.',
    'cargos.detalle.agenda.nota.residuos':
      'Tampoc la recollida de residus: cap delegació l’esmenta pel seu nom, i això no vol dir que ningú no se n’encarregue.',
    'cargos.detalle.methodology.link': 'Llegir metodologia →',

    'encaje.eyebrow': 'Encaix declarat',
    'encaje.field.formacion': 'Formació',
    'encaje.field.experiencia': 'Ocupacions',
    'encaje.experiencia.alcance':
      '«Ocupacions» no compta el que la biografia recull com a carrera política; tampoc, si n’hi va haver, les àrees de mandats anteriors.',
    'encaje.value.relacionada': 'relacionada',
    'encaje.value.sin-relacion-declarada': 'sense relació declarada',
    'encaje.value.no-consta': 'no consta',
    // El connector, no el títol: el que va darrere és el text literal del CV.
    'encaje.card.soloEn': 'només en',
    'encaje.respaldo.autodeclarada':
      'El que ací es cita procedeix del CV que publica la mateixa persona; cap font independent no ho corrobora.',
    'encaje.respaldo.corroborada':
      'El que ací es cita ho avala a més alguna font independent de la persona.',
    'encaje.respaldo.discrepancia-documentada':
      'El que ací es cita arrossega una discrepància documentada sense resoldre.',
    'encaje.respaldo.mark.autodeclarada': 'autodeclarada',
    'encaje.respaldo.mark.corroborada': 'corroborada',
    'encaje.respaldo.mark.discrepancia-documentada': 'discrepància documentada',
    'encaje.card.sinCita':
      'El que es compara és el CV que la mateixa persona declara i l’ajuntament publica; ací no se’n cita cap entrada, així que no hi ha cap referència de la qual dir en què se sosté.',
    'encaje.aviso.label': 'Advertiment de la biografia',
    'encaje.aviso.label.ficha': 'Advertiment sobre aquesta fitxa',
    'encaje.aviso.contradice': 'contradicció sense resoldre',
    'encaje.aviso.corrobora': 'una altra font ho confirma',
    'encaje.aviso.matiza': 'matís',
    'encaje.aviso.area':
      'Les seues àrees delegades van canviar durant el mandat. Esta fila jutja una àrea que porta hui; la biografia es va escriure amb el repartiment anterior.',
    'encaje.card.gaps': 'què falta',
    'encaje.card.law': 'què exigeix la llei',
    'encaje.sinDelegacion.label': 'Sense delegació d’àrea',
    'encaje.sinDelegacion.note':
      'No dirigeix cap regidoria, així que no hi ha àrea amb què comparar. El bloc en blanc reflecteix qui governa, no qui està format.',
    'encaje.sinDelegacion.seccion':
      'No dirigeixen cap regidoria, així que en «Encaix declarat» no hi ha àrea amb què comparar. El bloc en blanc reflecteix qui governa, no qui està format.',
    'encaje.seccion.autodeclarada':
      'En «Encaix declarat», el que citen les targetes procedeix del CV que publica la mateixa persona; cap font independent no ho corrobora.',
    'encaje.card.marca.autodeclarada': 'CV declarat per la persona',
    'encaje.sinRevisar.label': 'Encara sense revisar',
    'encaje.sinRevisar.note':
      'Dirigeix una àrea i encara no hem revisat quina formació i experiència declara. El buit és nostre, no seu: no diu res d’aquesta persona, només que encara no hem fet la feina.',
    'encaje.matrix.title': 'Què declara per a cada àrea que dirigeix',
    'encaje.matrix.intro':
      'Àrea per àrea, si la formació i les ocupacions que declara al seu CV publicat guarden relació amb la matèria. No és una qualificació: no hi ha nota, ni suma, ni ordre. «No consta» vol dir que la font publicada no ho recull.',
    'encaje.matrix.dept': 'Veure departament',
    'encaje.matrix.signed': 'Revisat i signat per',
    'encaje.ley.eyebrow': 'Requisits legals',
    'encaje.ley.title': 'Què exigeix la llei per a cada lloc',
    'encaje.ley.titulacion': 'Titulació exigida',
    'encaje.ley.ninguna': 'cap',

    'departamentos.eyebrow': 'Rendició de comptes',
    'departamentos.title': 'Departaments · compromisos i terminis',
    'departamentos.subtitle':
      'Seguiment per regidoria dels acords aprovats en ple i de les promeses amb termini. Les votacions transcrites són el fet primari; les promeses són secundàries.',
    'departamentos.reglas':
      "La casella «{casilla}» d'una regidoria ix amb «—» fins que almenys una de les seues queixes ha arribat al registre de l'Ajuntament: fins aleshores no li deu cap resposta. Un termini vençut s'assenyala com a avís; mai canvia l'estat d'un acord ni d'una promesa.",
    'departamentos.card.responsable': 'Responsable',
    'departamentos.card.sinResponsable': 'Sense regidor/a assignat',
    'departamentos.card.votes': 'Vots',
    'departamentos.card.aprobados': 'Aprovats',
    'departamentos.card.vencidos': 'Terminis vençuts',
    'departamentos.card.sinPlazoFechado': 'sense termini datat',
    'departamentos.card.deConPlazo': 'de {n} amb termini datat',
    'departamentos.card.verResponsable': 'Veure responsable',
    'departamentos.card.contratacion': 'Contractació',
    'departamentos.sinConcejalia': 'sense regidoria assignada',
    'departamentos.plazoVencido': 'termini vençut',
    'departamentos.card.contratos': 'contractes',
    'departamentos.card.promesas': 'Promeses',
    'departamentos.card.quejas': 'Queixes obertes',
    'departamentos.card.declaraciones': 'Declaracions acarades',
    'departamentos.card.sinContraste': 'sense contrast',
    'departamentos.card.sinVotoTranscrito': 'sense vot transcrit',
    'departamentos.detalle.back': '← Tots els departaments',
    'departamentos.detalle.compromisos': 'Compromisos plenaris',
    'departamentos.detalle.promesas': 'Promeses electorals',
    'departamentos.detalle.agendas': 'Punts debatuts sense vot transcrit',
    'departamentos.detalle.quejas': 'Queixes ciutadanes actives',
    'departamentos.detalle.declaraciones.eyebrow': 'Declaracions en ple',
    'departamentos.detalle.declaraciones.title':
      'El que es va dir en ple sobre els temes d’aquesta àrea',
    'departamentos.detalle.declaraciones.aviso':
      'Les va pronunciar qualsevol grup municipal, no necessàriament qui dirigeix l’àrea: s’agrupen per tema, no per qui parla.',
    'departamentos.detalle.declaraciones.vacio':
      'Encara no hi ha declaracions acarades amb un document sobre els temes d’aquesta àrea.',
    'departamentos.detalle.barra.titulo': 'Contrast amb les dades',
    'departamentos.detalle.barra.resto': 'acarades · {total} en total',
    'departamentos.detalle.barra.sinContraste': 'Sense contrast',
    'departamentos.detalle.empty.votes':
      "Encara no hem transcrit cap votació d'aquesta regidoria. Quan se'n transcriga alguna, apareixerà ací.",
    'departamentos.detalle.error.votes':
      "No s'han pogut carregar les votacions; no vol dir que no n'hi haja cap de transcrita.",
    'departamentos.detalle.empty.promesas': 'Sense promeses registrades per a aquesta regidoria.',
    'departamentos.detalle.empty.quejas':
      'Sense queixes ciutadanes actives per a aquesta regidoria.',
    'plazo.vencido': "termini vençut · sense evidència d'execució",
    'plazo.hint':
      "Data de compromís superada sense que s'haja registrat evidència d'execució. L'estat editorial NO canvia automàticament.",
    'departamentos.plazosVencidos': 'terminis vençuts',

    // Accessibilitat
    'a11y.skipToContent': 'Saltar al contingut',
    'a11y.secciones': 'Seccions',
    'a11y.editorialLabel': 'El Mirador · butlletí cívic',
    'a11y.mainLabel': 'Mapa i butlletí',
    'a11y.kpiLabel': 'Indicadors del municipi',

    // Portada ("El Mirador")
    'landing.masthead.kicker': 'CivicPulse · Butlletí',
    'landing.masthead.title': 'El Mirador',
    'landing.masthead.tagline': 'Diari cívic · Riba-roja de Túria',
    'landing.masthead.proposito':
      'CivicPulse mostra qui dirigeix el teu ajuntament, què fa i quant costa — amb una font per a cada xifra.',
    'landing.enBreve.pleno.sinPuntos': 'Encara no hem recollit el seu ordre del dia.',
    'landing.enBreve.pleno.votos': "Hem transcrit {n} votacions d'eixa sessió.",
    'landing.enBreve.pleno.votos.una': "Hem transcrit una votació d'eixa sessió.",
    'landing.enBreve.pleno.sinVotos': 'Encara no hem transcrit cap de les seues votacions.',
    'landing.enBreve.pleno.aviso': "Pot haver-n'hi més: només comptem les que hem transcrit.",
    'landing.queja.kicker': 'Veu ciutadana · canal directe',
    'landing.queja.title': 'Denuncia un clot en 10 segons.',
    'landing.queja.body1': 'Obri el bot de Telegram, envia',
    'landing.queja.body2':
      ", adjunta foto i ubicació. Si 10 veïns la recolzen, entra al Registre Electrònic de l'Ajuntament com a sol·licitud oficial. Rellotge legal públic, sense cost, sense dades personals publicades.",
    'landing.queja.cta': 'Obrir el bot →',
    'landing.queja.privacy': 'Com protegim les teues dades',
    'landing.section.reportajes': 'Reportatges · CivicPulse',
    'landing.section.pleno': 'Ple municipal',
    'landing.section.promesas': 'Seguiment de promeses',
    'landing.section.rendicion': 'Retiment de comptes per regidoria',
    'landing.section.prensa': 'Premsa',
    'landing.section.contratos': 'Contractes adjudicats',
    'landing.contratos.acumulado': 'Acumulat',
    'landing.contratos.recientes': 'a sota, les últimes adjudicacions',
    'landing.contratos.importes': 'import adjudicat, sense IVA',
    'landing.contratos.sinImporte': '{n} sense import publicat',
    'landing.contratos.lote.conBase':
      "Lot {n} de {total}{exp}. L'enllaç obri la fitxa de l'expedient sencer, el pressupost base del qual és {base}.",
    'landing.contratos.lote.deTotal':
      "Lot {n} de {total}{exp}. L'enllaç obri la fitxa de l'expedient sencer, no la d'este lot.",
    'landing.contratos.lote.simple':
      "Lot {n}{exp}. L'enllaç obri la fitxa de l'expedient sencer, no la d'este lot.",
    'landing.contratos.lote.sinNumero':
      "Un de diversos contractes que comparteixen expedient{exp}. L'enllaç obri la seua fitxa sencera, no la d'este contracte.",
    'landing.section.empleo': 'Ocupació · Agència de Col·locació',
    'landing.section.eventos': 'Pròxims esdeveniments',
    'landing.section.participa': 'Participació ciutadana',
    'landing.reportajes.all': 'Tots els reportatges →',
    'landing.reportajes.piece': 'peça',
    'landing.reportajes.pieces': 'peces',
    'reportajes.correcciones.una': 'Amb 1 [[correccion|correcció publicada]]',
    'reportajes.correcciones': 'Amb {n} [[correccion|correccions publicades]]',
    'reportajes.correcciones.aviso.una': 'Una correcció publicada: {fecha}',
    'reportajes.correcciones.aviso.varias': '{n} correccions publicades · l’última: {fecha}',
    'reportajes.correcciones.aviso.verUna': 'veure-la al final ↓',
    'reportajes.correcciones.aviso.verVarias': 'totes al final ↓',
    'reportajes.correcciones.titulo': 'Correccions',
    'reportajes.correcciones.entrada': 'Correcció · {fecha}.',
    'landing.alcalde.role': 'Alcalde',
    'landing.empleo.all': 'Veure totes les ofertes →',
    'landing.contratos.todos': 'Veure tots els contractes →',
    'landing.promesas.blurb':
      'Compromisos públics documentats, cadascun amb la seua cita i la font que la recull: el document oficial o la notícia.',
    'landing.promesas.delAlcaldia': "{n} promeses del partit de l'alcaldia ({partido})",
    'landing.promesas.delAlcaldia.una': "1 promesa del partit de l'alcaldia ({partido})",
    'landing.promesas.porPartido': '{n} promeses, per partit:',
    'landing.promesas.cta': 'Veure totes les promeses →',
    'landing.rendicion.blurb':
      'Reunix per regidoria els vots de ple, les promeses electorals i les queixes del canal.',
    'landing.rendicion.cta': 'Veure per departament →',
    'landing.rendicion.cobertura': '{total} regidories; en {n} consta qui la porta.',
    'landing.rendicion.total': '{total} regidories.',
    'landing.escanos': 'escons',
    'landing.titulares': 'titulars',
    'landing.medios': 'mitjans',
    'landing.ofertas': 'ofertes',
    // Lo que la portada escribía a mano fuera del catálogo: ver la nota castellana.
    'landing.kpi.poblacion': 'Població',
    'landing.kpi.poblacionAnio': 'Població {anio}',
    'landing.kpi.poblacion.sub': 'en 10 anys · INE',
    'landing.kpi.poblacion.subSinDato': 'INE Padró',
    'landing.kpi.presupuesto': 'Pressupost',
    'landing.kpi.presupuestoAnio': 'Pressupost {anio}',
    'landing.kpi.presupuesto.definitivo': 'límit de despesa',
    'landing.kpi.presupuesto.ejec': 'gastat el {pct} %',
    'landing.kpi.presupuesto.ejecFecha': 'gastat el {pct} % a {fecha}',
    'landing.kpi.presupuesto.aprobado': "aprovat · Ministeri d'Hisenda",
    'landing.kpi.presupuesto.titulo':
      "{valor} de crèdit definitiu en {anio}, dels quals s'han gastat {ejecutado}. Estat d'execució de l'Ajuntament.",
    'landing.kpi.presupuesto.tituloAprobado':
      "{valor} aprovats per a {anio}, segons la base CONPREL del Ministeri d'Hisenda.",
    'landing.kpi.sinDato': 'sense dada',
    'landing.kpi.personal': 'Per al personal',
    'landing.kpi.personal.sub': 'del pressupost {anio}',
    'landing.kpi.personal.titulo':
      '{valor} del capítol 1, despeses de personal, dels {total} del pressupost {anio}.',
    'landing.kpi.contratos': 'Contractes adjudicats',
    'landing.kpi.contratos.sub': '{n} en {anios}, sumats',
    'landing.kpi.contratos.subSinAnios': '{n}, sumats',
    'landing.kpi.contratos.titulo':
      '{total}: la suma dels contractes adjudicats en {anios} que publiquen el seu import. Gobierto i Plataforma de Contractació del Sector Públic.',
    'landing.kpi.paro': 'Atur',
    'landing.kpi.paroPeriodo': 'Atur · {periodo}',
    'landing.kpi.paro.sub': 'respecte al mes anterior · SEPE',
    'landing.kpi.paro.subDesde': 'respecte a {periodo} · SEPE',
    'landing.kpi.paro.subSinPrevio': 'atur registrat · SEPE',
    'landing.kpi.pleno': 'Últim ple',
    'landing.kpi.pleno.sesiones': '{n} sessions',
    'landing.alcalde.promesas': 'promeses',
    'landing.alcalde.promesas.title': 'Promeses documentades del partit {grupo}',
    'landing.alcalde.puntos': 'punts en ple',
    'landing.alcalde.puntos.title':
      'Punts de l’ordre del dia relacionats amb les àrees de l’alcalde, en esta corporació i sense comptar mocions',
    'landing.alcalde.gobierno': 'Govern municipal',
    'landing.alcalde.tope': 'límit del pressupost {anio}',
    'landing.alcalde.definitivo.title':
      '{valor} de crèdit definitiu en {anio} —allò aprovat més les modificacions de crèdit—, dels quals s’han gastat {ejecutado} (obligacions reconegudes). Estat d’execució de l’Ajuntament.',
    'landing.alcalde.gastados': 'gastats',
    'landing.alcalde.gastadosA': 'gastats a {fecha}',
    'landing.alcalde.aprobado': 'pressupost aprovat {anio}',
    'landing.alcalde.aprobado.title':
      '{valor} de pressupost de despeses aprovat per a {anio}, segons CONPREL (Ministeri d’Hisenda). No és allò gastat.',
    'landing.alcalde.contratos': 'contractes adjudicats',
    'landing.alcalde.contratosEn': 'contractes adjudicats en {anios}',
    'landing.alcalde.sumados': 'sumats',
    'landing.alcalde.contratos.title':
      '{total}: la suma dels contractes adjudicats en {anios} que publiquen el seu import, no sols els d’este mandat. Gobierto i Plataforma de Contractació del Sector Públic.',
    'landing.alcalde.contratos.titleSinAnios':
      '{total}: la suma dels contractes adjudicats que publiquen el seu import, no sols els d’este mandat. Gobierto i Plataforma de Contractació del Sector Públic.',
    'landing.alcalde.subvenciones': 'subvencions concedides',
    'landing.alcalde.subvencionesEn': 'subvencions concedides en {anios}',
    'landing.alcalde.subvenciones.title': 'Subvencions concedides per l’Ajuntament (registre BDNS)',
    'landing.promesas.congelado': 'LOREG · congelat',
    'landing.topbar.edicion': 'ed. matí',
    'landing.empleo.cierra': 'tanca el {fecha}',
    'landing.contratos.sinCategoria': 'Contracte',
    'landing.contratos.sinAdjudicatario': 'Sense adjudicatari',
    'landing.contratos.concesion':
      'Concessió: l’import és el valor estimat per tot el seu termini, no una despesa anual.',
    'landing.contratos.concesionAnios':
      'Concessió: l’import és el valor estimat per tot el seu termini —{anios} anys—, no una despesa anual.',
    'landing.prensa.oficial': 'Oficial',
    'landing.prensa.oficial.title': 'Font primària · Ajuntament',
    'landing.participa.aviso': 'avís',
  },
}

function loadLocale() {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v && LOCALES.includes(v)) return v
  } catch {
    /* empty */
  }
  return DEFAULT_LOCALE
}

const LocaleContext = createContext({
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  t: (k) => CATALOGUE[DEFAULT_LOCALE][k] ?? k,
})

export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState(loadLocale)

  useEffect(() => {
    document.documentElement.lang = locale
    try {
      localStorage.setItem(STORAGE_KEY, locale)
    } catch {
      /* empty */
    }
  }, [locale])

  const setLocale = useCallback((next) => {
    if (LOCALES.includes(next)) setLocaleState(next)
  }, [])

  const t = useCallback(
    (key) => {
      const table = CATALOGUE[locale] || CATALOGUE[DEFAULT_LOCALE]
      return table[key] ?? CATALOGUE[DEFAULT_LOCALE][key] ?? key
    },
    [locale],
  )

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t }}>{children}</LocaleContext.Provider>
  )
}

export function useLocale() {
  return useContext(LocaleContext)
}

export function useT() {
  return useContext(LocaleContext).t
}

/**
 * El rótulo de un valor de enum: su clave del catálogo, o `reserva` si la clave
 * no existe en ningún idioma.
 *
 * `t` devuelve la clave tal cual cuando falta, y «contrato.estado.formalized»
 * pintado en una pastilla es peor que el token crudo o que nada. Cada llamada
 * elige su reserva para pintar lo que se pintaba antes: el token crudo donde la
 * tabla escrita a mano caía a él (`STATUS_LABEL[s] || s`), `null` donde un valor
 * sin rótulo no se pintaba.
 *
 * @param {(clave: string) => string} t
 * @param {string} clave
 * @param {string | null} reserva
 * @returns {string | null}
 */
export function rotuloDe(t, clave, reserva) {
  const rotulo = t(clave)
  return rotulo === clave ? reserva : rotulo
}
