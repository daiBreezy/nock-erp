"use client"

import { useState } from "react"
import { CheckIcon, MessageCircleIcon, MoreHorizontalIcon, PhoneCallIcon, PhoneIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/app/native-select"
import { Segmented } from "@/components/app/page-layout"
import { addDays, daysBetween, fmtDate, toDateStr } from "@/domain/dates"
import * as Loss from "@/domain/rules/loss"
import type { ContactChannel, ContactResult, Student } from "@/domain/types"
import { report } from "@/lib/feedback"
import { useNow } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { tx } from "@/lib/i18n"
import { PeriodNote } from "@/components/app/period-note"
import { Box, CapList } from "@/components/app/student-room"

const DAY_CHOICES = [1, 2, 3, 4, 5, 6, 7, 10, 14, 30]
const CHANNEL_ICON = { call: PhoneIcon, line: MessageCircleIcon, other: MoreHorizontalIcon } as const
const RESULTS_FOR: Record<ContactChannel, ContactResult[]> = {
  call: ["talked", "no_answer", "call_back", "wrong_number"],
  line: ["replied", "no_reply", "call_back", "wrong_number"],
  other: ["talked", "replied", "no_answer", "no_reply", "call_back", "wrong_number"],
}

function Chip({ on, onClick, children, tone }: { on: boolean; onClick: () => void; children: React.ReactNode; tone?: "red" | "green" }) {
  return (
    <Button variant="ghost" size="inline" type="button" aria-pressed={on} onClick={onClick}
      className={cn("rounded-full border px-3 py-1 text-xs", on ? (tone === "red" ? "border-danger bg-danger-soft/40 font-medium text-danger" : tone === "green" ? "border-success bg-success-soft/40 font-medium text-success" : "border-primary bg-primary/10 font-medium text-primary") : "border-border bg-background hover:bg-muted")}>
      {children}
    </Button>
  )
}

/**
 * Renewal check-in log (owner 2026-10-06, redesigned 2026-12-03) — shown on a student whose package is running low. A Box like the room's: the NEXT contact on top
 * ("ครั้งที่ N": pick the channel → then the result → note + the day to call back, with a countdown), the contacts so far under it (who · how · what came of it).
 * "ยืนยันไม่ต่อ" is no longer a button here — it is the แจ้งออก item in the panel's ⋯.
 */
export function RenewalFollowUpSection({ stu, canManage }: { stu: Student; canManage: boolean }) {
  const add = useStore((s) => s.addRenewalFollowUp)
  const staff = useStore((s) => s.staff)
  const today = toDateStr(useNow())
  const [channel, setChannel] = useState<ContactChannel | null>(null)
  const [result, setResult] = useState<ContactResult | null>(null)
  const [note, setNote] = useState("")
  // how the call-back day is set: in N days (dropdown) or a day picked by hand (date picker); the time of day is optional for both
  const [mode, setMode] = useState<"days" | "date">("days")
  const [days, setDays] = useState("")
  const [pickedDate, setPickedDate] = useState("")
  const [nextTryAt, setNextTryAt] = useState("")
  const reset = () => { setChannel(null); setResult(null); setNote(""); setMode("days"); setDays(""); setPickedDate(""); setNextTryAt("") }
  const all = stu.renewalFollowUps ?? []
  const list = [...all].reverse()
  const nextTryOn = mode === "days" ? (days ? addDays(today, Number(days)) : "") : pickedDate
  const save = () => {
    if (!channel || !result) return
    if (report(add(stu.id, { channel, result, note, nextTryOn: nextTryOn || undefined, nextTryAt: nextTryAt || undefined }), tx("บันทึกการติดตามแล้ว"))) reset()
  }
  const countdown = (d: string) => {
    const n = daysBetween(today, d)
    return n < 0 ? { text: tx("เลย {0} วัน", [-n]), cls: "text-danger-ink" } : n === 0 ? { text: tx("วันนี้"), cls: "text-warning-ink" } : { text: tx("อีก {0} วัน", [n]), cls: n <= 1 ? "text-warning-ink" : "text-muted-foreground" }
  }
  return (
    <Box icon={PhoneCallIcon} title="ติดตามการต่อคอร์ส">
      {canManage && (
        <div className="space-y-3 rounded-2xl bg-muted/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">{tx("บันทึกการติดต่อ ครั้งที่ {0}", [all.length + 1])}</p>
            {channel && !result && <Button size="xs" variant="ghost" onClick={reset}>{tx("ยกเลิก")}</Button>}
          </div>
          {/* labelled steps — each one appears after the one above is chosen */}
          <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-3">
            <span className="pt-1.5 text-xs text-muted-foreground">{tx("ติดต่อทาง")}</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(["call", "line", "other"] as ContactChannel[]).map((c) => {
                const Icon = CHANNEL_ICON[c]
                return <Chip key={c} on={channel === c} onClick={() => { setChannel(c); setResult(null) }}><span className="flex items-center gap-1"><Icon className="size-3.5" />{tx(Loss.CHANNEL_LABEL[c])}</span></Chip>
              })}
            </div>
            {channel && <>
              <span className="pt-1.5 text-xs text-muted-foreground">{tx("ผลลัพธ์")}</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {RESULTS_FOR[channel].map((r) => (
                  <Chip key={r} on={result === r} tone={Loss.REACHED.includes(r) ? "green" : "red"} onClick={() => setResult(r)}>{tx(Loss.RESULT_LABEL[r])}</Chip>
                ))}
              </div>
            </>}
            {result && <>
              <span className="pt-1.5 text-xs text-muted-foreground">{tx("โน้ต")}</span>
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tx("ได้คุยอะไร (ไม่บังคับ)")} className="h-8" />
              <span className="pt-1.5 text-xs text-muted-foreground">{tx("นัดติดต่อกลับ")}</span>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Segmented value={mode} onChange={(v) => setMode(v as "days" | "date")} options={[{ value: "days", label: tx("อีกกี่วัน") }, { value: "date", label: tx("เลือกวันเอง") }]} />
                  {mode === "days"
                    ? <NativeSelect className="h-8 w-28" value={days} onChange={(e) => setDays(e.target.value)} options={[{ value: "", label: tx("เลือกจำนวนวัน") }, ...DAY_CHOICES.map((n) => ({ value: String(n), label: tx("อีก {0} วัน", [n]) }))]} />
                    : <Input type="date" min={today} value={pickedDate} onChange={(e) => setPickedDate(e.target.value)} className="h-8 w-40" />}
                  <Input type="time" step={300} value={nextTryAt} disabled={!nextTryOn} aria-label={tx("เวลา")} onChange={(e) => setNextTryAt(e.target.value)} className="h-8 w-24" />
                </div>
                {nextTryOn && <p className={cn("text-xs font-medium", countdown(nextTryOn).cls)}>{fmtDate(nextTryOn, { weekday: true })}{nextTryAt && ` · ${nextTryAt}`} · {countdown(nextTryOn).text}</p>}
                <PeriodNote date={nextTryOn} className="w-full" />
              </div>
              <span />
              <div className="flex items-center gap-2"><Button size="sm" onClick={save}><CheckIcon /> {tx("บันทึก")}</Button><Button size="sm" variant="ghost" onClick={reset}>{tx("ยกเลิก")}</Button></div>
            </>}
          </div>
        </div>
      )}
      {list.length === 0 ? <p className="py-1 text-sm text-muted-foreground">{tx("ยังไม่มีบันทึกการติดตาม")}</p> : (
        <CapList items={list.map((f, i) => {
          const Icon = CHANNEL_ICON[f.channel]
          const who = staff.find((p) => p.id === f.by)?.nickname ?? "—"
          const cd = i === 0 && f.nextTryOn ? countdown(f.nextTryOn) : null
          return (
            <li key={f.id} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-start gap-2 py-2">
              <span className="pt-0.5 text-xs text-muted-foreground">{tx("ครั้งที่ {0}", [all.length - i])}</span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5"><Icon className="size-3.5 shrink-0 text-muted-foreground" /><span>{tx(Loss.CHANNEL_LABEL[f.channel])}</span>
                  <span className={cn("font-medium", Loss.REACHED.includes(f.result) ? "text-success-ink" : "text-danger-ink")}>{tx(Loss.RESULT_LABEL[f.result])}</span></span>
                <span className="block truncate text-xs text-muted-foreground">{tx("โดย {0}", [who])}{f.note && ` · ${f.note}`}</span>
              </span>
              <span className="text-right text-xs text-muted-foreground">
                <span className="block">{fmtDate(f.at.slice(0, 10))}</span>
                {cd && f.nextTryOn && <span className={cn("block font-medium", cd.cls)}>{tx("นัด {0}", [fmtDate(f.nextTryOn)])}{f.nextTryAt && ` ${f.nextTryAt}`} · {cd.text}</span>}
              </span>
            </li>
          )
        })} />
      )}
    </Box>
  )
}
