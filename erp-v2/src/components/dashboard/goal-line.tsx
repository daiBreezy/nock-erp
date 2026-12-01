"use client"

import { InfoTip } from "@/components/app/info-tip"
import { TipRows } from "@/components/app/kpi-visuals"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { revenueGoal } from "@/domain/rules/kpi-series"

type Goal = ReturnType<typeof revenueGoal>

/**
 * owner 2026-12-01 — "is the money coming in as it should, and how much is left to reach the goal?" Year goal = last year + growth %, the rest spread over the months left
 * (a month that beats its share lowers what the later ones must bring). One line to sit under a revenue card: a bar with a "should be here today" tick, what is left for the
 * year and for this month; the full breakdown is in the ⓘ. It is a YEAR figure — it does not follow the card's 7/30/90-day filter, so it is labelled "เป้าปี".
 */
export function GoalLine({ goal, year, fmt, elapsed, className }: { goal: Goal; year: number; fmt: (n: number) => string; /** 0..1 — how far into the year today is */ elapsed: number; className?: string }) {
  if (!goal.hasBase) return <div className={cn("text-xs text-muted-foreground", className)}>{tx("เป้าปี: ยังไม่มีรายรับปีก่อน จึงยังตั้งเป้าไม่ได้")}</div>
  const pct = Math.min(100, (goal.ytd / goal.yearTarget) * 100)
  const behind = !goal.reached && goal.ytd < goal.yearTarget * elapsed
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center gap-2 text-xs">
        <span className="flex items-center gap-1 font-medium">{tx("เป้าปี {0}", [year + 543])}
          <InfoTip title={tx("เป้ารายรับปี {0}", [year + 543])} text={
            <TipRows rows={[
              { label: tx("ปีก่อน"), value: fmt(goal.lastYear) },
              { label: tx("เป้าปีนี้ (+{0}%)", [goal.growthPct]), value: fmt(goal.yearTarget) },
              { label: tx("ได้แล้ว"), value: `${fmt(goal.ytd)} (${Math.round(pct)}%)` },
              { label: tx("ส่วนเฉลี่ยตายตัวต่อเดือน"), value: fmt(goal.flatMonth) },
              { label: tx("เดือนนี้ควรได้"), value: fmt(goal.monthNeed) },
              { label: tx("เดือนนี้ได้แล้ว"), value: fmt(goal.monthGot) },
              { label: tx("เดือนถัดไปต้องได้เฉลี่ย"), value: goal.monthsLeft > 1 ? fmt(goal.nextNeed) : "–" },
            ]} />} /></span>
        <span className="ml-auto tabular-nums text-muted-foreground">{fmt(goal.ytd)} / {fmt(goal.yearTarget)}</span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", goal.reached ? "bg-success" : behind ? "bg-warning" : "bg-primary")} style={{ width: `${pct}%` }} />
        <div aria-hidden className="absolute inset-y-0 w-0.5 bg-foreground/50" style={{ left: `${Math.min(100, elapsed * 100)}%` }} />
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 text-xs tabular-nums">
        <span className={goal.reached ? "font-medium text-success-ink" : "text-muted-foreground"}>{goal.reached ? tx("ทะลุเป้าปีแล้ว +{0}", [fmt(goal.ytd - goal.yearTarget)]) : tx("เหลืออีก {0} ถึงเป้าปี", [fmt(goal.yearLeft)])}</span>
        <span className={goal.monthLeft === 0 ? "font-medium text-success-ink" : "text-muted-foreground"}>{goal.monthLeft === 0 ? tx("เดือนนี้ครบส่วนแล้ว") : tx("เดือนนี้เหลืออีก {0}", [fmt(goal.monthLeft)])}</span>
      </div>
    </div>
  )
}
