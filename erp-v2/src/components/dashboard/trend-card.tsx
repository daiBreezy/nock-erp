"use client"

import { useEffect, useId, useRef, useState } from "react"
import { ArrowDownIcon, ArrowUpIcon } from "@/components/icons"
import { useIsPhone } from "@/hooks/use-mobile"
import { Area, AreaChart, ReferenceDot, Tooltip, XAxis, YAxis } from "recharts"
import { ChartContainer, type ChartConfig } from "@/components/ui/chart"
import { fmtDate } from "@/domain/dates"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** `prev` = the same day one year earlier (drawn as a dashed line); null/absent = no data */
export interface TrendPoint { date: string; value: number; prev?: number | null }

const config = { value: { label: "ค่า", color: "currentColor" } } satisfies ChartConfig

/**
 * owner 2026-12-01 — a "big number" card: the title and a change chip on top, a huge number bottom-left, and a soft curve that fills the lower part of the card behind it
 * (the number is the answer, the curve only shows which way it is going). The tone (up = green, down = red) tints the curve, the chip and the glow.
 * Hover = a dashed line and a small floating label with the value and the date.
 */
export function TrendCard({ title, value, sub, change, up, points, fmt, footer, className }: {
  title: string
  /** the big number */
  value: string
  /** the small line under it, e.g. "+330 today" */
  sub?: React.ReactNode
  /** the % chip next to the title; null = none */
  change: number | null
  /** the good direction? decides green or red (it may be a rise that is bad, or a fall) */
  up: boolean
  points: TrendPoint[]
  fmt: (n: number) => string
  /** a thin strip under the curve, set off by a hairline (e.g. the yearly goal) */
  footer?: React.ReactNode
  className?: string
}) {
  const gid = useId().replace(/:/g, "")
  const phone = useIsPhone()
  // owner 2026-12-23 (phone): the tip shows only while the finger has touched the curve — a tap shows that day, a drag follows the finger — and a tap anywhere else puts it away
  const box = useRef<HTMLDivElement>(null)
  const [touched, setTouched] = useState(false)
  const [tipX, setTipX] = useState(8)
  // owner 2026-12-23: the tip rides above the chart under the finger (centred on it, kept inside the card)
  const [tipY, setTipY] = useState(-28)
  // the tip sits ABOVE the card (a finger on the curve would cover anything inside it): its bottom 8px over the card's top edge
  const follow = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    setTipX(Math.max(8, Math.min(r.width - 200, e.clientX - r.left - 96)))
    const card = box.current!.parentElement!.getBoundingClientRect()
    setTipY(card.top - r.top - 116 - 8)
  }
  useEffect(() => {
    if (!touched) return
    const away = (e: PointerEvent) => { if (e.pointerType === "touch" && !box.current?.contains(e.target as Node)) setTouched(false) }
    document.addEventListener("pointerdown", away, true)
    return () => document.removeEventListener("pointerdown", away, true)
  }, [touched])
  const last = points[points.length - 1]
  const hasPrev = points.some((p) => typeof p.prev === "number" && p.prev > 0)
  const vals = points.flatMap((p) => (hasPrev && typeof p.prev === "number" ? [p.value, p.prev] : [p.value]))
  const lo = Math.min(...vals), hi = Math.max(...vals, lo + 1)
  return (
    <div className={cn("relative flex h-full min-h-36 flex-col rounded-card bg-card ring-1 ring-foreground/10", up ? "text-success" : "text-danger", className)}>
      {/* the soft glow, from the bottom-right corner */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit] [corner-shape:inherit]" style={{ background: "radial-gradient(120% 90% at 100% 100%, color-mix(in oklab, currentColor 14%, transparent), transparent 65%)" }} />
      <div ref={box} className="relative min-h-36 flex-1 touch-pan-y" onPointerDown={(e) => { if (phone) { setTouched(true); follow(e) } }}
        onPointerMove={(e) => { if (phone && (touched || e.pointerType === "mouse")) { setTouched(true); follow(e) } }}
        onPointerLeave={(e) => { if (phone && e.pointerType === "mouse") setTouched(false) }}>
      <ChartContainer config={config} className="absolute inset-x-0 bottom-0 aspect-auto h-4/5 w-full overflow-visible [&_.recharts-surface]:[mask-image:linear-gradient(to_right,transparent_15%,black_60%)] [&_.recharts-tooltip-wrapper]:!z-30">
        <AreaChart data={points} margin={{ left: 0, right: 0, top: 24, bottom: 0 }}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity={0.28} />
              <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="date" hide />
          <YAxis hide domain={[Math.max(0, lo - (hi - lo) * 0.2), hi + (hi - lo) * 0.15]} />
          {/* owner 2026-12-15: on a phone the finger would cover the tip — it is pinned to the top-left of the card, always above the curve */}
          <Tooltip cursor={{ stroke: "currentColor", strokeOpacity: 0.35, strokeDasharray: "3 3" }} isAnimationActive={false} active={phone ? touched : undefined} position={phone ? { x: tipX, y: tipY } : undefined} allowEscapeViewBox={phone ? { x: false, y: true } : undefined}
            content={({ active, payload }) => {
              const p = active ? (payload?.[0]?.payload as TrendPoint | undefined) : undefined
              if (!p) return null
              // the arrow: against last year's same day when there is one, else against the point before
              const idx = points.findIndex((x) => x.date === p.date)
              const base = hasPrev && typeof p.prev === "number" ? p.prev : idx > 0 ? points[idx - 1].value : null
              const dir = base === null || p.value === base ? 0 : p.value > base ? 1 : -1
              return (
                <div className="min-w-48 space-y-2 rounded-2xl bg-background px-4 py-3 text-foreground shadow-lg ring-1 ring-foreground/10">
                  <div className="text-xs text-muted-foreground">{fmtDate(p.date)}</div>
                  {/* the legend lives here: a solid swatch = this year, a dashed one = last year */}
                  <div className="flex items-center justify-between gap-6 text-sm tabular-nums">
                    {hasPrev && <span className="flex items-center gap-1.5 text-muted-foreground"><span className={cn("h-0.5 w-3.5 rounded-full", up ? "bg-success" : "bg-danger")} />{tx("ปีนี้")}</span>}
                    <span className="flex items-center gap-1 font-medium">
                      {dir !== 0 && (dir > 0 ? <ArrowUpIcon className="size-4 text-success" /> : <ArrowDownIcon className="size-4 text-danger" />)}
                      {fmt(p.value)}
                    </span>
                  </div>
                  {hasPrev && typeof p.prev === "number" && (
                    <div className="flex items-center justify-between gap-6 text-sm tabular-nums">
                      <span className="flex items-center gap-1.5 text-muted-foreground"><span className="w-3.5 border-t-2 border-dashed border-muted-foreground/40" />{tx("ปีที่แล้ว")}</span>
                      <span className="font-medium text-muted-foreground">{fmt(p.prev)}</span>
                    </div>
                  )}
                </div>
              )
            }} />
          {/* the same days one year earlier — a quiet dashed grey line, no fill */}
          {hasPrev && <Area dataKey="prev" type="natural" stroke="var(--color-muted-foreground)" strokeOpacity={0.35} strokeWidth={1.25} strokeDasharray="2 5" strokeLinecap="round" fill="none" dot={false} activeDot={false} connectNulls isAnimationActive={false} />}
          <Area dataKey="value" type="natural" stroke="currentColor" strokeOpacity={0.55} strokeWidth={2} fill={`url(#${gid})`} dot={false} activeDot={{ r: 4, fill: "currentColor", stroke: "var(--color-background)", strokeWidth: 2 }} isAnimationActive={false} />
          {last && <ReferenceDot x={last.date} y={last.value} r={4} fill="currentColor" stroke="var(--color-background)" strokeWidth={2} />}
        </AreaChart>
      </ChartContainer>
      <div className="pointer-events-none relative flex h-full min-h-36 flex-col gap-3 p-5 text-foreground">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-medium">{tx(title)}</h3>
          {change !== null && (
            <span className={cn("flex items-center gap-1.5 text-sm font-medium tabular-nums", up ? "text-success-ink" : "text-danger-ink")}>
              <span className={cn("grid size-6 place-items-center rounded-md text-xs", up ? "bg-success-soft" : "bg-danger-soft")}>{change >= 0 ? <ArrowUpIcon className="size-3.5" /> : <ArrowDownIcon className="size-3.5" />}</span>
              {Math.abs(change).toFixed(1)}%
            </span>
          )}
        </div>
        <div>
          <div className="text-3xl font-light tabular-nums tracking-tight">{value}</div>
          {sub && <div className="mt-1 text-sm text-muted-foreground">{sub}</div>}
        </div>
      </div>
      </div>
      {footer && <div className="relative flex min-h-22 flex-col justify-center border-t border-foreground/10 px-5 py-3 text-foreground">{footer}</div>}
    </div>
  )
}
