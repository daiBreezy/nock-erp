"use client"

import { useLayoutEffect, useRef, useState } from "react"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { cn } from "@/lib/utils"

/**
 * Chips in one line (owner 2026-10-13): the first chip, then "+N" for the rest — hover the badge to see them all.
 * Use in table cells so rows never grow two lines tall.
 */
export function ChipOverflow<T>({ items, render, label }: { items: T[]; render: (item: T) => React.ReactNode; label: (item: T) => string }) {
  if (!items.length) return <span className="text-muted-foreground">—</span>
  const [first, ...rest] = items
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {render(first)}
      {rest.length > 0 && (
        <HoverCard>
          <HoverCardTrigger render={<span className="inline-flex cursor-default items-center rounded-full bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums" />}>+{rest.length}</HoverCardTrigger>
          <HoverCardContent side="bottom" className="flex flex-col gap-1">{rest.map((x, i) => <span key={i}>{label(x)}</span>)}</HoverCardContent>
        </HoverCard>
      )}
    </span>
  )
}

/**
 * Chips that FIT (owner 2026-12-08): show as many chips as the cell is wide, the rest fold into "+N" — hover the badge for ALL of them, one per row from top to bottom, each with its full name (`label`).
 * Re-measures when the column is resized or the side menu collapses (table cells follow the card width).
 */
export function FitChips<T>({ items, render, label, className }: { items: T[]; render: (item: T) => React.ReactNode; label?: (item: T) => string; className?: string }) {
  const box = useRef<HTMLSpanElement>(null)
  const ruler = useRef<HTMLSpanElement>(null)
  const [fit, setFit] = useState(items.length)
  useLayoutEffect(() => {
    const calc = () => {
      if (!box.current || !ruler.current) return
      const w = box.current.clientWidth
      const kids = [...ruler.current.children] as HTMLElement[]
      const widths = kids.map((k) => k.offsetWidth)
      const gap = 4, badge = 34
      const total = widths.reduce((a, x) => a + x, 0) + gap * Math.max(0, widths.length - 1)
      if (total <= w) return setFit(widths.length)
      let used = 0, n = 0
      for (const x of widths) {
        if (used + x + (n ? gap : 0) + gap + badge > w) break
        used += x + (n ? gap : 0)
        n++
      }
      setFit(Math.max(1, n))
    }
    calc()
    const ro = new ResizeObserver(calc)
    if (box.current) ro.observe(box.current)
    return () => ro.disconnect()
  }, [items.length])
  if (!items.length) return <span className="text-muted-foreground">—</span>
  const shown = items.slice(0, fit), hidden = items.slice(fit)
  return (
    <span ref={box} className={cn("relative flex w-full min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap", className)}>
      <span ref={ruler} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex gap-1">{items.map((x, i) => <span key={i} className="inline-flex">{render(x)}</span>)}</span>
      {shown.map((x, i) => <span key={i} className="inline-flex shrink-0">{render(x)}</span>)}
      {hidden.length > 0 && (
        <HoverCard>
          <HoverCardTrigger render={<span className="inline-flex shrink-0 cursor-default items-center rounded-full bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground tabular-nums" />}>+{hidden.length}</HoverCardTrigger>
          <HoverCardContent side="bottom" className="flex w-auto max-w-64 flex-col gap-1.5 px-3 py-2">
            {items.map((x, i) => <span key={i} className="flex items-center gap-2"><span className="inline-flex">{render(x)}</span>{label && <span className="text-sm">{label(x)}</span>}</span>)}
          </HoverCardContent>
        </HoverCard>
      )}
    </span>
  )
}
