import { ICON_TOKENS, isIconValue, isSizeValue, SIZE_TOKENS } from "@/data/design-system"
import type { InkProp } from "./class-swap"
import { CONTROL_SIZES, controlRules, type RowControl } from "./row-controls"
import { SHAPES, type ShapeProp } from "./shape"

// Reads and edits the design tokens inside globals.css (text in → text out, no files). Used by /kit (show + save),
// by /api/design-tokens (write) and by scripts/design-export.mjs (the Claude Artifact copy) — so all three see the same values.
export type Mode = "light" | "dark"
export interface TokenEdit { name: string; mode: Mode; value: string; /** worked out by the colour engine, not picked by hand */ auto?: boolean }
export interface CssTokens { light: Record<string, string>; dark: Record<string, string>; theme: Record<string, string>; /** unlinked row values, `row-pr-s@switch` */ over?: Record<string, string> }

/* A list-row value can be unlinked for one kind of row (owner 2026-12-24): only rows of that kind then have their own, the rest keep
 * the shared one. Named `token@kind`, written as one CSS rule each, taken out again when it is linked back. A row is one kind only. */
const HAS_SWITCH = ":has(> [data-slot=switch])"
const HAS_CHECK = ":has(> [data-row-slot] > [data-slot=checkbox], > [data-row-slot] [data-slot=radio-group-item])"
const HAS_ICON = ":has(> [data-row-slot]:first-child > svg, > svg:first-child)"
export const ROW_KINDS = {
  switch: `.list-row${HAS_SWITCH}`,
  checkbox: `.list-row${HAS_CHECK}:not(${HAS_SWITCH})`,
  icon: `.list-row${HAS_ICON}:not(${HAS_SWITCH}, ${HAS_CHECK})`,
  text: `.list-row:not(${HAS_SWITCH}, ${HAS_CHECK}, ${HAS_ICON})`,
} as const
export type RowKind = keyof typeof ROW_KINDS
export const ROW_KIND_NAME: Record<RowKind, string> = { switch: "Switch", checkbox: "Checkbox / Radio", icon: "Icon", text: "Text" }
/** `row-pr-s@switch` → its two halves; `kind` is null for a plain token */
export const splitOver = (name: string) => { const [token, kind] = name.split("@"); return { token, kind: (kind ?? null) as RowKind | null } }
/* The same for a look: colour, corner, text size and weight, icon size — named `look-<prop>-<part>[-hover]@kind`, its value the
 * declarations themselves, since these are classes in the code and have no token of their own. */
export type LookProp = InkProp | ShapeProp
export type LookPart = "row" | "text" | "hint" | "icon"
const PARTS: Record<LookPart, string[]> = { row: [""], text: [" [data-row-text]"], hint: [" [data-row-hint]"], icon: [" > [data-row-slot] > svg", " > svg"] }
const LOOK = /^look-(text|bg|border|ring|radius|type|weight|icon)-(row|text|hint|icon)(-hover)?$/
const INK: Record<InkProp, string> = { text: "color", bg: "background-color", border: "border-color", ring: "--tw-ring-color" }
export const lookName = (prop: LookProp, part: LookPart, hover?: boolean) => `look-${prop}-${part}${hover ? "-hover" : ""}`
export const inkDecl = (prop: InkProp, token: string, pct = 100) => `${INK[prop]}:${pct < 100 ? `color-mix(in oklab, var(--${token}) ${pct}%, transparent)` : `var(--${token})`}`
/** the colour and its amount in such a declaration */
export const readInk = (decl: string) => { const m = /var\(--([\w-]+)\)(?: (\d+)%)?/.exec(decl); return m ? { token: m[1], pct: Number(m[2] ?? 100) } : null }
function validLook(prop: LookProp, decl: string) {
  if (prop in INK) return new RegExp(`^${INK[prop as InkProp]}:(?:var\\(--[a-z0-9-]+\\)|color-mix\\(in oklab, var\\(--[a-z0-9-]+\\) \\d{1,3}%, transparent\\))$`).test(decl)
  return Object.values(SHAPES[prop as ShapeProp].css).includes(decl)
}
/** `ctl-switch-s@switch`: the size of a control in rows of that size and kind */
const CTL = /^ctl-(switch|checkbox|radio|button)-(xs|s|m|media|media-xs|media-m)$/
export const ctlName = (control: RowControl, row: string) => `ctl-${control}-${row}`
function ctlRules(name: string, value: string, back = false) {
  const { token, kind } = splitOver(name), [, control, row] = CTL.exec(token)!
  return controlRules(`${ROW_KINDS[kind!]}.list-row-${row}`, control as RowControl, value, back)
}
const CTL_BLOCK = /\n?\/\* ctl:([\w-]+@[\w-]+)=(\w+) \*\/[\s\S]*?\/\* \/ctl \*\//g
export const overRule = (name: string, value: string) => {
  const { token, kind } = splitOver(name), look = LOOK.exec(token)
  if (!look) return `${ROW_KINDS[kind!]} { --${token}: ${value}; }`
  const at = `${ROW_KINDS[kind!]}${look[3] ? ":hover" : ""}`
  return `${PARTS[look[2] as LookPart].map((p) => at + p).join(", ")} { ${value}; }`
}
const OVER = /\n?\/\* over:([\w-]+@[\w-]+) \*\/ [^{}]*\{ ([^{}]*); \}/g
const overValue = (name: string, body: string) => (name.startsWith("look-") ? body : body.slice(body.indexOf(":") + 1).trim())
/** a value linked back, shown before it is saved: the size goes back to the shared one, a look to what the classes say */
const linked = (name: string, shared: (token: string) => string) => {
  const { token } = splitOver(name)
  if (!token.startsWith("look-")) return shared(token)
  const prop = LOOK.exec(token)![1] as LookProp
  const props = prop in INK ? [INK[prop as InkProp]] : Object.values(SHAPES[prop as ShapeProp].css)[0].split(";").map((d) => d.split(":")[0])
  return props.map((p) => `${p}:revert-layer`).join(";")
}
/** the rules that show unlinked values not saved yet; one linked back (empty) is shown with the shared value again */
export const overCss = (edits: TokenEdit[], shared: (token: string) => string) =>
  edits.filter((e) => splitOver(e.name).kind).map((e) => (e.name.startsWith("ctl-")
    ? ctlRules(e.name, e.value || "xs", !e.value)
    : overRule(e.name, e.value || linked(e.name, shared)))).join("\n")

const OPEN = { light: /^:root \{/m, dark: /^\.dark \{/m, theme: /^@theme inline \{/m } as const

/** comments blanked out with the same length, so positions still match the original text */
const blankComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))

function blockRange(css: string, scope: keyof typeof OPEN): [number, number] {
  const m = OPEN[scope].exec(css)
  if (!m) throw new Error(`globals.css: no ${scope} block`)
  return [m.index + m[0].length, css.indexOf("\n}", m.index)]
}

function readBlock(css: string, scope: keyof typeof OPEN) {
  const [a, b] = blockRange(css, scope)
  const out: Record<string, string> = {}
  for (const m of css.slice(a, b).matchAll(/--([\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].replace(/\s+/g, " ").trim()
  return out
}

/** a size token in px (a weight stays the number it is) */
export const pxOf = (t: Pick<CssTokens, "light">, name: string) => { const v = t.light[name] ?? ""; return Math.round(parseFloat(v) * (v.endsWith("rem") ? 16 : 1) * 100) / 100 }
export const asRem = (px: number) => `${Math.round((px / 16) * 10000) / 10000}rem`

export function parseTokens(source: string): CssTokens {
  const css = blankComments(source)
  return { light: readBlock(css, "light"), dark: readBlock(css, "dark"), theme: readBlock(css, "theme"), over: Object.fromEntries([...[...source.matchAll(OVER)].map((m) => [m[1], overValue(m[1], m[2])]), ...[...source.matchAll(CTL_BLOCK)].map((m) => [m[1], m[2]])]) }
}

/** the value a mode really uses: dark falls back to light when it does not set its own */
export const valueIn = (t: CssTokens, name: string, mode: Mode) => (mode === "dark" ? t.dark[name] ?? t.light[name] : t.light[name])

const HEX = /^#[0-9a-f]{6}$/i
const OKLCH = /^oklch\((0|1|0?\.\d+|1\.0+) (0|0?\.\d+) \d{1,3}(\.\d+)?( \/ \d{1,3}(\.\d+)?%)?\)$/
export const isColourValue = (v: string) => HEX.test(v) || OKLCH.test(v)

/** other names that carry the same colour — they move with it as long as they still hold the same value */
export const FOLLOWERS: Record<string, string[]> = {
  foreground: ["card-foreground", "popover-foreground", "sidebar-foreground"],
  muted: ["accent", "sidebar-accent"],
  "secondary-foreground": ["accent-foreground"],
  primary: ["sidebar-primary"],
  "primary-foreground": ["sidebar-primary-foreground"],
  border: ["input", "sidebar-border"],
  ring: ["sidebar-ring"],
}

/** the name to change for this colour: a follower that still holds its leader's value is changed through the leader */
export function leaderOf(t: CssTokens, name: string, mode: Mode): string {
  const lead = Object.keys(FOLLOWERS).find((l) => FOLLOWERS[l].includes(name))
  return lead && valueIn(t, lead, mode) === valueIn(t, name, mode) ? lead : name
}

/** the edits plus the names that move with them */
export function expandEdits(before: CssTokens, edits: TokenEdit[]): TokenEdit[] {
  return edits.flatMap((e) => {
    const old = before[e.mode][e.name]
    const named = new Set(edits.filter((x) => x.mode === e.mode).map((x) => x.name))
    return [e, ...(FOLLOWERS[e.name] ?? []).filter((f) => old !== undefined && before[e.mode][f] === old && !named.has(f)).map((name) => ({ ...e, name }))]
  })
}

/** writes the edits into the CSS text; throws on an unknown name or a value that is not a plain colour */
export function applyTokenEdits(source: string, edits: TokenEdit[]): string {
  const before = parseTokens(source)
  const over = edits.filter((e) => e.name.includes("@")), plain = edits.filter((e) => !e.name.includes("@"))
  for (const e of over) {
    const { token, kind } = splitOver(e.name)
    const ctl = CTL.exec(token)
    if (ctl) {
      if (!(kind! in ROW_KINDS) || (e.value && !(CONTROL_SIZES[ctl[1] as RowControl] as readonly string[]).includes(e.value))) throw new Error(`Not a size for ${e.name}: ${e.value}`)
      continue
    }
    const look = LOOK.exec(token)
    if (!(kind! in ROW_KINDS) || (!look && !SIZE_TOKENS.some((t) => t.name === token))) throw new Error(`Unknown token: ${e.name}`)
    if (e.value && !(look ? validLook(look[1] as LookProp, e.value) : isSizeValue(token, e.value))) throw new Error(`Not a value for ${e.name}: ${e.value}`)
  }
  for (const e of plain) {
    if (ICON_TOKENS.includes(e.name)) {
      if (e.mode !== "light" || !isIconValue(e.name, e.value)) throw new Error(`Not an icon setting for ${e.name}: ${e.value}`)
      continue
    }
    const size = SIZE_TOKENS.some((t) => t.name === e.name)
    if (size && (e.mode !== "light" || !isSizeValue(e.name, e.value))) throw new Error(`Not a size for ${e.name}: ${e.value}`)
    if (!size && !isColourValue(e.value)) throw new Error(`Not a colour: ${e.value}`)
    if (!(e.name in before.light)) throw new Error(`Unknown token: ${e.name}`)
  }
  const all = expandEdits(before, plain)
  let css = source
  for (const { name, value } of over) {
    if (name.startsWith("ctl-")) {
      css = css.replace(CTL_BLOCK, (block, n) => (n === name ? "" : block))
      if (value) css = `${css.trimEnd()}\n/* ctl:${name}=${value} */\n${ctlRules(name, value)}\n/* /ctl */\n`
      continue
    }
    css = css.replace(OVER, (rule, n) => (n === name ? "" : rule))
    if (value) css = `${css.trimEnd()}\n/* over:${name} */ ${overRule(name, value)}\n`
  }
  for (const { name, mode, value } of all) {
    const blank = blankComments(css)
    const [a, b] = blockRange(blank, mode)
    const m = new RegExp(`(^|[\\s;])--${name}:\\s*([^;]+);`).exec(blank.slice(a, b))
    if (m) {
      const end = a + m.index + m[0].length - 1
      css = css.slice(0, end - m[2].length) + value + css.slice(end)
    } else css = `${css.slice(0, b)}\n  --${name}: ${value};${css.slice(b)}` // dark had no value of its own yet
  }
  return css
}
