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
  const realPct = Math.round((goal.ytd / goal.yearTarget) * 100) // can pass 100 — the BAR stops at full, the number does not
  const pct = Math.min(100, realPct)
  const behind = !goal.reached && goal.ytd < goal.yearTarget * elapsed
  const monthOk = goal.monthGot >= goal.monthShare
  const adjusted = goal.monthShare !== goal.flatMonth
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center gap-2 text-xs">
        <span className="flex shrink-0 items-center gap-1 whitespace-nowrap font-medium">{tx("เป้าปี {0}", [year + 543])}
          <InfoTip title={tx("เป้ารายรับปี {0}", [year + 543])} text={
            <div className="space-y-2.5">
              <TipRows rows={[
                { label: tx("เป้าทั้งปี"), value: fmt(goal.yearTarget) },
                { label: tx("ได้แล้วทั้งปี"), value: `${fmt(goal.ytd)} · ${realPct}%` },
                { label: goal.reached ? tx("ทะลุเป้า") : tx("เหลืออีก"), value: fmt(goal.reached ? goal.ytd - goal.yearTarget : goal.yearLeft) },
              ]} />
              <div className="border-t pt-2.5"><TipRows rows={[
                { label: tx("เดือนนี้ได้แล้ว"), value: fmt(goal.monthGot) },
                { label: tx("เดือนนี้ควรได้"), value: fmt(goal.monthShare) },
                { label: tx("เดือนถัดไปต้องได้เฉลี่ย"), value: goal.monthsLeft > 1 ? fmt(goal.nextNeed) : "–" },
              ]} /></div>
              <div className="space-y-1 border-t pt-2.5 text-muted-foreground">
                <p>{tx("เป้าทั้งปี = ปีก่อน {0} + {1}%", [fmt(goal.lastYear), goal.growthPct])}</p>
                <p>{tx("ส่วนเฉลี่ยต่อเดือน = {0} ÷ 12 = {1}", [fmt(goal.yearTarget), fmt(goal.flatMonth)])}</p>
                <p>{adjusted ? tx("เดือนนี้ปรับเหลือ {0} เพราะเดือนก่อนๆ ได้เกิน/ขาดไปแล้ว", [fmt(goal.monthShare)]) : tx("เดือนไหนได้เกินหรือขาด ส่วนของเดือนถัดไปจะปรับตามอัตโนมัติ")}</p>
              </div>
            </div>} /></span>
        <span className="ml-auto truncate whitespace-nowrap tabular-nums text-muted-foreground">{fmt(goal.ytd)} / {fmt(goal.yearTarget)} · {realPct}%</span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", goal.reached ? "bg-success" : behind ? "bg-warning" : "bg-primary")} style={{ width: `${pct}%` }} />
        <div aria-hidden className="absolute inset-y-0 w-0.5 bg-foreground/50" style={{ left: `${Math.min(100, elapsed * 100)}%` }} />
      </div>
      <div className="flex flex-wrap justify-between gap-x-3 text-xs tabular-nums">
        <span className={goal.reached ? "font-medium text-success-ink" : "text-muted-foreground"}>{goal.reached ? tx("ทะลุเป้าปีแล้ว +{0}", [fmt(goal.ytd - goal.yearTarget)]) : tx("เหลืออีก {0} ถึงเป้าปี", [fmt(goal.yearLeft)])}</span>
        <span className={monthOk ? "font-medium text-success-ink" : "text-muted-foreground"}>{tx("เดือนนี้")} {fmt(goal.monthGot)} / {fmt(goal.monthShare)}</span>
      </div>
    </div>
  )
}
