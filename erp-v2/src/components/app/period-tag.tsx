"use client"

import { createElement } from "react"
import { CalendarRangeIcon, CloudRainIcon, CloudSnowIcon, DropletsIcon, LeafIcon, SnowflakeIcon, SunIcon, TargetIcon, TentIcon, type LucideIcon } from "@/components/icons"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { tx, nm } from "@/lib/i18n"
import { useStore } from "@/store/store"
import type { ID, SpecialPeriod } from "@/domain/types"

/**
 * owner 2026-11-26 — a class / course made for a Special Period says so (its name beside the name) and the Classes / Courses lists filter by it.
 * `periodNameOf` finds the period by id across every branch; `usePeriodFilterOptions` is the "ช่วง" filter: all · regular · every special period · one period.
 */
export function usePeriods() {
  const branches = useStore((s) => s.branches)
  return branches.flatMap((b) => b.specialPeriods ?? []).filter((p, i, a) => a.findIndex((x) => x.id === p.id) === i)
}

/** owner 2026-12-03: the icons a Special Period can wear (picked in Settings › the period); `periodIcon` falls back to a sun for "Summer", else a calendar range */
export const PERIOD_ICONS: Record<string, { Icon: LucideIcon; label: string }> = {
  sun: { Icon: SunIcon, label: "Summer" }, snowflake: { Icon: SnowflakeIcon, label: "Winter" }, "cloud-rain": { Icon: CloudRainIcon, label: "Rainy" },
  "cloud-snow": { Icon: CloudSnowIcon, label: "Snowy" }, droplets: { Icon: DropletsIcon, label: "Songkran" }, leaf: { Icon: LeafIcon, label: "Autumn" },
  target: { Icon: TargetIcon, label: "Exam" }, tent: { Icon: TentIcon, label: "Camp" }, "calendar-range": { Icon: CalendarRangeIcon, label: "—" },
}
export const periodIcon = (p?: Pick<SpecialPeriod, "icon" | "name">): LucideIcon =>
  (p?.icon && PERIOD_ICONS[p.icon]?.Icon) || (/summer|ซัมเมอร์/i.test(p?.name ?? "") ? SunIcon : CalendarRangeIcon)

/** owner 2026-12-03: a plain icon (a sun for Summer, a calendar range for any other period) — the period's name opens on hover; no coloured pill beside the name */
export function PeriodTag({ periodId }: { periodId?: ID }) {
  const periods = usePeriods()
  if (!periodId) return null
  const per = periods.find((p) => p.id === periodId), name = per?.name
  return (
    <HoverCard>
      <HoverCardTrigger render={<span role="img" aria-label={name ?? tx("ช่วงพิเศษ")} className="inline-grid size-5 shrink-0 place-items-center text-special-ink" />}>{createElement(periodIcon(per), { className: "size-4" })}</HoverCardTrigger>
      <HoverCardContent className="w-auto text-xs">{tx("ช่วงพิเศษ")} · {name ?? "—"}</HoverCardContent>
    </HoverCard>
  )
}

/** the "ช่วงพิเศษ" column: icon + the period's name when the column is wide (left), the icon alone (centred, name on hover) when it is narrow; "—" for a regular course.
 *  Pair it with `align: "center", leftWhenWide: true` on the column so the header switches the same way. owner 2026-12-08 */
export function PeriodCell({ periodId }: { periodId?: ID }) {
  const periods = usePeriods()
  const per = periodId ? periods.find((p) => p.id === periodId) : undefined, name = per?.name
  return (
    <span className="@container/c block w-full">
      <span className="mx-auto flex w-fit max-w-full items-center justify-center gap-1.5 @min-[6.5rem]/c:w-full @min-[6.5rem]/c:justify-start">
        {!periodId ? <span className="text-muted-foreground">—</span> : (
          <HoverCard>
            <HoverCardTrigger render={<span className="inline-flex max-w-full items-center gap-1.5 text-special-ink" />}>
              {createElement(periodIcon(per), { className: "size-4 shrink-0" })}<span className="hidden truncate text-xs @min-[6.5rem]/c:inline">{name ?? "—"}</span>
            </HoverCardTrigger>
            <HoverCardContent className="w-auto text-xs">{tx("ช่วงพิเศษ")} · {name ?? "—"}</HoverCardContent>
          </HoverCard>
        )}
      </span>
    </span>
  )
}

export const matchesPeriod = (filter: string, periodId?: ID) => !filter || (filter === "regular" ? !periodId : filter === "special" ? !!periodId : periodId === filter)

export function usePeriodFilterOptions(usedIds: (ID | undefined)[]) {
  const periods = usePeriods()
  const used = new Set(usedIds.filter(Boolean) as ID[])
  return [
    { value: "regular", label: tx("ปกติ (ไม่ใช่ช่วงพิเศษ)") },
    { value: "special", label: tx("ช่วงพิเศษทั้งหมด") },
    ...periods.filter((p) => used.has(p.id)).map((p) => ({ value: p.id, label: nm(p.name) })),
  ]
}
