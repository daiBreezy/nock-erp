"use client"

import { fmtNum, fmtPct } from "@/components/reports/charts"
import { TipFacts } from "@/components/app/info-tip"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { convTip, leadTip, mockTeacher, tenureParts } from "@/components/reports/teacher-performance"
import { pointsByTeacher } from "@/domain/rules/referral"
import type { Staff } from "@/domain/types"
import { nm, tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

const rate = (a: number, b: number) => (b ? a / b : null)
/** a rate's colour: 60 %+ good, under 40 % bad, otherwise plain — the same thresholds as the Teacher Performance table */
const tone = (r: number | null) => (r === null ? "" : r >= 0.6 ? "text-success-ink" : r < 0.4 ? "text-danger-ink" : "")

/** every figure answers a hover: what it is and what it is made of */
function Tip({ tip, children, className }: { tip: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <HoverCard>
      <HoverCardTrigger render={<div tabIndex={0} className={cn("cursor-default rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/40", className)} />}>{children}</HoverCardTrigger>
      <HoverCardContent side="bottom" align="start" className="w-auto min-w-56">{tip}</HoverCardContent>
    </HoverCard>
  )
}

/** the two that matter most: a big number */
function Main({ label, value, sub, valueClass, tip }: { label: string; value: string; sub?: string; valueClass?: string; tip: React.ReactNode }) {
  return (
    <Tip tip={tip} className="min-w-0 flex-1">
      <p className="truncate text-sm text-muted-foreground">{label}</p>
      <p className={cn("text-5xl font-light tabular-nums tracking-tight", valueClass)}>{value}</p>
      <p className="h-5 truncate text-sm tabular-nums text-muted-foreground">{sub}</p>
    </Tip>
  )
}

/** the rest: quiet, one small line each — small enough that a role without some of them looks the same */
function Minor({ label, value, sub, tip }: { label: string; value: string; sub?: string; tip: React.ReactNode }) {
  return (
    <Tip tip={tip} className="px-1 py-0.5">
      <span className="text-xs text-muted-foreground">{label} </span>
      <span className="text-sm font-medium tabular-nums">{value}</span>
      {sub && <span className="text-xs tabular-nums text-muted-foreground"> {sub}</span>}
    </Tip>
  )
}

/**
 * owner 2026-12-01 — "My Performance": the signed-in person's OWN figures only (never anyone else's), as numbers — no chart, on a slowly drifting warm gradient. Two lead the card
 * (Conversion, ACI — big); the others are small, quiet lines, and the student / course / churn ones show only for a TEACHER (other roles do not have them). Every figure has a hover.
 * ⚠ MOCK, like the Teacher Performance table in Reports (`mockTeacher`, stable per person) until Dev wires the real fields.
 */
export function MyPerformance({ me, today, className }: { me: Staff; today: string; className?: string }) {
  const awards = useStore((s) => s.referralAwards)
  const m = mockTeacher(me, today)
  const refs = m.referrals + (pointsByTeacher(awards).get(me.id) ?? 0)
  const lead = rate(m.tests, m.leads), conv = rate(m.enrolled, m.tests), churn = rate(m.churned, m.students)
  const teaches = me.roles.includes("teacher")
  return (
    <div className={cn("perf-flow flex h-full min-h-44 flex-col gap-4 rounded-3xl p-5 shadow-sm ring-1 ring-foreground/5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-medium">My Performance</h3>
        <span className="truncate text-sm text-muted-foreground">{nm(me.nickname)} · {tx("อายุงาน")} {tenureParts(m.since, today).filter(Boolean).join(" ")}</span>
      </div>
      <div className="flex flex-1 items-center gap-6">
        <Main label="Conversion" value={fmtPct(conv)} sub={`${m.enrolled}/${m.tests}`} valueClass={tone(conv)} tip={convTip(m)} />
        <Main label="ACI" value={m.aci.toFixed(1)} sub={`(${m.aciN})`} valueClass={m.aci >= 8.5 ? "text-success-ink" : m.aci < 7 ? "text-danger-ink" : ""}
          tip={<TipFacts title="Academic Improvement (ACI)" value={m.aci.toFixed(1)} rows={[{ label: tx("จำนวนคนที่ตอบ"), value: m.aciN }]} measure={tx("เฉลี่ยคะแนน NPS (0–10) ที่ผู้ปกครองให้")} />} />
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-foreground/10 pt-3">
        <Minor label="Lead → Test/Trial" value={fmtPct(lead)} sub={`${m.tests}/${m.leads}`} tip={leadTip(m)} />
        <Minor label="Referral" value={refs ? (Number.isInteger(refs) ? String(refs) : refs.toFixed(2)) : "—"}
          tip={<TipFacts title="Referral Enrollments" value={refs || "—"} measure={tx("ผู้ปกครองใหม่กรอก Ref ID ของผู้แนะนำตอนสมัคร")} />} />
        {teaches && <>
          <Minor label={tx("นักเรียน")} value={fmtNum(m.students)} tip={<TipFacts title={tx("นักเรียน")} value={fmtNum(m.students)} measure={tx("นักเรียนที่ครูสอนอยู่")} />} />
          <Minor label={tx("คอร์ส")} value={fmtNum(m.courses)} tip={<TipFacts title={tx("คอร์ส")} value={fmtNum(m.courses)} measure={tx("คอร์สที่ครูรับผิดชอบ")} />} />
          <Minor label="Churn" value={fmtNum(m.churned)} sub={fmtPct(churn)}
            tip={<TipFacts title="Churn" value={fmtPct(churn)} rows={[{ label: tx("นักเรียนที่ออก"), value: m.churned }, { label: tx("นักเรียนทั้งหมด"), value: m.students }]} measure={tx("ออก ÷ นักเรียนทั้งหมด")} />} />
        </>}
      </div>
    </div>
  )
}
