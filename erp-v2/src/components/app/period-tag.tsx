"use client"

import { CalendarRangeIcon, SunIcon } from "lucide-react"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { tx } from "@/lib/i18n"
import { useStore } from "@/store/store"
import type { ID } from "@/domain/types"

/**
 * owner 2026-11-26 — a class / course made for a Special Period says so (its name beside the name) and the Classes / Courses lists filter by it.
 * `periodNameOf` finds the period by id across every branch; `usePeriodFilterOptions` is the "ช่วง" filter: all · regular · every special period · one period.
 */
export function usePeriods() {
  const branches = useStore((s) => s.branches)
  return branches.flatMap((b) => b.specialPeriods ?? []).filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i)
}

/** owner 2026-12-03: a plain icon (a sun for Summer, a calendar range for any other period) — the period's name opens on hover; no coloured pill beside the name */
export function PeriodTag({ periodId }: { periodId?: ID }) {
  const periods = usePeriods()
  if (!periodId) return null
  const name = periods.find((p) => p.id === periodId)?.name
  const Icon = /summer|ซัมเมอร์/i.test(name ?? "") ? SunIcon : CalendarRangeIcon
  return (
    <HoverCard>
      <HoverCardTrigger render={<span role="img" aria-label={name ?? tx("ช่วงพิเศษ")} className="inline-grid size-5 shrink-0 place-items-center text-special-ink" />}><Icon className="size-4" /></HoverCardTrigger>
      <HoverCardContent className="w-auto text-xs">{tx("ช่วงพิเศษ")} · {name ?? "—"}</HoverCardContent>
    </HoverCard>
  )
}

/** the "ช่วงพิเศษ" column: the icon + the period's name, "—" for a regular course; sorts by the name (regular ones first) */
export function PeriodCell({ periodId }: { periodId?: ID }) {
  const periods = usePeriods()
  if (!periodId) return <span className="text-muted-foreground">—</span>
  const name = periods.find((p) => p.id === periodId)?.name
  const Icon = /summer|ซัมเมอร์/i.test(name ?? "") ? SunIcon : CalendarRangeIcon
  return <span className="inline-flex items-center gap-1.5 text-special-ink"><Icon className="size-4 shrink-0" /><span className="truncate text-xs">{name ?? "—"}</span></span>
}

export const matchesPeriod = (filter: string, periodId?: ID) => !filter || (filter === "regular" ? !periodId : filter === "special" ? !!periodId : periodId === filter)

export function usePeriodFilterOptions(usedIds: (ID | undefined)[]) {
  const periods = usePeriods()
  const used = new Set(usedIds.filter(Boolean) as ID[])
  return [
    { value: "regular", label: tx("ปกติ (ไม่ใช่ช่วงพิเศษ)") },
    { value: "special", label: tx("ช่วงพิเศษทั้งหมด") },
    ...periods.filter((p) => used.has(p.id)).map((p) => ({ value: p.id, label: p.name })),
  ]
}
