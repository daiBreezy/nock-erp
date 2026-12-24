"use client"

import { useState } from "react"
import { ClockIcon, FrownIcon, MehIcon, PhoneCallIcon, SmileIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/app/badges"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fmtDate } from "@/domain/dates"
import * as Survey from "@/domain/rules/survey"
import { tx } from "@/lib/i18n"
import { useStore } from "@/store/store"
import { cn } from "@/lib/utils"

const TONE = { promoter: "green", passive: "amber", detractor: "red" } as const
const GROUP = { promoter: "แนะนำ", passive: "เฉยๆ", detractor: "ไม่แนะนำ" } as const

/**
 * owner 2026-12-03: the guardian's NPS in the family header — how they see us right now. The chip is the latest ANSWERED score (a clock = this year's round is sent, not answered yet);
 * it opens the history: every round newest first, the latest round's reasons / what to improve / message, and whether the unhappy call-back was made.
 */
export function FamilyNps({ familyId }: { familyId: string }) {
  const [open, setOpen] = useState(false)
  const answered = useStore((s) => s.surveyResponses).filter((r) => r.familyId === familyId && Survey.isCurrent(r) && r.answers.nps !== null).sort((a, b) => b.year - a.year)
  const sent = useStore((s) => s.surveyCampaigns).filter((c) => c.recipients.some((r) => r.familyId === familyId)).sort((a, b) => b.year - a.year)
  const waiting = sent.find((c) => !answered.some((r) => r.campaignId === c.id))
  const pending = waiting && waiting.year >= (answered[0]?.year ?? 0) ? waiting : undefined
  const last = answered[0]
  if (!last && !pending) return null
  const n = last?.answers.nps ?? null, g = Survey.npsGroup(n)
  const late = last && Survey.isUnhappy(last.answers) && !last.followUp
  return (
    <>
      {/* owner 2026-12-03: plain text after a middle dot — a face for the group (smile · meh · frown), then the score; no frame */}
      <span aria-hidden>·</span>
      <Button type="button" variant="ghost" onClick={() => setOpen(true)} title={pending ? `${tx("ดูคะแนน NPS จากผู้ปกครอง")} · ${tx("ส่งแล้ว · ยังไม่ตอบ")}` : tx("ดูคะแนน NPS จากผู้ปกครอง")}
        className={cn("h-auto gap-1 rounded-sm px-1 py-0 text-xs font-normal hover:bg-transparent hover:underline", g === "promoter" && "text-success-ink", g === "passive" && "text-warning-ink", g === "detractor" && "text-danger-ink")}>
        {(() => { const Face = g === "promoter" ? SmileIcon : g === "detractor" ? FrownIcon : MehIcon; return <Face className="size-3" /> })()}
        <span className="tabular-nums">{n ?? "—"}</span>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto lg:max-w-lg">
          <DialogHeader><DialogTitle>{tx("NPS จากผู้ปกครอง")}</DialogTitle><DialogDescription>{tx("แนะนำ 9–10 · เฉยๆ 7–8 · ไม่แนะนำ 0–6")}</DialogDescription></DialogHeader>
          <ul className="divide-y text-sm">
            {pending && <li className="flex min-h-10 items-center justify-between gap-2 py-1"><span>{tx("ปี {0}", [pending.year + 543])}</span><span className="flex items-center gap-1 text-muted-foreground"><ClockIcon className="size-3.5" />{tx("ส่งแล้ว · ยังไม่ตอบ")}</span></li>}
            {answered.map((r) => { const gr = Survey.npsGroup(r.answers.nps)!; return (
              <li key={r.id} className="flex min-h-10 items-center justify-between gap-2 py-1"><span>{tx("ปี {0}", [r.year + 543])}<span className="ml-2 text-xs text-muted-foreground">{fmtDate(r.submittedAt.slice(0, 10))}</span></span><Pill tone={TONE[gr]}>{r.answers.nps} · {tx(GROUP[gr])}</Pill></li>
            ) })}
          </ul>
          {last && (
            <div className="space-y-3 border-t pt-4 text-sm">
              <p className="text-xs font-medium text-muted-foreground">{tx("ปี {0}", [last.year + 543])}</p>
              {last.answers.reasons.length > 0 && <div><p className="text-xs text-muted-foreground">{tx("เหตุผลที่ให้คะแนน")}</p><p>{last.answers.reasons.map((x) => x === "other" ? last.answers.reasonOther || tx(Survey.REASON_LABEL.other) : tx(Survey.REASON_LABEL[x])).join(" · ")}</p></div>}
              {last.answers.improve && <div><p className="text-xs text-muted-foreground">{tx("อยากให้ปรับปรุงมากที่สุด")}</p><p>{last.answers.improve === "other" ? last.answers.improveOther || tx(Survey.IMPROVE_LABEL.other) : tx(Survey.IMPROVE_LABEL[last.answers.improve])}</p></div>}
              {last.answers.message && <div><p className="text-xs text-muted-foreground">{tx("ข้อความถึงโรงเรียน")}</p><p>{last.answers.message}</p></div>}
              {Survey.isUnhappy(last.answers) && (
                <p className={cn("flex items-start gap-1.5 rounded-lg px-2 py-1.5", late ? "bg-danger-soft text-danger-ink" : "bg-muted text-muted-foreground")}>
                  <PhoneCallIcon className="mt-0.5 size-3.5 shrink-0" />
                  {last.followUp ? <span>{tx("โทรกลับแล้ว")} · {fmtDate(last.followUp.at.slice(0, 10))} · {last.followUp.note}</span> : <span>{tx("รอโทรกลับ")}</span>}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
