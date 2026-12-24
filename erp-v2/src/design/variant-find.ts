// Finds the tag that draws a clicked part (server only: reads the code with the TypeScript parser).
import ts from "typescript"
import { DEFAULTS, type Part, type TagFound } from "./variant"

const words = (s: string) => s.split(/\s+/).filter(Boolean)
const literals = (n: ts.Node | undefined): string[] => {
  const out: string[] = []
  const visit = (x: ts.Node) => { if (ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x)) out.push(x.text); else if (ts.isJsxText(x)) out.push(x.text.trim()); ts.forEachChild(x, visit) }
  if (n) visit(n)
  return out.filter((s) => s.length > 1)
}

/** every tag of this kind that could have drawn it; a tag must say something of its own (a name or classes) to count */
export function findTags(file: string, text: string, part: Part): (TagFound & { score: number })[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const has = new Set(words(part.was)), hits: (TagFound & { score: number })[] = []
  const visit = (n: ts.Node) => {
    if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText() === part.kind) {
      const attr = (name: string) => n.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === name)
      // a prop worked out by code can't be changed from here
      const same = Object.entries(part.props).every(([k, v]) => { const a = attr(k); return a ? !!a.initializer && ts.isStringLiteral(a.initializer) && a.initializer.text === v : DEFAULTS[part.kind][k] === v })
      if (same) {
        const aria = attr("aria-label"), own = aria ? literals(aria.initializer) : ts.isJsxOpeningElement(n) ? n.parent.children.filter((c) => !ts.isJsxElement(c) || c.openingElement.tagName.getText() !== "svg").flatMap(literals) : []
        const named = own.some((s) => part.label.includes(s))
        const cl = attr("className")?.initializer, classes = cl && ts.isStringLiteral(cl) ? words(cl.text) : []
        const worn = classes.filter((c) => has.has(c)).length
        if (!(own.length && !named) && !(classes.length && worn / classes.length < 0.7) && (named || worn > 1)) hits.push({ file, tag: n.getText(), score: (named ? 10 : 0) + worn })
      }
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return hits
}

/** the one place, or null: written by the example itself, nowhere to be found, or more than one place fits */
export function findTag(files: { file: string; text: string }[], demos: string, part: Part): TagFound | null {
  const best = files.flatMap((f) => findTags(f.file, f.text, part)).sort((a, b) => b.score - a.score)
  const demo = findTags("demo", demos, part).reduce((m, h) => Math.max(m, h.score), 0)
  if (!best.length || best[1]?.score === best[0].score || demo >= best[0].score) return null
  const { file, tag } = best[0]
  return files.find((f) => f.file === file)!.text.split(tag).length === 2 ? { file, tag } : null
}
