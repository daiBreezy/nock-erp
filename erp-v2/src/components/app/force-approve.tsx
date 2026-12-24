"use client"

import { useState } from "react"
import { ShieldAlertIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { Result } from "@/domain/types"
import { report } from "@/lib/feedback"

/**
 * Force Approve (owner 2026-09-26): shown only where maker–checker blocks the current user on their
 * own work. Remark is mandatory; the store notifies the whole branch + every Director.
 */
export function ForceApprove({ label = "Force Approve", onForce, success }: { label?: string; onForce: (remark: string) => Result<unknown>; success: string }) {
  const [open, setOpen] = useState(false)
  const [remark, setRemark] = useState("")

  if (!open)
    return (
      <Button size="xs" variant="outline" className="border-warning/40 text-warning-ink hover:bg-warning-soft/40" onClick={() => setOpen(true)}>
        <ShieldAlertIcon /> {label}
      </Button>
    )

  return (
    <div className="w-full space-y-2 rounded-lg border border-warning/40 bg-warning-soft/60 p-2.5 text-left">
      <p className="text-xs text-warning-ink">ข้ามผู้ตรวจ — ระบบจะแจ้งเตือน<b>ทุกคนในสาขา</b>และ <b>Director</b> พร้อมเหตุผลนี้</p>
      <Textarea autoFocus rows={2} value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="เหตุผลที่ต้อง Force (จำเป็น) เช่น วันนี้อยู่สาขาคนเดียว ผู้ปกครองรอชำระหน้าเคาน์เตอร์" />
      <div className="flex justify-end gap-2">
        <Button size="s" variant="ghost" onClick={() => { setOpen(false); setRemark("") }}>ยกเลิก</Button>
        <Button size="s" disabled={!remark.trim()} onClick={() => report(onForce(remark), success) && setOpen(false)}>
          <ShieldAlertIcon /> ยืนยัน Force
        </Button>
      </div>
    </div>
  )
}
