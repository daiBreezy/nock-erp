"use client"

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react"
import { ArrowDownIcon, ArrowUpIcon, ChartColumnIcon, ChartLineIcon } from "@/components/icons"
import { Segmented } from "@/components/app/page-layout"
import { cn } from "@/lib/utils"
import { tx } from "@/lib/i18n"
import { monthShort } from "@/domain/dates"
import { useIsPhone } from "@/hooks/use-mobile"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"

/** 880K · 1.3M · 950 — short money/number for cards and axes */
export function fmtShort(n: number) {
  const a = Math.abs(n)
  if (a >= 1_000_000) return `${(n / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 2).replace(/\.?0+$/, "")}M`
  if (a >= 1_000) return `${(n / 1_000).toFixed(a >= 100_000 ? 0 : 1).replace(/\.0$/, "")}K`
  return Math.round(n).toLocaleString("th-TH")
}
export const fmtNum = (n: number) => Math.round(n).toLocaleString("th-TH")
export const fmtPct = (x: number | null, digits = 0) => (x === null ? "—" : `${(x * 100).toFixed(digits)}%`)

/** brand colour at a strength 0–1 (heatmaps, bars) */
export const tint = (x: number) => `color-mix(in oklab, var(--color-primary) ${Math.round(8 + Math.max(0, Math.min(1, x)) * 82)}%, transparent)`

/** ▲ 12% / ▼ 4% — null = nothing to compare with yet (no history) */
export function Delta({ value, invert, className }: { value: number | null; invert?: boolean; className?: string }) {
  if (value === null) return <span className={cn("text-xs text-muted-foreground", className)}>—</span>
  const up = value >= 0
  const good = invert ? !up : up
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-medium tabular-nums", good ? "text-success" : "text-danger", className)}>
      {up ? <ArrowUpIcon className="size-3" /> : <ArrowDownIcon className="size-3" />}{Math.abs(value)}%
    </span>
  )
}

/**
 * The change of a number, three kinds (owner 2026-11-18 — each says what it is):
 *  · `Delta`      money / large amounts → percent          ↑ 12%
 *  · `DeltaCount` people · courses · leads → the difference  ↑ 4   (a percent of a small base misleads: +250% = 3 more)
 *  · `DeltaPts`   a rate (retention, churn …) → percentage POINTS   ↑ 3.8 จุด   (80% → 84% is +4 points, not +5%)
 * The arrow is the direction; the colour is good / bad — `invert` for numbers where less is better (lost, churn).
 * `null` = nothing to compare with → "—" (never a 0, which would claim "no change").
 */
function ChangeView({ up, flat, good, children, className }: { up: boolean; flat: boolean; good: boolean; children: React.ReactNode; className?: string }) {
  if (flat) return <span className={cn("inline-flex items-center gap-0.5 text-xs font-medium tabular-nums text-muted-foreground", className)}>{children}</span>
  return (
    <span className={cn("inline-flex items-center gap-0.5 text-xs font-medium tabular-nums", good ? "text-success" : "text-danger", className)}>
      {up ? <ArrowUpIcon className="size-3" /> : <ArrowDownIcon className="size-3" />}{children}
    </span>
  )
}
export function DeltaCount({ value, invert, className }: { value: number | null; invert?: boolean; className?: string }) {
  if (value === null) return <span className={cn("text-xs text-muted-foreground", className)}>—</span>
  const up = value > 0
  return <ChangeView up={up} flat={value === 0} good={invert ? !up : up} className={className}>{value === 0 ? "0" : fmtNum(Math.abs(value))}</ChangeView>
}
export function DeltaPts({ value, invert, className }: { value: number | null; invert?: boolean; className?: string }) {
  if (value === null) return <span className={cn("text-xs text-muted-foreground", className)}>—</span>
  const up = value > 0
  return <ChangeView up={up} flat={value === 0} good={invert ? !up : up} className={className}>{value === 0 ? "0" : Math.abs(value)} {tx("จุด")}</ChangeView>
}

/** A report card. `center` = content centred in the card's height · `fill` = content stretched to the card's height
 *  (owner 2026-10-01: cards side by side are the same height — the content should fill it, not leave a gap). */
export { InfoTip } from "@/components/app/info-tip"
import { InfoTip } from "@/components/app/info-tip"
import { Empty as SharedEmpty } from "@/components/app/empty"
import { Button } from "@/components/ui/button"

/** the small grey figure tile at the foot of a Reports card (label · number · change). Takes a div's props, so a HoverCard can use it as its trigger */
export function StatTile({ className, ...props }: ComponentProps<"div">) {
  return <div tabIndex={0} data-card-shape="" className={cn("min-w-24 flex-1 cursor-default rounded-card-sm bg-muted/50 px-3 py-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/40 max-sm:rounded-none max-sm:bg-transparent max-sm:min-w-0 max-sm:px-0 max-sm:py-0 max-sm:hover:bg-transparent", className)} {...props} />
}

export function Panel({ title, sub, hint, action, children, className, center, fill }: { title: string
  /** owner 2026-10-22: a short note on the title's line (e.g. "รวม 23") instead of a line of its own */
  sub?: ReactNode; hint?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; center?: boolean; fill?: boolean }) {
  // owner 2026-12-23: on a phone a panel is not a card (it ate the width) — a plain section with a full-bleed divider above it
  return (
    <section data-panel className={cn("flex min-w-0 flex-col rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/10 sm:p-5 max-sm:-mx-4 max-sm:-my-2 max-sm:rounded-none max-sm:bg-transparent max-sm:px-4 max-sm:py-7 max-sm:shadow-none max-sm:ring-0 max-sm:data-[stripe=b]:bg-muted/50!", className)}>
      {/* owner 2026-11-18: every card header is at least one control tall (h-9) — a card with a switch in its header and a
          neighbour without one used to start their content at different heights */}
      <div className="mb-3 flex min-h-9 flex-wrap content-center items-baseline gap-x-2 gap-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
        {/* owner 2026-10-07: formulas / definitions behind a "?" — read on hover, the card stays clean */}
        {hint && <InfoTip text={hint} />}
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {center ? <div className="flex flex-1 flex-col justify-center">{children}</div> : fill ? <div className="flex min-h-0 flex-1 flex-col">{children}</div> : children}
    </section>
  )
}

/** reports' empty state — the shared Empty (Design System) with the reports default text */
export function Empty({ children = tx("ยังไม่มีข้อมูลในช่วงนี้") }: { children?: ReactNode }) {
  return <SharedEmpty>{children}</SharedEmpty>
}

export type ChartView = "bars" | "lines"
/** bars ⇄ lines for a month chart: the state, and the switch to put in the card header (Panel `action`) — default bars */
export function useChartView(): [ChartView, ReactNode] {
  const [view, setView] = useState<ChartView>("bars")
  return [view, <Segmented key="view" value={view} onChange={setView} iconOnly label={tx("รูปแบบกราฟ")}
    options={[{ value: "bars", label: tx("แท่ง"), icon: ChartColumnIcon }, { value: "lines", label: tx("เส้น"), icon: ChartLineIcon }]} />]
}

const TH_MONTH_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]

/** Jan…Dec bars: this year (solid) next to last year (light). Months not reached yet stay empty. Hovering a month
 *  shows a card with both years and the change (owner ref 2026-10-01). */
export function MonthBars({ thisYear, lastYear, current, unit = "", currentLastYearToDate, todayLabel, forecast, height = "h-48", thisLabel, lastLabel, view }: {
  thisYear: (number | null)[]; lastYear: (number | null)[]; current: number; unit?: string
  /** the legend names — the years when the page picked them; `lastLabel` null = nothing is compared (no second series, no note) */
  thisLabel?: string; lastLabel?: string | null
  /** bar area height — shorter when the card sits next to a short one (no empty space in the pair) */
  height?: string
  /** the month in progress compares with the same dates last year (1–N), not last year's whole month */
  currentLastYearToDate?: number; todayLabel?: string
  /** expected for the rest of the month in progress and the months ahead — drawn striped (on top of this month's actual) */
  forecast?: (number | null)[]
  /** bars ⇄ lines — the page owns the state (useChartView) so the switch sits in the card's header */
  view?: ChartView
}) {
  const [hover, setHover] = useState<number | null>(null)
  const phone = useIsPhone()
  const area = useRef<HTMLDivElement>(null)
  const down = useRef(false)
  // owner 2026-12-23: a phone has no hover — a TAP shows that month, a press-and-DRAG sideways follows the finger (vertical drags still scroll the page);
  // a tap anywhere else puts it away
  const [areaW, setAreaW] = useState(0)
  const monthAt = (x: number) => { const r = area.current!.getBoundingClientRect(); setAreaW(r.width); return Math.max(0, Math.min(11, Math.floor(((x - r.left) / r.width) * 12))) }
  useEffect(() => {
    if (hover === null) return
    const away = (e: PointerEvent) => { if (e.pointerType === "touch" && !area.current?.contains(e.target as Node)) setHover(null) }
    document.addEventListener("pointerdown", away, true)
    return () => document.removeEventListener("pointerdown", away, true)
  }, [hover])
  const lines = view === "lines"
  const fc = (m: number) => (forecast?.[m] ?? 0)
  const max = Math.max(1, ...thisYear.map((x, m) => (x ?? 0) + fc(m)), ...lastYear.map((x) => x ?? 0))
  const hasLast = lastYear.some((x) => !!x)
  // line view: x = middle of each month's column (no gaps, so the line and the hover columns line up), y = share of max
  const X = (m: number) => ((m + 0.5) / 12) * 100
  const Y = (v: number) => 100 - (v / max) * 100
  const path = (pts: { m: number; v: number }[]) => pts.map((q, i) => `${i ? "L" : "M"}${X(q.m)},${Y(q.v)}`).join(" ")
  const actual = thisYear.flatMap((v, m) => (v === null ? [] : [{ m, v }]))
  const prev = lastYear.flatMap((v, m) => (v === null ? [] : [{ m, v }]))
  // forecast: from the last actual month through every month that still expects something (the month in progress = actual + rest)
  const ahead = thisYear.flatMap((v, m) => (fc(m) > 0 ? [{ m, v: (v ?? 0) + fc(m) }] : []))
  // the month in progress is not finished, so the solid line stops at the last complete month and the dashed one carries on
  // from there to what is expected — the half-done month only gets its own dot (no plunge towards zero)
  const done = current >= 0 ? actual.filter((q) => q.m < current) : actual
  const lastDone = done.at(-1)
  const dashed = ahead.length ? (lastDone && lastDone.m < ahead[0].m ? [lastDone, ...ahead] : ahead) : []
  return (
    <div>
      <div ref={area} className={cn("relative flex touch-pan-y items-end border-b", lines ? "gap-0" : "gap-1.5 sm:gap-2.5", height)} onMouseLeave={() => setHover(null)}
        onPointerDown={(e) => { if (e.pointerType === "mouse") return; try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* not an active pointer */ } down.current = true; setHover(monthAt(e.clientX)) }}
        onPointerUp={() => { down.current = false }} onPointerCancel={() => { down.current = false }}
        onPointerMove={(e) => { if (e.pointerType !== "mouse" && down.current) setHover(monthAt(e.clientX)) }}>
        {lines && (
          <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {[25, 50, 75].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="currentColor" strokeOpacity="0.07" vectorEffect="non-scaling-stroke" />)}
            {hasLast && <path d={path(prev)} fill="none" stroke="var(--color-primary)" strokeOpacity="0.3" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
            {dashed.length > 1 && <path d={path(dashed)} fill="none" stroke="var(--color-primary)" strokeOpacity="0.55" strokeWidth="2" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
            <path d={path(done)} fill="none" stroke="var(--color-primary)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
        {thisYear.map((v, m) => {
          const l = lastYear[m]
          const on = hover === m
          return (
            <div key={m} onMouseEnter={() => setHover(m)}
              className={cn("relative flex h-full flex-1 items-end justify-center gap-0.5 rounded-t-lg transition-colors", (on || (hover === null && m === current)) && "bg-muted/70")}>
              {lines && (
                <>
                  {hasLast && l !== null && <span className="pointer-events-none absolute size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-primary/30" style={{ left: "50%", bottom: `${(l / max) * 100}%` }} />}
                  {v !== null && (current < 0 || m <= current) && <span className={cn("pointer-events-none absolute -translate-x-1/2 translate-y-1/2 rounded-full bg-primary ring-2 ring-card", on ? "size-3" : "size-2")} style={{ left: "50%", bottom: `${(v / max) * 100}%` }} />}
                  {fc(m) > 0 && <span className="pointer-events-none absolute size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-card ring-2 ring-primary/60" style={{ left: "50%", bottom: `${(((v ?? 0) + fc(m)) / max) * 100}%` }} />}
                </>
              )}
              {!lines && <div className={cn("flex h-full w-1/2 max-w-4 flex-col justify-end", hover !== null && !on && "opacity-50")}>
                {fc(m) > 0 && <div className={cn("w-full bg-primary/15", !v && "rounded-t")} style={{ height: `${(fc(m) / max) * 100}%`, backgroundImage: STRIPES }} />}
                <div className={cn("w-full bg-primary transition-all", !fc(m) && "rounded-t")} style={{ height: `${((v ?? 0) / max) * 100}%` }} />
              </div>}
              {hasLast && !lines && <div className={cn("w-1/2 max-w-4 rounded-t bg-primary/25", hover !== null && !on && "opacity-50")} style={{ height: `${((l ?? 0) / max) * 100}%` }} />}
              {on && (v !== null || l || fc(m) > 0) && <MonthTip month={m} thisYear={v} lastYear={hasLast ? l : null} fmt={fmtNum} unit={unit} forecast={fc(m) > 0 ? (v ?? 0) + fc(m) : undefined}
                toDate={m === current && currentLastYearToDate !== undefined ? { value: currentLastYearToDate, label: todayLabel ?? "" } : undefined}
                side={m > 7 ? "left" : "right"}
                below={phone && areaW ? Math.max(0, Math.min(areaW - 224, (m + 0.5) * (areaW / 12) - 112)) - m * (areaW / 12) : undefined} top={Math.min(55, 100 - (Math.max((v ?? 0) + fc(m), l ?? 0) / max) * 100)} />}
            </div>
          )
        })}
      </div>
      <div className={cn("mt-1 flex text-center text-2xs text-muted-foreground", lines ? "gap-0" : "gap-1.5 sm:gap-2.5")}>
        {TH_MONTH_SHORT.map((m, i) => <span key={m} className={cn("flex-1", (hover === i || (hover === null && i === current)) && "font-semibold text-foreground")}>{monthShort(i)}</span>)}
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary" />{thisLabel ?? tx("ปีนี้")}</span>
        {lastLabel === null ? null : hasLast ? <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary/25" />{lastLabel ?? tx("ปีที่แล้ว")}</span> : <span>{lastLabel ? tx("ยังไม่มีข้อมูล {0}", [lastLabel]) : tx("ยังไม่มีข้อมูลปีที่แล้ว (ไม่ได้ Import)")}</span>}
        {forecast && <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-primary/15" style={{ backgroundImage: STRIPES }} />{tx("คาดการณ์")}</span>}
      </div>
    </div>
  )
}

/** The hover card: this year with its change vs last year, then last year */
function MonthTip({ month, thisYear, lastYear, fmt, unit, side, top, below, toDate, forecast }: { month: number; thisYear: number | null; lastYear: number | null; fmt: (n: number) => string; unit: string; side: "left" | "right"; top: number; below?: number; toDate?: { value: number; label: string }; forecast?: number }) {
  const base = toDate ? toDate.value : lastYear
  const fpct = forecast !== undefined && lastYear ? Math.round(((forecast - lastYear) / lastYear) * 1000) / 10 : null
  const pct = thisYear !== null && base ? Math.round(((thisYear - base) / base) * 1000) / 10 : null
  return (
    // beside the bar, level with its top (like the ref) — never above the chart
    <div className={cn("pointer-events-none absolute z-20 w-56 rounded-2xl bg-popover p-3 text-left shadow-lg ring-1 ring-foreground/10",
      below === undefined && (side === "right" ? "left-full ml-1" : "right-full mr-1"))}
      // phone: ABOVE the chart (the finger comes from below and would cover it), centred on the month but kept inside the chart's width — never off the screen
      style={below === undefined ? { top: `${Math.max(0, top)}%` } : { bottom: "100%", marginBottom: "0.5rem", left: below }}>
      <p className="mb-1.5 text-2xs font-medium text-muted-foreground">{tx(TH_MONTH_FULL[month])}</p>
      <div className="flex items-start gap-2">
        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
        <div className="flex-1">
          <p className="text-2xs text-muted-foreground">{tx("ปีนี้")}</p>
          <p className="text-sm font-semibold tabular-nums">{thisYear === null ? "—" : `${fmt(thisYear)}${unit}`}</p>
        </div>
        {pct !== null && <span className={cn("rounded-full px-1.5 py-0.5 text-2xs font-semibold tabular-nums", pct >= 0 ? "bg-success-soft text-success-ink" : "bg-danger-soft text-danger-ink")}>{pct >= 0 ? "+" : ""}{pct}%</span>}
      </div>
      {forecast !== undefined && (
        <div className="mt-2 flex items-start gap-2 border-t border-dashed pt-2">
          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/40" />
          <div className="flex-1">
            <p className="text-2xs text-primary">{tx("คาดการณ์ทั้งเดือน")}</p>
            <p className="text-sm font-semibold text-primary tabular-nums">{fmt(forecast)}{unit}</p>
          </div>
          {fpct !== null && <span className={cn("rounded-full px-1.5 py-0.5 text-2xs font-semibold tabular-nums", fpct >= 0 ? "bg-success-soft text-success-ink" : "bg-danger-soft text-danger-ink")}>{fpct >= 0 ? "+" : ""}{fpct}%</span>}
        </div>
      )}
      {lastYear !== null && (
        <div className="mt-2 flex items-start gap-2 border-t border-dashed pt-2">
          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/30" />
          <div>
            <p className="text-2xs text-muted-foreground">{tx("ปีที่แล้ว")}{toDate ? ` (${toDate.label})` : ""}</p>
            <p className="text-sm tabular-nums">{toDate ? `${fmt(toDate.value)}${unit}` : lastYear ? `${fmt(lastYear)}${unit}` : "—"}</p>
            {toDate && lastYear ? <p className="text-2xs text-muted-foreground">{tx("ทั้งเดือน")} {fmt(lastYear)}{unit}</p> : null}
          </div>
        </div>
      )}
    </div>
  )
}

const STRIPES = "repeating-linear-gradient(135deg, color-mix(in oklab, var(--color-primary) 45%, transparent) 0 3px, transparent 3px 7px)"

const TH_MONTH_FULL = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"]

/** A thin horizontal share bar */
export function ShareBar({ value, className, color }: { value: number; className?: string; color?: string }) {
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  )
}

const DONUT = ["var(--color-primary)", "var(--color-info)", "var(--color-warning)", "var(--color-success)", "var(--color-pink)", "var(--color-indigo)", "var(--color-lime)", "var(--color-orange)", "var(--color-teal)", "var(--color-special)", "var(--color-rose)", "var(--color-slate)"]
export const donutColor = (i: number) => DONUT[i % DONUT.length]

export function Donut({ parts, center, sub, colors }: { parts: { label: string; value: number }[]; center: string; sub: string; colors?: string[] }) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1
  const ends = parts.map((_, i) => parts.slice(0, i + 1).reduce((a, p) => a + (Math.max(0, p.value) / total) * 360, 0))
  const stops = (k: number) => parts.map((_, i) => `${colors?.[i] ?? donutColor(i)} ${(i ? ends[i - 1] : 0) * k}deg ${ends[i] * k}deg`).join(", ")
  const full = `conic-gradient(${stops(1) || "var(--color-muted) 0deg 360deg"})`
  // owner 2026-12-23: on a phone only the TOP half is drawn — a rainbow (gauge): the 360° of data spread over 180°, the lower half clipped away.
  // A true half ring, never squashed (always in proportion); the text sits at the bottom of its hole.
  const half = `conic-gradient(from -90deg, ${stops(0.5) || "var(--color-muted) 0deg 180deg"})`
  return (
    <div className="relative mx-auto max-sm:h-0 max-sm:w-full max-sm:pb-[47.4%] max-sm:overflow-clip">
      <div className="relative mx-auto grid size-40 place-items-center rounded-full max-sm:absolute max-sm:inset-x-2 max-sm:top-0 max-sm:size-auto max-sm:aspect-square max-sm:[background:var(--donut-half)] sm:[background:var(--donut-full)]"
        style={{ "--donut-full": full, "--donut-half": half } as React.CSSProperties}>
        <div className="grid size-28 place-items-center rounded-full bg-card text-center max-sm:size-auto max-sm:w-[79%] max-sm:[aspect-ratio:1]">
          <div className="max-sm:hidden"><p className="text-xl font-semibold tabular-nums">{center}</p><p className="text-2xs text-muted-foreground">{sub}</p></div>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 text-center sm:hidden"><p className="text-2xl font-semibold tabular-nums">{center}</p><p className="text-xs text-muted-foreground">{sub}</p></div>
    </div>
  )
}

/**
 * Donut + its legend side by side (owner 2026-10-05, lost leads). Shows the top `top` (5) and folds the rest into one
 * grey "อื่นๆ"; "ดูทั้งหมด" opens every item (donut too) so a long list never stretches the card. `keepOrder` keeps the
 * given order (funnel stages) instead of biggest first.
 */
export function DonutLegend({ title, parts, center, sub, top = 5, keepOrder, colors: fixed, stack }: { title: string; parts: { label: string; value: number }[]; center: string; sub: string; top?: number; keepOrder?: boolean; colors?: string[]; stack?: boolean }) {
  const [open, setOpen] = useState(false)
  const shown = parts.filter((p) => p.value > 0)
  const sorted = keepOrder ? shown : [...shown].sort((a, b) => b.value - a.value)
  const fold = !open && sorted.length > top + 1
  const head = fold ? sorted.slice(0, top) : sorted
  const rest = sorted.slice(head.length)
  const slices = rest.length ? [...head, { label: tx("อื่นๆ ({0})", [rest.length]), value: rest.reduce((a, p) => a + p.value, 0) }] : head
  const colors = slices.map((p, i) => (rest.length && i === slices.length - 1 ? "var(--color-slate-line)" : fixed?.[parts.findIndex((x) => x.label === p.label)] ?? donutColor(i)))
  const total = slices.reduce((a, p) => a + p.value, 0)
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {title && <p className="text-sm font-medium">{title}</p>}
      {total ? (
        <div className={cn("flex flex-col items-center gap-6", !stack && "sm:flex-row sm:items-start")}>
          <div className="shrink-0"><Donut parts={slices} colors={colors} center={center} sub={sub} /></div>
          <div className="w-full max-w-sm min-w-0">
            <ul className="space-y-2 text-sm">
              {slices.map((p, i) => (
                <li key={p.label} className="grid grid-cols-[minmax(0,1fr)_2.5rem_2.5rem] items-center gap-3">
                  <span className="flex min-w-0 items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{ background: colors[i] }} /><span className="truncate" title={p.label}>{p.label}</span></span>
                  <span className="text-right text-xs text-muted-foreground tabular-nums">{fmtPct(p.value / total)}</span>
                  <span className="text-right font-medium tabular-nums">{fmtNum(p.value)}</span>
                </li>
              ))}
            </ul>
            {sorted.length > top + 1 && (
              <Button variant="link" size="inline" type="button" onClick={() => setOpen((o) => !o)} className="mt-2 pl-4.5 text-xs text-primary">{open ? tx("ย่อเหลือ ") + top + tx(" อันดับ") : tx("ดูทั้งหมด {0} รายการ", [sorted.length])}</Button>
            )}
          </div>
        </div>
      ) : <Empty>{tx("ไม่มี")}</Empty>}
    </div>
  )
}

/**
 * Ranked bar list capped at `top` rows with a "ดูทั้งหมด" toggle (owner 2026-10-05: long lists make the card messy).
 * Each row: rank · name · bar (vs the biggest) · count · share, so the eye reads size before reading numbers.
 */
export function TopList({ title, hint, icon, rows, top = 5, color, wide, fill }: { title?: string; hint?: string; icon?: ReactNode
  /** `hover` = more behind the name (e.g. what families typed under "อื่นๆ") · `parts` = the bar split by colour (e.g. NPS groups) */
  rows: { label: string; value: number; sub?: ReactNode; hover?: ReactNode; parts?: { value: number; color: string }[] }[]; top?: number; color?: string; wide?: boolean; fill?: boolean }) {
  const [open, setOpen] = useState(false)
  const list = open ? rows : rows.slice(0, top)
  const max = Math.max(1, ...rows.map((x) => x.value))
  const sum = rows.reduce((a, x) => a + x.value, 0) || 1
  // rows with a second line (e.g. a school's branches) get a wider name column
  const hasSub = rows.some((x) => x.sub)
  return (
    <div className={cn("min-w-0", fill && "flex flex-1 flex-col")}>
      {title && <p className="mb-3 flex items-center gap-2 text-sm font-medium">{icon}{title}<span className="text-xs font-normal text-muted-foreground">{tx("รวม")} {fmtNum(sum)}</span>{hint && <InfoTip text={hint} className="-ml-1" />}</p>}
      {rows.length ? (
        <ul className={cn("text-sm", fill ? "flex flex-1 flex-col justify-around gap-2.5" : "space-y-2.5")}>{list.map((x, i) => (
          <li key={x.label} className={cn("grid items-center gap-3", hasSub ? "grid-cols-[1.25rem_minmax(0,30rem)_1fr_2rem_2.5rem]" : wide ? "grid-cols-[1.25rem_minmax(0,18rem)_1fr_2rem_2.5rem]" : "grid-cols-[1.25rem_minmax(0,11rem)_1fr_2rem_2.5rem]")}>
            <Rank n={i + 1} />
            {x.sub ? (
              <span className="min-w-0 leading-tight"><span className="block truncate" title={x.label}>{x.label}</span><span className="block truncate text-xs text-muted-foreground">{x.sub}</span></span>
            ) : x.hover ? <HoverText label={x.label}>{x.hover}</HoverText> : <span className="truncate" title={x.label}>{x.label}</span>}
            {x.parts ? (
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="flex h-full overflow-hidden rounded-full" style={{ width: `${(x.value / max) * 100}%` }}>{x.parts.map((pt, k) => <span key={k} style={{ flex: pt.value, background: pt.color }} />)}</div>
              </div>
            ) : <ShareBar value={x.value / max} color={color} className="h-2.5" />}
            <span className="text-right font-medium tabular-nums">{fmtNum(x.value)}</span>
            <span className="text-right text-xs text-muted-foreground tabular-nums">{fmtPct(x.value / sum)}</span>
          </li>
        ))}</ul>
      ) : <p className="text-xs text-muted-foreground">{tx("ไม่มี")}</p>}
      {rows.length > top && <Button variant="link" size="inline" type="button" onClick={() => setOpen((o) => !o)} className="mt-2 pl-8 text-xs text-primary">{open ? tx("ย่อเหลือ {0} อันดับ", [top]) : tx("ดูทั้งหมด {0} รายการ", [rows.length])}</Button>}
    </div>
  )
}

/** A name with a dotted underline — hover it for more (a Base UI Hover Card) */
export function HoverText({ label, children }: { label: string; children: ReactNode }) {
  return (
    <HoverCard>
      <HoverCardTrigger render={<span className="cursor-help truncate underline decoration-muted-foreground/60 decoration-dotted underline-offset-4" />}>{label}</HoverCardTrigger>
      <HoverCardContent side="bottom" align="start" className="w-80">{children}</HoverCardContent>
    </HoverCard>
  )
}

/** Heatmap table — darker = more. Empty cells stay blank so the eye finds the busy spots.
 *  Rows stretch to fill the card. With `labelWidth` the columns are FIXED (owner 2026-11-18, so a switch between two data
 *  sets never makes it jump): a label column of that width, every other column the same width, and `minRows` keeps the
 *  table at least as tall as the taller set. */
export function Heatmap<R extends string | number, C extends string | number>({ rows, cols, rowLabel, colLabel, value, fmt = fmtNum, corner, labelWidth, minRows = 0, phoneLabelWidth }: {
  rows: R[]; cols: C[]; rowLabel: (r: R) => ReactNode; colLabel: (c: C) => ReactNode; value: (r: R, c: C) => number; fmt?: (n: number) => string; corner?: string
  labelWidth?: string; minRows?: number
  /** a narrower label column on a phone (owner 2026-12-23: the right-hand cells were squeezed) */
  phoneLabelWidth?: string
}) {
  const max = Math.max(1, ...rows.flatMap((r) => cols.map((c) => value(r, c))))
  const fixed = !!labelWidth
  const phone = useIsPhone()
  const labW = phone && phoneLabelWidth ? phoneLabelWidth : labelWidth
  return (
    <div className="flex-1 overflow-x-auto">
      <table className={cn("h-full w-full border-separate border-spacing-0.5 text-xs", fixed && "table-fixed")} style={fixed && minRows ? { minHeight: `${minRows * 36 + 34}px` } : undefined}>
        <thead>
          <tr><th style={fixed ? { width: labW } : undefined} className="px-1 py-1 text-left font-normal text-muted-foreground">{corner}</th>{cols.map((c) => <th key={String(c)} className="px-1 py-1 font-normal whitespace-nowrap text-muted-foreground">{colLabel(c)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r)}>
              <th className="px-1 py-1 text-left font-normal whitespace-nowrap text-muted-foreground">{rowLabel(r)}</th>
              {cols.map((c) => {
                const v = value(r, c)
                const x = v / max
                return (
                  <td key={String(c)} className={cn("rounded-md text-center tabular-nums", fixed ? "h-9" : "h-7 min-w-9", x > 0.55 ? "text-primary-foreground" : "text-foreground")}
                    style={{ background: v ? tint(x) : "var(--color-muted)" }}>{v ? fmt(v) : ""}</td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Rank({ n }: { n: number }) {
  return <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-2xs font-medium tabular-nums">{n}</span>
}
