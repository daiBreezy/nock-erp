"use client"

import { fmtNum, fmtPct } from "@/components/reports/charts"
import { mockTeacher, tenureParts } from "@/components/reports/teacher-performance"
import { pointsByTeacher } from "@/domain/rules/referral"
import type { Staff } from "@/domain/types"
import { nm, tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

const rate = (a: number, b: number) => (b ? a / b : null)
/** a rate's colour: 60 %+ good, under 40 % bad, otherwise plain — the same thresholds as the Teacher Performance table */
const tone = (r: number | null) => (r === null ? "" : r >= 0.6 ? "text-success-ink" : r < 0.4 ? "text-danger-ink" : "")

function Cell({ label, value, sub, valueClass }: { label: string; value: string; sub?: string; valueClass?: string }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-3xl font-light tabular-nums tracking-tight", valueClass)}>{value}</dd>
      <p className="h-4 truncate text-xs tabular-nums text-muted-foreground">{sub}</p>
    </div>
  )
}

/**
 * owner 2026-12-01 — "My Performance": the signed-in person's OWN figures only (never anyone else's), as numbers — no chart. The same figures as the Teacher Performance table in Reports
 * (⚠ MOCK there too: `mockTeacher` is stable per person until Dev wires the real fields). Plain numbers on a card, the same shell as the trend cards beside it.
 */
export function MyPerformance({ me, today, className }: { me: Staff; today: string; className?: string }) {
  const awards = useStore((s) => s.referralAwards)
  const m = mockTeacher(me, today)
  const refs = m.referrals + (pointsByTeacher(awards).get(me.id) ?? 0)
  const lead = rate(m.tests, m.leads), conv = rate(m.enrolled, m.tests), churn = rate(m.churned, m.students)
  return (
    <div className={cn("flex h-full min-h-44 flex-col gap-5 rounded-3xl bg-card p-5 shadow-sm ring-1 ring-foreground/5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-medium">My Performance</h3>
        <span className="truncate text-sm text-muted-foreground">{nm(me.nickname)} · {tx("อายุงาน")} {tenureParts(m.since, today).filter(Boolean).join(" ")}</span>
      </div>
      <dl className="grid flex-1 grid-cols-2 content-center gap-x-4 gap-y-5 @lg:grid-cols-4">
        <Cell label="Lead → Test/Trial" value={fmtPct(lead)} sub={`${m.tests}/${m.leads}`} valueClass={tone(lead)} />
        <Cell label="Conversion" value={fmtPct(conv)} sub={`${m.enrolled}/${m.tests}`} valueClass={tone(conv)} />
        <Cell label="ACI" value={m.aci.toFixed(1)} sub={`(${m.aciN})`} valueClass={m.aci >= 8.5 ? "text-success-ink" : m.aci < 7 ? "text-danger-ink" : ""} />
        <Cell label="Referral" value={refs ? (Number.isInteger(refs) ? String(refs) : refs.toFixed(2)) : "—"} />
        <Cell label={tx("นักเรียน")} value={fmtNum(m.students)} />
        <Cell label={tx("คอร์ส")} value={fmtNum(m.courses)} />
        <Cell label="Churn" value={fmtNum(m.churned)} sub={fmtPct(churn)} valueClass={(churn ?? 0) > 0.15 ? "text-danger-ink" : ""} />
      </dl>
    </div>
  )
}
