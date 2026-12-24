"use client"

import { useEffect, useState } from "react"
import { ClipboardListIcon, CornerUpLeftIcon, ReceiptIcon, UserPlusIcon, XIcon } from "@/components/icons"
import { InvoiceSheet } from "@/components/billing/invoice-sheet"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fmtDate, fmtDateTime, fmtMoney, toDateStr } from "@/domain/dates"
import { declineLabel } from "@/domain/rules/enroll-decline"
import { prefSummary } from "@/domain/rules/enroll-slots"
import { slipsCheck } from "@/domain/rules/form-hub"
import * as Bill from "@/domain/rules/billing"
import { matchExistingFamily } from "@/domain/rules/people"
import type { EnrollSubmission, ID } from "@/domain/types"
import { report } from "@/lib/feedback"
import { fetchEnrollSubmissions, markEnrollReviewed } from "@/lib/forms"
import { useStore } from "@/store/store"
import { FamilyMatchChoice } from "@/components/app/family-match-choice"
import { ReferrerPicker } from "@/components/inbox/referrer-picker"
import { nm } from "@/lib/i18n"

const PKG = { month: "รายเดือน", hour: "แพ็กชั่วโมง", week: "รายสัปดาห์", session: "Session", unsure: "ยังไม่แน่ใจ" } as const
const DAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"]
const PERIOD = { am: "เช้า", pm: "บ่าย", eve: "เย็น" } as Record<string, string>
const timeLabel = (k: string) => { const [d, p] = k.split("-"); return `${DAYS[Number(d)]} ${PERIOD[p]}` }

/** Enroll-now applications waiting at the top of CRM (owner 2026-10-05). */
export function EnrollInbox({ branchId }: { branchId: ID }) {
  const [subs, setSubs] = useState<EnrollSubmission[]>([])
  const [open, setOpen] = useState<EnrollSubmission | null>(null)
  const [invoiceFor, setInvoiceFor] = useState<ID | null>(null)
  const load = () => fetchEnrollSubmissions().then(setSubs)
  useEffect(() => { load() }, [])
  const mine = subs.filter((x) => x.status === "pending" && x.branchId === branchId).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
  const pending = mine.filter((x) => !x.declined)
  // owner 2026-11-30: the parent sent the invoice back — staff see it first, with the reasons
  const declined = mine.filter((x) => x.declined)
  if (!mine.length) return null
  return (
    <>
    {declined.length > 0 && (
      <section className="rounded-3xl bg-warning-soft/60 p-4 ring-1 ring-warning/30">
        <p className="mb-2 flex items-center gap-2 font-semibold"><CornerUpLeftIcon className="size-5" /> ผู้ปกครองส่งใบแจ้งหนี้กลับ ({declined.length})</p>
        <ul className="space-y-1.5">
          {declined.map((x) => {
            const p = x.parents.find((y) => y.primary) ?? x.parents[0]
            return (
              <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-background px-3 py-2 text-sm">
                <span className="font-medium">{p?.name || x.lineName || "ผู้ปกครอง"}</span>
                <span className="text-muted-foreground">{x.declined!.reasons.map((id) => declineLabel(id)).join(", ")}</span>
                <span className="text-xs text-muted-foreground">· {fmtDateTime(x.submittedAt)}</span>
                <Button size="xs" className="ml-auto" onClick={() => setOpen(x)}>ดูและจัดการ</Button>
              </li>
            )
          })}
        </ul>
      </section>
    )}
    {pending.length > 0 && <section className="rounded-3xl bg-success-soft/50 p-4 ring-1 ring-success/30">
      <p className="mb-2 flex items-center gap-2 font-semibold text-success-ink"><UserPlusIcon className="size-5" /> ใบสมัครเรียนรอจัดคลาส ({pending.length})</p>
      <ul className="space-y-1.5">
        {pending.map((x) => {
          const p = x.parents.find((y) => y.primary) ?? x.parents[0]
          return (
            <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-background px-3 py-2 text-sm">
              <span className="font-medium">{x.children.map((c) => `${c.nickname || c.name} (${c.grade})`).join(", ")}</span>
              <span className="text-muted-foreground">· {nm(p?.name)} {p?.phone}</span>
              <span className="text-xs text-muted-foreground">· {x.leadId ? "Admin ส่งลิงก์" : "จาก Rich Menu"} · {fmtDateTime(x.submittedAt)}</span>
              <Button size="xs" className="ml-auto" onClick={() => setOpen(x)}>สร้างนักเรียน + ใบแจ้งหนี้</Button>
            </li>
          )
        })}
      </ul>
      {open && <EnrollReviewDialog sub={open} onClose={() => setOpen(null)} onDone={(ids) => { load(); if (ids?.[0]) setInvoiceFor(ids[0]) }} />}
      {invoiceFor && <InvoiceSheet id="new" defaultStudentId={invoiceFor} onClose={() => setInvoiceFor(null)} />}
    </section>}
    {declined.length > 0 && pending.length === 0 && open && <EnrollReviewDialog sub={open} onClose={() => setOpen(null)} onDone={() => { load() }} />}
    </>
  )
}

/**
 * Review an application (owner 2026-10-16): who the parents and children are → family + student + lead in one go,
 * then the invoice panel opens — the course + classes agreed in the chat are picked there (the one place for it).
 */
export function EnrollReviewDialog(p: { sub: EnrollSubmission; onClose: () => void; onDone: (studentIds?: ID[]) => void; onOpenInvoice?: (invoiceId: ID) => void }) {
  return p.sub.declined ? <DeclinedDialog {...p} /> : <ApproveDialog {...p} />
}

/** owner 2026-11-30: the parent was NOT OK with the invoice and sent the form back (chip reasons + note) — staff read it and act at once */
function DeclinedDialog({ sub, onClose, onDone, onOpenInvoice }: { sub: EnrollSubmission; onClose: () => void; onDone: () => void; onOpenInvoice?: (invoiceId: ID) => void }) {
  const invoices = useStore((st) => st.invoices)
  const d = sub.declined!
  const ids = sub.invoiceIds?.length ? sub.invoiceIds : sub.invoiceId ? [sub.invoiceId] : []
  const invs = ids.map((id) => invoices.find((x) => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x)
  const p = sub.parents.find((y) => y.primary) ?? sub.parents[0]
  const close = async () => { await markEnrollReviewed(sub.id, "rejected"); report({ ok: true, value: undefined }, "ปิดเรื่องแล้ว"); onDone(); onClose() }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto lg:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CornerUpLeftIcon className="size-5" /> ผู้ปกครองไม่โอเคกับใบแจ้งหนี้ · {fmtDateTime(sub.submittedAt)}</DialogTitle>
          <DialogDescription>ผู้ปกครองส่งฟอร์มกลับมาแทนการชำระเงิน — แก้ตามที่แจ้งแล้วส่งลิงก์ใหม่ (ลิงก์เดิมใช้แล้ว)</DialogDescription>
        </DialogHeader>
        <section className="space-y-1 rounded-2xl border p-3 text-sm">
          <p className="font-medium">{p?.name || sub.lineName || "ผู้ปกครอง"}{p?.phone ? ` · ${p.phone}` : ""}</p>
          {invs.length > 0 && <p className="text-xs text-muted-foreground">ใบแจ้งหนี้: {invs.map((i) => i.number || "ใบร่าง").join(" · ")}</p>}
        </section>
        <section className="space-y-2 rounded-2xl border p-3 text-sm">
          <p className="font-medium">สิ่งที่อยากให้แก้</p>
          <div className="flex flex-wrap gap-1.5">{d.reasons.map((id) => <span key={id} className="rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium">{declineLabel(id)}</span>)}</div>
          {d.note ? <p className="whitespace-pre-wrap rounded-xl bg-muted/60 px-3 py-2 text-sm">{d.note}</p> : <p className="text-xs text-muted-foreground">ไม่ได้เขียนหมายเหตุ</p>}
        </section>
        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" className="text-muted-foreground" onClick={close}><XIcon /> ปิดเรื่อง (รับทราบแล้ว)</Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>ไว้ก่อน</Button>
            {onOpenInvoice && ids[0] && <Button onClick={() => { onOpenInvoice(ids[0]); onClose() }}><ReceiptIcon /> เปิดใบแจ้งหนี้เพื่อแก้</Button>}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ApproveDialog({ sub, onClose, onDone }: { sub: EnrollSubmission; onClose: () => void; onDone: (studentIds?: ID[]) => void }) {
  const s = useStore()
  const approve = useStore((st) => st.approveEnrollment)
  const matched = matchExistingFamily(s.families, { lineUserId: sub.lineUserId, phones: sub.parents.map((p) => p.phone) })
  const [busy, setBusy] = useState(false)
  // owner 2026-10-29: the match is a suggestion — the admin picks รวม / แยก before approving
  const [newFamily, setNewFamily] = useState(false)
  const [referrerId, setReferrerId] = useState<ID | null>(null)
  // owner 2026-11-25: a family SET travels as one — every invoice of it; any one voided = the link is dead
  const invIds = sub.invoiceIds?.length ? sub.invoiceIds : sub.invoiceId ? [sub.invoiceId] : []
  const invs = invIds.map((id) => s.invoices.find((x) => x.id === id)).filter((x): x is NonNullable<typeof x> => !!x)
  const inv = invs[0]
  const invMissing = invIds.length > invs.length
  const owed = invs.reduce((a, i) => { const b = s.branches.find((x) => x.id === i.branchId); return a + (b ? Bill.owedOn(i, Bill.invoiceTotals(i, { branch: b, courses: s.courses, classes: s.classes, holidays: s.holidays }).total) : 0) }, 0)
  const anyVoid = invs.some((i) => i.status === "void")
  const invOpen = invs.length > 0 && !invMissing && !anyVoid && invs.every((i) => i.status !== "paid")
  // old forms carried one slip; new ones several (each with its own Ref ID)
  const slips = sub.slips?.length ? sub.slips : sub.slip ? [{ ref: "จากฟอร์มสมัครเรียน", amount: owed, image: sub.slip }] : []
  const slipCheck = slipsCheck(slips, owed)

  const submit = async () => {
    setBusy(true)
    const r = approve(sub, sub.children.map((_, i) => ({ childIndex: i })), { newFamily })
    if (report(r, (v) => (inv ? `สร้างนักเรียน ${v.studentIds.length} คนแล้ว` : `สร้างนักเรียน ${v.studentIds.length} คนแล้ว — เลือกคอร์ส + คลาสในใบแจ้งหนี้ได้เลย`))) {
      // owner 2026-11-19: the invoice travelled with the form — the slip goes on THAT invoice (to confirm in Billing); no second invoice
      // each slip is its own payment (own Ref ID); a set's slip is shared across its invoices (recordGroupPayment)
      if (inv && slips.length && invOpen && slipCheck.ok) {
        const st = useStore.getState()
        for (const sl of slips) {
          const p = { amount: sl.amount, method: "transfer" as const, reference: sl.ref, slip: sl.image, paidOn: toDateStr(st.now()) }
          const res = invs.length > 1 ? st.recordGroupPayment(invIds, p) : st.recordPayment(inv.id, p)
          if (!report(res, `บันทึกสลิป Ref ${sl.ref} ลงใบแจ้งหนี้แล้ว — ไปยืนยันยอดที่ Billing`)) break
        }
      }
      // owner 2026-11-19: who told them about us — the admin matched it; the family remembers, the teachers' point comes once they pay
      if (referrerId) { const fid = useStore.getState().students.find((x) => x.id === r.value.studentIds[0])?.familyId; if (fid) useStore.getState().setFamilyReferrer(fid, referrerId) }
      await markEnrollReviewed(sub.id, "approved", r.value.studentIds)
      onDone(inv ? undefined : r.value.studentIds); onClose()
    }
    setBusy(false)
  }
  const reject = async () => { await markEnrollReviewed(sub.id, "rejected"); report({ ok: true, value: undefined }, "ปิดใบสมัครแล้ว"); onDone(); onClose() }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto lg:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ClipboardListIcon className="size-5" /> ใบสมัครเรียน · ส่งเมื่อ {fmtDateTime(sub.submittedAt)}</DialogTitle>
          <DialogDescription>ตรวจข้อมูล → สร้างครอบครัว + นักเรียน แล้วเปิดใบแจ้งหนี้ให้เลือกคอร์ส + คลาสที่ตกลงในแชท · ตอบเป็นภาษา {sub.lang.toUpperCase()}</DialogDescription>
        </DialogHeader>
        <section className="space-y-1 rounded-2xl border p-3 text-sm">
          <p className="font-medium">ผู้ปกครอง</p>
          {sub.parents.map((p, i) => <p key={i}>{nm(p.name)} · {p.phone}{p.relationship ? ` · ${p.relationship}` : ""}{p.primary ? " · ผู้ติดต่อหลัก" : ""}</p>)}
          {sub.familyAddress && <p className="text-muted-foreground">{[sub.familyAddress, sub.familyProvince, sub.familyPostcode].filter(Boolean).join(" ")}</p>}
          {sub.taxInfo?.taxId && <p className="text-muted-foreground">ใบกำกับภาษี: {sub.taxInfo.customerName} · {sub.taxInfo.taxId}</p>}
          {matched ? <FamilyMatchChoice familyName={matched.name} reason="LINE หรือเบอร์ตรงกัน" newFamily={newFamily} onChange={setNewFamily} /> : <p className="text-xs text-muted-foreground">ครอบครัวใหม่</p>}
        </section>
        {sub.referral && <ReferrerPicker text={sub.referral} exceptFamilyId={matched?.id} value={referrerId} onChange={setReferrerId} />}
        {sub.invoiceId && (
          <section className="space-y-1.5 rounded-2xl border p-3 text-sm">
            <p className="font-medium">ใบแจ้งหนี้ที่แนบไปกับฟอร์ม</p>
            {!inv || invMissing ? <p className="text-danger">ไม่พบใบแจ้งหนี้นี้แล้ว</p> : anyVoid ? <p className="text-danger">{invs.find((i) => i.status === "void")?.number} ถูกยกเลิกแล้ว — ผู้ปกครองกรอกมาจากลิงก์เก่า</p> : (
              <>
                <p>{invs.map((i) => i.number).join(" · ")} · ยอดค้าง <b>{fmtMoney(owed)}</b>{invs.length > 1 ? ` · ชุดครอบครัว ${invs.length} ใบ` : ""}</p>
                {slips.length ? (
                  <div className="space-y-2">
                    {slips.map((sl, i) => (
                      <div key={i} className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={sl.image} alt="สลิป" className="h-24 w-auto rounded-xl border" />
                        <div className="min-w-0 text-xs"><p className="font-medium text-foreground">Ref ID {sl.ref}</p><p className="tabular-nums text-muted-foreground">{fmtMoney(sl.amount)}</p></div>
                      </div>
                    ))}
                    <p className={slipCheck.ok ? "text-xs text-muted-foreground" : "text-xs text-danger"}>
                      {slipCheck.ok ? "ยอดสลิปรวมตรงกับใบแจ้งหนี้ — กดสร้างนักเรียนแล้วระบบบันทึกทุกใบ รอยืนยันยอดที่ Billing" : `${slipCheck.error} (รวม ${fmtMoney(slipCheck.sum)} จากที่ต้องชำระ ${fmtMoney(owed)}) — ระบบจะไม่บันทึกสลิป ตามผู้ปกครองให้โอนเพิ่ม/แก้ก่อน`}
                    </p>
                  </div>
                ) : <p className="text-xs text-muted-foreground">ยังไม่ได้แนบสลิป</p>}
              </>
            )}
          </section>
        )}
        {sub.children.map((c, i) => (
          <section key={i} className="space-y-1 rounded-2xl border p-3 text-sm">
            <p className="font-medium">{nm(c.name)}{c.nickname ? ` (${nm(c.nickname)})` : ""} · {c.grade}{c.school ? ` · ${c.school}` : ""}</p>
            <div className="grid gap-1 text-xs text-muted-foreground">
              {/* older forms asked the parent for these — still shown when they're there */}
              {c.classIds?.length ? <p>เลือกคลาส: <span className="text-foreground">{c.classIds.map((id) => { const k = s.classes.find((x) => x.id === id); return k ? `${k.name} · ${DAYS[k.weekday]} ${k.start}` : "คลาสที่ปิดไปแล้ว" }).join(" / ")}</span></p> : null}
              {c.subjects.length > 0 && <p>อยากเรียน: <span className="text-foreground">{c.subjects.join(", ")}</span>{c.pkg !== "unsure" ? ` · ${PKG[c.pkg]}` : ""}</p>}
              {(c.days || c.slots) && <p>ที่สะดวก: <span className="text-foreground">{prefSummary(c)}</span></p>}
              {c.times.length > 0 && <p>สะดวก: <span className="text-foreground">{c.times.map(timeLabel).join(", ")}</span></p>}
              <p>{c.startDate ? <>อยากเริ่ม: <span className="text-foreground">{fmtDate(c.startDate, { weekday: true })}</span></> : "วันเริ่ม: ตามใบแจ้งหนี้"}{c.bus ? ` · รถรับส่ง${c.busLeg === "pickup" ? " ขาไป" : c.busLeg === "dropoff" ? " ขากลับ" : " ไป-กลับ"}` : ""}</p>
              {c.placement && <p className="text-warning">ขอให้ครูประเมินระดับในคาบแรก (จะบันทึกในโน้ตนักเรียน)</p>}
              {c.note && <p>โน้ต: {c.note}</p>}
            </div>
          </section>
        ))}
        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" className="text-muted-foreground" onClick={reject}><XIcon /> ปิดใบสมัคร (ไม่รับ)</Button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>ไว้ก่อน</Button>
            <Button disabled={busy} onClick={submit}><ReceiptIcon /> {inv ? (slips.length && invOpen && slipCheck.ok ? "สร้างนักเรียน + บันทึกสลิป" : "สร้างนักเรียน") : "สร้างนักเรียน + ใบแจ้งหนี้"}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
