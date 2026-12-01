"use client"

import { cn } from "@/lib/utils"

export interface MonthPoint {
  label: string; value: number | null
  /** a projection, drawn dashed */
  forecast?: boolean
  /** only for the CURRENT month: what the whole month is expected to reach — a hollow ring above the dot (so far), reached by a dashed line instead of a cliff down to a month that has just begun */
  expected?: number
}

/**
 * owner 2026-12-01 — a month-by-month LINE chart that FOCUSES on the current month: a soft band behind it, a big dot with its value above, bold month name; the months before it are
 * a solid line, the months after it (a forecast) are dashed and fainter. `zero` = the scale starts at 0 (money); without it the scale fits the data (a head count).
 */
export function MonthLine({ points, current, fmt, zero, className }: { points: MonthPoint[]; current: number; fmt: (n: number) => string; zero?: boolean; className?: string }) {
  const W = 560, H = 176, padX = 28, top = 34, bottom = 28
  const n = points.length
  const step = (W - padX * 2) / Math.max(n - 1, 1)
  const xs = points.map((_, i) => padX + i * step)
  const vals = points.flatMap((p) => [p.value, p.expected ?? null]).filter((v): v is number => v !== null)
  const lo = zero ? 0 : Math.min(...vals), hi = Math.max(...vals, lo + 1)
  const pad = zero ? 0 : (hi - lo) * 0.2 || 1
  const min = lo - pad, max = hi + pad * 0.4
  const y = (v: number) => top + (1 - (v - min) / (max - min || 1)) * (H - top - bottom)
  const at = (i: number) => `${xs[i]},${y(points[i].value ?? min)}`
  const hasExpected = points[current]?.expected !== undefined
  // the solid line stops at the last FINISHED month when the current one has an expectation (it is drawn dashed to it); otherwise it runs to the current month
  const actualIdx = points.map((p, i) => (p.value !== null && !p.forecast && i <= current && !(hasExpected && i === current) ? i : -1)).filter((i) => i >= 0)
  const line = actualIdx.map((i, k) => `${k === 0 ? "M" : "L"}${at(i)}`).join(" ")
  const last = actualIdx.at(-1)
  const foreIdx = points.map((p, i) => (p.value !== null && p.forecast ? i : -1)).filter((i) => i >= 0)
  const expY = (i: number) => (i === current && hasExpected ? y(points[i].expected!) : y(points[i].value ?? min))
  const foreChain = [...(hasExpected ? [current] : []), ...foreIdx]
  const fore = last !== undefined && foreChain.length ? [last, ...foreChain].map((i, k) => `${k === 0 ? "M" : "L"}${xs[i]},${expY(i)}`).join(" ") : ""
  const area = last !== undefined && actualIdx.length > 1 ? `${line} L${xs[last]},${H - bottom} L${xs[actualIdx[0]]},${H - bottom} Z` : ""
  const cur = points[current]
  const grid = [0.25, 0.5, 0.75].map((g) => top + g * (H - top - bottom))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" className={cn("h-auto w-full overflow-visible", className)}>
      {grid.map((gy) => <line key={gy} x1={padX} x2={W - padX} y1={gy} y2={gy} className="stroke-border" strokeWidth={1} />)}
      {/* the focus: the current month */}
      <rect x={xs[current] - step / 2} y={top - 22} width={step} height={H - top - bottom + 22} rx={8} className="fill-primary/5" />
      {area && <path d={area} className="fill-primary/10" />}
      {fore && <path d={fore} fill="none" className="stroke-primary/40" strokeWidth={2} strokeDasharray="5 5" strokeLinecap="round" />}
      {line && <path d={line} fill="none" className="stroke-primary" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
      {points.map((p, i) => p.value !== null && i !== current && (
        <circle key={i} cx={xs[i]} cy={y(p.value)} r={p.forecast ? 2.5 : 3} className={p.forecast ? "fill-background stroke-primary/40" : "fill-primary"} strokeWidth={1.5}><title>{`${p.label} · ${fmt(p.value)}`}</title></circle>
      ))}
      {cur?.value !== null && cur && (
        <g>
          {hasExpected && <circle cx={xs[current]} cy={y(cur.expected!)} r={5} className="fill-background stroke-primary/50" strokeWidth={2} strokeDasharray="2 2"><title>{`${cur.label} · ≈ ${fmt(cur.expected!)}`}</title></circle>}
          <circle cx={xs[current]} cy={y(cur.value!)} r={9} className="fill-primary/20" />
          <circle cx={xs[current]} cy={y(cur.value!)} r={5} className="fill-primary stroke-background" strokeWidth={2}><title>{`${cur.label} · ${fmt(cur.value!)}`}</title></circle>
          {hasExpected ? (
            <>
              <text x={xs[current]} y={y(cur.expected!) - 14} textAnchor="middle" className="fill-muted-foreground text-xs font-medium tabular-nums">{`≈ ${fmt(cur.expected!)}`}</text>
              <text x={xs[current] - 14} y={y(cur.value!) + 4} textAnchor="end" className="fill-foreground text-xs font-semibold tabular-nums">{fmt(cur.value!)}</text>
            </>
          ) : <text x={xs[current]} y={y(cur.value!) - 14} textAnchor="middle" className="fill-foreground text-xs font-semibold tabular-nums">{fmt(cur.value!)}</text>}
        </g>
      )}
      {points.map((p, i) => <text key={p.label} x={xs[i]} y={H - 8} textAnchor="middle" className={cn("text-2xs", i === current ? "fill-foreground font-semibold" : "fill-muted-foreground")}>{p.label}</text>)}
    </svg>
  )
}
