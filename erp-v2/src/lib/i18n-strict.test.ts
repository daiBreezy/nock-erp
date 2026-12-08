// Translation coverage (owner 2026-10-16 "เรื่องภาษา ทำต่อเลย"): every Thai phrase the staff UI shows must have an
// EN + JA entry the screen translator can use. This scans the source, so a new Thai text without a translation
// fails the test suite instead of showing up as Thai on the English / Japanese screen.
// `npm run i18n:check` writes the missing list to i18n-missing.json · `npm run i18n:export` writes i18n-export/{th,en,ja}.json
// for Dev (source-text keys, gettext-style: the Thai phrase is the id, {0} {1} are the placeholders).
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"
import { DICTIONARY } from "./i18n-dict"
import { translateScreenText } from "./screen-translate"

const ROOT = join(__dirname, "..")
// Thai letters (฿ alone is a currency sign, not text to translate)
const THAI = /[\u0E01-\u0E3A\u0E40-\u0E5B]/

/** not staff UI: the dictionaries, tests, demo data, parent-facing pages (own language picker), server code, printed
 *  documents (Thai by law), LINE messages to parents, and the Thai name spellers */
const SKIP = [
  /^lib\/i18n-dict\//, /\.test\.tsx?$/, /^data\//, /^app\/liff\//, /^app\/api\//, /^server\//, /^app\/print\//,
  /^components\/parent\//, /^domain\/rules\/messages\.ts$/, /^domain\/rules\/period-message\.ts$/, /^domain\/rules\/address\.ts$/, /^domain\/rules\/romanize\.ts$/, /^lib\/screen-translate\.ts$/,
  /^domain\/rules\/documents\.ts$/, /^store\/linked-demo\.ts$/, /^store\/transport-demo\.ts$/, /^lib\/sales-tax-export\.ts$/, /^proxy\.ts$/, /^components\/inbox\/cards-preview\.tsx$/, /^components\/inbox\/line-messages-tab\.tsx$/, /^components\/inbox\/line-message-box\.tsx$/, /^store\/line-drafts\.ts$/, // the owner's preview pages (sample parent messages) stay Thai like /inbox/cards
]

/** Thai on purpose — sent to parents in LINE, typed sample chat, Nock's search words / AI prompt, parsing helpers */
const NOT_UI = [
  /ค่ะ|นะคะ|ครับ/, /^📝 /, /^- \[\{0\}\]/, /^กฎ: /, /^คำตอบที่ทีมเคยเขียนไว้/, /^ถาม Nock ว่า:/, /^<!doctype/i,
  /^(จดโน้ต|note ถาวร|note ชั่วคราว|ลบโน้ต|แก้โน้ต|ปิด nock|เปิด nock|ปิด ai|ซ่อน nock|ภาระงาน|ป)$/,
]

function files(dir: string, out: string[] = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) files(p, out)
    else if (/\.tsx?$/.test(f) && !SKIP.some((re) => re.test(relative(ROOT, p)))) out.push(p)
  }
  return out
}

/** Thai texts in one file: string literals, JSX text, and templates as "{0}" patterns (the dictionary's own form) */
export function thaiTexts(src: string, name = "x.tsx"): string[] {
  const sf = ts.createSourceFile(name, src, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const out: string[] = []
  const add = (s: string) => { const t = s.replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim(); if (THAI.test(t) && !NOT_UI.some((re) => re.test(t))) out.push(t) }
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n)) return
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      // a property name / record key ("ทองหล่อ": …) is data, not text on screen
      if (!(ts.isPropertyAssignment(n.parent) && n.parent.name === n) && !ts.isLiteralTypeNode(n.parent)) add(n.text)
    } else if (ts.isJsxText(n)) add(n.text)
    else if (ts.isTemplateExpression(n)) {
      add(n.head.text + n.templateSpans.map((sp, i) => `{${i}}${sp.literal.text}`).join(""))
      n.templateSpans.forEach((sp) => visit(sp.expression))
      return
    }
    ts.forEachChild(n, visit)
  }
  visit(sf)
  return out
}

/** strict check (owner 2026-12-08): translated means NO Thai letter is left — "เลยเกิน 7 days" is half translated, so it fails */
describe("translations — nothing half translated", () => {
  it("every Thai text becomes fully English and Japanese", () => {
    const partial: Record<string, string> = {}
    for (const f of files(ROOT)) for (const t of thaiTexts(readFileSync(f, "utf8"), f)) {
      const filled = t.replace(/\{\d+\}/g, "3")
      const en = translateScreenText(filled, "en"), ja = translateScreenText(filled, "ja")
      if (THAI.test(en) || THAI.test(ja)) partial[t] = THAI.test(en) ? en : ja
    }
    expect(Object.keys(partial).slice(0, 30)).toEqual([])
  })
})
