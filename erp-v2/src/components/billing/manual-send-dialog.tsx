"use client"

import { DownloadIcon, LinkIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { tx } from "@/lib/i18n"

/**
 * owner 2026-12-01 — the family has no LINE, so the system cannot send the invoice. That is not a problem to alarm anyone with (no red, no warning): the admin
 * downloads the paper, confirms "I will send it myself", and the Send step finishes GREEN with a link badge. Confirming only records that decision.
 */
export function ManualSendDialog({ ids, set, onClose, onConfirm }: { ids: string[]; set?: boolean; onClose: () => void; onConfirm: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{tx("ส่งเอง — ครอบครัวนี้ยังไม่ผูก LINE")}</DialogTitle>
          <DialogDescription>{set ? tx("ระบบส่งทาง LINE ให้ไม่ได้ ดาวน์โหลดใบแจ้งหนี้ทุกใบในชุดแล้วส่งให้ผู้ปกครองทางช่องทางอื่น") : tx("ระบบส่งทาง LINE ให้ไม่ได้ ดาวน์โหลดใบแจ้งหนี้แล้วส่งให้ผู้ปกครองทางช่องทางอื่น")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {ids.map((id, i) => (
            <Button key={id} variant="outline" nativeButton={false} render={<a href={`/print/invoice/${id}`} target="_blank" rel="noreferrer" />}><DownloadIcon /> {ids.length > 1 ? `${tx("ดาวน์โหลดใบ")} ${i + 1}` : tx("ดาวน์โหลดใบแจ้งหนี้")}</Button>
          ))}
        </div>
        <p className="flex items-start gap-2 text-sm text-muted-foreground"><LinkIcon className="mt-0.5 size-4 shrink-0" />{tx("กดยืนยันเมื่อคุณจะส่งเอง ขั้น “ส่ง” จะเสร็จ (สีเขียว มีป้ายลิงก์) แล้วรอผู้ปกครองชำระ")}</p>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{tx("ยกเลิก")}</Button>
          <Button onClick={onConfirm}>{tx("ยืนยัน — ฉันจะส่งเอง")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
