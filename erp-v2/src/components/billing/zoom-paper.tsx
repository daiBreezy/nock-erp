"use client"
/* eslint-disable no-restricted-syntax -- ds-exception: printed paper sits on a paper-grey backdrop */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { ZoomInIcon, ZoomOutIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** A4 at 96 dpi */
export const PAGE_W = 794
export const PAGE_H = Math.round(PAGE_W * 1.414)
/** the gap between stacked sheets (px at 100%) */
export const PAGE_GAP = 24
const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]

export interface ZoomControls { zoom: number; canOut: boolean; canIn: boolean; out: () => void; in: () => void; reset: () => void; labels: ZoomLabels }
export interface ZoomLabels { out: string; in: string; fit: string }
const TH_LABELS: ZoomLabels = { out: "ซูมออก", in: "ซูมเข้า", fit: "พอดีกับความกว้าง" }

/** the + / − / 100% buttons (the default toolbar; a viewer can lay them out itself with `bar`) */
export function ZoomButtons({ c, onDark }: { c: ZoomControls; /** on a dark bar (the parent's full-screen paper): the % is light text */ onDark?: boolean }) {
  return (
    <>
      <Button size="icon-s" variant="outline" aria-label={c.labels.out} title={c.labels.out} disabled={!c.canOut} onClick={c.out}><ZoomOutIcon /></Button>
      <Button type="button" variant="ghost" size="inline" className={cn("min-w-12 rounded-md px-1 text-center text-xs tabular-nums", onDark ? "text-background hover:bg-background/15 hover:text-background" : "text-muted-foreground hover:bg-muted")} aria-label={c.labels.fit} title={c.labels.fit} onClick={c.reset}>{Math.round(c.zoom * 100)}%</Button>
      <Button size="icon-s" variant="outline" aria-label={c.labels.in} title={c.labels.in} disabled={!c.canIn} onClick={c.in}><ZoomInIcon /></Button>
    </>
  )
}

/**
 * The paper, fitted to its box FIRST (owner 2026-11-24 / 2026-11-30), then the user zooms in / out (owner 2026-11-24) — zoomed past the box it scrolls both ways.
 * Ctrl / Cmd + wheel (or a touchpad pinch) zooms around the pointer, dragging moves around. Used by the invoice editor's preview and the parent's full-screen paper.
 */
export function ZoomPaper({ children, className, bar, labels = TH_LABELS, pages = 1, floating, inset }: { /** padding inside the scroll box (px) — the paper scrolls under anything floating over it, and the box itself can reach the edges */ inset?: { x: number; top: number; bottom: number }; /** the zoom buttons float at the bottom of the paper and fade out until the pointer is over the BAR itself (owner 2026-11-30) */ floating?: boolean; children: ReactNode; /** several sheets stacked in `children` (each one page tall, PAGE_GAP apart) — they zoom together */ pages?: number; className?: string; /** lay the toolbar out yourself (default: the zoom buttons, right aligned) */ bar?: (c: ZoomControls) => ReactNode; labels?: ZoomLabels }) {
  const box = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(1)
  const [zoom, setZoom] = useState(1)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setFit(Math.min(1, (el.clientWidth - 2 * (inset?.x ?? 0)) / PAGE_W))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [inset?.x])
  // owner 2026-11-27: Ctrl / Cmd + mouse wheel, or a two-finger PINCH on a touchpad (the browser sends it as ctrl + wheel), zooms around the pointer.
  // (Shift + wheel stays the normal sideways scroll.) The scroll position is corrected after the new size renders so the point under the pointer stays put.
  const zoomRef = useRef(1)
  const anchor = useRef<{ ox: number; oy: number; r: number } | null>(null)
  useEffect(() => { zoomRef.current = zoom }, [zoom])
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      const from = zoomRef.current
      // a touchpad pinch sends many tiny deltas (fast it up); a mouse wheel sends big steps
      const k = Math.abs(e.deltaY) < 40 ? 0.014 : 0.0025
      const to = Math.min(Math.max(from * Math.exp(-e.deltaY * k), ZOOM_STEPS[0]), ZOOM_STEPS[ZOOM_STEPS.length - 1])
      if (to === from) return
      const rect = el.getBoundingClientRect()
      const prior = anchor.current
      anchor.current = { ox: e.clientX - rect.left, oy: e.clientY - rect.top, r: (prior?.r ?? 1) * (to / from) }
      zoomRef.current = to
      setZoom(to)
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [])
  const step = (dir: 1 | -1) => setZoom((z) => (dir > 0 ? ZOOM_STEPS.find((x) => x > z + 0.001) ?? z : [...ZOOM_STEPS].reverse().find((x) => x < z - 0.001) ?? z))
  const scale = fit * zoom
  useLayoutEffect(() => {
    const el = box.current, a = anchor.current
    if (!el || !a) return
    anchor.current = null
    el.scrollLeft = (el.scrollLeft + a.ox) * a.r - a.ox
    el.scrollTop = (el.scrollTop + a.oy) * a.r - a.oy
  }, [scale])
  // owner 2026-11-24: drag the paper to move around it once zoomed in (grab cursor)
  const [grabbing, setGrabbing] = useState(false)
  // owner 2026-11-30: a flick keeps scrolling and slows down gradually (no sudden stop)
  const glide = useRef(0)
  const pan = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = box.current
    if (!el || e.button !== 0 || (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)) return
    e.preventDefault()
    cancelAnimationFrame(glide.current)
    el.setPointerCapture(e.pointerId)
    setGrabbing(true)
    let x = e.clientX, y = e.clientY, t = performance.now(), vx = 0, vy = 0
    const move = (ev: PointerEvent) => {
      const now = performance.now(), dt = Math.max(now - t, 1)
      // smoothed velocity in scroll px per ms
      vx = 0.7 * vx + 0.3 * (-(ev.clientX - x) / dt); vy = 0.7 * vy + 0.3 * (-(ev.clientY - y) / dt)
      el.scrollLeft -= ev.clientX - x; el.scrollTop -= ev.clientY - y; x = ev.clientX; y = ev.clientY; t = now
    }
    const up = () => {
      if (performance.now() - t < 80 && Math.hypot(vx, vy) > 0.05) {
        let last = performance.now()
        const step = (now: number) => {
          const dt = now - last; last = now
          el.scrollLeft += vx * dt; el.scrollTop += vy * dt
          const f = Math.pow(0.94, dt / 16); vx *= f; vy *= f
          if (Math.hypot(vx, vy) > 0.02) glide.current = requestAnimationFrame(step)
        }
        glide.current = requestAnimationFrame(step)
      } el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); setGrabbing(false) }
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerup", up)
    el.addEventListener("pointercancel", up)
  }
  const canPan = zoom > 1.001 || fit < 1
  const c: ZoomControls = { zoom, canOut: zoom > ZOOM_STEPS[0], canIn: zoom < ZOOM_STEPS[ZOOM_STEPS.length - 1], out: () => step(-1), in: () => step(1), reset: () => setZoom(1), labels }
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col gap-1.5", floating && "group/zoom relative")}>
      {floating
        ? <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center">
            <div className="pointer-events-auto flex items-center gap-1 rounded-full border bg-background/90 px-2 py-1 opacity-25 shadow-md backdrop-blur transition-opacity duration-200 hover:opacity-100 focus-within:opacity-100"><ZoomButtons c={c} /></div>
          </div>
        : bar ? bar(c) : <div className="flex items-center justify-end gap-1"><ZoomButtons c={c} /></div>}
      <div ref={box} style={inset ? { padding: `${inset.top}px ${inset.x}px ${inset.bottom}px` } : undefined} data-no-pan onPointerDown={pan} className={cn(className ?? "min-h-0 flex-1 overflow-auto rounded-xl bg-neutral-200 p-0", canPan && (grabbing ? "cursor-grabbing select-none" : "cursor-grab"))}>
        <div style={{ width: PAGE_W * scale, height: (PAGE_H * pages + PAGE_GAP * (pages - 1)) * scale, margin: "0 auto" }}>
          <div style={{ width: PAGE_W, transform: `scale(${scale})`, transformOrigin: "top left" }}>{children}</div>
        </div>
      </div>
    </div>
  )
}
