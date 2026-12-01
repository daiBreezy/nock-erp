"use client"

import { Area, AreaChart, CartesianGrid, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const config = {
  now: { label: "เดือนนี้", color: "var(--color-primary)" },
  prev: { label: "เดือนเดียวกันปีก่อน", color: "var(--color-muted-foreground)" },
} satisfies ChartConfig

/**
 * owner 2026-12-01 — THIS month, day by day, against the same month of LAST year: the solid line is this month up to today (a big dot + value on today), the dashed grey line is last
 * year's same month (the whole month, so you see where it ended), a dashed vertical line marks today. `zero` = the scale starts at 0 (money).
 * Shadcn `ChartContainer` + recharts, the look of the Design System's charts.
 */
export function MonthCompare({ now, prev, days, today, fmt, zero, className }: {
  /** value at the end of day 1 … `today` (later days are not drawn) */
  now: number[]; /** last year's same month, day 1 … its last day */ prev: number[]
  days: number; today: number; fmt: (n: number) => string; zero?: boolean; className?: string
}) {
  const data = Array.from({ length: days }, (_, i) => ({ day: i + 1, now: i < today ? (now[i] ?? null) : null, prev: prev[i] ?? null }))
  const all = [...now, ...prev].filter((v) => Number.isFinite(v))
  const lo = Math.min(...all, 0), hi = Math.max(...all, lo + 1)
  const nowVal = now[today - 1]
  const ticks = [1, 5, 10, 15, 20, 25, days].filter((d, i, a) => a.indexOf(d) === i && d <= days)

  return (
    <ChartContainer config={config} className={cn("aspect-auto h-44 w-full", className)}>
      <AreaChart accessibilityLayer data={data} margin={{ left: 12, right: 24, top: 28 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" type="number" domain={[1, days]} ticks={ticks} tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis hide domain={zero ? [0, hi * 1.1] : [Math.max(0, lo - (hi - lo) * 0.3 - 1), hi + (hi - lo) * 0.3 + 1]} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" labelFormatter={(_, p) => `${tx("วันที่")} ${p?.[0]?.payload?.day ?? ""}`}
          formatter={(v, name) => <span className="flex w-full items-center justify-between gap-4"><span className="text-muted-foreground">{tx(name === "prev" ? "ปีก่อน" : "เดือนนี้")}</span><span className="font-mono font-medium tabular-nums">{fmt(Number(v))}</span></span>} />} />
        <ReferenceLine x={today} stroke="var(--color-muted-foreground)" strokeOpacity={0.6} strokeDasharray="3 3" label={{ value: tx("วันนี้"), position: "insideTopRight", className: "fill-muted-foreground text-2xs" }} />
        <Area dataKey="prev" type="monotone" fill="transparent" stroke="var(--color-muted-foreground)" strokeOpacity={0.7} strokeWidth={2} strokeDasharray="5 5" connectNulls={false} />
        <Area dataKey="now" type="monotone" fill="var(--color-primary)" fillOpacity={0.15} stroke="var(--color-primary)" strokeWidth={2.5} connectNulls={false} />
        {nowVal !== undefined && <ReferenceDot x={today} y={nowVal} r={5} fill="var(--color-primary)" stroke="var(--color-background)" strokeWidth={2} label={{ value: fmt(nowVal), position: "top", className: "fill-foreground text-xs font-semibold" }} />}
      </AreaChart>
    </ChartContainer>
  )
}
