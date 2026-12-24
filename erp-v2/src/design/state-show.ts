// Holding a control in one of its states, so /kit can draw them side by side: data-show="hover" looks as if the pointer were on it.
// The rules are the page's own, copied with the state swapped for the attribute — nothing about a state is written twice.
import { colourName } from "@/data/design-system"

export const SHOW = "data-show"
// not the \:hover inside a class name, nor the media query (hover:hover)
const PSEUDO = /(?<!\\)(?<!\(hover):(hover|focus-visible|focus|active)(?![\w-]|\\)/g
/** ".x:hover {…}" → ".x[data-show~=hover] {…}"; null = the rule has no state in it */
export function heldRule(css: string): string | null {
  const next = css.replace(PSEUDO, (_, s) => `[${SHOW}~="${s}"]`)
  return next === css ? null : next
}

const OWN = "data-kit-states"
/** copies the state rules of every stylesheet of the page into one of its own; keeps up when they change */
export function holdStates(doc: Document): () => void {
  const win = doc.defaultView!
  const sheet = doc.head.appendChild(doc.createElement("style"))
  sheet.setAttribute(OWN, "")
  const collect = (rules: CSSRuleList, wrap: (css: string) => string): string => [...rules].map((r) => {
    // a style rule is taken whole (its nested parts too); layers, media and the like are walked into
    if (r instanceof win.CSSStyleRule) { const held = r.selectorText.includes("::-webkit") ? null : heldRule(r.cssText); return held ? wrap(held) : "" }
    if (!("cssRules" in r)) return ""
    const inside = (r as CSSGroupingRule).cssRules, head = r.cssText.slice(0, r.cssText.indexOf("{"))
    return /^@(layer|media|supports|container)\b/.test(head) ? collect(inside, (css) => wrap(`${head}{${css}}`)) : ""
  }).join("\n")
  const copy = () => {
    const css = [...doc.styleSheets].filter((s) => s.ownerNode !== sheet).map((s) => { try { return collect(s.cssRules, (c) => c) } catch { return "" } }).join("\n")
    if (sheet.textContent !== css) sheet.textContent = css
  }
  copy()
  let wait = 0
  const seen = new win.MutationObserver((all) => {
    if (all.every((m) => sheet.contains(m.target))) return
    win.clearTimeout(wait); wait = win.setTimeout(copy, 150)
  })
  seen.observe(doc.head, { childList: true, subtree: true, characterData: true })
  // the colours being tried out come as a <style> in the page itself
  const tried = new win.MutationObserver((all) => { if (all.some((m) => [m.target, ...m.addedNodes].some((n) => (n.nodeType === 3 ? n.parentNode : n)?.nodeName === "STYLE"))) { win.clearTimeout(wait); wait = win.setTimeout(copy, 150) } })
  tried.observe(doc.body, { childList: true, subtree: true, characterData: true })
  doc.addEventListener("load", copy, true) // a stylesheet that arrives later
  return () => { win.clearTimeout(wait); seen.disconnect(); tried.disconnect(); doc.removeEventListener("load", copy, true); sheet.remove() }
}

export type Change = { what: "bg" | "text" | "border" | "ring" | "shadow" | "underline" | "down" | "fade" | "mix"; name?: string; amount?: number }
/** what a state changes, read from the classes: "hover:bg-primary/80" → fill, Primary, 80 */
export function changesIn(classes: string, state: string, dark: boolean): Change[] {
  const out = new Map<string, Change>()
  for (const full of classes.split(/\s+/)) {
    const c = full.startsWith("dark:") ? (dark ? full.slice(5) : "") : full
    if (!c.startsWith(`${state}:`)) continue
    const v = c.slice(state.length + 1).replace(/^(?:not-)?aria-\[[^\]]*\]:|^not-data-[a-z]+:/, "")
    const ink = /^(bg|text|border)-([a-z]+(?:-[a-z]+)*)(?:\/(\d+))?$/.exec(v)
    if (ink) out.set(ink[1], { what: ink[1] as "bg", name: colourName(ink[2]), amount: ink[3] ? Number(ink[3]) : undefined })
    else if (/^bg-\[color-mix/.test(v)) out.set("bg", { what: "mix" })
    else if (/^ring-\d+$/.test(v)) out.set("ring", { what: "ring", amount: Number(v.slice(5)) })
    else if (/^shadow-/.test(v)) out.set("shadow", { what: "shadow" })
    else if (v === "underline") out.set("underline", { what: "underline" })
    else if (v === "translate-y-px") out.set("down", { what: "down" })
    else if (/^opacity-\d+$/.test(v)) out.set("fade", { what: "fade", amount: Number(v.slice(8)) })
  }
  return [...out.values()]
}
