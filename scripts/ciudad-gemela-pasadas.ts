#!/usr/bin/env tsx
/**
 * Lanza las pasadas de la ciudad gemela: un modelo reparte once ejercicios seguidos.
 *
 *   npm run ciudad:pasadas -- --modelo claude --tanda piloto
 *   npm run ciudad:pasadas -- --modelo gemma --tanda piloto --segundos 1800
 *
 * La lanza una persona: ningún trabajo programado la llama. Se corta con Ctrl-C o a los
 * segundos que se digan, y al volver a lanzarla sigue donde se quedó. Claude gasta la cuota
 * de la suscripción; Gemma corre en este equipo y ocupa unos 7 GB de memoria.
 */
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { ejerciciosDe } from '../src/scraper/reparto'
import { orden, VERSION_CONSIGNA } from '../src/scraper/reparto-consigna'
import {
  huellaDeCuentas,
  juega,
  leeRegistro,
  type Cabecera,
  type Decision,
} from '../src/scraper/reparto-registro'
import {
  claude,
  descargaGemma,
  gemma,
  Interrupcion,
  sondea,
  SONDA,
  type Gobernante,
} from './lib/gobernantes'
import {
  CARPETA,
  cierra,
  cuadraConSuPlan,
  pasadasDe,
  RAIZ,
  TANDAS,
  type Quien,
  type Tanda,
} from './lib/pasadas'

function opciones(args: string[]) {
  const v: Record<string, string> = {}
  for (let i = 0; i < args.length; i += 2) {
    if (!/^--(modelo|tanda|segundos)$/.test(args[i]) || args[i + 1] === undefined)
      throw new Error(`no entiendo ${args.slice(i).join(' ')}`)
    v[args[i].slice(2)] = args[i + 1]
  }
  if (v.modelo !== 'claude' && v.modelo !== 'gemma') throw new Error('di --modelo claude o gemma')
  if (!TANDAS.includes(v.tanda as Tanda)) throw new Error(`di --tanda ${TANDAS.join(', ')}`)
  const segundos = v.segundos === undefined ? Infinity : Number(v.segundos)
  if (!(segundos > 0)) throw new Error('--segundos es un número mayor que cero')
  return { quien: v.modelo as Quien, tanda: v.tanda as Tanda, segundos }
}

const json = (f: string) => JSON.parse(readFileSync(join(RAIZ, 'public/data', f), 'utf8'))

async function main() {
  const { quien, tanda, segundos } = opciones(process.argv.slice(2))
  const gobierna: Gobernante = { claude, gemma }[quien]
  const ejs = ejerciciosDe(json('ejecucion-programas.json'))
  const doc = json('officials.json')
  const cuentas = huellaDeCuentas(ejs)
  mkdirSync(CARPETA, { recursive: true })
  const suelta = cierra(CARPETA)
  let corta = false
  process.on('SIGINT', () => {
    corta = true
    console.log('\n[pasadas] paro en cuanto acabe esta respuesta')
  })
  try {
    const fin = Date.now() + segundos * 1000
    const ficha = await gobierna.ficha()
    if (quien === 'claude') {
      const { crudo } = await gobierna.pregunta(SONDA)
      const { cuela, texto } = sondea(crudo, RAIZ)
      if (cuela.length) throw new Error(`al modelo le llega algo del proyecto: ${cuela.join(', ')}`)
      ficha.contexto = texto
      console.log('[pasadas] sonda: en lo que dice que recibe no sale el municipio ni el proyecto')
    }
    // Las cuentas repartidas se guardan junto a las pasadas: si el Ministerio corrige un
    // ejercicio, se siguen repasando con las suyas.
    const conCuentas = join(CARPETA, `cuentas-${cuentas.slice(0, 12)}.json`)
    if (!existsSync(conCuentas)) writeFileSync(conCuentas, JSON.stringify(ejs) + '\n')

    const pendientes = pasadasDe(quien, tanda).map((p) => {
      const fichero = join(CARPETA, `${p.id}.jsonl`)
      if (!existsSync(fichero)) return { p, fichero, cabecera: null, hechas: [] as Decision[] }
      const { lineas, rota } = leeRegistro(readFileSync(fichero, 'utf8'))
      if (rota) {
        writeFileSync(`${fichero}.parcial`, lineas.map((l) => JSON.stringify(l) + '\n').join(''))
        renameSync(`${fichero}.parcial`, fichero)
        console.log(`[pasadas] ${p.id}: la última línea quedó a medias; se repite esa decisión`)
      }
      const cabecera = lineas[0]?.tipo === 'cabecera' ? lineas[0] : null
      return { p, fichero, cabecera, hechas: lineas.slice(1) as Decision[] }
    })
    const total = pendientes.length * (ejs.length - 1)
    let hechas = pendientes.reduce((s, x) => s + x.hechas.length, 0)
    console.log(`[pasadas] ${quien} · ${tanda}: quedan ${total - hechas} de ${total} decisiones`)

    for (const x of pendientes) {
      if (corta || Date.now() > fin) break
      const cabecera: Cabecera = x.cabecera ?? {
        tipo: 'cabecera',
        gobernante: quien,
        ficha,
        orden: orden(x.p.semilla),
        cuentas,
        consigna: VERSION_CONSIGNA,
        empezada: new Date().toISOString(),
        ...x.p,
      }
      const aparte = cuadraConSuPlan(cabecera)
      if (aparte) throw new Error(`${x.p.id}: ${aparte}`)
      for (const k of ['modelo', 'pesos', 'cuantizacion'])
        if (cabecera.ficha[k] !== ficha[k])
          throw new Error(`${x.p.id}: se empezó con otro modelo (${cabecera.ficha[k]})`)
      if (!x.cabecera) writeFileSync(x.fichero, JSON.stringify(cabecera) + '\n')
      await juega({
        ejs,
        cabecera,
        hechas: x.hechas,
        doc,
        pregunta: (p) => gobierna.pregunta(p),
        para: () => corta || Date.now() > fin,
        escribe: (d) => {
          appendFileSync(x.fichero, JSON.stringify(d) + '\n')
          const s = d.intentos.reduce((a, i) => a + i.ms, 0) / 1000
          console.log(
            `[pasadas] ${x.p.id} ${d.anio}: ${d.valida ? 'vale' : 'sin propuesta válida'}, ` +
              `${d.intentos.length} intento(s), ${s.toFixed(0)} s · ${++hechas}/${total}`,
          )
        },
      })
    }
    console.log(
      hechas === total
        ? '[pasadas] tanda completa. Compruébala con: npm run check:ciudad-gemela'
        : `[pasadas] parada con ${hechas} de ${total}; la misma orden sigue desde aquí`,
    )
  } finally {
    if (quien === 'gemma') await descargaGemma()
    suelta()
  }
}

main().catch((e) => {
  console.error(`[pasadas] ${e instanceof Interrupcion ? 'interrumpida' : 'error'}: ${e.message}`)
  process.exit(e instanceof Interrupcion ? 2 : 1)
})
