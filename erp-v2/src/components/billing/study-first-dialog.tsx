"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CreditTag } from "@/components/app/credit-tag"
import { report } from "@/lib/feedback"
import { useStore } from "@/store/store"

/** owner 2026-12-02 path 2: at Approve, before the official number — "ให้เข้าเรียนก่อนชำระ" turns the invoice's course lines into Credit Courses */
export function StudyFirstDialog({ invoiceId, onClose }: { invoiceId: string; onClose: () => void }) {
  const start = useStore((s) => s.startStudyBeforePay)
  const [note, setNote] = useState("")
  const submit = () => {
    const r = start(invoiceId, note)
    report(r, (v) => `ให้เข้าเรียนก่อนชำระแล้ว · ${v.count} คอร์ส`)
    if (r.ok) onClose()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="lg:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CreditTag /> ให้เข้าเรียนก่อนชำระ</DialogTitle>
          <DialogDescription>นักเรียนเข้าคลาสตามใบนี้ทันที ใบยังไม่ออกเลข Official — ติดตามตามกำหนดชำระของใบ (MGR / RMGR ได้รับแจ้ง)</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <Label className="text-xs">โน้ตนัดจ่าย *</Label>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="เช่น สะดวกจ่ายกลางเดือน / ต้นเดือนหน้า / จ่ายพร้อมใบใหม่" />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
          <Button onClick={submit} disabled={!note.trim()}>ยืนยัน</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
