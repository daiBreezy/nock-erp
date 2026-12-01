"use client"

import { DotGridField } from "@/components/ui/dot-grid-field"
import { FluidField } from "@/components/ui/fluid-field"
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
/** on this dark card only the BAD signal is coloured (a rate under 40 %, ACI under 7); good is the plain theme-tinted white */
const tone = (r: number | null) => (r !== null && r < 0.4 ? "text-danger-soft" : "")

/** every figure answers a hover: what it is and what it is made of */
function Tip({ tip, children, className }: { tip: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <HoverCard>
      <HoverCardTrigger render={<div tabIndex={0} className={cn("cursor-default rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-current/40", className)} />}>{children}</HoverCardTrigger>
      <HoverCardContent side="bottom" align="start" className="w-auto min-w-56">{tip}</HoverCardContent>
    </HoverCard>
  )
}

/** the two that matter most: the big number on top (the same size and spot as the trend cards' number), its name and count UNDER it */
function Main({ label, value, valueClass, tip }: { label: string; value: string; valueClass?: string; tip: React.ReactNode }) {
  return (
    <Tip tip={tip} className="min-w-0 flex-1">
      <p className={cn("text-4xl font-light tabular-nums tracking-tight sm:text-5xl", valueClass)}>{value}</p>
      <p className="mt-1 truncate text-sm opacity-70">{label}</p>
    </Tip>
  )
}

/** the rest: the footer strip — a small number with its name under it, the same order as the big ones; `short` is the name when the card is narrow (the counts live in the hover) */
function Minor({ label, short, value, tip }: { label: string; short?: string; value: string; tip: React.ReactNode }) {
  return (
    <Tip tip={tip} className="min-w-0 py-0.5">
      <p className="text-base font-medium tabular-nums leading-tight">{value}</p>
      <p className="truncate text-xs opacity-70">{short ? <><span className="@sm:hidden">{short}</span><span className="hidden @sm:inline">{label}</span></> : label}</p>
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
    <div className={cn("perf-flow relative flex h-full min-h-44 flex-col overflow-hidden rounded-3xl shadow-sm ring-1 ring-current/10", className)}>
      {/* the same frame as the trend cards, on a dark gradient with light text: title row, the number right under it (top-aligned), then the footer strip behind a hairline */}
      {/* two background layers (owner 2026-12-01): the fluid field at the BOTTOM, the dashes that shy away from the cursor on TOP — both in the theme colour, behind the content */}
      <FluidField />
      <DotGridField />
      <div className="relative z-10 flex min-h-44 flex-1 flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="shrink-0 whitespace-nowrap text-base font-medium">My Performance</h3>
          <span className="truncate text-sm opacity-70">{nm(me.nickname)} · {tenureParts(m.since, today).filter(Boolean).join(" ")}</span>
        </div>
        <div className="flex items-start gap-6">
          <Main label="Conversion" value={fmtPct(conv)} valueClass={tone(conv)} tip={convTip(m)} />
          <Main label="ACI" value={m.aci.toFixed(1)} valueClass={m.aci < 7 ? "text-danger-soft" : ""}
            tip={<TipFacts title="Academic Improvement (ACI)" value={m.aci.toFixed(1)} rows={[{ label: tx("จำนวนคนที่ตอบ"), value: m.aciN }]} measure={tx("เฉลี่ยคะแนน NPS (0–10) ที่ผู้ปกครองให้")} />} />
        </div>
      </div>
      <div className="relative z-10 @container grid min-h-22 grid-flow-col auto-cols-fr content-center items-center gap-x-3 border-t border-current/15 px-5 py-3">
        <Minor label="Lead → Test/Trial" short="Lead→T/T" value={fmtPct(lead)} tip={leadTip(m)} />
        <Minor label="Referral" short="Ref" value={refs ? (Number.isInteger(refs) ? String(refs) : refs.toFixed(2)) : "—"}
          tip={<TipFacts title="Referral Enrollments" value={refs || "—"} measure={tx("ผู้ปกครองใหม่กรอก Ref ID ของผู้แนะนำตอนสมัคร")} />} />
        {teaches && <>
          <Minor label={tx("นักเรียน")} value={fmtNum(m.students)} tip={<TipFacts title={tx("นักเรียน")} value={fmtNum(m.students)} measure={tx("นักเรียนที่ครูสอนอยู่")} />} />
          <Minor label={tx("คอร์ส")} value={fmtNum(m.courses)} tip={<TipFacts title={tx("คอร์ส")} value={fmtNum(m.courses)} measure={tx("คอร์สที่ครูรับผิดชอบ")} />} />
          <Minor label="Churn" value={fmtNum(m.churned)}
            tip={<TipFacts title="Churn" value={fmtPct(churn)} rows={[{ label: tx("นักเรียนที่ออก"), value: m.churned }, { label: tx("นักเรียนทั้งหมด"), value: m.students }]} measure={tx("ออก ÷ นักเรียนทั้งหมด")} />} />
        </>}
      </div>
    </div>
  )
}
