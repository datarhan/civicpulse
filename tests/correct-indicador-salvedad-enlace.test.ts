/**
 * `correct-indicador` corrige también una salvedad y un enlace, por su posición
 * y dejando constancia. El script real, en una carpeta temporal con la ficha
 * publicada: los datos del repositorio no se tocan.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  CAMPO_CORREGIBLE,
  leerLineaDeCita,
  lineaDeCita,
  type EficienciaFinding,
} from '../src/scraper/eficiencia-finding'

const RAIZ = resolve(__dirname, '..')
const PUBLICADO = readFileSync(join(RAIZ, 'public/data/eficiencia-findings.json'), 'utf8')
const FICHA = (JSON.parse(PUBLICADO).items as EficienciaFinding[]).find(
  (f) => f.caveats.length > 1,
)!
const MOTIVO = 'Corrección de prueba: la salvedad o el enlace decían otra cosa.'
const DESTINO = 'public/data/eficiencia-findings.json'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'indicador-salvedad-'))
  mkdirSync(join(dir, 'public/data'), { recursive: true })
  writeFileSync(join(dir, DESTINO), PUBLICADO)
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const corrige = (field: string, nuevo: string) =>
  spawnSync(
    join(RAIZ, 'node_modules/.bin/tsx'),
    [
      join(RAIZ, 'scripts/correct-indicador.ts'),
      FICHA.id,
      '--field',
      field,
      ...(nuevo === '--refrescar' ? [nuevo] : ['--new', nuevo]),
      '--reason',
      MOTIVO,
      '--editor',
      'civicpulse-curator',
    ],
    { cwd: dir, encoding: 'utf8' },
  )
const leida = (): EficienciaFinding =>
  JSON.parse(readFileSync(join(dir, DESTINO), 'utf8')).items.find(
    (f: { id: string }) => f.id === FICHA.id,
  )
const intacto = () => expect(readFileSync(join(dir, DESTINO), 'utf8')).toBe(PUBLICADO)

describe('correct-indicador: salvedades y enlaces', { timeout: 60_000 }, () => {
  it('hay una ficha publicada con más de una salvedad', () => {
    expect(FICHA?.caveats.length).toBeGreaterThan(1)
  })

  it('corrige sólo la salvedad señalada y guarda la que había', () => {
    const nueva = 'Una salvedad corregida para la prueba.'
    const r = corrige('caveat.1', nueva)
    expect(r.status, r.stderr).toBe(0)
    const f = leida()
    expect(f.caveats).toEqual(FICHA.caveats.map((c, i) => (i === 1 ? nueva : c)))
    expect(f.corrections!.at(-1)).toMatchObject({
      field: 'caveat.1',
      original: FICHA.caveats[1],
      corrected: nueva,
    })
  })

  it('corrige un enlace y añade uno en la primera posición libre', () => {
    const uno = { etiqueta: 'Norma corregida · art. 4', url: 'https://www.boe.es/a?id=1#a4' }
    const n = FICHA.citas.length
    expect(corrige('cita.0', lineaDeCita(uno)).status).toBe(0)
    expect(corrige(`cita.${n}`, lineaDeCita(uno)).status).toBe(0)
    const f = leida()
    expect(f.citas).toEqual([uno, ...FICHA.citas.slice(1), uno])
    expect(f.corrections!.slice(-2).map((c) => c.original)).toEqual([
      lineaDeCita(FICHA.citas[0]),
      '(no había enlace)',
    ])
  })

  it('--refrescar trae las celdas con la cifra, no sólo el valor y el periodo', () => {
    const panel = JSON.parse(readFileSync(join(RAIZ, 'public/data/indicadores.json'), 'utf8'))
    const vivo = panel.municipales.find((m: { id: string }) => m.id === FICHA.indicadorId)
    const vieja = structuredClone(JSON.parse(PUBLICADO))
    const f = vieja.items.find((x: { id: string }) => x.id === FICHA.id)
    f.medicion = { ...f.medicion, periodo: '1999-T1', valor: 1, fuentes: ['pmp:1999-T1:dias'] }
    writeFileSync(join(dir, DESTINO), JSON.stringify(vieja))
    writeFileSync(join(dir, 'public/data/indicadores.json'), JSON.stringify(panel))
    const r = corrige('medicion', '--refrescar')
    expect(r.status, r.stderr).toBe(0)
    expect(leida().medicion).toMatchObject({
      periodo: vivo.periodo,
      fuentes: [vivo.numerador.fuente, vivo.denominador.fuente],
    })
  })

  it.each([
    ['una salvedad que no existe', 'caveat.99', 'Una salvedad cualquiera.'],
    ['un enlace que dejaría un hueco', 'cita.99', 'Norma · https://www.boe.es/'],
    ['un enlace sin dirección', 'cita.0', 'Sólo una etiqueta'],
    ['un campo que no existe', 'motivos.0', 'umbral-legal'],
    ['el mismo texto', 'caveat.1', FICHA.caveats[1]],
  ])('rechaza %s sin tocar el fichero', (_, field, nuevo) => {
    expect(corrige(field, nuevo).status).not.toBe(0)
    intacto()
  })

  it('la línea de un enlace se lee como se escribió, y el campo no admite otra forma', () => {
    for (const c of FICHA.citas) expect(leerLineaDeCita(lineaDeCita(c))).toEqual(c)
    for (const malo of ['caveat', 'caveat.-1', 'cita.01', 'cita.1.url', 'titulo.0'])
      expect(CAMPO_CORREGIBLE.test(malo), malo).toBe(false)
  })
})
