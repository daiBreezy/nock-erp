"use client"

import { cn } from "@/lib/utils"

/**
 * owner 2026-12-01 — a pane of frosted glass: a layer that blurs whatever is painted BEHIND it (here the fluid field), plus a faint light veil and a hairline edge so it reads as glass.
 * Put it between a background and the content: `<FluidField /> <GlassBlur /> <content className="relative z-10">`. `blur` is in px (48 = very heavy); the layer ignores the pointer.
 */
export function GlassBlur({ blur = 48, veil = 0.06, saturate = 1.25, className }: {
  /** the blur radius, px */
  blur?: number
  /** how much white is laid over the glass (0‒1) */
  veil?: number
  /** a little extra colour so the blurred light does not go grey */
  saturate?: number
  className?: string
}) {
  const filter = `blur(${blur}px) saturate(${saturate})`
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10", className)}
      style={{ backdropFilter: filter, WebkitBackdropFilter: filter, backgroundColor: `rgb(255 255 255 / ${veil})` }}
    />
  )
}

export default GlassBlur
