/**
 * Los lugares que se encienden en la ciudad gemela al elegir un servicio.
 *
 * Lista cerrada: cada uno con la página oficial que dice que es del Ayuntamiento
 * o que lo gestiona, abierta el día de `consultado`. OpenStreetMap dice dónde
 * está, no de quién es. Un lugar sin fuente se queda fuera, y así están las
 * pistas de tenis y la piscina de El Terreno y el cementerio de San Jaime.
 * También Territorio Joven: es municipal, pero su punto cae en la calle y no dice
 * en qué edificio está.
 *
 * Los colegios públicos son de la Generalitat, y así consta en su registro. Van
 * porque al Ayuntamiento le toca conservar y vigilar el edificio (art. 25.2.n de
 * la LRBRL): la página lo dice al elegir Educación. El Centro de Día es un
 * servicio público municipal con la gestión concedida a una empresa.
 *
 * De los centros educativos se enlaza la ficha que da el registro (JSON): su web
 * contesta la misma página a cualquier código, exista o no.
 */
import type { ServicioId } from '../../../src/scraper/servicios-municipales'

export interface Lugar {
  osm: string
  nombre: string
  servicio: ServicioId
  titularidad: { url: string; consultado: string }
}

const lugar = (osm: string, nombre: string, servicio: ServicioId, url: string): Lugar => ({
  osm,
  nombre,
  servicio,
  titularidad: { url, consultado: '2026-12-27' },
})

const AYUNTAMIENTO = 'https://www.ribarroja.es/es/'
/** Lo que lee la Guía de Centros de la Generalitat; el campo es `titular`. */
const CENTRO =
  'https://xacen-backend.gva.es/xacen-backend/api/v1/centro/datosGenerales?idioma=es&codCentro='

export const LUGARES: readonly Lugar[] = [
  lugar('node/5809597354', 'Ayuntamiento', 'gobierno', AYUNTAMIENTO),
  lugar(
    'node/473144158',
    'Jefatura de la Policía Local',
    'seguridad',
    AYUNTAMIENTO + 'seguridad_ciudadana/el_cuerpo/dependencias/contenidos/8901198/5947689',
  ),
  lugar(
    'way/566219300',
    'Biblioteca municipal del Trinquet',
    'cultura',
    AYUNTAMIENTO + 'bibliotecas_municipales',
  ),
  lugar(
    'way/662835745',
    'Biblioteca municipal Cervantes, en el Centro Social',
    'cultura',
    AYUNTAMIENTO + 'aviso/apertura-biblioteca-ii%3Acervantes',
  ),
  lugar(
    'way/542763138',
    'Centro de Día',
    'sociales',
    AYUNTAMIENTO +
      'noticia/concesi%C3%B3n-de-la-gesti%C3%B3n-del-servicio-p%C3%BAblico-de-centro-de-d%C3%ADa',
  ),
  lugar(
    'way/152520274',
    'Campo Municipal Francisco Soriano',
    'deporte',
    AYUNTAMIENTO + 'pagina/campo-municipal-francisco-soriano',
  ),
  lugar(
    'way/39586077',
    'Estadio Municipal Roberto Gil',
    'deporte',
    AYUNTAMIENTO + 'noticia/riba-roja-de-t%C3%BAria-llama-a-su-estadio-municipal-roberto-gil',
  ),
  lugar(
    'way/1095351062',
    'Complejo Deportivo La Mallà',
    'deporte',
    AYUNTAMIENTO + 'deportes/instalaciones',
  ),
  lugar(
    'way/39586076',
    'Polideportivo Municipal',
    'deporte',
    AYUNTAMIENTO + 'deportes/instalaciones',
  ),
  lugar('way/1242095512', 'CEIP Camp de Túria', 'educacion', CENTRO + '46024515'),
  lugar('way/1097452806', 'CEIP Cervantes', 'educacion', CENTRO + '46007281'),
  lugar('way/1178031442', 'CEIP Eres Altes', 'educacion', CENTRO + '46014984'),
  lugar('way/903588096', 'CEIP Mas de Escoto', 'educacion', CENTRO + '46016804'),
  lugar(
    'node/12504460377',
    'Conservatorio Profesional de Música',
    'educacion',
    CENTRO + '46018904',
  ),
  lugar('way/152522312', 'Escuela infantil municipal Riu Túria', 'educacion', CENTRO + '46025404'),
]
