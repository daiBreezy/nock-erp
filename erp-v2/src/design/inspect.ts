// Reads what an element on /kit is made of (owner 2026-12-24: click anything → its size, space, corner, colours, type).
// Plain DOM, no React: used inside the demo's iframe and on the /kit pages themselves. Values are measured from the real
// element; names come from its classes and are only given when the token really has the colour on screen.
import type { RowControl } from "./row-controls"
import { ROW_KINDS, type RowKind, type LookPart } from "./css-tokens"
import { createOverlay, union, type Box } from "./measure-overlay"
import { COMPONENTS, TYPE_SCALE } from "@/data/design-system"
import { ICONS_IN, type InkProp, type InkSource } from "./class-swap"
import { shapeAsk, type ShapeProp } from "./shape"
import { rowSize, spaceAsk } from "./space"
import { partOf, type Part } from "./variant"

export interface Ink { /** token, or a tag hue such as sky-100; null = no name */ name: string | null; hex: string; alpha: number; /** where it is asked for, when that can be changed */ source?: InkSource }
export interface Inspected {
  /** its left and right edge in its own window */
  x: { left: number; right: number }
  layers: string[]
  at: number
  name: string
  /** a part that comes in variants */
  part?: Part
  /** "outline · icon-m" */
  sub: string
  /** words or an icon: no padding or corner of its own to show */
  bare: boolean
  w: number
  h: number
  tap: [number, number] | null
  /** the icon's own area, never the whole field around it: an icon-only button = its tap area, else the box the icon stands in (owner 2026-12-24) */
  iconTap: [number, number] | null
  /** an icon button whose tap area has its own setting: which one */
  tapToken: "button-icon-tap-xs" | "button-icon-tap-s" | "check-tap-xs" | "check-tap-s" | "switch-tap-xs" | "switch-tap-s" | null
  /** an icon in a button (or an icon button): the button's height, which the icon area cannot pass; null = neither */
  iconButton: number | null
  /** the icon area setting of this button's size */
  areaToken: string | null
  /** the button holds nothing but its icon, so the button's tap area is the icon's */
  onlyIcon: boolean
  /** an icon that is not a target of its own: the size of the row or button round it, which is what gets tapped */
  rowTap: [number, number] | null
  /** a row with a picture in it, or the picture itself: the picture has a size of its own */
  picture: boolean
  /** the switch that ends a row, or that row: the room after it is a setting of its own */
  switchEnd: boolean
  /** the kind of list row this is or stands in — a value can be unlinked for that kind alone */
  rowKind: RowKind | null
  /** which part of that row the element is */
  rowPart: LookPart | null
  /** the row's size, and the controls standing in it with the size each has now */
  rowSize: string | null; controls: { control: RowControl; size: string }[]
  /** which side menu row this is, by its height setting */
  navHeight: "row-h-nav" | "row-h-nav-m"
  /** px of the text line round an icon that stands in a box of its own, whose size can then be chosen; null = not one */
  iconLine: number | null
  pad: Sides
  margin: Sides
  gap: number | null
  /** 0–1, e.g. a disabled button at 0.5 */
  opacity: number
  radius: { px: number[]; full: boolean; name: string | null }
  colours: { kind: "text" | "icon" | "bg" | "border"; rest: Ink; hover?: Ink }[]
  /** which class decides its corner, text and icon size; missing = none does, or a state */
  shape: Partial<Record<ShapeProp, InkSource>>
  /** which class decides its height, inner space and gap, and its px; `fits` = that is what is on screen */
  space: Partial<Record<"height" | "padL" | "padR" | "padY" | "gap" | "lead" | "trail", InkSource & { px: number; fits: boolean }>>
  /** what stands in it from left to right, and the space before each (the first: none); empty = only one thing */
  row: RowPart[]
  shadow: string | null
  type: { px: number; line: number; weight: number; family: string; name: string | null } | null
  icon: { name: string; px: number; /** px; null for a Material Symbol, which has a weight instead */ stroke: number | null; weight?: number } | null
}
export interface RowPart { kind: "icon" | "text" | "picture"; w: number; /** an icon's own size, w = the box it stands in */ icon: number | null; before: number; /** which of `space` that space is */ by: "lead" | "trail" | "gap" }
export type Sides = [number, number, number, number]

const px = (v: string) => Math.round((parseFloat(v) || 0) * 10) / 10
export const spaceName = (n: number) => (n > 0 && n % 2 === 0 ? `space-${n / 4}` : null)
export const typeName = (size: number, weight: number, stepPx: (step: string) => number) => TYPE_SCALE.find((t) => stepPx(t.step) === size && t.weight === weight)?.name ?? null

/** "oklab(0.5 0.1 0 / 0.1)" → the same colour without its alpha, and the alpha */
export function splitAlpha(c: string): { solid: string; alpha: number } {
  const legacy = /^rgba\(([^,]+),([^,]+),([^,]+),\s*([\d.]+)\)$/.exec(c)
  if (legacy) return { solid: `rgb(${legacy[1]},${legacy[2]},${legacy[3]})`, alpha: Number(legacy[4]) }
  const m = /\s*\/\s*([\d.]+)(%?)\)$/.exec(c)
  return m ? { solid: `${c.slice(0, m.index)})`, alpha: Number(m[1]) / (m[2] ? 100 : 1) } : { solid: c, alpha: c === "transparent" ? 0 : 1 }
}

export interface ClassInk { name: string; alpha: number; /** a value written out in the class, e.g. a color-mix */ raw?: string }
/** the colour a class list asks for, e.g. ("bg", "hover:") in "hover:bg-muted/50" → muted at 0.5; the last one wins, as in the CSS */
export const classInk = (classes: string, prop: InkProp, variant: "" | "hover:", dark = false): ClassInk | null => classAsk(classes, prop, variant, dark)?.ink ?? null
function classAsk(classes: string, prop: InkProp, variant: "" | "hover:", dark: boolean): { ink: ClassInk; full: string } | null {
  let found: { ink: ClassInk; full: string } | null = null
  for (const full of classes.split(/\s+/)) {
    const c = dark && full.startsWith("dark:") ? full.slice(5) : full
    if (!c.startsWith(`${variant}${prop}-`)) continue
    const v = c.slice(variant.length + prop.length + 1)
    if (v.startsWith("[")) {
      const token = /var\(--([\w-]+)\)/.exec(v)?.[1]
      if (token && /color-mix|^\[var/.test(v)) found = { full, ink: { name: token, alpha: 1, raw: v.slice(1, -1).replace(/_/g, " ") } }
      continue
    }
    const m = /^([a-z]+(?:-[a-z]+)*(?:-\d{2,3})?)(?:\/(\d+))?$/.exec(v)
    if (m && !NOT_COLOUR.has(m[1])) found = { full, ink: { name: m[1], alpha: m[2] ? Number(m[2]) / 100 : 1 } }
  }
  return found
}
const NOT_COLOUR = new Set(["left", "right", "center", "justify", "start", "end", "xs", "sm", "base", "lg", "xl", "wrap", "nowrap", "balance", "pretty", "clip", "ellipsis", "transparent", "current", "inherit", "none", "solid", "dashed", "dotted", "collapse", "separate", "inset", "clip-padding", "clip-border", "clip-content", "clip-text", "cover", "no-repeat", "b", "t", "l", "r", "x", "y"])

const TAGS: Record<string, string> = { svg: "ไอคอน", img: "รูป", td: "ช่องตาราง", th: "หัวตาราง", tr: "แถวตาราง", table: "ตาราง", input: "ช่องกรอก", textarea: "ช่องกรอก", button: "ปุ่ม", a: "ลิงก์", li: "รายการ" }
const ACTS = "button,a,input,textarea,select,[role=button],[role=checkbox],[role=radio],[role=switch],[role=option],[role=menuitem],[role=tab],[data-slot=list-row]"
/** tokens tried when no class says which one it is (black text that is simply inherited, a selected state …) */
const COMMON = ["foreground", "muted-foreground", "primary", "primary-foreground", "background", "card", "popover", "muted", "border", "success", "warning", "danger", "info", "special", "success-soft", "warning-soft", "danger-soft", "info-soft", "special-soft", "success-ink", "warning-ink", "danger-ink", "info-ink", "special-ink", "primary-soft", "primary-ink"]

const cls = (el: Element) => el.getAttribute("class") ?? ""
/** its words; an icon's Material Symbol is a letter too, but not a word */
export const wordsOf = (el: Element) => (el.textContent ?? "").replace(/[\ue000-\uf8ff]/g, "").trim()
const hasText = (el: Element) => !!wordsOf(el) || "placeholder" in el
const drawn = (el: Element) => { const s = el.ownerDocument.defaultView!.getComputedStyle(el); return s.visibility !== "hidden" && s.opacity !== "0" && s.display !== "none" }

function labelOf(el: Element) {
  const slot = el.getAttribute("data-slot")?.replace(/-/g, "")
  const known = slot && COMPONENTS.find((c) => c.id.toLowerCase() === slot)?.id
  const kind = known ? null : partOf(el)?.kind
  if (kind === "Button" || kind === "NativeSelect" || kind === "Switch") return kind
  if (!known && el.matches("button[data-variant][data-size]")) return "Button" // a Button used as a menu trigger carries the trigger's slot
  if (slot === "dropdownmenucontent") return "DropdownMenu"
  if (slot === "dropdownmenuitem") return "รายการ"
  return known || TAGS[el.tagName.toLowerCase()] || (!el.children.length && hasText(el) ? "ข้อความ" : "กล่อง")
}

/** the innermost thing drawn under the pointer — looks through pointer-events: none, so icons and disabled buttons count */
function deepest(from: Element, x: number, y: number): Element {
  let el = from.closest("svg") ?? from
  for (;;) {
    if (el.tagName.toLowerCase() === "svg") return el
    const next = [...el.children].reverse().find((c) => { const r = c.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && drawn(c) })
    if (!next) return el
    el = next
  }
}

function reader(el: Element) {
  const doc = el.ownerDocument, win = doc.defaultView!
  const dark = doc.documentElement.classList.contains("dark")
  const ctx = Object.assign(doc.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!
  // beside the element, so colours being tried out on a part of the page count too
  const probe = (el.parentElement ?? doc.body).appendChild(Object.assign(doc.createElement("i"), { hidden: true }))
  const rgb = (value: string) => {
    ctx.fillStyle = "#000"; ctx.fillStyle = value; ctx.fillRect(0, 0, 1, 1)
    return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)
  }
  const measure = (value: string) => { const { solid, alpha } = splitAlpha(value); const c = rgb(solid); return { c, alpha, hex: `#${c.map((n) => n.toString(16).padStart(2, "0")).join("")}`.toUpperCase() } }
  const computed = (value: string) => { probe.style.color = ""; probe.style.color = value; return measure(win.getComputedStyle(probe).color) }
  const known = (name: string) => win.getComputedStyle(doc.documentElement).getPropertyValue(`--${name}`).trim() ? `var(--${name})` : win.getComputedStyle(doc.documentElement).getPropertyValue(`--color-${name}`).trim() ? `var(--color-${name})` : null
  const near = (a: number[], b: number[]) => a.every((n, i) => Math.abs(n - b[i]) <= 3)
  const nameFor = (value: ReturnType<typeof measure>, asked: ClassInk | null): Ink => {
    const ink = { hex: value.hex, alpha: Math.round(value.alpha * 100) / 100 }
    const v = asked && !asked.raw && known(asked.name)
    if (v && near(computed(v).c, value.c)) return { ...ink, name: asked.name }
    const same = COMMON.find((n) => { const k = known(n); return k && near(computed(k).c, value.c) })
    return { ...ink, name: same ?? null }
  }
  const fromClass = (asked: ClassInk | null): Ink | undefined => {
    if (!asked) return undefined
    const v = asked.raw ?? known(asked.name)
    if (!v) return undefined
    const m = computed(v)
    return { name: asked.raw ? null : asked.name, hex: m.hex, alpha: asked.raw ? m.alpha : asked.alpha }
  }
  return { win, dark, measure, nameFor, fromClass, done: () => probe.remove() }
}

/** the classes that set the text colour may sit on a parent */
function textClass(el: Element, dark: boolean) {
  for (let e: Element | null = el; e; e = e.parentElement) { const f = classInk(cls(e), "text", "", dark); if (f) return f }
  return null
}

/** the colour shown comes from a state it is in (aria-pressed:text-primary on a chosen chip), not from its plain class */
export const fromState = (el: Pick<Element, "getAttribute">, prop: InkProp) => (el.getAttribute("class") ?? "").split(/\s+/).some((c) => {
  const m = /^(?:dark:)?(aria|data)-\[?([a-z-]+)[^:]*:(text|bg|border|ring)-/.exec(c)
  if (!m || m[3] !== prop || m[2] === "expanded") return false
  const v = el.getAttribute(`${m[1]}-${m[2]}`)
  return m[1] === "aria" ? !!v && v !== "false" : v !== null
})

/** the components it sits in, the nearest first */
function compsOf(el: Element) {
  const comps: string[] = []
  for (let e: Element | null = el; e; e = e.parentElement) { const n = labelOf(e); if (COMPONENTS.some((c) => c.id === n)) comps.push(n) }
  return comps
}

/** the class that decides a corner or a size: on the element; text and an icon without a size of its own take it from around them */
function shapeOf(el: Element, prop: ShapeProp): InkSource | undefined {
  for (let e: Element | null = el; e; e = prop === "radius" ? null : e.parentElement) {
    const target = prop !== "icon" ? shapeAsk(cls(e), prop) : e === el ? shapeAsk(cls(e), prop) : cls(e).split(/\s+/).filter((c) => c.startsWith(`${ICONS_IN}size-`)).pop()
    if (target) return { classes: cls(e), target, prop, variant: null, comps: compsOf(el) }
  }
}

/** icon · words · icon: every box of a control that lays its content side by side, its ✓ laid over the end included */
const CONTROL_AT: [RowControl, string][] = [["switch", "[data-slot=switch]"], ["checkbox", "[data-slot=checkbox]"], ["radio", "[data-slot=radio-group-item]"], ["button", "[data-slot=button][data-size^=icon]"]]
const controlsIn = (row: Element | null) => CONTROL_AT.flatMap(([control, at]) => {
  const it = row?.querySelector(at)
  return it ? [{ control, size: (it.getAttribute("data-size") ?? "xs").replace("icon-", "") }] : []
})

function rowOf(el: Element): RowPart[] {
  const css = (e: Element) => e.ownerDocument.defaultView!.getComputedStyle(e)
  if (!/flex/.test(css(el).display) || css(el).flexDirection !== "row") return []
  const boxes: { kind: RowPart["kind"]; left: number; right: number; icon: number | null }[] = []
  const add = (host: Element) => {
    for (const c of host.childNodes) {
      if (c.nodeType === 3) { if (c.textContent?.trim()) { const b = rectOf(c as Text); boxes.push({ kind: "text", left: b.left, right: b.right, icon: null }) } continue }
      if (c.nodeType !== 1 || !drawn(c as Element)) continue
      const e = c as Element, b = e.getBoundingClientRect(), s = css(e), svg = e.tagName.toLowerCase() === "svg" ? e : e.querySelector("svg"), words = hasText(e)
      if (!b.width || !b.height) continue
      // a plain holder of an icon and words (a select's row has one): what is in it counts, not the holder
      if (words && svg && svg !== e && /flex/.test(s.display) && s.flexDirection === "row" && splitAlpha(s.backgroundColor).alpha === 0) { add(e); continue }
      // a bare icon gets its box from margins
      const l = e === svg ? Math.max(0, parseFloat(s.marginLeft) || 0) : 0
      if (svg && !words && !drawn(svg)) continue // a ✓ that is not on
      boxes.push({ kind: words ? "text" : svg ? "icon" : "picture", left: b.left - l, right: b.right + l, icon: svg && !words ? px(css(svg).width) : null })
    }
  }
  add(el)
  boxes.sort((a, b) => a.left - b.left)
  if (boxes.length < 2) return []
  const row = rowSize(cls(el))
  return boxes.slice(0, 5).map((b, i) => ({ kind: b.kind, w: px(String(b.right - b.left)), icon: b.icon, before: i ? px(String(b.left - boxes[i - 1].right)) : 0, by: !row ? "gap" : i === 1 && boxes[0].kind !== "text" ? "lead" : "trail" }))
}

/** which class (on this element, or for text on a parent) asks for the colour; none = a component's variant could, by adding one */
function sourceOf(el: Element, prop: InkProp, variant: "" | "hover:", dark: boolean): InkSource | undefined {
  const comps = compsOf(el)
  for (let e: Element | null = el; e; e = prop === "text" && !variant ? e.parentElement : null) {
    const ask = classAsk(cls(e), prop, variant, dark), kind = e.getAttribute("data-variant")
    if (ask && /-\d{2,3}$/.test(ask.ink.name)) return undefined // a tag's own colour: it means something, it is not swapped
    if (!variant && fromState(e, prop)) return undefined
    if (ask || kind) return { classes: cls(e), target: ask?.full ?? null, prop, variant: kind, comps }
  }
}

function iconOf(svg: Element): Inspected["icon"] {
  const win = svg.ownerDocument.defaultView!, s = win.getComputedStyle(svg), symbol = svg.querySelector("[data-symbol]")
  if (symbol && win.getComputedStyle(symbol).display !== "none") return { name: symbol.getAttribute("data-symbol")!, px: px(s.width), stroke: null, weight: Number(s.getPropertyValue("--icon-weight")) }
  return { name: /lucide-([\w-]+)/.exec(cls(svg))?.[1] ?? "", px: px(s.width), stroke: px(s.strokeWidth) }
}

/** a thing that can be picked: an element, or the bare words inside a control (they have no element of their own) */
type Layer = Element | Text
const isWords = (l: Layer): l is Text => l.nodeType === 3
const nameOfLayer = (l: Layer) => (isWords(l) ? "ข้อความ" : labelOf(l))
function rectOf(l: Layer): DOMRect {
  if (!isWords(l)) return l.getBoundingClientRect()
  const range = l.ownerDocument.createRange()
  range.selectNodeContents(l)
  return range.getBoundingClientRect()
}

/** owner 2026-12-24: press the words, the icon or the control itself — each has its own details */
export function inspect(l: Layer, layers: Layer[]): Inspected {
  if (!isWords(l)) return inspectElement(l, layers)
  const own = inspectElement(l.parentElement!, layers), box = rectOf(l)
  return {
    ...own, at: layers.indexOf(l), name: nameOfLayer(l), part: undefined, sub: "", bare: true, x: { left: box.left, right: box.right }, w: px(String(box.width)), h: px(String(box.height)),
    tap: null, iconTap: null, tapToken: null, iconButton: null, areaToken: null, onlyIcon: false, rowTap: null, picture: false, switchEnd: false, navHeight: "row-h-nav", rowKind: null, rowPart: null, rowSize: null, controls: [], iconLine: null, pad: [0, 0, 0, 0], margin: [0, 0, 0, 0], gap: null, radius: { px: [0, 0, 0, 0], full: false, name: null }, row: [], shadow: null, icon: null, shape: { type: own.shape.type, weight: own.shape.weight }, space: {},
    colours: own.colours.filter((c) => c.kind === "text"),
  }
}

type SpaceSource = NonNullable<Inspected["space"]["gap"]>
/** the classes of a control as they apply to it: a side that is only for an icon counts when that icon is there */
const iconSides = (el: Element) => cls(el).split(/\s+/).flatMap((c) => {
  const m = /^has-data-\[icon=(inline-(?:start|end))\]:(.+)$/.exec(c)
  return !m ? [c] : el.querySelector(`[data-icon=${m[1]}]`) ? [m[2]] : []
}).join(" ")
function inspectElement(el: Element, layers: Layer[]): Inspected {
  const r = reader(el), s = r.win.getComputedStyle(el), after = r.win.getComputedStyle(el, "::after")
  // colours are read from an un-hovered twin: the pointer is still on the element itself
  const twin = el.cloneNode(false) as HTMLElement | SVGElement
  for (const a of ["id", "data-show", "aria-expanded", "data-popup-open", "data-pressed"]) twin.removeAttribute(a) // the click itself may have just opened its menu
  twin.style.cssText += ";position:absolute;visibility:hidden;pointer-events:none;transition:none"
  el.parentElement!.appendChild(twin)
  const rest = r.win.getComputedStyle(twin)
  const isIcon = el.tagName.toLowerCase() === "svg"
  const svg = isIcon ? el : el.matches(ACTS) ? el.querySelector("svg") : null
  const words = !isIcon && hasText(el)
  const hovered = (isIcon && el.closest(ACTS)) || el // an icon changes colour with the control it sits in
  const box = el.getBoundingClientRect(), w = px(String(box.width)), h = px(String(box.height))

  const colours: Inspected["colours"] = []
  if (words || svg) colours.push({ kind: words ? "text" : "icon", rest: r.nameFor(r.measure(rest.color), textClass(el, r.dark)), hover: r.fromClass(classInk(cls(hovered), "text", "hover:", r.dark)) })
  const bg = r.measure(rest.backgroundColor), bgHover = r.fromClass(classInk(cls(el), "bg", "hover:", r.dark))
  if (bg.alpha > 0) colours.push({ kind: "bg", rest: r.nameFor(bg, classInk(cls(el), "bg", "", r.dark)), hover: bgHover })
  else if (bgHover) colours.push({ kind: "bg", rest: { name: null, hex: "", alpha: 0 }, hover: bgHover })
  const line = (["Top", "Right", "Bottom", "Left"] as const).find((k) => parseFloat(rest[`border${k}Width`]) > 0)
  const edge = line && r.measure(rest[`border${line}Color`])
  if (edge && edge.alpha > 0) colours.push({ kind: "border", rest: r.nameFor(edge, classInk(cls(el), "border", "", r.dark)) })
  else if (/(^|\s)ring-\d/.test(cls(el))) { const ring = r.fromClass(classInk(cls(el), "ring", "", r.dark)); if (ring) colours.push({ kind: "border", rest: ring }) }

  const radius = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map(px)
  const full = radius.every((n) => n > 0 && n >= Math.min(w, h) / 2 - 1)
  const act = svg?.closest(ACTS)
  // a control's own box, or the invisible ::after that reaches past it
  const tapOf = (c: Element): [number, number] => {
    const a = r.win.getComputedStyle(c, "::after"), b = c.getBoundingClientRect(), ok = a.content !== "none" && a.position === "absolute"
    return [Math.max(ok ? px(a.width) : 0, px(String(b.width))), Math.max(ok ? px(a.height) : 0, px(String(b.height)))]
  }
  const boxOf = (e: Element): [number, number] => { const b = e.getBoundingClientRect(); return [px(String(b.width)), px(String(b.height))] }
  // a Material Symbol draws its glyph as svg <text>, which is not a word of the button
  const iconOnly = (c: Element) => !(c.textContent ?? "").replace([...c.querySelectorAll("svg")].map((v) => v.textContent).join(""), "").trim()
  const search = svg?.closest("[data-search]")
  const slot = search || (act && !iconOnly(act)) ? svg!.closest("[data-row-slot]") : null
  // in a Button with words the area is the icon plus the room on its sides
  const inButton = !!act && !slot && !iconOnly(act) && svg!.parentElement === act && act.classList.contains("group/button") && ["xs", "s", "m"].includes(act.getAttribute("data-size") ?? "")
  const check = el.closest("[data-slot=checkbox],[data-slot=radio-group-item]") // its tap area is its own setting too
  const checkTap = check ? (`check-tap-${check.getAttribute("data-size") === "s" ? "s" : "xs"}` as const) : null
  const toggle = el.closest("[data-slot=switch]") // a switch too; with no size it grows on a phone, so its height says which it is
  const switchTap = toggle ? (`switch-tap-${toggle.getBoundingClientRect().height > 26 ? "s" : "xs"}` as const) : null
  const navRow = !!act && (act.getAttribute("class") ?? "").includes("row-h-nav") // List row "nav": it has an Icon Area of its own, like a button
  const areaOf = (v: Element): [number, number] => { const c = r.win.getComputedStyle(v), side = boxOf(v)[0] + px(c.marginLeft) + px(c.marginRight); return [side, side] }
  const tapW = px(after.width), tapH = px(after.height)
  const size = px(s.fontSize), weight = Number(s.fontWeight)
  const rem = px(r.win.getComputedStyle(r.win.document.documentElement).fontSize)
  const tokenPx = (t: string) => { const v = s.getPropertyValue(`--${t}`).trim(); return (parseFloat(v) || 0) * (v.endsWith("rem") ? rem : 1) }
  const row = isIcon ? [] : rowOf(el), z = isIcon ? null : rowSize(cls(el))
  const own = (target: string): SpaceSource => ({ classes: cls(el), target, prop: "gap", variant: null, comps: compsOf(el), px: tokenPx(target.slice(7, -1)), fits: true })
  const space = (prop: "height" | "padL" | "padR" | "padY" | "gap", measured: number): SpaceSource | undefined => {
    const ask = isIcon ? null : spaceAsk(iconSides(el), prop, measured, tokenPx)
    return ask ? { classes: cls(el), target: ask.target, prop: ask.prop, variant: null, comps: compsOf(el), px: ask.px, fits: ask.fits } : undefined
  }
  const info: Inspected = {
    layers: layers.map(nameOfLayer), at: layers.indexOf(el), name: labelOf(el), part: partOf(el), bare: isIcon,
    sub: [el.getAttribute("data-variant"), el.getAttribute("data-size")].filter(Boolean).join(" · "),
    x: { left: box.left, right: box.right }, w, h,
    tap: after.content !== "none" && after.position === "absolute" && after.backgroundColor === "rgba(0, 0, 0, 0)" && (tapW > w + 1 || tapH > h + 1) ? [Math.max(tapW, w), Math.max(tapH, h)] : null,
    iconTap: svg ? (act && iconOnly(act) ? tapOf(act) : inButton ? areaOf(svg) : boxOf(svg.closest("[data-row-slot]") ?? svg)) : null,
    tapToken: checkTap ?? switchTap ?? (act?.classList.contains("group/button") ? (({ "icon-xs": "button-icon-tap-xs", "icon-s": "button-icon-tap-s" } as const)[act.getAttribute("data-size") as "icon-xs" | "icon-s"] ?? null) : null),
    iconButton: svg && act && (navRow || inButton || (act.classList.contains("group/button") && iconOnly(act))) ? px(String(act.getBoundingClientRect().height)) : null,
    areaToken: navRow ? "row-area-nav" : act && /^(icon-)?(xs|s|m)$/.test(act.getAttribute("data-size") ?? "") ? `button-icon-area-${act.getAttribute("data-size")}` : null,
    onlyIcon: !!act && iconOnly(act),
    picture: !!el.closest("[data-row-media]") || (el.matches("[data-slot=list-row]") && !!el.querySelector("[data-row-media]")),
    switchEnd: toggle ? toggle.matches(":nth-last-child(-n+2)") && cls(toggle.parentElement!).includes("row-trail") : cls(el).includes("row-trail") && !!el.querySelector(":scope > [data-slot=switch]:nth-last-child(-n+2)"),
    rowKind: (Object.keys(ROW_KINDS) as RowKind[]).find((k) => el.closest(".list-row")?.matches(ROW_KINDS[k])) ?? null,
    rowPart: el.matches(".list-row") ? "row" : el.closest("[data-row-text]") ? "text" : el.closest("[data-row-hint]") ? "hint" : el.closest(".list-row > svg, [data-row-slot] > svg") ? "icon" : null,
    rowSize: /(?:^| )list-row-([\w-]+)/.exec(el.closest(".list-row")?.getAttribute("class") ?? "")?.[1] ?? null,
    controls: controlsIn(el.closest(".list-row")),
    navHeight: (act && (/(?:^| )h-\(--(row-h-nav-m)\)/.exec(act.getAttribute("class") ?? "")?.[1] as "row-h-nav-m" | undefined)) || "row-h-nav",
    rowTap: svg && act && !check && !toggle && !inButton && !iconOnly(act) ? tapOf(act) : null,
    iconLine: slot ? px(r.win.getComputedStyle(slot).lineHeight) : inButton ? px(r.win.getComputedStyle(act!).lineHeight) : null,
    pad: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(px) as Sides,
    margin: [s.marginTop, s.marginRight, s.marginBottom, s.marginLeft].map(px) as Sides,
    gap: /flex|grid/.test(s.display) && el.childNodes.length > 1 && px(s.columnGap) > 0 ? px(s.columnGap) : null,
    opacity: Number(s.opacity),
    radius: { px: radius, full, name: /(?:^|\s)rounded-((?:card|card-sm|dialog|[2-7]?xl|lg|md|sm))(?=\s|$)/.exec(cls(el))?.[1] ?? null },
    colours,
    shape: { radius: isIcon ? undefined : shapeOf(el, "radius"), type: words ? shapeOf(el, "type") : undefined, weight: words ? shapeOf(el, "weight") : undefined, icon: svg ? shapeOf(svg, "icon") : undefined },
    space: { height: space("height", h), padL: space("padL", px(s.paddingLeft)), padY: space("padY", px(s.paddingTop)), gap: space("gap", px(s.columnGap)),
      // a row with its ✓ laid over the end has more room there than its edge: the edge is what is changed
      padR: z && cls(el).includes(`var(--row-pr-${z})`) ? own(`gap-(--row-pr-${z})`) : space("padR", px(s.paddingRight)),
      ...(z && { lead: own(`gap-(--row-lead-${z})`), trail: own(`gap-(--row-trail-${z})`) }) },
    row,
    shadow: /(?:^|\s)(shadow(?:-(?:xs|sm|md|lg|xl|2xl))?)(?=\s|$)/.exec(cls(el))?.[1] ?? null,
    type: words ? { px: size, line: px(s.lineHeight), weight, family: s.fontFamily.split(",")[0].replace(/["']/g, "").trim(), name: typeName(size, weight, (step) => parseFloat(s.getPropertyValue(`--type-${step}`)) * px(r.win.getComputedStyle(r.win.document.documentElement).fontSize)) } : null,
    icon: svg ? iconOf(svg) : null,
  }
  const PROP = { text: "text", icon: "text", bg: "bg", border: "border" } as const
  for (const c of colours) {
    c.rest.source = sourceOf(el, PROP[c.kind], "", r.dark)
    if (c.kind === "border" && !c.rest.source?.target) c.rest.source = undefined // a border's colour may be the default one or a ring's
    // see-through although a class asks for a colour: something else overrules it
    if (c.kind === "bg" && !c.rest.hex && c.rest.source?.target) c.rest.source = undefined
    if (c.hover) c.hover.source = sourceOf(c.kind === "icon" ? hovered : el, PROP[c.kind], "hover:", r.dark)
  }
  // a hover that changes nothing is not worth a line
  for (const c of colours) if (c.hover && c.hover.hex === c.rest.hex && c.hover.alpha === c.rest.alpha) delete c.hover
  twin.remove(); r.done()
  return info
}

/** the boxes around `el` worth naming: things you can press, icons, text, anything with its own fill, line or padding */
function layersOf(el: Element, root: Element): Element[] {
  const out: Element[] = []
  for (let e: Element | null = el; e && e !== root && e !== e.ownerDocument.body; e = e.parentElement) {
    const s = e.ownerDocument.defaultView!.getComputedStyle(e)
    if (e !== el && e.hasAttribute("data-kit-box")) continue // /kit's own box around a set of examples
    if (e === el || e.matches(ACTS) || e.hasAttribute("data-slot") || /^(td|th|table|li)$/i.test(e.tagName) || splitAlpha(s.backgroundColor).alpha > 0 || parseFloat(s.paddingLeft) > 0) out.unshift(e)
  }
  return out.slice(-4)
}

/** the words and icons a control is made of, in reading order */
function partsOf(act: Element): Layer[] {
  const out: Layer[] = []
  for (const n of act.childNodes) {
    if (n.nodeType === 3 && wordsOf(n.parentElement!) && n.textContent?.trim()) out.push(n as Text)
    else if (n.nodeName.toLowerCase() === "svg" && drawn(n as Element)) out.push(n as Element)
  }
  return out.slice(0, 4)
}

/** a see-through box that only lays things out across a rounded one reads as that one box (TrendCard's content over its card, My
 *  Performance's two halves): pick the one with the corner, or the card could never be pointed at. Words and pictures stay themselves. */
function sameBox(chain: Layer[]): number {
  const last = chain.length - 1, inner = chain[last]
  if (!inner || isWords(inner)) return last
  const win = inner.ownerDocument.defaultView!, a = inner.getBoundingClientRect()
  const corner = (e: Element) => parseFloat(win.getComputedStyle(e).borderTopLeftRadius) > 0
  if (corner(inner) || splitAlpha(win.getComputedStyle(inner).backgroundColor).alpha > 0) return last
  const holder = inner as Element // it has to hold other things, with no text of its own
  if (!holder.children.length || holder.tagName === "svg" || [...holder.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())) return last
  for (let i = last - 1; i >= 0; i--) {
    const e = chain[i] as Element, b = e.getBoundingClientRect()
    if (corner(e) && Math.abs(a.width - b.width) <= 2) return i
  }
  return last
}

/** what the pointer is on, with everything around it and beside it that can be picked too */
function layersAt(inner: Element, root: Element, x: number, y: number): { layers: Layer[]; at: number } {
  const chain: Layer[] = layersOf(inner, root), act = inner.closest(ACTS)
  if (!act || !chain.includes(act)) return { layers: chain, at: sameBox(chain) }
  const parts = partsOf(act), layers = [...chain.filter((l) => !parts.includes(l)), ...parts] // the same order whichever one was pressed
  const words = layers.find((l) => { if (!isWords(l)) return false; const b = rectOf(l); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom })
  return { layers, at: layers.indexOf(words ?? inner) }
}

/** nothing is drawn at this point (owner 2026-12-24: a click on empty space closes the panel): no words, picture, control, fill or
 *  outline here or around it. A heading is as wide as its column, so only its words count; a divider line is not a box. */
export function isEmptyAt(el: Element, root: Element, x: number, y: number): boolean {
  const win = el.ownerDocument.defaultView!
  for (const n of el.childNodes) {
    if (n.nodeType !== 3 || !n.textContent?.trim()) continue
    const range = el.ownerDocument.createRange()
    range.selectNodeContents(n)
    if ([...range.getClientRects()].some((r) => x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4)) return false
  }
  const page = win.getComputedStyle(el.ownerDocument.body).backgroundColor // a box filled with the page's own colour looks empty
  for (let e: Element | null = el; e && e !== root && e !== e.ownerDocument.body; e = e.parentElement) {
    if (e.hasAttribute("data-kit-box")) continue
    if (e.matches(ACTS) || e.hasAttribute("data-slot") || /^(svg|img|canvas|video|td|th)$/i.test(e.tagName)) return false
    const s = win.getComputedStyle(e)
    if ((splitAlpha(s.backgroundColor).alpha > 0 && s.backgroundColor !== page) || s.backgroundImage !== "none" || s.boxShadow !== "none" || (parseFloat(s.borderLeftWidth) > 0 && parseFloat(s.borderTopWidth) > 0)) return false
  }
  return true
}

/** listens for clicks under `root`, draws the outline, reports what was picked; the click still does its own job */
export function startInspector(root: HTMLElement | Document, report: (info: Inspected | null) => void) {
  const doc = root.ownerDocument ?? (root as Document), win = doc.defaultView!
  const top = "body" in root ? root.body : root
  const overlay = createOverlay(doc)
  let hover: Element | Text | null = null
  let layers: Layer[] = [], at = -1, pickedAt = 0, wait = 0
  // the code behind it was saved, or the click selected it: its colours change under us
  const classes = new win.MutationObserver(() => { win.clearTimeout(wait); wait = win.setTimeout(() => show(), 400) })
  const own = (l?: Layer) => (l && isWords(l) ? l.parentElement : l) as Element | null | undefined
  /** the room a part takes: an icon with the area it stands in, words as high as their line */
  const areaOf = (l: Layer): Box => {
    const b = rectOf(l)
    if (isWords(l)) {
      const h = parseFloat(win.getComputedStyle(l.parentElement!).lineHeight) || b.height, y = b.top + (b.height - h) / 2
      return { left: b.left, right: b.right, top: y, bottom: y + h }
    }
    if (l.tagName.toLowerCase() !== "svg") return b
    const slot = l.closest("[data-row-slot]")
    if (slot) return slot.getBoundingClientRect()
    const side = Math.max(0, parseFloat(win.getComputedStyle(l).marginLeft) || 0)
    return { left: b.left - side, right: b.right + side, top: b.top - side, bottom: b.bottom + side }
  }
  const draw = () => {
    const el = layers[at]
    if (!el?.isConnected) return overlay.clear()
    const act = own(el)!.closest(ACTS), part = !!act && act !== el
    const frame = part ? act.getBoundingClientRect() : rectOf(el)
    const content = !part && !isWords(el) && el.matches(ACTS) ? union(partsOf(el).map(areaOf)) : null
    const other = hover?.isConnected && hover !== el && act && own(hover)!.closest(ACTS) === act && hover !== act ? areaOf(hover) : null
    const shape = part ? act : isWords(el) ? null : el
    overlay.draw({ frame, box: part ? areaOf(el) : frame, content, hover: other, radius: shape ? win.getComputedStyle(shape).borderRadius : "4px", corner: shape ? win.getComputedStyle(shape).getPropertyValue("corner-shape") : "" })
  }
  // another part of the same control under the pointer: measure to it
  const onMove = (e: Event) => {
    const { clientX: x, clientY: y, target } = e as MouseEvent
    if (!layers[at] || !(target instanceof win.Element)) return
    const inner = deepest(target, x, y), act = own(layers[at])?.closest(ACTS)
    const next = act && act.contains(inner) ? partsOf(act).find((p) => { const b = areaOf(p); return x >= b.left && x <= b.right && y >= b.top && y <= b.bottom }) ?? null : null
    if (next !== hover) { hover = next; draw() }
  }
  // the panel opening makes the demo narrower: keep the picked thing in sight
  const onResize = () => { if (Date.now() - pickedAt < 1000) own(layers[at])?.scrollIntoView({ block: "nearest", inline: "nearest" }); draw() }
  const show = () => {
    classes.disconnect()
    const el = layers[at]
    if (el?.isConnected) { report(inspect(el, layers)); classes.observe(own(el)!, { attributes: true, attributeFilter: ["class", "aria-pressed", "aria-checked", "aria-selected", "data-checked"] }) }
    draw()
  }
  const clear = () => { layers = []; at = -1; draw(); report(null) }
  const onClick = (e: Event) => {
    const { clientX: x, clientY: y, target } = e as MouseEvent
    if (!(target instanceof win.Element) || (!x && !y)) return // a key press on a control is not a pick
    if (target.closest("[data-kit-tool]")) return // a control of the page itself, such as its search box
    // a press on an icon inside a <label> is handed on to the field as a second click: the icon stays picked
    const under = target.matches("input, select, textarea") ? doc.elementFromPoint(x, y) : null, label = under && target.closest("label")
    if (under && label && under !== target && under !== label && label.contains(under)) return
    const hit = deepest(target, x, y)
    if (isEmptyAt(hit, top, x, y)) return clear()
    // the slot round an icon is a few px wider than it: a press there means the icon, where its size is chosen
    const inner = (hit.matches("[data-row-slot]") && hit.querySelectorAll("svg").length === 1 ? hit.querySelector("svg") : null) ?? hit
    pickedAt = Date.now()
    ;({ layers, at } = layersAt(inner, top, x, y))
    // the search field's words are part of its capsule: a press on them starts at the capsule (the input stays in "ส่วน")
    const capsule = inner.matches("[data-search] > input") ? layers.indexOf(inner.parentElement!) : -1
    if (capsule >= 0) at = capsule
    show()
  }
  root.addEventListener("click", onClick, true)
  root.addEventListener("pointermove", onMove, true)
  win.addEventListener("scroll", draw, true)
  // the window, or only the space this sits in (the side panel opening beside it)
  const size = new win.ResizeObserver(onResize)
  size.observe(top)
  return {
    layer: (i: number) => { at = i; show() },
    clear,
    refresh: show,
    stop: () => { win.clearTimeout(wait); classes.disconnect(); root.removeEventListener("click", onClick, true); root.removeEventListener("pointermove", onMove, true); win.removeEventListener("scroll", draw, true); size.disconnect(); overlay.remove() },
  }
}
