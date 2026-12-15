"use client"

import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import { TimeColumns } from "@/components/app/time-picker"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { InfoTip } from "@/components/app/info-tip"
import { InfoIcon, PencilIcon, PlusIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Pill } from "@/components/app/badges"
import { fmtDate, fmtDateTime, weekdayLong } from "@/domain/dates"
import { formLinkOf } from "@/domain/rules/inbox"
import { enrollFormReadiness } from "@/domain/rules/form-hub"
import type { CourseWish, EnrollSubmission, FormRequestMeta, FormSubmission, ID, Lead, LeadKid, Weekday } from "@/domain/types"
import { fetchEnrollSubmissions, fetchTokenStates, type LinkStateName } from "@/lib/forms"
import { FORM_LABEL, type SentLink } from "@/domain/rules/form-send"
import { report } from "@/lib/feedback"
import { tx } from "@/lib/i18n"
import { useStore } from "@/store/store"

export type { FormKind } from "@/domain/rules/form-send"
import type { FormKind } from "@/domain/rules/form-send"
import { PeriodNote } from "@/components/app/period-note"

/**
 * owner 2026-11-25 — ONE place for what we know about a Lead: the “ติดต่อ” step. Whatever new comes in (the parent answered in the chat, not in the form)
 * is put THERE — the guardian's phone and family details, each child's grade, the course they agreed, the days / times they like and the day they start.
 * The form steps (Test / Trial / Enroll) only send the form: they point back here with “ขาด N” and never hold a copy of the data.
 */

const FAMILY_KEYS = ["address", "location", "source", "pdpa", "tax"]

/** the ⓘ next to the send button: what the form brings back into the ERP */
export function ReturnsHint({ type }: { type: FormKind }) {
  const returns = type === "enroll"
    ? tx("ข้อมูลผู้ปกครอง · ที่อยู่ · ใบกำกับภาษี · PDPA → ครอบครัว · ข้อมูลนักเรียน · โรงเรียนเป้าหมาย → นักเรียน · สลิปโอนเงิน (หลายใบ แต่ละใบมี Ref ID) → ใบแจ้งหนี้ใน Billing")
    : tx("วัน-เวลาที่เลือก → ปฏิทิน (นัดหมาย) · ผลประเมิน → โน้ตนักเรียน")
  const hint = `${tx("ส่งแล้วจะได้กลับมา")}: ${returns}`
  return <span title={hint} aria-label={hint} className="text-muted-foreground"><InfoIcon className="size-3.5" /></span>
}

const FAMILY_SHORT: Record<string, string> = { address: "ที่อยู่", location: "หมุดบ้าน", source: "รู้จักเราจากไหน", pdpa: "PDPA", tax: "ใบกำกับภาษี" }

/** the guardian's card in the Contact step — a compact preview by default (what we have in one line, what is missing in another); “แก้ไข” → the phone and the way into the family file */
export function LeadParentCard({ lead, canEdit, onOpenFamily }: { lead: Lead; canEdit: boolean; onOpenFamily: () => void }) {
  const saveLead = useStore((s) => s.saveLead)
  const family = useStore((s) => s.families.find((f) => f.id === lead.familyId))
  const [editing, setEditing] = useState(false)
  const [phone, setPhone] = useState(lead.phone)
  const r = enrollFormReadiness(family ?? { parents: [] }, [])
  const rows = r.known.concat(r.missing).filter((x) => FAMILY_KEYS.includes(x.key))
  const have = [lead.phone.trim() && `${tx("โทร")} ${lead.phone.trim()}`, ...rows.filter((f) => f.have).map((f) => `${tx(FAMILY_SHORT[f.key] ?? f.label)}${f.value ? ` ${f.value}` : ""}`)].filter(Boolean) as string[]
  const missing = [!lead.phone.trim() && tx("เบอร์"), ...rows.filter((f) => !f.have).map((f) => tx(FAMILY_SHORT[f.key] ?? f.label))].filter(Boolean) as string[]
  const save = () => { if (phone.trim() !== lead.phone) { if (!report(saveLead({ ...lead, phone: phone.trim() }, { quick: true }), tx("บันทึกแล้ว"))) return } setEditing(false) }
  return (
    <section className="space-y-1 rounded-xl bg-muted/40 p-2.5">
      <div className="flex items-center gap-2">
        <p className="flex-1 text-sm font-semibold">{tx("ผู้ปกครอง")}</p>
        {canEdit && !editing && <Button size="xs" variant="ghost" type="button" onClick={() => { setPhone(lead.phone); setEditing(true) }}><PencilIcon /> {tx("แก้ไข")}</Button>}
      </div>
      {editing ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="flex-1 basis-32">{tx("เบอร์ผู้ปกครอง")}</span>
            <Input className="h-8 w-40" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08x-xxx-xxxx" aria-label={tx("เบอร์ผู้ปกครอง")} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button size="xs" variant="outline" type="button" onClick={onOpenFamily}>{tx("กรอกข้อมูลครอบครัว")}</Button>
            <span className="flex gap-2">
              <Button size="xs" variant="ghost" type="button" onClick={() => setEditing(false)}>{tx("ยกเลิก")}</Button>
              <Button size="xs" type="button" onClick={save}>{tx("บันทึก")}</Button>
            </span>
          </div>
        </>
      ) : (
        <>
          {have.length > 0 && <p className="text-xs">{have.join(" · ")}</p>}
          {missing.length > 0 && <p className="text-xs text-muted-foreground"><span className="text-warning-ink">{tx("ยังไม่มี")}</span> {missing.join(" · ")}</p>}
        </>
      )}
    </section>
  )
}

/** under each interested course of a child: the days / times the parent likes and the day they start — a new invoice starts with exactly this */
export function CourseWishEditor({ kid, courseId, disabled, onChange, startDate = true, bare = false, part }: { kid: LeadKid; courseId: ID; disabled: boolean; onChange: (w: CourseWish) => void; /** false = only the times (the Test / Trial send card); true = also the day they start (enrolling) */ startDate?: boolean; /** Test on the send row: no label, a tonal button — the row around it says what it is */ bare?: boolean; /** the send row shows the button on its own and the chips under the course: "chips" = only the chosen times · "button" = only the pick button */ part?: "chips" | "button" }) {
  const w = kid.wishes?.[courseId]
  // owner 2026-12-15: in the Test / Trial send card it reads top → bottom under the course: label, the times already added, then the day · time · + row
  // (side by side it wrapped unevenly in a narrow panel)
  if (!startDate) {
    return (
      <div className="space-y-1.5 text-xs">
        {!bare && (
          <span className="flex items-center gap-0.5 text-muted-foreground">
            {tx("เวลาที่ผู้ปกครองสนใจ")}
            <InfoTip title={tx("เวลาที่ผู้ปกครองสนใจ")} text={tx("วัน/เวลาที่ผู้ปกครองบอกว่าสะดวกให้ลูกมา\nใช้เลือกช่วงให้ผู้ปกครองเลือกในฟอร์ม Test / Trial\nใส่ได้หลายช่วง · ยังไม่ระบุก็ได้")} />
          </span>
        )}
        <SlotEditor tonal={bare} part={part} slots={w?.slots ?? []} disabled={disabled} onChange={(slots) => onChange({ ...w, slots })} />
      </div>
    )
  }
  // owner 2026-12-15: cramped + hard to read → a label column and a value column (same x on every course), nothing pre-filled that looks chosen,
  // "not set yet" said in words instead of a dashed icon
  return (
    <div className="mt-2.5 space-y-3 border-t pt-2.5 text-xs">
      <div className="space-y-1.5">
        <p className="flex items-center gap-0.5 font-medium text-muted-foreground">
          {tx("เวลาที่ผู้ปกครองสนใจ")}
          <InfoTip title={tx("เวลาที่ผู้ปกครองสนใจ")} text={tx("วัน/เวลาที่ผู้ปกครองบอกว่าสะดวกให้ลูกมา\nใช้เลือกช่วงให้ผู้ปกครองเลือกในฟอร์ม Test / Trial\nใส่ได้หลายช่วง · ยังไม่ระบุก็ได้")} />
        </p>
        <SlotEditor slots={w?.slots ?? []} disabled={disabled} onChange={(slots) => onChange({ ...w, slots })} />
      </div>
      {startDate && <div className="space-y-1.5">
        <p className="font-medium text-muted-foreground">{tx("วันเริ่มเรียน")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Input key={w?.startDate} className="h-8 w-40" type="date" disabled={disabled} defaultValue={w?.startDate ?? ""} aria-label={tx("วันเริ่มเรียน")}
            onChange={(e) => { if (e.target.value !== (w?.startDate ?? "")) onChange({ slots: w?.slots ?? [], startDate: e.target.value || undefined }) }} />
          {w?.startDate && <span className="text-muted-foreground">{fmtDate(w.startDate, { weekday: true })}</span>}
        </div>
        <PeriodNote date={w?.startDate} className="w-full" />
      </div>}
    </div>
  )
}

/** the weekly slots a parent likes for a course: chips, then "+ เพิ่ม" that opens one weekday / time picker (nothing is pre-filled on screen) */
function SlotEditor({ slots, disabled, onChange, tonal, part }: { tonal?: boolean; part?: "chips" | "button"; slots: { weekday: Weekday; start: string }[]; disabled: boolean; onChange: (s: { weekday: Weekday; start: string }[]) => void }) {
  const [open, setOpen] = useState(false)
  const [day, setDay] = useState<Weekday | null>(null)
  const [time, setTime] = useState("")
  // owner 2026-12-15: ONE button "เลือกช่วงเวลาที่ผู้ปกครองสะดวก" → one popup: the day on top, hours | minutes below, then add. Nothing is pre-chosen.
  const ready = day !== null && !!time && !slots.some((s) => s.weekday === day && s.start === time)
  const add = () => { if (ready) { onChange([...slots, { weekday: day, start: time }]); setDay(null); setTime(""); setOpen(false) } }
  return (
    <div className="flex flex-col items-start gap-2">
      {part !== "button" && slots.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {slots.map((s) => (
            <span key={`${s.weekday}-${s.start}`} className="inline-flex h-7 items-center gap-1 rounded-full bg-background pl-2.5 pr-1 text-xs ring-1 ring-foreground/10">
              {weekdayLong(s.weekday)} {s.start}
              {!disabled && <Button size="icon-xs" variant="ghost" type="button" className="size-5" aria-label={tx("เอาออก")} onClick={() => onChange(slots.filter((x) => x !== s))}><XIcon className="size-3" /></Button>}
            </span>
          ))}
        </div>
      )}
      {part !== "chips" && (!disabled || part === "button") && (
        <Popover open={open && !disabled} onOpenChange={setOpen}>
          <PopoverTrigger render={<Button variant={tonal ? "secondary" : "outline"} size="sm" type="button" disabled={disabled} />}><PlusIcon />{tx("เลือกเวลาที่สะดวก")}</PopoverTrigger>
          <PopoverContent align={tonal ? "end" : "start"} className="w-auto gap-2 p-3">
            {/* owner 2026-12-15: three panels side by side — day · hours · minutes */}
            <TimeColumns value={time} onChange={setTime} before={(
              <div>
                <p className="px-4 pt-1.5 text-left text-2xs font-medium text-muted-foreground">{tx("วัน")}</p>
                <div data-no-pan role="listbox" aria-label={tx("วัน")} className="w-28 p-1">
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <Button key={d} type="button" variant="ghost" size="inline" role="option" aria-selected={day === d} onClick={() => setDay(d as Weekday)}
                      className={cn("h-8 w-full justify-start rounded-xl px-3 text-sm font-normal", day === d && "bg-primary font-medium text-primary-foreground hover:bg-primary hover:text-primary-foreground")}>{weekdayLong(d)}</Button>
                  ))}
                </div>
              </div>
            )} />
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">{day !== null || time ? `${day !== null ? weekdayLong(day) : "—"} ${time || "--:--"}` : ""}</p>
              <Button type="button" size="sm" disabled={!ready} onClick={add}>{tx("เพิ่ม")}</Button>
            </div>
          </PopoverContent>
        </Popover>
      )}
      {part !== "button" && !slots.length && disabled && <p className="text-muted-foreground">{tx("ยังไม่ระบุ")}</p>}
    </div>
  )
}

/**
 * owner 2026-11-25: once a form is sent the step SAYS so — read from the chat (the request / link we sent), the answer sheets that came back and the
 * server's word on each link (waiting · answered · expired · cancelled). ALL kinds are read, because ONE live link per lead is the rule (`decideSend`).
 */
export function useSentForms(lead: Lead, type: FormKind, subs: FormSubmission[], subsReady = true) {
  const conversations = useStore((s) => s.conversations)
  const messages = useStore((s) => s.messages)
  const [enrollSubs, setEnrollSubs] = useState<EnrollSubmission[]>([])
  const [states, setStates] = useState<Record<string, LinkStateName> | null>(null)
  const convIds = new Set(conversations.filter((c) => c.leadId === lead.id || (lead.lineUserId && c.id === `line_${lead.lineUserId}`)).map((c) => c.id))
  const sent = messages.filter((m) => convIds.has(m.conversationId)).flatMap((m): { kind: FormKind; at: string; token: string; subjects: string[] }[] => {
    const l = formLinkOf(m)
    if (l?.form === "enroll") return [{ kind: "enroll", at: m.at, token: l.token, subjects: [] }]
    const meta = m.meta as FormRequestMeta | undefined
    return meta?.formKind === "form_request" ? [{ kind: meta.type, at: m.at, token: meta.token, subjects: meta.subjects }] : []
  }).sort((a, b) => b.at.localeCompare(a.at))
  const tokenKey = sent.map((x) => x.token).join(",")
  const refresh = () => {
    void fetchEnrollSubmissions().then(setEnrollSubs).catch(() => undefined)
    void fetchTokenStates(sent.map((x) => x.token)).then(setStates)
  }
  useEffect(() => { refresh() }, [tokenKey, messages.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const ready = subsReady && states !== null
  const withState = sent.map((it) => {
    const answered = it.kind === "enroll" ? enrollSubs.find((x) => x.token === it.token) : subs.find((x) => x.token === it.token)
    const state: LinkStateName = answered ? "answered" : (states?.[it.token] ?? "waiting")
    return { ...it, state, answer: answered?.status as "pending" | "approved" | "rejected" | undefined, enrollSub: it.kind === "enroll" ? (answered as EnrollSubmission | undefined) : undefined }
  })
  const links: SentLink[] = withState.map((x) => ({ token: x.token, kind: x.kind, sentAt: x.at, state: x.state }))
  const mine = withState.filter((x) => x.kind === type)
  // what to LIST: enroll → every one (nothing else shows them) · test / trial → only those still waiting (an answered form has its own card)
  const items = (type === "enroll" ? mine : mine.filter((x) => x.state === "waiting")).slice(0, 3)
  return { items, links, ready, everSent: mine.length > 0 || subs.some((x) => x.type === type), refresh }
}

export function SentForms({ type, items, onCancel }: { type: FormKind; items: ReturnType<typeof useSentForms>["items"]; onCancel?: (token: string) => void /* asks to cancel — the reason dialog lives with the caller */ }) {
  const cancelList = useStore((s) => s.formCancels)
  const cancels = new Map((cancelList ?? []).map((c) => [c.token, c]))
  if (!items.length) return null
  const label = tx(FORM_LABEL[type])
  const stateOf = (it: (typeof items)[number]): { tone: "blue" | "amber" | "green" | "gray"; text: string } => {
    if (it.state === "cancelled") return { tone: "gray", text: tx("ยกเลิกแล้ว") }
    if (it.state === "expired") return { tone: "gray", text: tx("หมดอายุ") }
    if (it.state === "waiting") return { tone: "blue", text: tx("ส่งแล้ว · รอผู้ปกครองกรอก") }
    // answered — an enroll with an invoice also says whether the pay slip came
    const sub = it.enrollSub
    const slip = sub?.invoiceId ? (sub.slips?.length ?? (sub.slip ? 1 : 0)) : null
    const slipText = slip === null ? "" : slip > 0 ? ` · ${tx("แนบสลิป {0} ใบ", [slip])}` : ` · ${tx("ยังไม่แนบสลิป")}`
    if (it.answer === "approved") return { tone: "green", text: tx("อนุมัติแล้ว") + slipText }
    if (it.answer === "rejected") return { tone: "gray", text: tx("ปิดแล้ว") }
    return { tone: "amber", text: tx("ผู้ปกครองกรอกแล้ว · รอตรวจ") + slipText }
  }
  return (
    <ul className="space-y-1">
      {items.map((it) => {
        const st = stateOf(it)
        return (
          <li key={it.token} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <Pill tone={st.tone}>{st.text}</Pill>
            <span>{label}{it.subjects.length > 0 && <span className="text-muted-foreground"> · {it.subjects.join(", ")}</span>}</span>
            <span className="text-muted-foreground">{fmtDateTime(it.at)}</span>
            {it.state === "cancelled" && cancels.get(it.token) && (
              <span className="text-muted-foreground">· {cancels.get(it.token)!.label}{cancels.get(it.token)!.remark ? ` — ${cancels.get(it.token)!.remark}` : ""}</span>
            )}
            {it.state === "waiting" && onCancel && (
              <Button size="xs" variant="ghost" type="button" className="ml-auto text-muted-foreground" onClick={() => onCancel(it.token)}>{tx("ยกเลิกลิงก์")}</Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
