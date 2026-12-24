// Which icons the app uses, and how big (server only: reads the code). An icon's size is its own size-N class, or the one
// its parent gives every icon inside it (a Button: 20px, a menu row: 16px), or the component's that takes it as a prop.
import ts from "typescript"

export interface IconUse { /** lucide's own name, e.g. PencilIcon */ name: string; /** files it is used in at this size */ files: number }
/** px null = icons whose size only shows when the app runs (and that have no other known size) */
export interface IconGroup { px: number | null; icons: IconUse[] }
export interface Source { f: string; text: string }

const SIZE = /(?:^|\s)size-(\d+(?:\.\d+)?)!?(?=\s|$)/, INNER = /(?:\[&[_>]+|\*:\[)svg(?::not\(\[class\*='size-'\]\))?\]:size-(\d+(?:\.\d+)?)/
/** the app's menu list: drawn by app-shell at 16px */
const MENU = /components\/app\/nav\.ts$/
const px = (n: string) => Number(n) * 4
type Tag = ts.JsxOpeningElement | ts.JsxSelfClosingElement
const isTag = (n: ts.Node): n is Tag => ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)
const attr = (n: Tag, name: string) => n.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === name)
/** the words written in an attribute; with a choice in it, the first */
const words = (n: ts.Node | undefined): string => {
  let out = ""
  const visit = (x: ts.Node) => { if (ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x) || ts.isTemplateHead(x) || ts.isTemplateMiddle(x) || ts.isTemplateTail(x)) out += ` ${x.text}`; ts.forEachChild(x, visit) }
  if (n) visit(n)
  return out
}
/** its own size, less the padding drawn inside it (the search box's icon is a 40px box around a 16px icon) */
const own = (n: Tag) => { const c = words(attr(n, "className")), m = SIZE.exec(c), pad = /(?:^|\s)p-(\d+(?:\.\d+)?)(?=\s|$)/.exec(c); return m ? px(m[1]) - (pad ? 2 * px(pad[1]) : 0) : null }
const isIconTag = (n: Tag) => /(^|\.)[iI]con$/.test(n.tagName.getText())

/** component → the size it gives the icons put in it */
function givers(files: ts.SourceFile[]): Map<string, number> {
  const out = new Map<string, number>()
  // twice: a component may hand its icon on to another one
  for (const sf of [...files, ...files]) for (const st of sf.statements) {
    const parts: [string, ts.Node][] = ts.isFunctionDeclaration(st) && st.name ? [[st.name.text, st]] : ts.isVariableStatement(st) ? st.declarationList.declarations.filter((d) => ts.isIdentifier(d.name)).map((d) => [d.name.getText(), d]) : []
    for (const [name, node] of parts) {
      if (!/^[A-Z]/.test(name) || name === "Button") continue
      const inner = INNER.exec(words(node))
      let drawn: number | null = null
      const visit = (n: ts.Node) => { if (isTag(n)) drawn ??= isIconTag(n) ? own(n) : attr(n, "icon") || n.attributes.properties.some(ts.isJsxSpreadAttribute) ? out.get(n.tagName.getText()) ?? null : null; ts.forEachChild(n, visit) }
      visit(node)
      const size = drawn ?? (inner ? px(inner[1]) : null)
      if (size && !out.has(name)) out.set(name, size)
    }
  }
  return out
}

export function scanIcons(sources: Source[], buttonIcon: number, custom: string[] = []): IconGroup[] {
  const parsed = sources.filter((s) => s.f.endsWith(".tsx") || s.text.includes("@/components/icons")).map((s) => ts.createSourceFile(s.f, s.text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX))
  const gives = givers(parsed), found = new Map<string, Set<string>>() // "px|name" → files
  for (const sf of parsed) {
    const names = new Map<string, string>() // name in this file → lucide's name
    for (const st of sf.statements) {
      if (!ts.isImportDeclaration(st) || !st.importClause?.namedBindings || !ts.isNamedImports(st.importClause.namedBindings)) continue
      const from = (st.moduleSpecifier as ts.StringLiteral).text
      for (const e of st.importClause.namedBindings.elements) {
        const name = (e.propertyName ?? e.name).text
        if (!e.isTypeOnly && !st.importClause.isTypeOnly && ((from === "@/components/icons" && /^[A-Z]/.test(name) && !/^Lucide(Icon|Props)$/.test(name)) || custom.includes(name))) names.set(e.name.text, name)
      }
    }
    if (!names.size) continue
    /** an icon kept in a list or a variable: how the same file draws it (<x.icon>, <Face>, <SortIcon>) — when that is one size */
    const listed = new Map<string, number | null>()
    const listSize = (n: ts.Node) => {
      let e = n.parent
      while (ts.isConditionalExpression(e) || ts.isParenthesizedExpression(e)) e = e.parent
      const key = (ts.isPropertyAssignment(e) || ts.isVariableDeclaration(e)) ? e.name.getText() : ""
      if (ts.isPropertyAssignment(e) && ts.isObjectLiteralExpression(e.parent)) {
        const has = (k: string) => (e.parent as ts.ObjectLiteralExpression).properties.some((p) => p.name?.getText() === k)
        if (MENU.test(sf.fileName) || (has("label") && has("onClick") && !has("tone"))) return px("4") // a row of the menu, or of a ⋯ menu
      }
      if (!listed.has(key)) {
        const sizes = new Set<number>(), last = (t: Tag) => t.tagName.getText().split(".").pop()!
        const collect = (match: (t: Tag) => boolean) => { const visit = (x: ts.Node) => { if (isTag(x)) {
          const z = match(x) ? own(x) ?? around(x) : /\.icon\}$/.test(attr(x, "icon")?.initializer?.getText() ?? "") ? gives.get(x.tagName.getText()) : null
          if (z) sizes.add(z)
        } ts.forEachChild(x, visit) }; visit(sf) }
        if (key) collect((t) => last(t) === key)
        if (!sizes.size) collect(isIconTag)
        listed.set(key, sizes.size === 1 ? [...sizes][0] : null)
      }
      return listed.get(key)!
    }
    const visit = (n: ts.Node) => {
      if (ts.isImportDeclaration(n)) return
      if (ts.isIdentifier(n) && names.has(n.text) && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) && !(ts.isPropertyAssignment(n.parent) && n.parent.name === n) && !ts.isTypeQueryNode(n.parent) && !ts.isJsxClosingElement(n.parent)) {
        const size = isTag(n.parent) ? own(n.parent) ?? around(n.parent) : around(n) ?? listSize(n)
        const key = `${size ?? ""}|${names.get(n.text)}`
        found.set(key, (found.get(key) ?? new Set()).add(sf.fileName))
      }
      ts.forEachChild(n, visit)
    }
    /** a trigger drawn as something else (render={<Button …/>}) sizes its icons as that thing does */
    function given(tag: Tag): number | null {
      const cls = attr(tag, "className"), inner = INNER.exec(words(cls))
      if (inner) return px(inner[1])
      if (cls?.getText().includes("buttonVariants(")) return words(cls).includes("icon-xs") ? 16 : buttonIcon
      const as = attr(tag, "render")?.initializer, drawn = as && ts.isJsxExpression(as) ? as.expression : undefined
      const el = drawn && (ts.isJsxElement(drawn) ? drawn.openingElement : ts.isJsxSelfClosingElement(drawn) ? drawn : null)
      const g = el && given(el)
      if (g) return g
      const name = tag.tagName.getText()
      if (name === "Button") return words(attr(tag, "size")).includes("icon-xs") ? 16 : buttonIcon
      return gives.get(name) ?? null
    }
    /** the nearest thing around it that sizes icons */
    function around(from: ts.Node): number | null {
      for (let e: ts.Node | undefined = from.parent; e; e = e.parent) {
        const tag = ts.isJsxElement(e) && e.openingElement !== from ? e.openingElement : ts.isJsxSelfClosingElement(e) && e !== from ? e : null
        if (!tag) continue
        const g = given(tag)
        if (g) return g
      }
      return null
    }
    visit(sf)
  }
  const known = new Set([...found.keys()].filter((k) => !k.startsWith("|")).map((k) => k.split("|")[1]))
  for (const k of [...found.keys()]) if (k.startsWith("|") && known.has(k.slice(1))) found.delete(k)
  const groups = new Map<number | null, IconUse[]>()
  for (const [key, files] of found) { const [s, name] = key.split("|"), size = s ? Number(s) : null; groups.set(size, [...(groups.get(size) ?? []), { name, files: files.size }]) }
  return [...groups].map(([size, icons]) => ({ px: size, icons: icons.sort((a, b) => a.name.localeCompare(b.name)) })).sort((a, b) => (a.px ?? Infinity) - (b.px ?? Infinity))
}
