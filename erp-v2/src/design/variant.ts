// Choosing another variant for the clicked part on /kit (owner 2026-12-24), like the properties of an instance in Figma.
// `was` + `label` say which part it is; the example shows the choice at once, the code changes on Confirm Change.
export type Kind = "Button" | "Badge" | "Pill" | "NativeSelect" | "Checkbox" | "Switch"
export type Props = Record<string, string>
export interface Part { kind: Kind; /** its classes and props before anything was tried */ was: string; label: string; props: Props }
/** the one tag in the code that draws it */
export interface TagFound { file: string; tag: string }
export interface VariantTry extends Part { to: Props; /** undefined = still looking, null = the example's own (each page chooses for itself) */ found?: TagFound | null }

const TEXT = ["xs", "s", "m"], ICON = ["icon-xs", "icon-s", "icon-m"]
const VARIANTS: Record<Kind, Props> = { Button: { size: "s", variant: "default" }, Badge: { variant: "default" }, Pill: { tone: "gray" }, NativeSelect: { size: "s" }, Checkbox: { size: "xs" }, Switch: { size: "xs" } }
export const DEFAULTS = VARIANTS
/** what can be chosen for this part: an icon button stays an icon button */
export function choicesFor({ kind, props }: Part): { prop: string; options: string[] }[] {
  if (kind === "Badge") return [{ prop: "variant", options: ["default", "secondary", "destructive", "outline", "ghost", "link"] }]
  if (kind === "Pill") return [{ prop: "tone", options: ["gray", "blue", "green", "amber", "red", "special"] }]
  if (kind === "Checkbox" || kind === "Switch") return [{ prop: "size", options: ["xs", "s"] }]
  if (kind === "NativeSelect") return [{ prop: "size", options: TEXT }]
  const sizes = props.size.startsWith("icon-") ? ICON : TEXT
  return [...(sizes.includes(props.size) ? [{ prop: "size", options: sizes }] : []),
    { prop: "variant", options: ["default", "elevated", "tonal", "outline", "secondary", "ghost", "destructive", "link"] }]
}
const ALLOWED: Record<Kind, Record<string, string[]>> = {
  Button: { size: [...TEXT, ...ICON], variant: choicesFor({ kind: "Button", was: "", label: "", props: { size: "s" } })[1].options },
  Badge: { variant: choicesFor({ kind: "Badge", was: "", label: "", props: {} })[0].options },
  Pill: { tone: choicesFor({ kind: "Pill", was: "", label: "", props: {} })[0].options },
  NativeSelect: { size: TEXT },
  Checkbox: { size: ["xs", "s"] },
  Switch: { size: ["xs", "s"] },
}

export const samePart = (a: Pick<Part, "kind" | "was" | "label">, b: Pick<Part, "kind" | "was" | "label">) => a.kind === b.kind && a.was === b.was && a.label === b.label
export const isChanged = (t: VariantTry) => Object.keys(t.to).some((k) => t.to[k] !== t.props[k])

/** the attributes /kit reads: what the part is, and what it was before something was tried on it */
export const WAS = "data-kit-was", PROPS = "data-kit-props"
export function partOf(el: Element): Part | undefined {
  const slot = el.getAttribute("data-slot"), get = (n: string) => el.getAttribute(`data-${n}`) ?? ""
  const kind: Kind | null = slot === "pill" ? "Pill" : slot === "badge" ? "Badge" : slot === "select-trigger" ? "NativeSelect" : slot === "checkbox" ? "Checkbox" : slot === "switch" ? "Switch"
    : el.matches("[data-variant][data-size]") && !["toggle", "dashed", "row"].includes(get("variant")) && /(^|\s)group\/button(\s|$)/.test(el.getAttribute("class") ?? "") ? "Button" : null
  if (!kind) return undefined
  const kept = el.getAttribute(PROPS)
  return {
    kind, was: el.getAttribute(WAS) ?? el.getAttribute("class") ?? "", label: (el.getAttribute("aria-label") ?? el.textContent ?? "").replace(/[\ue000-\uf8ff]/g, "").trim().slice(0, 80),
    props: kept ? (JSON.parse(kept) as Props) : Object.fromEntries(Object.keys(VARIANTS[kind]).map((p) => [p, get(p) || VARIANTS[kind][p]])),
  }
}

/** the same tag with other props; throws on a value the component does not have */
export function retag(tag: string, kind: Kind, props: Props): string {
  let out = tag
  for (const [prop, value] of Object.entries(props)) {
    if (!ALLOWED[kind][prop]?.includes(value)) throw new Error(`${kind} has no ${prop} ${value}`)
    const re = new RegExp(`(\\s)${prop}="[^"]*"`)
    out = re.test(out) ? out.replace(re, `$1${prop}="${value}"`) : out.replace(new RegExp(`^<${kind}(?=[\\s/>])`), `<${kind} ${prop}="${value}"`)
  }
  return out
}
export function applyVariants(text: string, changes: { kind: Kind; tag: string; props: Props }[]): string {
  let out = text
  for (const c of changes) {
    if (!c.tag.startsWith(`<${c.kind}`) || out.split(c.tag).length !== 2) throw new Error("โค้ดเปลี่ยนไปแล้ว รีเฟรชหน้านี้แล้วลองใหม่")
    out = out.replace(c.tag, () => retag(c.tag, c.kind, c.props))
  }
  return out
}
