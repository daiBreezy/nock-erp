"use client"

import { Area, AreaChart, CartesianGrid, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export interface MonthPoint {
  label: string; value: number | null
  /** a projection, drawn dashed */
  forecast?: boolean
  /** only for the CURRENT month: what the whole month is expected to reach — a hollow ring above the dot (so far), reached by a dashed line instead of a cliff down to a month that has just begun */
  expected?: number
}

const config = {
  actual: { label: "จริง", color: "var(--color-primary)" },
  forecast: { label: "คาดการณ์", color: "var(--color-primary)" },
} satisfies ChartConfig

/**
 * owner 2026-12-01 — a month-by-month AREA/LINE chart in the Design System's chart look (shadcn `ChartContainer` + recharts: horizontal grid only, a soft smooth area, a tooltip),
 * FOCUSED on the current month: a soft band behind it, a big dot with its value, a bold month name; the months before it are the solid line, the months after (a forecast)
 * are dashed. `zero` = the scale starts at 0 (money); without it the scale fits the data (a head count).
 */
export function MonthLine({ points, current, fmt, zero, className }: { points: MonthPoint[]; current: number; fmt: (n: number) => string; zero?: boolean; className?: string }) {
  const cur = points[current]
  const hasExpected = cur?.expected !== undefined
  // solid series: up to the last FINISHED month when the current one has an expectation, else up to the current month
  const actualUpTo = hasExpected ? current - 1 : current
  const data = points.map((p, i) => ({
    month: p.label,
    actual: i <= actualUpTo && p.value !== null && !p.forecast ? p.value : null,
    // dashed series: starts on the last solid point so the two join, then the expectation of the current month, then the forecast months
    forecast: i === actualUpTo ? p.value : hasExpected && i === current ? cur.expected! : p.forecast ? p.value : null,
  }))
  const all = points.flatMap((p) => [p.value, p.expected ?? null]).filter((v): v is number => v !== null)
  const lo = Math.min(...all), hi = Math.max(...all, lo + 1)

  return (
    <ChartContainer config={config} className={cn("aspect-auto h-44 w-full", className)}>
      <AreaChart accessibilityLayer data={data} margin={{ left: 12, right: 36, top: 28 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} interval={0}
          tick={(t: { x?: number | string; y?: number | string; payload?: { value: string; index: number } }) => (
            <text x={Number(t.x)} y={Number(t.y) + 10} textAnchor="middle" className={cn("text-2xs", t.payload?.index === current ? "fill-foreground font-semibold" : "fill-muted-foreground")}>{t.payload?.value}</text>
          )} />
        <YAxis hide domain={zero ? [0, hi * 1.1] : [Math.max(0, lo - (hi - lo) * 0.3 - 1), hi + (hi - lo) * 0.3 + 1]} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" formatter={(v, name) => <span className="flex w-full items-center justify-between gap-4"><span className="text-muted-foreground">{tx(name === "forecast" ? "คาดการณ์" : "จริง")}</span><span className="font-mono font-medium tabular-nums">{fmt(Number(v))}</span></span>} />} />
        {/* the focus: a soft band across the current month */}
        <ReferenceLine x={cur?.label} stroke="var(--color-primary)" strokeOpacity={0.07} strokeWidth={36} />
        <Area dataKey="forecast" type="natural" fill="var(--color-primary)" fillOpacity={0.04} stroke="var(--color-primary)" strokeOpacity={0.45} strokeWidth={2} strokeDasharray="5 5" connectNulls={false} />
        <Area dataKey="actual" type="natural" fill="var(--color-primary)" fillOpacity={0.15} stroke="var(--color-primary)" strokeWidth={2.5} connectNulls={false} />
        {hasExpected && <ReferenceDot x={cur.label} y={cur.expected!} r={5} fill="var(--color-background)" stroke="var(--color-primary)" strokeOpacity={0.6} strokeWidth={2} strokeDasharray="2 2"
          label={{ value: `≈ ${fmt(cur.expected!)}`, position: "top", className: "fill-muted-foreground text-xs font-medium" }} />}
        {cur?.value !== null && cur && <ReferenceDot x={cur.label} y={cur.value!} r={5} fill="var(--color-primary)" stroke="var(--color-background)" strokeWidth={2}
          label={hasExpected ? { value: fmt(cur.value!), position: "left", className: "fill-foreground text-xs font-semibold" } : { value: fmt(cur.value!), position: "top", className: "fill-foreground text-xs font-semibold" }} />}
      </AreaChart>
    </ChartContainer>
  )
}
