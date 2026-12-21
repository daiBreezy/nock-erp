"use client"

import Link from "next/link"
import { useState } from "react"
import { ChevronRightIcon, SunIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SpanTip } from "@/components/app/span-tip"
import { HUE } from "@/components/app/tags"
import { PeriodImpactPanel, usePeriodImpact } from "@/components/settings/period-impact-panel"
import { daysBetween, fmtDate, toDateStr } from "@/domain/dates"
import { fmtSpan, fmtSpanFull } from "@/lib/span"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { periodCountdown, type CountdownTone, type PeriodCountdown } from "@/domain/rules/period-impact"
import { useNow } from "@/lib/hooks"
import { tx, nm } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

/** the current branch's upcoming Special Periods with their colour (owner 2026-11-25): gray 60–45 days · orange under 45 and not switched on · red under 30 */
export function usePeriodCountdown(opts?: { includeRunning?: boolean }): { items: PeriodCountdown[]; branchId: string } {
  const branchId = useStore((s) => s.branchId)
  const periods = useStore((s) => s.branches.find((b) => b.id === s.branchId)?.specialPeriods)
  const today = toDateStr(useNow(60_000))
  return { items: periodCountdown(periods, today, opts), branchId }
}

// owner 2026-11-25: gray / ORANGE / red countdown colours (the orange of "days already gone" in the date picker)
const TONE: Record<CountdownTone, { text: string; dot: string; chip: string }> = {
  gray: { text: "text-muted-foreground", dot: "bg-muted-foreground/60", chip: "bg-muted text-muted-foreground" },
  // eslint-disable-next-line no-restricted-syntax -- ds-exception: same orange
  orange: { text: "text-orange-600 dark:text-orange-400", dot: "bg-orange-500", chip: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200" },
  red: { text: "text-danger", dot: "bg-danger", chip: "bg-danger-soft text-danger" },
}

/** "Summer · เริ่มอีก 40 ว" — compact, the full words on hover */
export function CountdownLabel({ c }: { c: PeriodCountdown }) {
  return <>{nm(c.period.name)} · {c.running ? tx("กำลังอยู่ในช่วงนี้") : <SpanTip days={c.days} phrase="เริ่มอีก {0}" date={c.period.from} />}{c.opened ? "" : ` · ${tx("ยังไม่เปิด")}`}</>
}

/**
 * Dashboard › ต้องรู้ไว้ — one row per period. owner 2026-11-25: the Impact Center is serious and takes a long time to work through, so it lives here too: the row says how many
 * students it hits and how many families have not had the message yet, and opens the Impact Center right away.
 */
function CountdownRow({ c, branchId }: { c: PeriodCountdown; branchId: string }) {
  const [open, setOpen] = useState(false)
  const impact = usePeriodImpact(c.period, branchId)
  const students = useStore((s) => s.students)
  const sent = useStore((s) => s.periodSent ?? {})
  const unsent = new Set(impact.students.map((id) => students.find((x) => x.id === id)?.familyId).filter((f): f is string => !!f && !sent[`${c.period.id}|${f}`])).size
  return (
    <li>
      <Button variant="row" size="inline" type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left hover:bg-muted/60">
        <span className={cn("size-1.5 shrink-0 rounded-full", TONE[c.tone].dot)} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{tx("ช่วงพิเศษ")} <CountdownLabel c={c} /></span>
          {impact.students.length > 0 && <span className="block truncate text-xs text-muted-foreground">{tx("ผลกระทบ {0} คน", [impact.students.length])}{unsent > 0 ? ` · ${tx("ยังไม่ส่งข้อความ {0} บ้าน", [unsent])}` : ""}</span>}
        </span>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
      </Button>
      {open && <PeriodImpactPanel period={c.period} branchId={branchId} open onClose={() => setOpen(false)} />}
    </li>
  )
}

export function CountdownRows({ items, branchId }: { items: PeriodCountdown[]; branchId: string }) {
  return <>{items.map((c) => <CountdownRow key={c.period.id} c={c} branchId={branchId} />)}</>
}

/**
 * Calendar sub-header (owner 2026-12-21): compact — icon · "เริ่มใน 7 ว" (or "จบใน 12 ว" while it runs). The period's name,
 * the full wording and its dates are in the hover popup.
 */
export function CountdownPills({ items, branchId }: { items: PeriodCountdown[]; branchId: string }) {
  const today = toDateStr(useNow(60_000))
  return (
    <>
      {items.map((c) => {
        const phrase = c.running ? "จบใน {0}" : "เริ่มใน {0}"
        const n = c.running ? Math.max(0, daysBetween(today, c.period.to)) : c.days
        return (
          <HoverCard key={c.period.id}>
            <HoverCardTrigger render={<Link href={`/settings/branches/${branchId}`} className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", c.opened ? HUE.teal.chip : TONE[c.tone].chip)} />}>
              <SunIcon className="size-3" /> {tx(phrase, [fmtSpan(n)])}
            </HoverCardTrigger>
            <HoverCardContent side="top" align="start" className="w-auto max-w-64 px-3 py-2 text-xs">
              <span className="block font-medium">{nm(c.period.name)}</span>
              <span className="block">{tx(phrase, [fmtSpanFull(n)])}</span>
              <span className="block text-muted-foreground">{fmtDate(c.period.from, { weekday: true })} – {fmtDate(c.period.to, { weekday: true, year: true })}</span>
            </HoverCardContent>
          </HoverCard>
        )
      })}
    </>
  )
}
