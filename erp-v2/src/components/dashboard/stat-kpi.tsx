"use client"

import type { LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * owner 2026-12-01 — the small cards of the top row, in the FINANCE card's type: the card's name (icon + small label) on top, the number big under it, a short line under the number.
 * They stand tall beside the finance card (one column each, left → right) and take the row's height. Numbers only — no chart.
 */
export function StatKpi({ icon: Icon, title, value, note, footer, className }: { icon: LucideIcon; title: string; value: React.ReactNode; note?: React.ReactNode
  /** details under a hairline at the card's bottom (like the finance card's three columns) */
  footer?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("relative flex h-full min-w-0 flex-col gap-4 rounded-[1.125rem] bg-card p-5 shadow-sm ring-1 ring-foreground/5 max-sm:rounded-none max-sm:bg-transparent max-sm:shadow-none max-sm:ring-0 max-sm:px-0 max-sm:py-5", className)}>
      <p className="flex items-center gap-1.5 text-xs leading-4 text-muted-foreground"><Icon className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{title}</span></p>
      <div className="min-w-0">
        <p className="text-3xl leading-tight font-semibold tracking-tight tabular-nums">{value}</p>
        {note && <p className="mt-1 truncate text-sm text-muted-foreground">{note}</p>}
      </div>
      {footer && <div className="@container mt-auto border-t pt-3">{footer}</div>}
    </div>
  )
}

/** the card's detail strip: small numbers left → right, each with its name under it (and a coloured dot when the colour means something). `warn` = a number that needs doing, in the warning ink when above 0. */
export function StatColumns({ items }: { items: { key: string; label: string; value: number; /** a Tailwind background class for the dot */ dot?: string; warn?: boolean }[] }) {
  // owner 2026-12-15: in a NARROW card (container query, not the screen) ONE row per item (name left, number right) — three narrow columns cut every name; from sm up the three columns
  return (
    <ul className="flex flex-col gap-2 @[14rem]:grid @[14rem]:grid-cols-3 @[14rem]:gap-x-3 @[14rem]:gap-y-0">
      {items.map((it) => (
        <li key={it.key} className="flex min-w-0 flex-row-reverse items-center justify-between gap-3 @[14rem]:block">
          <p className={cn("shrink-0 text-base leading-tight font-medium tabular-nums @[14rem]:text-lg", it.warn && it.value > 0 && "text-warning-ink")}>{it.value}</p>
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-muted-foreground @[14rem]:mt-0.5 @[14rem]:flex-none @[14rem]:text-xs">
            {it.dot && <span className={cn("size-1.5 shrink-0 rounded-full", it.dot)} />}
            <span className="truncate">{it.label}</span>
          </p>
        </li>
      ))}
    </ul>
  )
}
