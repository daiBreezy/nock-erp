"use client"

import { Children, createContext, isValidElement, useContext } from "react"
import { ChevronRightIcon } from "@/components/icons"
import { cn } from "@/lib/utils"
import { InfoTip } from "@/components/app/info-tip"

/** One overview number card — was copy-pasted per-page (classes/courses had byte-identical local
 *  copies); shared here so a style change doesn't need to be repeated across every list page. */
export const KPI_TONE = {
  primary: "bg-primary-soft text-primary",
  emerald: "bg-success-soft text-success-ink",
  red: "bg-danger-soft text-danger-ink",
  amber: "bg-warning-soft text-warning-ink",
  special: "bg-special-soft text-special-ink",
  sky: "bg-info-soft text-info-ink",
  /** idle / closed — the status language's gray (badges.tsx › STATUS) */
  gray: "bg-muted text-muted-foreground",
} as const
export type KpiTone = keyof typeof KPI_TONE

/**
 * Does this row have a third line? (owner 2026-11-18) A row's cards all share the same lines: if ANY card in the group has a
 * `sub` (a line under the number), every card of the group keeps that line — blank where it has nothing to say — so labels and
 * numbers line up and the row never changes height. A row where no card has a `sub` stays two lines (no empty line).
 * A card that can have a sub in some period / filter must pass `sub={null}` (not `undefined`) when it is empty right now, so the
 * row keeps the line when the period changes.
 */
const KpiLinesContext = createContext(false)
/**
 * owner 2026-12-23 (phone): a 2-column group of small `tonal` numbers is set off with hairlines instead of gaps — a line under each row and one down the middle;
 * the last row has no line under it, an odd last cell no line beside it. Add it to the group's className (it only acts below 640px).
 */
export const KPI_DIVIDED = "max-sm:gap-0 max-sm:[&>*]:border-b max-sm:[&>*]:border-border/60 max-sm:[&>*:nth-child(odd)]:border-r max-sm:[&>*:nth-child(odd)]:pr-3 max-sm:[&>*:nth-child(even)]:pl-3 max-sm:[&>*:last-child]:border-b-0 max-sm:[&>*:nth-last-child(2):nth-child(odd)]:border-b-0 max-sm:[&>*:last-child:nth-child(odd)]:border-r-0"
/** the same hairlines for a 3-column group on a phone (owner 2026-12-23: the students strip has seven small tiles) — the last row has no line under it */
export const KPI_DIVIDED_3 = "max-sm:grid-cols-3 max-sm:gap-0 max-sm:[&>*]:border-b max-sm:[&>*]:border-border/60 max-sm:[&>*:nth-child(3n+1)]:border-r max-sm:[&>*:nth-child(3n+2)]:border-r max-sm:[&>*:nth-child(3n+1)]:pr-3 max-sm:[&>*:nth-child(3n+2)]:px-3 max-sm:[&>*:nth-child(3n)]:pl-3 max-sm:[&>*:last-child]:border-b-0 max-sm:[&>*:last-child:nth-child(3n+1)]:border-r-0 max-sm:[&>*:last-child:nth-child(3n+2)]:border-r-0"
export function KpiGroup({ children, className }: { children: React.ReactNode; className?: string }) {
  const reserve = Children.toArray(children).some((c) => isValidElement(c) && (c.props as { sub?: unknown }).sub !== undefined)
  return <KpiLinesContext.Provider value={reserve}><div className={className}>{children}</div></KpiLinesContext.Provider>
}

/** the number's colour when `emphasis` is on (a count that needs attention) — the tone's own ink */
const KPI_INK: Record<KpiTone, string> = {
  primary: "text-primary",
  emerald: "text-success-ink",
  red: "text-danger-ink",
  amber: "text-warning-ink",
  special: "text-special-ink",
  sky: "text-info-ink",
  gray: "text-muted-foreground",
}

/**
 * Design System › Kpi: a number in a small space is shortened (owner 2026-11-26): Million ALWAYS with 2 decimals ("2.01M", "1.00M"),
 * Thousand with 1 decimal ("637.3K"). Phones shorten from 100,000 up (the full value stays in the tooltip).
 */
export function compactNum(n: number): string {
  const a = Math.abs(n)
  const k = (a / 1_000).toFixed(1)
  if (a >= 1_000_000 || k === "1000.0") return `${(n / 1_000_000).toFixed(2)}M`
  if (a >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 })
}
export function abbreviate(n: number): string | null {
  return Math.abs(n) >= 100_000 ? compactNum(n) : null
}

/** a number for a KPI: full from 640px up, abbreviated on phones (the full value stays in the tooltip) */
function KpiNumber({ n, prefix = "" }: { n: number; prefix?: string }) {
  const full = `${prefix}${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
  const short = abbreviate(n)
  if (!short) return <>{full}</>
  return <span title={full}><span className="sm:hidden">{prefix}{short}</span><span className="hidden sm:inline">{full}</span></span>
}

/** money for a KPI (฿, abbreviated on phones) — use instead of fmtMoney() inside `value` */
export const kpiMoney = (n: number) => <KpiNumber n={n} prefix="฿" />

/**
 * KPI card — one structure everywhere (Design System › Kpi, round 2 · 2026-11-10, after the Dashboard StatCard look).
 * Two looks of the SAME card (owner 2026-11-18, for hierarchy): `card` (default) = white, soft shadow — the headline numbers
 * of a page; `tonal` = grey tint, no shadow — numbers that sit inside / under a section (secondary). Same structure, same type scale.
 *   [small icon] label            ← 12px, one line, full text on hover
 *   24px number
 *   sub                           ← its own line under the number; the whole ROW keeps it if any card has one (KpiGroup)
 * Calm card: 18px radius (owner 2026-12-02: the same as every dashboard card; the small in-panel `tonal` chip stays rounded-xl), soft ring, 12–14px padding. Width = its column (KpiRow sets the columns; 4 cards share the row equally).
 * Numbers ≥100K abbreviate on phones (K / M). No visual / chart here — a card WITH a visual is `KpiV` (components/app/kpi-v.tsx), used ONLY by the Dashboard and Reports (owner 2026-11-27).
 * No className / valueClassName / compact — those were what made pages differ.
 */
export function Kpi({
  icon: Icon, label, value, sub, tone = "primary", emphasis, onClick, active, info, children, variant = "card", size = "md", go,
}: {
  /** the small icon before the label — optional on a `tonal` card, which sits inside a section that already has a title */
  icon?: React.ComponentType<{ className?: string }>
  /** `card` = white + shadow (headline) · `tonal` = grey tint, flat (secondary) */
  variant?: "card" | "tonal"
  /** `sm` = a quiet number (text-sm, regular weight) for a small card that sits UNDER something else (a child inside the family panel, owner 2026-11-20) — same structure, one step down the type scale */
  size?: "md" | "sm"
  label: React.ReactNode
  /** a number (abbreviated on phones), `kpiMoney(n)`, or any short node such as "38 / 41" */
  value: React.ReactNode
  /** one short fact under the number ("53 ครอบครัว") — one line, truncated */
  sub?: React.ReactNode
  tone?: KpiTone
  /** colour the number (and icon) in the tone's ink — for a count that needs attention (e.g. `emphasis={n > 0}`) */
  emphasis?: boolean
  /** a KPI that filters the list below (owner 2026-10-09) — click again to clear */
  onClick?: () => void
  active?: boolean
  /** the card OPENS something (a panel, another tab) rather than filtering the list — a small chevron at its right edge says so (owner 2026-11-20) */
  go?: boolean
  /** a note that used to be a bar above the list — an ⓘ at the card's right edge, read on hover */
  info?: React.ReactNode
  /** optional body text / content under the numbers */
  children?: React.ReactNode
}) {
  const Tag = onClick ? "button" : "div"
  const reserveSub = useContext(KpiLinesContext)
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick} aria-pressed={onClick ? !!active : undefined} data-card-shape=""
      className={cn("relative flex h-full w-full min-w-0 flex-col gap-1 px-3.5 text-left", size === "sm" ? "py-2" : variant === "tonal" ? "py-3" : "py-3 max-sm:min-h-24", go && onClick && "pr-8",
        variant === "tonal" ? "justify-start rounded-card-sm bg-muted/50 max-sm:rounded-none max-sm:bg-transparent max-sm:px-0" : "justify-start rounded-card-sm bg-card shadow-sm ring-1 ring-foreground/5 sm:min-w-40",
        onClick && (variant === "tonal" ? "transition hover:bg-muted" : "transition hover:ring-foreground/20"), active && (variant === "tonal" ? "bg-foreground/10 hover:bg-foreground/10" : "ring-2 ring-primary hover:ring-primary"))}>
      <p title={typeof label === "string" ? label : undefined} className={cn("flex min-w-0 items-center gap-1.5 text-xs leading-4 text-muted-foreground", emphasis && KPI_INK[tone])}>
        {Icon && <Icon className="size-3.5 shrink-0" />}<span className="truncate text-muted-foreground">{label}</span>
        {info && <InfoTip text={info} className="ml-auto -my-1" />}
      </p>
      <span className={cn("tabular-nums", size === "sm" ? "text-sm leading-5" : "text-2xl leading-tight font-semibold tracking-tight", variant === "tonal" && size === "md" && "max-sm:text-xl max-sm:font-medium", variant === "tonal" && !emphasis && "max-sm:text-foreground/80", emphasis && KPI_INK[tone])}>{typeof value === "number" ? <KpiNumber n={value} /> : value}</span>
      {/* the sub line: one fixed line (16px), there when this card OR any card of its group has a sub (see KpiGroup) */}
      {(sub !== undefined || reserveSub) ? <p className="h-4 min-w-0 truncate text-xs leading-4 text-muted-foreground">{sub}</p>
        /* owner 2026-12-23: on a phone every KPI cell is the same height on every page — a cell without a sub line (and without a body) keeps the line's room */
        : size === "md" && !children && variant === "card" && <p aria-hidden className="h-4 sm:hidden" />}
      {children && <div className="w-full text-sm">{children}</div>}
      {/* the card OPENS something: a small chevron, centred between the top and the bottom of the card */}
      {go && onClick && <ChevronRightIcon className="absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />}
    </Tag>
  )
}
