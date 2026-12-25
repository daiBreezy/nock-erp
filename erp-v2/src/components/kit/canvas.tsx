"use client"

// The body of a component's page on /kit as a board (owner 2026-12-24: the side panel was in the way — "like Figma"):
// two fingers / the wheel move it, pinch or ⌘ / Ctrl + wheel zooms round the pointer, dragging the empty part moves it too.
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref, type PointerEvent as ReactPointerEvent } from "react"

const MIN = 0.25, MAX = 4
interface View { x: number; y: number; z: number }
const HOME: View = { x: 0, y: 0, z: 1 }
/** the same spot stays under the pointer while the size changes */
export function zoomAt(v: View, z: number, px: number, py: number): View {
  const to = Math.min(MAX, Math.max(MIN, z))
  return { z: to, x: px - ((px - v.x) * to) / v.z, y: py - ((py - v.y) * to) / v.z }
}

/** back to 100% where it began; the button for it stands in the page's floating bar (owner 2026-12-24) */
export interface CanvasHandle { home: () => void }
export function Canvas({ children, shift, fit, ref }: { children: ReactNode; ref?: Ref<CanvasHandle>; /** a wide board: it opens, and goes back, zoomed out to show all of it, or (a long one) all of its width */ fit?: "all" | "width"; /** px to move left so that what was picked shows beside the panel; asked for once, as the panel opens */ shift: number }) {
  const stage = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>(HOME)
  const home = useCallback(() => {
    const el = stage.current, c = content.current
    if (!fit || !el || !c) return setView(HOME)
    const z = Math.max(MIN, Math.min(1, el.clientWidth / c.offsetWidth, fit === "all" ? el.clientHeight / c.offsetHeight : 1))
    setView({ x: 0, y: Math.max(0, 70 - 80 * z), z }) // the floating bar must not lie on the page's title
  }, [fit])
  useImperativeHandle(ref, () => ({ home }), [home])
  useEffect(() => {
    if (!fit) return
    const t = setTimeout(home) // once the board has its size
    return () => clearTimeout(t)
  }, [fit, home])

  useEffect(() => {
    if (!shift) return
    const t = setTimeout(() => setView((v) => ({ ...v, x: v.x - shift })))
    return () => clearTimeout(t)
  }, [shift])

  // not a React handler: it has to be able to stop the browser's own scroll and zoom
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const k = e.deltaMode === 1 ? 16 : 1, dx = e.deltaX * k, dy = e.deltaY * k
      const box = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) return setView((v) => zoomAt(v, v.z * Math.exp(-Math.max(-50, Math.min(50, dy)) * 0.01), e.clientX - box.left, e.clientY - box.top))
      // a mouse wheel has one direction: Shift turns it sideways
      const side = e.shiftKey && !dx
      setView((v) => ({ ...v, x: v.x - (side ? dy : dx), y: v.y - (side ? 0 : dy) }))
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [])

  const drag = (e: ReactPointerEvent) => {
    const t = e.target as Element
    if (e.pointerType !== "mouse" || (e.button !== 1 && (e.button !== 0 || t.closest("button,a,input,label,iframe,[role=separator],[data-no-pan]")))) return
    const sx = e.clientX, sy = e.clientY, from = view
    let on = false
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy
      if (!on && Math.hypot(dx, dy) < 4) return
      on = true
      setView({ ...from, x: from.x + dx, y: from.y + dy })
    }
    const up = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      // letting go after a drag is not a click on the empty space (which closes the panel)
      if (on) window.addEventListener("click", (ev) => ev.stopPropagation(), { capture: true, once: true })
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }

  // FigJam's dotted paper (owner 2026-12-24): it moves and zooms with the board, so a spot is easy to keep in sight. Far out, every other dot goes
  const step = 20 * view.z * (view.z < 0.5 ? 2 : 1)
  const dots = { backgroundImage: "radial-gradient(circle, color-mix(in oklab, var(--foreground) 8%, transparent) 1px, transparent 1.5px)", backgroundSize: `${step}px ${step}px`, backgroundPosition: `${view.x}px ${view.y}px` }

  return (
    <div style={dots} ref={stage} data-pan="" onPointerDown={drag} className="relative -mx-4 min-h-0 flex-1 cursor-grab overflow-hidden active:cursor-grabbing">
      <div ref={content} className={`origin-top-left cursor-auto space-y-6 px-4 pt-20 pb-24 ${fit ? "w-max" : ""}`} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>{children}</div>
    </div>
  )
}
