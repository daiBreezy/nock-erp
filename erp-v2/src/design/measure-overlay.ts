// The measuring lines drawn over the picked thing on /kit, the way a design tool shows them (owner 2026-12-24, from screenshots):
// picked a part (icon / words) = how far it is from each side of its control, and its size; picked a control = its inner space;
// pointed at another part = the space between the two. Red lines, numbers in red tags outside the frame so they never cover a small control.
export interface Box { left: number; top: number; right: number; bottom: number }
export interface Line { x1: number; y1: number; x2: number; y2: number; px: number; side: "top" | "bottom" | "left" | "right" }

const r1 = (n: number) => Math.round(n * 10) / 10

/** from each side of `inner` straight out to the same side of `outer`; a side with no room has no line */
export function insets(inner: Box, outer: Box): Line[] {
  const x = (inner.left + inner.right) / 2, y = (inner.top + inner.bottom) / 2
  const all: Line[] = [
    { side: "top", x1: x, y1: outer.top, x2: x, y2: inner.top, px: r1(inner.top - outer.top) },
    { side: "bottom", x1: x, y1: inner.bottom, x2: x, y2: outer.bottom, px: r1(outer.bottom - inner.bottom) },
    { side: "left", x1: outer.left, y1: y, x2: inner.left, y2: y, px: r1(inner.left - outer.left) },
    { side: "right", x1: inner.right, y1: y, x2: outer.right, y2: y, px: r1(outer.right - inner.right) },
  ]
  return all.filter((l) => l.px > 0)
}

/** the space between two boxes side by side, or one above the other; null when they overlap */
export function between(a: Box, b: Box): Line | null {
  const [l, r] = a.left <= b.left ? [a, b] : [b, a], [u, d] = a.top <= b.top ? [a, b] : [b, a]
  if (r.left >= l.right) { const y = (a.top + a.bottom) / 2; return { side: "bottom", x1: l.right, y1: y, x2: r.left, y2: y, px: r1(r.left - l.right) } }
  if (d.top >= u.bottom) { const x = (a.left + a.right) / 2; return { side: "right", x1: x, y1: u.bottom, x2: x, y2: d.top, px: r1(d.top - u.bottom) } }
  return null
}

export const union = (all: Box[]): Box | null => (all.length ? { left: Math.min(...all.map((b) => b.left)), top: Math.min(...all.map((b) => b.top)), right: Math.max(...all.map((b) => b.right)), bottom: Math.max(...all.map((b) => b.bottom)) } : null)

export function createOverlay(doc: Document) {
  const layer = doc.createElement("div")
  layer.setAttribute("aria-hidden", "true"); layer.setAttribute("data-kit-mark", "")
  layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:9999;font:500 11px/14px var(--font-sans,sans-serif);font-variant-numeric:tabular-nums"
  doc.body.appendChild(layer)
  const add = (css: string, text = "") => { const d = layer.appendChild(doc.createElement("div")); d.style.cssText = `position:absolute;box-sizing:border-box;${css}`; d.textContent = text; return d }
  const at = (b: Box) => `left:${b.left}px;top:${b.top}px;width:${b.right - b.left}px;height:${b.bottom - b.top}px;`
  const RED = "var(--danger)"
  const tag = (x: number, y: number, text: string, shift: string, fill = RED) => add(`left:${x}px;top:${y}px;transform:translate(${shift});background:${fill};color:var(--background);border-radius:4px;padding:0 4px;white-space:nowrap`, text)
  const line = (l: Line) => add(l.y1 === l.y2 ? `left:${l.x1}px;top:${l.y1}px;width:${l.x2 - l.x1}px;height:1px;background:${RED}` : `left:${l.x1}px;top:${l.y1}px;width:1px;height:${l.y2 - l.y1}px;background:${RED}`)
  return {
    clear: () => layer.replaceChildren(),
    /** `frame` = the control round it, `box` = what is picked (the same box when the control itself is), `content` = what is inside a picked control */
    draw({ frame, box, content, hover, radius, corner = "" }: { frame: Box; box: Box; content: Box | null; hover: Box | null; radius: string; /** the thing's corner-shape (cards are squircles), so the line follows it */ corner?: string }) {
      layer.replaceChildren()
      const part = frame !== box
      add(`${at(frame)}outline:1px solid var(--primary);border-radius:${radius}${corner && `;corner-shape:${corner}`}`)
      if (part) {
        add(`${at(box)}outline:1px solid var(--primary)`)
        for (const [x, y] of [[box.left, box.top], [box.right, box.top], [box.left, box.bottom], [box.right, box.bottom]]) add(`left:${x - 3}px;top:${y - 3}px;width:6px;height:6px;background:var(--background);border:1px solid var(--primary)`)
      } else if (content) add(`${at(content)}outline:1px dashed ${RED}`)
      const size = `${r1(box.right - box.left)} × ${r1(box.bottom - box.top)}`, mid = (box.left + box.right) / 2
      const gap = hover && between(box, hover)
      if (hover) add(`${at(hover)}outline:1px solid ${RED}`)
      if (gap) { line(gap); tag((gap.x1 + gap.x2) / 2, frame.bottom + 4, String(gap.px), "-50%,0"); return }
      const lines = part ? insets(box, frame) : content ? insets(content, frame) : []
      for (const l of lines) {
        line(l)
        const x = (l.x1 + l.x2) / 2, y = (l.y1 + l.y2) / 2
        if (l.side === "top") tag(x, frame.top - 4, String(l.px), "-50%,-100%")
        else if (l.side === "bottom") tag(x, frame.bottom + 4, String(l.px), "-50%,0")
        else if (l.side === "left") tag(frame.left - 4, y, String(l.px), "-100%,-50%")
        else tag(frame.right + 4, y, String(l.px), "0,-50%")
      }
      tag(mid, frame.bottom + (lines.some((l) => l.side === "bottom") ? 22 : 4), size, "-50%,0", "var(--primary)")
    },
    remove: () => layer.remove(),
  }
}
