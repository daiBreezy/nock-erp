"use client"

import * as React from "react"
import { themePrimaryRgb } from "@/lib/css-color"
import { cn } from "@/lib/utils"

/**
 * owner 2026-12-01 — "BG Layer Top": a field of little rounded dashes that spring away from the cursor and settle back (a particle canvas). Ported from the pasted "dot grid hero" —
 * the same physics (repulsion inside a radius, a spring home, damping, dashes stretching along their velocity) without the hero text/buttons. The dashes take the THEME colour,
 * lightened, so they follow the theme; the canvas ignores the pointer (the card under it stays clickable) and listens on the window instead. Pauses off-screen; under "reduce motion" it stays still.
 */
type Particle = { ox: number; oy: number; x: number; y: number; vx: number; vy: number; w: number; h: number; rot: number; alpha: number }

export function DotGridField({ className, dotGap = 30, interactionRadius = 90, repulsionStrength = 6, springK = 0.065, damping = 0.8 }: {
  className?: string
  /** average spacing between dashes (px) */
  dotGap?: number
  /** how far from the cursor the dashes are pushed (px) */
  interactionRadius?: number
  repulsionStrength?: number
  springK?: number
  damping?: number
}) {
  const ref = React.useRef<HTMLCanvasElement>(null)
  React.useEffect(() => {
    const cvs = ref.current
    const c = cvs?.getContext("2d")
    if (!cvs || !c) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let ps: Particle[] = [], W = 0, H = 0, raf = 0, visible = true, frame = 0
    let ink = "255,255,255"
    const mouse = { x: -9999, y: -9999, active: false }

    const setInk = () => { const [r, g, b] = themePrimaryRgb(cvs); const l = (v: number) => Math.round((v + (1 - v) * 0.72) * 255); ink = `${l(r)},${l(g)},${l(b)}` }
    const build = () => {
      const jitter = dotGap * 0.5, cols = Math.ceil(W / dotGap) + 1, rows = Math.ceil(H / dotGap) + 1
      ps = []
      for (let r = 0; r < rows; r++) for (let cI = 0; cI < cols; cI++) {
        const ox = cI * dotGap + (Math.random() - 0.5) * jitter * 2, oy = r * dotGap + (Math.random() - 0.5) * jitter * 2
        ps.push({ ox, oy, x: ox, y: oy, vx: 0, vy: 0, w: 1.2 + Math.random() * 1.2, h: 5 + Math.random() * 6, rot: Math.random() * Math.PI * 2, alpha: 0.18 + Math.random() * 0.34 })
      }
    }
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      W = cvs.clientWidth; H = cvs.clientHeight
      cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr)
      c.setTransform(dpr, 0, 0, dpr, 0, 0)
      build(); draw()
    }
    function draw() {
      if (frame++ % 120 === 0) setInk()
      c!.clearRect(0, 0, W, H)
      const ir2 = interactionRadius * interactionRadius, active = mouse.active && !reduce
      for (const p of ps) {
        if (active) {
          const dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy
          if (d2 < ir2 && d2 > 0.01) { const d = Math.sqrt(d2), f = ((interactionRadius - d) / interactionRadius) ** 2 * repulsionStrength; p.vx += (dx / d) * f; p.vy += (dy / d) * f }
        }
        p.vx += (p.ox - p.x) * springK; p.vy += (p.oy - p.y) * springK
        p.vx *= damping; p.vy *= damping; p.x += p.vx; p.y += p.vy
        const speed = Math.hypot(p.vx, p.vy), hh = (p.h + Math.min(speed * 0.6, 6)) / 2, hw = p.w / 2
        c!.save(); c!.translate(p.x, p.y); c!.rotate(speed > 0.5 ? Math.atan2(p.vy, p.vx) + Math.PI / 2 : p.rot)
        c!.fillStyle = `rgba(${ink},${p.alpha})`
        c!.beginPath(); c!.roundRect(-hw, -hh, hw * 2, hh * 2, hw); c!.fill(); c!.restore()
      }
    }
    const loop = () => { raf = 0; if (!visible || document.hidden) return; draw(); raf = requestAnimationFrame(loop) }
    const wake = () => { if (!reduce && visible && !document.hidden && !raf) raf = requestAnimationFrame(loop) }
    const move = (cx: number, cy: number) => { const r = cvs.getBoundingClientRect(); mouse.x = cx - r.left; mouse.y = cy - r.top; mouse.active = true }
    const onMouse = (e: MouseEvent) => move(e.clientX, e.clientY)
    const onTouch = (e: TouchEvent) => { if (e.touches[0]) move(e.touches[0].clientX, e.touches[0].clientY) }
    const off = () => { mouse.active = false }
    setInk()
    window.addEventListener("mousemove", onMouse, { passive: true }); window.addEventListener("touchmove", onTouch, { passive: true })
    document.addEventListener("mouseleave", off); window.addEventListener("touchend", off); document.addEventListener("visibilitychange", wake)
    const ro = new ResizeObserver(resize); ro.observe(cvs)
    const io = new IntersectionObserver(([e]) => { visible = e?.isIntersecting ?? true; wake() }, { threshold: 0.01 }); io.observe(cvs)
    resize(); wake()
    return () => {
      if (raf) cancelAnimationFrame(raf); ro.disconnect(); io.disconnect()
      window.removeEventListener("mousemove", onMouse); window.removeEventListener("touchmove", onTouch)
      document.removeEventListener("mouseleave", off); window.removeEventListener("touchend", off); document.removeEventListener("visibilitychange", wake)
    }
  }, [dotGap, interactionRadius, repulsionStrength, springK, damping])
  return <canvas ref={ref} aria-hidden className={cn("pointer-events-none absolute inset-0 h-full w-full", className)} />
}

export default DotGridField
