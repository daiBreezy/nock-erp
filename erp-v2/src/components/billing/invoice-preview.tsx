"use client"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { Invoice } from "@/domain/types"
import { PrintDocument } from "./print-document"
import { ZoomPaper } from "./zoom-paper"

/**
 * Invoice paper preview (owner 2026-11-23; side-by-side with the form since 2026-11-24): the same paper as the printed
 * invoice, with no running number ("DRAFT") and nothing saved. The editor shows it next to the form on wide screens.
 * The fit / zoom / pan behaviour is `ZoomPaper` (shared with the parent's full-screen invoice).
 */
export function InvoicePaper({ draft, className }: { draft: Invoice; className?: string }) {
  return <ZoomPaper className={className}><PrintDocument kind="invoice" id={draft.id} bare preview={draft} /></ZoomPaper>
}

export function InvoicePreview({ draft, onClose }: { draft: Invoice; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92dvh] flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>ตัวอย่างใบแจ้งหนี้ (ยังไม่มีเลข)</DialogTitle>
          <DialogDescription>เลขที่จะรันตอน Admin ออกเลข Official หลังอนุมัติ · ตัวอย่างนี้ยังไม่ถูกบันทึก</DialogDescription>
        </DialogHeader>
        <InvoicePaper draft={draft} />
      </DialogContent>
    </Dialog>
  )
}
