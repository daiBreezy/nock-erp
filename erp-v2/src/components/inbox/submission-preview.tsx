"use client"

import { Fragment, useEffect, useState } from "react"
import { ArrowLeftIcon, CheckIcon, ChevronDownIcon, LanguagesIcon, PencilIcon, TriangleAlertIcon, XIcon } from "@/components/icons"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Checkbox } from "@/components/ui/checkbox"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fmtDate, fmtDateTime } from "@/domain/dates"
import { LEAD_SOURCE_LABEL } from "@/domain/rules/crm"
import { BUS_USE_LABEL, GENDER_LABEL, PDPA_LABEL } from "@/domain/rules/people"
import { FORM_TYPE_LABEL } from "@/domain/rules/forms"
import type { FormSubmission } from "@/domain/types"
import { report } from "@/lib/feedback"
import { tx } from "@/lib/i18n"


/**
 * owner 2026-11-20: "Preview Form" on the approval card — everything the parent filled in, laid out in the same groups as the form they saw
 * (name · general · contact · address · …), read only. The card itself only shows the gist; this is the whole answer sheet.
 */
/** owner 2026-12-15: อนุมัติ / ปฏิเสธ no longer decide on the spot — they open a second step with the parent's text (a real text field, editable);
 *  only "ยืนยัน…" there does the booking AND sends that text. Closing the dialog before it changes nothing. */
export type DecisionCompose = {
  approveText: string; approveTextSolo?: string; rejectText: string; noLine: boolean
  /** the language this parent reads (Liclass = ja, NockAcademy = th) */
  lang: "th" | "ja"
  /** brothers/sisters on the same form: one text covers them all */
  mates?: number
  /** the chat has no Lead yet — rejecting may keep the answers as one */
  noLead?: boolean
}
export type DecisionOpts = { withGroup: boolean; createLead: boolean }
export function SubmissionPreviewDialog({ sub, onClose, editable = false, onSaved, compose, onDecide, approveBusy, approveBlocked, approveLabel = "อนุมัติ" }: {
  sub: FormSubmission; onClose: () => void; editable?: boolean; onSaved?: () => void
  /** `approveBlocked` = why it can't be approved yet; onDecide returns true when it went through (the dialog closes then) */
  compose?: DecisionCompose; onDecide?: (decision: "approve" | "reject", text: string, opts: DecisionOpts) => Promise<boolean>
  approveBusy?: boolean; approveBlocked?: string; approveLabel?: string
}) {
  const [editing, setEditing] = useState(false)
  const [stage, setStage] = useState<"view" | "approve" | "reject">("view")
  const [text, setText] = useState("")
  const [withGroup, setWithGroup] = useState(true)
  const [createLead, setCreateLead] = useState(true)
  const [working, setWorking] = useState(false)
  // owner 2026-12-15: the translate button lives INSIDE the text field — one button, arrow = choose Thai / English / Japanese; the field's text becomes the
  // translation, and "ภาษาเดิม" brings the original text back. Typing by hand makes the current text the new original.
  const [view, setView] = useState<null | "th" | "en" | "ja">(null)
  const [original, setOriginal] = useState<string | null>(null)
  const [translating, setTranslating] = useState<null | "th" | "en" | "ja">(null)
  const pickView = async (to: null | "th" | "en" | "ja") => {
    if (to === null) { if (original !== null) setText(original); setOriginal(null); setView(null); return }
    const base = original ?? text
    if (!base.trim()) return
    setTranslating(to)
    try {
      const r = await fetch("/api/ai/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: base, to }) }).then((x) => x.json() as Promise<{ ok: boolean; text?: string; error?: string }>)
      if (r.ok && r.text) { setOriginal(base); setView(to); setText(r.text) } else report({ ok: false, error: r.error ?? tx("แปลไม่สำเร็จ") }, "")
    } catch { report({ ok: false, error: tx("แปลไม่สำเร็จ") }, "") } finally { setTranslating(null) }
  }
  const open = (d: "approve" | "reject") => { setOriginal(null); setView(null); setText(d === "approve" ? compose?.approveText ?? "" : compose?.rejectText ?? ""); setStage(d) }
  if (stage !== "view" && compose && onDecide) {
    const approving = stage === "approve"
    const confirm = async () => {
      setWorking(true)
      try { if (await onDecide(stage, text.trim(), { withGroup: approving && !!compose.mates && withGroup, createLead: !approving && !!compose.noLead && createLead })) onClose() } finally { setWorking(false) }
    }
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="flex max-h-[92vh] flex-col gap-0 p-0 lg:max-w-lg">
          <DialogHeader className="border-b px-5 pb-3 pt-5">
            <DialogTitle>{approving ? tx("ข้อความยืนยันนัดถึงผู้ปกครอง") : tx("ข้อความแจ้งผู้ปกครอง — ปฏิเสธ")}</DialogTitle>
            <DialogDescription>{approving ? tx("ตรวจและแก้ข้อความได้ — กดยืนยันแล้วจะสร้างคาบเรียนและส่งข้อความนี้ทันที") : tx("ตรวจและแก้ข้อความได้ — กดยืนยันแล้วจะปฏิเสธฟอร์มและส่งข้อความนี้ทันที")}</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 group-data-[side=bottom]/dlg:px-0 py-3">
            {compose.noLine && <p className="flex items-start gap-2 rounded-xl bg-warning-soft/60 p-3 text-xs text-warning-ink"><TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />{tx("ผู้ปกครองยังไม่ผูก LINE — ส่งข้อความไม่ได้ ยืนยันแล้วระบบจะทำเฉพาะขั้นตอนอนุมัติ/ปฏิเสธ")}</p>}
            <div className="relative">
              <Textarea value={text} onChange={(e) => { setText(e.target.value); setOriginal(null); setView(null) }} rows={9} className="min-h-52 pb-10 text-sm" disabled={compose.noLine} aria-label={tx("ข้อความถึงผู้ปกครอง")} />
              {!compose.noLine && (
                <div className="absolute right-2 bottom-2 flex items-center gap-1">
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button type="button" size="xs" variant="ghost" className="h-7 rounded-full px-2 text-xs font-normal text-muted-foreground hover:bg-muted hover:text-foreground" disabled={!!translating || !text.trim()} />}>
                      <LanguagesIcon className="size-3.5" />{translating ? tx("กำลังแปล…") : view ? tx("แสดงเป็น {0}", [LANG_LABEL[view]]) : tx("แปล")}<ChevronDownIcon data-icon="inline-end" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" side="top" className="w-max min-w-44">
                      <DropdownMenuCheckboxItem closeOnClick checked={view === null} onCheckedChange={() => pickView(null)}>{tx("ภาษาเดิม")}</DropdownMenuCheckboxItem>
                      {(["th", "en", "ja"] as const).map((l) => (
                        <DropdownMenuCheckboxItem key={l} closeOnClick checked={view === l} onCheckedChange={() => pickView(l)}>{LANG_LABEL[l]}{l === compose.lang && <span className="text-2xs text-muted-foreground"> · {tx("ภาษาผู้ปกครอง")}</span>}</DropdownMenuCheckboxItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>
            {!compose.noLine && (
              <div className="space-y-2">
                {((compose.lang === "ja" && THAI_RE.test(text)) || (compose.lang === "th" && KANA_RE.test(text))) && (
                  <p className="text-xs text-warning-ink">{compose.lang === "ja" ? tx("ข้อความนี้ไม่ใช่ภาษาญี่ปุ่น แต่ผู้ปกครองสาขานี้อ่านภาษาญี่ปุ่น — กดแปลที่มุมช่องข้อความได้") : tx("ข้อความนี้เป็นภาษาญี่ปุ่น แต่ผู้ปกครองสาขานี้อ่านภาษาไทย — กดแปลที่มุมช่องข้อความได้")}</p>
                )}
              </div>
            )}
            {approving && !!compose.mates && (
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={withGroup} onCheckedChange={(v) => { const next = v === true; setText((cur) => (cur === (withGroup ? compose.approveText : compose.approveTextSolo) ? (next ? compose.approveText : compose.approveTextSolo ?? cur) : cur)); setWithGroup(next) }} />{tx("อนุมัติพี่น้องในฟอร์มเดียวกันด้วย ({0} คน) — ใช้ข้อความนี้ข้อความเดียว", [compose.mates])}</label>
            )}
            {!approving && !!compose.noLead && (
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={createLead} onCheckedChange={(v) => setCreateLead(v === true)} />{tx("เก็บข้อมูลที่ผู้ปกครองกรอกไว้เป็น Lead ก่อนปฏิเสธ")}</label>
            )}
          </div>
          <DialogFooter className="items-center border-t px-6 py-4">
            <Button variant="outline" className="sm:mr-auto" disabled={working} onClick={() => setStage("view")}><ArrowLeftIcon /> {tx("ย้อนกลับ")}</Button>
            <Button className={approving ? "" : "bg-danger text-white hover:bg-danger/90"} disabled={working || approveBusy || (!compose.noLine && !text.trim())} onClick={confirm}>
              {approving ? <CheckIcon /> : <XIcon />} {approving ? tx("ยืนยันอนุมัติ") : tx("ยืนยันปฏิเสธ")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }
  if (editing) return <SubmissionEditDialog sub={sub} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); onSaved?.() }} />
  const mapUrl = sub.familyLocation ? `https://www.google.com/maps?q=${sub.familyLocation.lat},${sub.familyLocation.lng}` : ""
  const groups: { title: string; rows: [string, React.ReactNode][] }[] = [
    { title: "ชื่อ", rows: [
      ["ชื่อ-นามสกุล", sub.studentName], ["ชื่อเล่น", sub.studentNickname], ["ชื่อ (อังกฤษ)", sub.studentNameEn], ["ชื่อเล่น (อังกฤษ)", sub.studentNicknameEn],
      ["ชื่อครอบครัว", sub.familyName], ["ชื่อครอบครัว (อังกฤษ)", sub.familyNameEn],
    ] },
    { title: "ข้อมูลทั่วไป", rows: [
      ["เพศ", sub.studentGender && GENDER_LABEL[sub.studentGender]], ["ชั้น", sub.studentGrade], ["วันเกิด", sub.studentBirthDate && fmtDate(sub.studentBirthDate, { year: true })],
      ["โรงเรียน", sub.studentSchool], ["โรงเรียนที่อยากสอบเข้า", sub.studentTargetSchools?.map((x, i) => `${i + 1}. ${x.school}`).join(" · ")], ["รหัสนักเรียน", sub.studentSchoolId], ["หมายเหตุ", sub.studentNote],
    ] },
    ...sub.parents.map((p, i) => ({
      title: p.primary ? tx("{0} (ติดต่อหลัก)", [parentTitle(sub.parents.length, i)]) : parentTitle(sub.parents.length, i),
      rows: [
        ["ชื่อ-นามสกุล", p.name], ["ชื่อ (อังกฤษ)", p.nameEn], ["ความสัมพันธ์", p.relationship], ["เบอร์โทร", p.phone], ["เบอร์อื่น", p.altPhones?.join(", ")],
        ["อีเมล", p.email], ["LINE ID", p.lineId], ["วันเกิด", p.birthDate && fmtDate(p.birthDate, { year: true })],
      ] as [string, React.ReactNode][],
    })),
    { title: "ที่อยู่", rows: [
      ["ที่อยู่", sub.familyAddress], ["จังหวัด", sub.familyProvince], ["รหัสไปรษณีย์", sub.familyPostcode], ["วิธีหาบ้าน", sub.familyAddressNote],
      ["แผนที่", mapUrl && <a href={mapUrl} target="_blank" rel="noreferrer" className="text-info hover:underline">เปิดหมุดบ้าน</a>],
    ] },
    { title: "อื่นๆ", rows: [
      ["รถรับส่ง", sub.familyBusLeg ? BUS_USE_LABEL[sub.familyBusLeg] : undefined],
      ["รู้จักเราจาก", [...(sub.acquisitions ?? []).map((a) => LEAD_SOURCE_LABEL[a]), ...(sub.acquisitionLabels ?? [])].join(", ")],
      ["ใครแนะนำ", sub.referral], ["PDPA (ถ่ายภาพ)", sub.pdpa && PDPA_LABEL[sub.pdpa]],
      ["ใบกำกับภาษี", sub.taxInfo && `${sub.taxInfo.customerName} · ${sub.taxInfo.taxId} · ${sub.taxInfo.address}`],
    ] },
    { title: tx("{0} — เวลาที่เลือก", [FORM_TYPE_LABEL[sub.type]]), rows: sub.picks.flatMap((p) => [...(p.course ? [[tx("คอร์ส · {0}", [p.chosenSubject]), p.course] as [string, React.ReactNode]] : []), [p.chosenSubject, p.chosenSlot.source === "class" ? tx("{0} {1} น. (คลาสเดิม)", [fmtDate(p.chosenSlot.date, { weekday: true }), p.chosenSlot.start]) : tx("{0} {1} น.", [fmtDate(p.chosenSlot.date, { weekday: true }), p.chosenSlot.start])] as [string, React.ReactNode]]) },
  ]
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 p-0 lg:max-w-lg">
        <DialogHeader className="border-b px-5 pb-3 pt-5">
          <DialogTitle>{tx("ฟอร์ม{0} — {1}", [FORM_TYPE_LABEL[sub.type], sub.studentName])}</DialogTitle>
          <DialogDescription>{tx("ส่งเมื่อ {0} · สรุปสิ่งที่ผู้ปกครองกรอก", [fmtDateTime(sub.submittedAt)])}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 group-data-[side=bottom]/dlg:px-0 py-3 text-sm">
          {groups.map((g) => {
            const rows = g.rows.filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false)
            if (!rows.length) return null
            return (
              <section key={g.title} className="space-y-1.5 border-t pt-3 first:border-t-0 first:pt-0">
                <h3 className="text-sm font-semibold">{g.title}</h3>
                <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1">
                  {rows.map(([k, v], i) => (
                    <Fragment key={`${k}${i}`}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="min-w-0 break-words">{v}</dd></Fragment>
                  ))}
                </dl>
              </section>
            )
          })}
        </div>
        {approveBlocked && editable && <p className="border-t px-5 group-data-[side=bottom]/dlg:px-0 pt-3 text-center text-xs text-warning-ink">{approveBlocked}</p>}
        <DialogFooter className="items-center border-t px-6 py-4">
          {/* owner 2026-11-20: แก้ไข on the left · ปฏิเสธ / อนุมัติ on the right (only while it still waits for approval); ✕ closes */}
          {editable ? <Button variant="outline" className="sm:mr-auto" onClick={() => setEditing(true)}><PencilIcon /> แก้ไข</Button> : <Button variant="outline" className="sm:ml-auto" onClick={onClose}>ปิด</Button>}
          {editable && compose && <Button variant="outline" className="text-danger" disabled={approveBusy} onClick={() => open("reject")}><XIcon /> ปฏิเสธ</Button>}
          {editable && compose && <Button disabled={approveBusy || !!approveBlocked} onClick={() => open("approve")}><CheckIcon /> {approveLabel}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const THAI_RE = /[\u0E00-\u0E7F]/
const KANA_RE = /[\u3040-\u30FF]/
const LANG_LABEL = { th: "ภาษาไทย", en: "English", ja: "日本語" } as const

const parentTitle = (n: number, i: number) => (n > 1 ? tx("ผู้ปกครอง {0}", [i + 1]) : "ผู้ปกครอง")

/**
 * owner 2026-11-20: "แก้ไข" opens the REAL parent form — the page the parent got from the link, brand colours and steps included — filled with
 * their answers. The admin changes what is wrong and presses บันทึก; the page tells this dialog (postMessage) so it can close and refresh.
 */
function SubmissionEditDialog({ sub, onClose, onSaved }: { sub: FormSubmission; onClose: () => void; onSaved: () => void }) {
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return
      if (e.data?.type === "nock-submission-saved") { report({ ok: true, value: undefined }, "แก้ไขคำตอบแล้ว"); onSaved() }
      else if (e.data?.type === "nock-submission-cancel") onClose()
    }
    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [onClose, onSaved])
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[92vh] max-h-[92vh] flex-col gap-0 overflow-hidden p-0 lg:max-w-lg" showCloseButton>
        <DialogTitle className="sr-only">{tx("แก้ไขฟอร์ม{0} — {1}", [FORM_TYPE_LABEL[sub.type], sub.studentName])}</DialogTitle>
        <iframe src={`/liff/form?submission=${encodeURIComponent(sub.id)}`} title={tx("แก้ไขฟอร์ม{0} — {1}", [FORM_TYPE_LABEL[sub.type], sub.studentName])} className="min-h-0 w-full flex-1 bg-white" />
      </DialogContent>
    </Dialog>
  )
}
