/**
 * Qué ficheros curados puede escribir cada guion, y cuáles admiten una réplica.
 *
 * Lo usa `tests/replicas-en-veda.test.ts`. Antes buscaba las réplicas por la
 * forma del código (`response = {`, `replicas: [`), y se le escapaba
 * `items[i].response = r`, `{ ...x, response }` o quien escribe por
 * `writeJsonFile`. Aquí no se mira qué se escribe sino DÓNDE: se sigue el destino
 * de cada escritura hasta su literal —por constantes, funciones e importaciones—,
 * y uno que no se deja seguir cuenta como cualquiera de los curados que el guion
 * nombra. Se equivoca hacia el lado de pedir una clasificación de más.
 *
 * Lo que no ve: un destino que ni se deja seguir ni está nombrado en ninguna
 * parte del guion (la ruta entera por argumento, o montada a trozos), y una
 * escritura hecha por otro programa: uno lanzado con `child_process`, o Python.
 *
 * Trabaja sobre un mapa ruta → texto, y no sobre el disco, para poder probarlo
 * con guiones de mentira.
 */
import { posix } from 'node:path'
import typescript from 'typescript'

import { decideBash } from '../../.claude/hooks/curated-paths.mjs'

// Por este alias y no con el `import` a secas: vitest cambia cada `ts.` de un nombre
// importado por un acceso indirecto, y aquí se recorre el árbol de todo el
// repositorio. Medido el 23-12-2026: 9,1 s sin él y 2,3 con él.
import ts = typescript

export type Fuentes = ReadonlyMap<string, string>

/** Las escrituras de node:fs, con la posición de su destino. */
const FS: Record<string, number> = {
  writeFile: 0,
  writeFileSync: 0,
  appendFile: 0,
  appendFileSync: 0,
  createWriteStream: 0,
  open: 0,
  openSync: 0,
  rename: 1,
  renameSync: 1,
  copyFile: 1,
  copyFileSync: 1,
  cp: 1,
  cpSync: 1,
}
type Funcion = ts.FunctionLikeDeclaration
interface Destino {
  literales: Set<string>
  /** Los parámetros de la función en que se escribe de los que depende. */
  params: Set<ts.ParameterDeclaration>
  /** Algo de lo que depende no se deja seguir. */
  ciego: boolean
}
const nada = (): Destino => ({ literales: new Set(), params: new Set(), ciego: false })
const junta = (a: Destino, b: Destino) => {
  for (const x of b.literales) a.literales.add(x)
  for (const x of b.params) a.params.add(x)
  a.ciego ||= b.ciego
}
const nombra = (patron: ts.BindingName, nombre: string): boolean =>
  ts.isIdentifier(patron)
    ? patron.text === nombre
    : patron.elements.some((e) => ts.isBindingElement(e) && nombra(e.name, nombre))
const cadaNodo = (n: ts.Node, f: (n: ts.Node) => void): void => {
  f(n)
  ts.forEachChild(n, (h) => cadaNodo(h, f))
}

export class Barrido {
  private readonly arboles = new Map<string, ts.SourceFile>()

  constructor(private readonly fuentes: Fuentes) {}

  arbol(ruta: string): ts.SourceFile {
    let a = this.arboles.get(ruta)
    if (!a) {
      const tipo = /\.[jt]sx$/.test(ruta) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      a = ts.createSourceFile(
        ruta,
        this.fuentes.get(ruta) ?? '',
        ts.ScriptTarget.Latest,
        true,
        tipo,
      )
      this.arboles.set(ruta, a)
    }
    return a
  }

  private modulo(desde: string, espec: string): string | null {
    if (!espec.startsWith('.')) return null
    const base = posix.join(posix.dirname(desde), espec)
    const con = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '/index.ts', '/index.js'].map(
      (e) => base + e,
    )
    return con.find((c) => this.fuentes.has(c)) ?? null
  }

  /** Lo que un nombre es en el sitio en que se usa: declaración, parámetro o lista de valores. */
  private busca(
    desde: ts.Node,
    nombre: string,
  ): ts.ParameterDeclaration | Funcion | ts.Expression[] | 'fuera' | null {
    for (let n: ts.Node | undefined = desde.parent; n; n = n.parent) {
      if (ts.isFunctionLike(n)) {
        const p = n.parameters.find((x) => nombra(x.name, nombre))
        if (p) return p
      }
      if (ts.isForOfStatement(n) || ts.isForInStatement(n)) {
        const i = n.initializer
        if (
          ts.isVariableDeclarationList(i) &&
          i.declarations.some((d) => nombra(d.name, nombre)) &&
          !dentro(desde, n.expression)
        )
          return [n.expression]
      }
      if (ts.isBlock(n) || ts.isSourceFile(n) || ts.isModuleBlock(n)) {
        const r = this.enBloque(n, nombre)
        if (r) return r
      }
    }
    return null
  }

  private enBloque(
    bloque: ts.Block | ts.SourceFile | ts.ModuleBlock,
    nombre: string,
  ): Funcion | ts.Expression[] | 'fuera' | null {
    for (const s of bloque.statements) {
      if (ts.isFunctionDeclaration(s) && s.name?.text === nombre) return s
      if (ts.isVariableStatement(s))
        for (const d of s.declarationList.declarations) {
          if (!nombra(d.name, nombre)) continue
          const i = d.initializer
          if (i && (ts.isArrowFunction(i) || ts.isFunctionExpression(i))) return i
          const valores = i ? [i] : []
          // `let p; … p = 'x'`: también lo que se le asigna después.
          cadaNodo(bloque, (n) => {
            if (
              ts.isBinaryExpression(n) &&
              n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
              ts.isIdentifier(n.left) &&
              n.left.text === nombre
            )
              valores.push(n.right)
          })
          return valores
        }
      if (ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier)) {
        const enlaces = s.importClause?.namedBindings
        if (enlaces && ts.isNamedImports(enlaces))
          for (const e of enlaces.elements) {
            if (e.name.text !== nombre) continue
            const m = this.modulo(bloque.getSourceFile().fileName, s.moduleSpecifier.text)
            return (m && this.exportado(m, (e.propertyName ?? e.name).text)) || 'fuera'
          }
      }
    }
    return null
  }

  /** `import { writeFile as w }`: el nombre que tiene fuera. */
  private original(id: ts.Identifier): string {
    for (const s of id.getSourceFile().statements) {
      const enlaces = ts.isImportDeclaration(s) ? s.importClause?.namedBindings : undefined
      if (!enlaces || !ts.isNamedImports(enlaces)) continue
      const e = enlaces.elements.find((x) => x.name.text === id.text)
      if (e) return (e.propertyName ?? e.name).text
    }
    return id.text
  }

  /** `io.guarda(…)`, con `import * as io from './lib/io'`. */
  private deEspacio(f: ts.PropertyAccessExpression): ReturnType<Barrido['enBloque']> {
    for (const s of f.getSourceFile().statements) {
      if (!ts.isImportDeclaration(s) || !ts.isIdentifier(f.expression)) continue
      const enlaces = s.importClause?.namedBindings
      if (!enlaces || !ts.isNamespaceImport(enlaces) || enlaces.name.text !== f.expression.text)
        continue
      const m = this.modulo(
        f.getSourceFile().fileName,
        (s.moduleSpecifier as ts.StringLiteral).text,
      )
      return m ? this.exportado(m, f.name.text) : 'fuera'
    }
    return 'fuera'
  }

  /** Lo que un módulo exporta con ese nombre, también si lo reexporta de otro. */
  private exportado(
    m: string,
    nombre: string,
    vistos = new Set<string>(),
  ): ReturnType<Barrido['enBloque']> {
    if (vistos.has(m)) return null
    vistos.add(m)
    const propio = this.enBloque(this.arbol(m), nombre)
    if (propio) return propio
    for (const s of this.arbol(m).statements) {
      if (!ts.isExportDeclaration(s) || !s.moduleSpecifier) continue
      const otro = this.modulo(m, (s.moduleSpecifier as ts.StringLiteral).text)
      const e =
        s.exportClause && ts.isNamedExports(s.exportClause)
          ? s.exportClause.elements.find((x) => x.name.text === nombre)
          : undefined
      if (!otro || (s.exportClause && !e)) continue
      const r = this.exportado(otro, (e?.propertyName ?? e?.name)?.text ?? nombre, vistos)
      if (r) return r
    }
    return null
  }

  /** De qué literales sale un valor. */
  private sigue(n: ts.Node, vistos: Set<ts.Node>): Destino {
    const d = nada()
    if (vistos.has(n)) return d
    vistos.add(n)
    const mas = (x: ts.Node) => junta(d, this.sigue(x, vistos))
    if (ts.isStringLiteralLike(n)) d.literales.add(n.text)
    else if (ts.isTemplateExpression(n)) {
      // Con sus huecos: `public/data/${x}` no es una ruta entera.
      d.literales.add([n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join('\u0000'))
      n.templateSpans.forEach((s) => mas(s.expression))
    } else if (ts.isIdentifier(n)) {
      if (n.text === 'undefined') return d
      const que = this.busca(n, n.text)
      if (que === null || que === 'fuera') d.ciego = true
      else if (Array.isArray(que)) {
        if (que.length === 0) d.ciego = true
        que.forEach(mas)
      } else if (ts.isParameter(que)) {
        d.params.add(que)
        if (que.initializer) mas(que.initializer)
      }
    } else if (ts.isPropertyAccessExpression(n)) {
      const campo = this.campo(n)
      if (campo) mas(campo)
      else if (n.expression.getText() === 'process') d.ciego = true
      else if (!/^(process|import\.meta)\b/.test(n.expression.getText())) mas(n.expression)
    } else if (ts.isElementAccessExpression(n)) mas(n.expression)
    else if (ts.isCallExpression(n)) {
      const f = n.expression
      n.arguments.forEach(mas)
      if (ts.isPropertyAccessExpression(f) && !ts.isIdentifier(f.expression)) mas(f.expression)
      if (ts.isIdentifier(f)) {
        const que = this.busca(f, f.text)
        if (que && que !== 'fuera' && !Array.isArray(que) && !ts.isParameter(que)) {
          const r = this.devuelve(que, vistos)
          r.params.clear()
          junta(d, r)
        } else if (que !== 'fuera' || !/^(resolve|join|normalize|fileURLToPath)$/.test(f.text))
          d.ciego ||= n.arguments.length === 0 || que !== 'fuera'
      }
    } else if (!ts.isFunctionLike(n)) ts.forEachChild(n, mas)
    return d
  }

  /** `PATHS.out`, con `const PATHS = { out: …, … }`: sólo ese campo. */
  private campo(n: ts.PropertyAccessExpression): ts.Expression | null {
    if (!ts.isIdentifier(n.expression)) return null
    const que = this.busca(n.expression, n.expression.text)
    if (!Array.isArray(que) || que.length !== 1) return null
    let o = que[0]
    while (ts.isAsExpression(o) || ts.isSatisfiesExpression(o)) o = o.expression
    if (!ts.isObjectLiteralExpression(o)) return null
    const p = o.properties.find((x) => x.name?.getText() === n.name.text)
    return p && ts.isPropertyAssignment(p) ? p.initializer : null
  }

  private devuelve(f: Funcion, vistos: Set<ts.Node>): Destino {
    const d = nada()
    if (!f.body) return d
    if (!ts.isBlock(f.body)) return this.sigue(f.body, vistos)
    cadaNodo(f.body, (n) => {
      if (ts.isReturnStatement(n) && n.expression) junta(d, this.sigue(n.expression, vistos))
    })
    return d
  }

  /** Adónde escribe una llamada, si escribe. */
  private escribe(n: ts.CallExpression, vistas: ReadonlySet<ts.Node>): Destino[] {
    const f = n.expression
    const nombre = ts.isIdentifier(f)
      ? this.original(f)
      : ts.isPropertyAccessExpression(f)
        ? f.name.text
        : null
    if (nombre === null) return []
    const que = ts.isIdentifier(f)
      ? this.busca(f, f.text)
      : this.deEspacio(f as ts.PropertyAccessExpression)
    if (que === null || que === 'fuera' || Array.isArray(que) || ts.isParameter(que)) {
      const i = Object.hasOwn(FS, nombre) ? FS[nombre] : -1
      if (i < 0 || !n.arguments[i]) return []
      // `open` sólo escribe si lo dice su modo.
      if (/^open/.test(nombre) && !/^['"][wa]|r\+/.test(n.arguments[1]?.getText() ?? '')) return []
      return [this.sigue(n.arguments[i], new Set())]
    }
    if (!que.body || vistas.has(que)) return []
    // Una función: lo que escribe por su cuenta y lo que escribe donde le dicen.
    return this.destinos(que.body, new Set([...vistas, que])).map((d) => {
      const r: Destino = { literales: new Set(d.literales), params: new Set(), ciego: d.ciego }
      for (const p of d.params) {
        const i = que.parameters.indexOf(p)
        if (i < 0) r.params.add(p)
        else if (n.arguments[i]) junta(r, this.sigue(n.arguments[i], new Set()))
        else if (!p.initializer) r.ciego = true
      }
      return r
    })
  }

  private destinos(raiz: ts.Node, vistas: ReadonlySet<ts.Node>): Destino[] {
    const todos: Destino[] = []
    cadaNodo(raiz, (n) => {
      if (ts.isCallExpression(n)) todos.push(...this.escribe(n, vistas))
    })
    return todos
  }

  /** Los literales del guion, sin contar de dónde importa. */
  private literales(ruta: string): string[] {
    const todos: string[] = []
    const a = this.arbol(ruta)
    cadaNodo(a, (n) => {
      const esModulo =
        n.parent && (ts.isImportDeclaration(n.parent) || ts.isExportDeclaration(n.parent))
      if ((ts.isStringLiteralLike(n) || ts.isTemplateLiteralToken(n)) && !esModulo)
        todos.push(n.text)
      // Una constante importada: `PROMESAS` nombra el fichero sin escribirlo.
      if (ts.isImportSpecifier(n)) {
        const que = this.enBloque(a, n.name.text)
        if (Array.isArray(que))
          for (const v of que) todos.push(...this.sigue(v, new Set()).literales)
      }
    })
    return todos
  }

  /** De `curados`, los que ese guion puede escribir. */
  puedeEscribir(ruta: string, curados: readonly string[]): string[] {
    const texto = this.fuentes.get(ruta) ?? ''
    if (!/\.[cm]?[jt]sx?$/.test(ruta)) return enShell(texto, curados)
    const es = (l: string, f: string) => l === f || l.endsWith(`/${f}`)
    const escritos = new Set<string>()
    let aCiegas = false
    for (const d of this.destinos(this.arbol(ruta), new Set())) {
      const suyos = curados.filter((f) => [...d.literales].some((l) => es(l, f)))
      suyos.forEach((f) => escritos.add(f))
      const entera = [...d.literales].some((l) => /\.\w+$/.test(l) && !l.includes('\u0000'))
      if (suyos.length === 0 && (d.ciego || d.params.size > 0 || !entera)) aCiegas = true
    }
    if (aCiegas) {
      const nombrados = this.literales(ruta)
      for (const f of curados)
        if (nombrados.some((l) => es(l, f) || l === f.replace(/\.json$/, ''))) escritos.add(f)
    }
    return [...escritos].sort()
  }

  /** Los nombres de un módulo —campos, claves, variables, literales— que casan con `patron`. */
  nombres(ruta: string, patron: RegExp): string[] {
    const suyos = new Set<string>()
    cadaNodo(this.arbol(ruta), (n) => {
      if ((ts.isIdentifier(n) || ts.isStringLiteralLike(n)) && patron.test(n.text))
        suyos.add(n.text)
      // Un módulo que sólo reexporta: sus campos están en los otros.
      if (ts.isExportDeclaration(n) && n.moduleSpecifier) {
        const otro = this.modulo(ruta, (n.moduleSpecifier as ts.StringLiteral).text)
        if (otro && otro !== ruta) this.nombres(otro, patron).forEach((x) => suyos.add(x))
      }
    })
    return [...suyos].sort()
  }
}

const dentro = (n: ts.Node, de: ts.Node) => n.pos >= de.pos && n.end <= de.end

/** Shell, Python y workflows: con el mismo detector del gancho que guarda los curados. */
function enShell(texto: string, curados: readonly string[]): string[] {
  const suyos = curados.filter((f) => texto.includes(f))
  if (suyos.length === 0) return []
  return suyos.filter((f) =>
    texto
      .replace(/\\\n/g, ' ')
      .split('\n')
      .some((l) => l.includes(f) && decideBash(l.replace(/^\s*(?:- )?run:\s*/, ''))),
  )
}

/** Un campo que guarda lo que contesta alguien. */
export const CAMPO_DE_REPLICA =
  /^(?:responses?|repl(?:y|ies|icas?)|respuestas?|contestaci(?:on|ones)|alegaci(?:on|ones)|rectificaci(?:on|ones))$/i

/** Las claves de un JSON que casan con `patron`, a cualquier profundidad. */
export function clavesQueCasan(dato: unknown, patron: RegExp): string[] {
  if (Array.isArray(dato))
    return [...new Set(dato.flatMap((x) => clavesQueCasan(x, patron)))].sort()
  if (dato === null || typeof dato !== 'object') return []
  return [
    ...new Set(
      Object.entries(dato).flatMap(([k, v]) => [
        ...(patron.test(k) ? [k] : []),
        ...clavesQueCasan(v, patron),
      ]),
    ),
  ].sort()
}
