// Translate the whole staff screen (owner 2026-10-14: "แปลภาษาทุกหน้า"). Pages written in Thai are translated where
// they are shown: every Thai text on screen (and placeholder / title / aria-label) is looked up in the dictionary —
// exact phrases first, then patterns with numbers or names in them ("{0} คาบ"). Anything not in the dictionary stays
// Thai, and people's own data (names, notes) never matches, so it is left as typed.
// Prototype approach on top of tx(): Dev should move to message ids in the real system.
import { DICTIONARY } from "./i18n-dict"
import type { UiLang } from "./i18n"
import { romanizeName } from "../domain/rules/romanize"

const THAI = /[฀-๿]/

interface Pattern { re: RegExp; en: string; ja: string; weight: number; key: string }

/** patterns whose {0} is a person's name — an unknown Thai name is spelled in Latin letters there */
const NAME_PATTERNS = new Set(["ครู{0}", "{0} (ออกแล้ว)", "ครู{0} · {1} {2}", "ครูร่วม: {0}"])
let patterns: Pattern[] | null = null
let built: unknown = null

const esc = (s: string) => s.replace(/[.*+?^$()|[\]\\]/g, "\\$&")

function compile(): Pattern[] {
  if (patterns && built === DICTIONARY) return patterns
  patterns = Object.entries(DICTIONARY)
    .filter(([k]) => /\{\d+\}/.test(k))
    .map(([k, v]) => {
      const parts = k.split(/(\{\d+\})/)
      const literal = parts.filter((p) => !/^\{\d+\}$/.test(p)).join("")
      // a template that is only placeholders + punctuation would match anything — skip it
      if (!THAI.test(literal)) return null
      const order: number[] = []
      const src = parts.map((p) => { const m = p.match(/^\{(\d+)\}$/); if (m) { order.push(Number(m[1])); return "([\\s\\S]+?)" } return esc(p) }).join("")
      return { re: new RegExp(`^${src}$`), en: v.en, ja: v.ja, weight: literal.length, order, key: k } as Pattern & { order: number[] }
    })
    .filter((x): x is Pattern & { order: number[] } => !!x)
    .sort((a, b) => b.weight - a.weight)
  built = DICTIONARY
  return patterns
}

const cache = new Map<string, string | null>()

/** typed name → its English name (students, staff, families, parents), set by the app shell — keeps this file free of the store */
let nameOf: ((native: string) => string | undefined) | null = null
export const setNameResolver = (f: ((native: string) => string | undefined) | null) => { nameOf = f }

/** "ป.4–6" → "G4–6" / "小4–6", "ม.1–3" → "G7–9" / "中1–3" (a run of grades on a chip) */
function gradeRun(core: string, lang: Exclude<UiLang, "th">): string | null {
  const m = /^(อ|ป|ม)\.(\d+)–(\d+)$/.exec(core)
  if (!m) return null
  const a = Number(m[2]), b = Number(m[3])
  if (m[1] === "อ") return lang === "en" ? `K${a}–${b}` : `年少–年長`
  if (m[1] === "ป") return lang === "en" ? `G${a}–${b}` : `小${a}–${b}`
  return lang === "en" ? `G${a + 6}–${b + 6}` : a <= 3 && b <= 3 ? `中${a}–${b}` : `中${a}–高${b - 3}`
}

/** "แก้วงาม Family" — the family's own English name if the data has one, else the name spelled in Latin letters */
function familyName(core: string, lang: Exclude<UiLang, "th">): string | null {
  const m = /^(.+?)\s+Family$/.exec(core)
  if (!m || !THAI.test(m[1])) return null
  const own = nameOf?.(core)
  if (own) return own
  const base = nameOf?.(m[1]) ?? romanizeName(m[1])
  return lang === "en" ? `${base} Family` : `${base} Family`
}

/** the first pattern that fits `core`; `minShare` = how much of the text the pattern's own words must cover (a pattern made
 *  of a couple of loose words must not win over a whole-phrase entry) */
function byPattern(core: string, lang: Exclude<UiLang, "th">, depth: number, minShare: number): string | null {
  for (const p of compile() as (Pattern & { order: number[] })[]) {
    if (p.weight < core.length * minShare) continue
    const m = core.match(p.re)
    if (!m) continue
    const vals: string[] = []
    // an unknown Thai piece in a name pattern is a name ("ครู{0}" → "T. Mint") — spelled in Latin letters
    const isName = NAME_PATTERNS.has(p.key)
    let loose = false
    p.order.forEach((n, i) => {
      const v = m[i + 1]
      const t = THAI.test(v) ? phrase(v.trim(), lang, depth + 1) : null
      // a pattern of one or two loose letters ("{0}ว" = days) must not eat a Thai word that happens to end the same way
      // ("ต้นข้าว" → "ต้นข้าd"): an unknown Thai piece there means it is not that pattern
      if (THAI.test(v) && t === null && !isName && p.weight < 4) loose = true
      vals[n] = THAI.test(v) ? t ?? (isName ? romanizeName(v.trim()) : v) : v
    })
    if (loose) continue
    return (lang === "en" ? p.en : p.ja).replace(/\{(\d+)\}/g, (x, i) => vals[Number(i)] ?? x)
  }
  return null
}

/** the phrase in `lang`, or null when we don't know it */
function phrase(core: string, lang: Exclude<UiLang, "th">, depth = 0): string | null {
  const entry = DICTIONARY[core]
  if (entry) return entry[lang]
  if (depth > 3) return null
  // a phrase shown in quotation marks (“…” or "…", e.g. a parent's answer in a ranked list): translate what is inside, keep the marks
  const quoted = /^([“"‘'])([\s\S]+)([”"’'])$/.exec(core)
  if (quoted) { const inner = phrase(quoted[2].trim(), lang, depth + 1); if (inner) return quoted[1] + inner + quoted[3] }
  // a whole-phrase template ("สร้าง {0} คลาสแล้ว · รวม {1} คาบ") before the pieces: its own words cover most of the text
  const whole = byPattern(core, lang, depth, 0.55)
  if (whole !== null) return whole
  // "A · B" — pieces translated one by one (a date or number piece passes through) when every Thai piece is known
  for (const sep of [" · ", " — ", ": ", " / "]) {
    if (!core.includes(sep)) continue
    const bits = core.split(sep).map((b) => (THAI.test(b) ? phrase(b.trim(), lang, depth + 1) : b))
    if (bits.every((b) => b !== null)) return bits.join(sep)
  }
  const rest = byPattern(core, lang, depth, 0)
  if (rest !== null) return rest
  const grades = gradeRun(core, lang)
  if (grades) return grades
  const family = familyName(core, lang)
  if (family) return family
  // trailing ":" / "*" / "?" kept as is
  const tail = core.match(/^(.*?)([:：*?！!…]+)$/)
  if (tail && tail[1]) { const t = phrase(tail[1].trim(), lang, depth + 1); if (t) return t + tail[2] }
  return null
}

export function translateScreenText(text: string, lang: UiLang): string {
  if (lang === "th" || !THAI.test(text)) return text
  const key = `${lang}\u0000${text}`
  if (cache.has(key)) return cache.get(key) ?? text
  const lead = text.match(/^\s*/)![0], trail = text.match(/\s*$/)![0]
  const t = phrase(text.trim(), lang)
  const out = t === null ? null : lead + t + trail
  if (cache.size > 20000) cache.clear()
  cache.set(key, out)
  if (out !== null) return out
  // not a phrase: if it is exactly a person's name in the data, show their English name (never cached — names can change)
  const own = nameOf?.(text.trim())
  return own ? lead + own + trail : text
}

const ATTRS = ["placeholder", "title", "aria-label"] as const
const SKIP = "input, textarea, script, style, [contenteditable=true], [data-no-translate]"

function translateNode(node: Node, lang: UiLang) {
  if (node.nodeType === Node.TEXT_NODE) {
    const v = node.nodeValue
    if (!v || !THAI.test(v)) return
    if ((node.parentElement)?.closest(SKIP)) return
    const t = translateScreenText(v, lang)
    if (t !== v) node.nodeValue = t
    return
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return
  const el = node as Element
  if (el.matches(SKIP) && !el.matches("input, textarea")) return
  for (const a of ATTRS) {
    const v = el.getAttribute(a)
    if (v && THAI.test(v)) { const t = translateScreenText(v, lang); if (t !== v) el.setAttribute(a, t) }
  }
  if (el.matches("input, textarea")) return
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  let n = walker.nextNode()
  while (n) {
    if (n.nodeType === Node.ELEMENT_NODE) {
      const e = n as Element
      for (const a of ATTRS) { const v = e.getAttribute(a); if (v && THAI.test(v)) { const t = translateScreenText(v, lang); if (t !== v) e.setAttribute(a, t) } }
    } else translateNode(n, lang)
    n = walker.nextNode()
  }
}

/** watch the page and keep it translated while React changes it; returns a stop function */
export function startScreenTranslation(lang: UiLang): () => void {
  if (lang === "th" || typeof document === "undefined") return () => {}
  translateNode(document.body, lang)
  const mo = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "characterData") translateNode(r.target, lang)
      else if (r.type === "attributes") translateNode(r.target, lang)
      else r.addedNodes.forEach((n) => translateNode(n, lang))
    }
  })
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] })
  return () => mo.disconnect()
}
