"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CreditTag } from "@/components/app/credit-tag"
import { addDays, fmtMoney, toDateStr } from "@/domain/dates"
import { creditDue, invoiceOfCredit } from "@/domain/rules/credit"
import type { Entitlement } from "@/domain/types"
import { report } from "@/lib/feedback"
import { useNow } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { nm } from "@/lib/i18n"

type Choice = "extend" | "pause" | "writeoff"

/**
 * owner 2026-12-02: a CC is past its Due date → Admin / MGR / RMGR talk and decide. The system never stops studying by itself.
 *   1 ให้เรียนต่อ + ขยาย Due date · 2 พักเรียน (เฉพาะคอร์สนี้ / ทุกคอร์ส) · 3 ตัดเป็นหนี้เสีย (Admin ขอ → MGR / RMGR อนุมัติ). A note is required every time.
 */
export function CreditDecisionDialog({ ent, onClose }: { ent: Entitlement; onClose: () => void }) {
  const today = toDateStr(useNow(60_000))
  const invoices = useStore((s) => s.invoices)
  const stu = useStore((s) => s.students.find((x) => x.id === ent.studentId))
  const course = useStore((s) => s.courses.find((c) => c.id === ent.courseId))
  const extend = useStore((s) => s.extendCreditDue)
  const pause = useStore((s) => s.pauseCreditStudy)
  const writeOff = useStore((s) => s.requestCreditWriteOff)
  const [choice, setChoice] = useState<Choice>("extend")
  const [due, setDue] = useState(addDays(today, 7))
  const [scope, setScope] = useState<"course" | "all">("course")
  const [note, setNote] = useState("")
  const [touched, setTouched] = useState(false)
  const info = creditDue(ent, invoices, today)
  const hasInvoice = !!invoiceOfCredit(ent, invoices)
  const OPTIONS: { key: Choice; title: string; desc: string }[] = [
    { key: "extend", title: "ให้เรียนต่อ + ขยาย Due date", desc: "ผู้ปกครองขอเวลา — เลือกวันใหม่ ระบบเตือนนับใหม่จากวันนั้น" },
    { key: "pause", title: "พักเรียน", desc: "เอานักเรียนออกจากคาบที่ยังไม่ถึง (คาบที่เรียนไปแล้วเก็บไว้ ยอดยังค้างอยู่) จ่ายแล้วกด “คืนสิทธิ์เข้าเรียน” ได้" },
    { key: "writeoff", title: "ตัดเป็นหนี้เสีย", desc: "ขออนุมัติ — MGR / RMGR (ไม่ใช่คนขอ) หรือ Director อนุมัติแล้วนักเรียนพักเรียนอัตโนมัติ ใบแจ้งหนี้ยังอยู่ตามเดิม" },
  ]
  const error = !note.trim() ? "ใส่โน้ต — ตัดสินใจเพราะอะไร" : choice === "extend" && (!hasInvoice ? "ยังไม่มีใบแจ้งหนี้ — ออกใบก่อน แล้วค่อยขยายกำหนดชำระ" : due <= today ? "กำหนดชำระใหม่ต้องเป็นวันหลังจากวันนี้" : "") || ""
  const submit = () => {
    setTouched(true)
    if (error) return
    const ok = choice === "extend" ? report(extend(ent.id, due, note), "ขยายกำหนดชำระแล้ว — เรียนต่อได้")
      : choice === "pause" ? report(pause([ent.id], scope, note), (v) => `พักเรียนแล้ว — ออกจาก ${v.removed} คาบ`)
      : report(writeOff([ent.id], note), "ส่งคำขอตัดหนี้เสียแล้ว — รอ MGR / RMGR อนุมัติ")
    if (ok) onClose()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto lg:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CreditTag /> ตัดสิน CC · {nm(stu?.nickname)}</DialogTitle>
          <DialogDescription>{nm(course?.name)} · ค้าง {fmtMoney(ent.credit?.amount ?? 0)} · {info.text}{ent.credit?.reason ? ` · นัดจ่าย: ${ent.credit.reason}` : ""}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {OPTIONS.map((o) => (
            <Button variant="ghost" size="inline" key={o.key} type="button" onClick={() => setChoice(o.key)} aria-pressed={choice === o.key}
              className={cn("block w-full rounded-xl border p-3 text-left text-sm font-normal whitespace-normal transition-colors", choice === o.key ? "border-primary bg-primary-soft" : "hover:bg-muted/40")}>
              <span className="font-semibold">{o.title}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{o.desc}</span>
            </Button>
          ))}
        </div>
        {choice === "extend" && (
          <div className="space-y-1"><Label className="text-xs">กำหนดชำระใหม่</Label><Input type="date" value={due} min={addDays(today, 1)} onChange={(e) => setDue(e.target.value)} className="w-48" /></div>
        )}
        {choice === "pause" && (
          <div className="flex flex-wrap gap-2 text-sm" role="radiogroup" aria-label="ขอบเขตการพักเรียน">
            {([["course", "เฉพาะคอร์สนี้"], ["all", "ทุกคอร์สของนักเรียน"]] as const).map(([k, label]) => (
              <Button variant="ghost" size="inline" key={k} type="button" role="radio" aria-checked={scope === k} onClick={() => setScope(k)}
                className={cn("h-9 rounded-full border px-3 font-normal", scope === k ? "border-primary bg-primary-soft font-semibold" : "hover:bg-muted/40")}>{label}</Button>
            ))}
          </div>
        )}
        <div className="space-y-1">
          <Label className="text-xs">โน้ต *</Label>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น คุยกับผู้ปกครองแล้ว ขอจ่ายต้นเดือนหน้า / ติดต่อไม่ได้ 3 ครั้ง" />
        </div>
        {touched && error && <p className="text-xs text-danger-ink">{error}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
          <Button onClick={submit}>{choice === "writeoff" ? "ส่งคำขออนุมัติ" : "ยืนยัน"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
