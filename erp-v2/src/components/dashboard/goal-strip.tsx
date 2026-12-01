"use client"

import { InfoTip } from "@/components/app/info-tip"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { revenueGoal } from "@/domain/rules/kpi-series"

type Goal = ReturnType<typeof revenueGoal>

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: React.ReactNode; tone?: "good" | "warn" }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-muted-foreground">{tx(label)}</div>
      <div className={cn("text-xl font-semibold tabular-nums", tone === "good" && "text-success-ink", tone === "warn" && "text-warning-ink")}>{value}</div>
      {sub && <div className="text-xs text-muted-foreground tabular-nums">{sub}</div>}
    </div>
  )
}

/**
 * owner 2026-12-01 — "is the money coming in as it should, and how much is left to reach the goal?" Year goal = last year + growth %, the rest spread over the months left
 * (a month that beats its share lowers what the later ones must bring). Shows the year bar with a "where we should be by today" tick, then this month's share.
 */
export function GoalStrip({ goal, year, fmt, elapsed, className }: { goal: Goal; year: number; fmt: (n: number) => string; /** 0..1 — how far into the year today is */ elapsed: number; className?: string }) {
  if (!goal.hasBase) {
    return <div className={cn("rounded-3xl bg-card p-5 text-sm text-muted-foreground shadow-sm ring-1 ring-foreground/5", className)}>{tx("ยังไม่มีรายรับของปีก่อน จึงยังตั้งเป้าปี {0} ไม่ได้", [year + 543])}</div>
  }
  const pct = Math.min(100, (goal.ytd / goal.yearTarget) * 100)
  const behind = !goal.reached && goal.ytd < goal.yearTarget * elapsed
  return (
    <div className={cn("space-y-4 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="flex items-center gap-1 text-base font-medium">{tx("เป้ารายรับปี {0}", [year + 543])}
          <InfoTip text={tx("เป้าปีนี้ = รายรับปีก่อน + {0}% · เอาที่ได้แล้วหักออก แล้วหารเฉลี่ยให้เดือนที่เหลือ (รวมเดือนนี้) · เดือนไหนได้เกินส่วนของตัวเอง เดือนต่อไปจะต้องการน้อยลง ถ้าได้ขาด เดือนต่อไปต้องการมากขึ้น", [goal.growthPct])} /></h3>
        <span className="text-xs text-muted-foreground tabular-nums">{tx("ปีก่อน {0} + {1}% = {2}", [fmt(goal.lastYear), goal.growthPct, fmt(goal.yearTarget)])}</span>
      </div>
      <div className="space-y-1.5">
        <div className="relative h-3 overflow-hidden rounded-full bg-muted">
          <div className={cn("h-full rounded-full", goal.reached ? "bg-success" : behind ? "bg-warning" : "bg-primary")} style={{ width: `${pct}%` }} />
          {/* where we should be by today if the year were flat */}
          <div aria-hidden className="absolute inset-y-0 w-0.5 bg-foreground/50" style={{ left: `${Math.min(100, elapsed * 100)}%` }} />
        </div>
        <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
          <span>{tx("ได้แล้ว {0} ({1}%)", [fmt(goal.ytd), Math.round((goal.ytd / goal.yearTarget) * 100)])}</span>
          <span>{tx("ขีด = ควรอยู่ตรงนี้ ณ วันนี้")}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-4">
        <Stat label={goal.reached ? "ทะลุเป้าปีแล้ว" : "เหลืออีกถึงเป้าปี"} value={goal.reached ? `+${fmt(goal.ytd - goal.yearTarget)}` : fmt(goal.yearLeft)} tone={goal.reached ? "good" : undefined} />
        <Stat label="เดือนนี้ควรได้" value={fmt(goal.monthNeed)} sub={tx("ส่วนเฉลี่ยตายตัว {0}", [fmt(goal.flatMonth)])} />
        <Stat label="เดือนนี้ได้แล้ว" value={fmt(goal.monthGot)} tone={goal.monthLeft === 0 ? "good" : undefined} sub={goal.monthLeft === 0 ? tx("ครบส่วนของเดือนแล้ว") : tx("เหลืออีก {0}", [fmt(goal.monthLeft)])} />
        <Stat label="เดือนถัดไปต้องได้เฉลี่ย" value={goal.monthsLeft > 1 ? fmt(goal.nextNeed) : "–"} sub={goal.monthsLeft > 1 ? tx("อีก {0} เดือน", [goal.monthsLeft - 1]) : undefined} tone={goal.nextNeed < goal.monthNeed ? "good" : undefined} />
      </div>
    </div>
  )
}
