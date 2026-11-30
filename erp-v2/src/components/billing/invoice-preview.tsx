"use client"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { Invoice } from "@/domain/types"
import { PrintDocument } from "./print-document"
import { PAGE_GAP, PAGE_H, ZoomPaper } from "./zoom-paper"

/**
 * Invoice paper preview (owner 2026-11-23; side-by-side with the form since 2026-11-24): the same paper as the printed
 * invoice, with no running number ("DRAFT") and nothing saved. The editor shows it next to the form on wide screens.
 * The fit / zoom / pan behaviour is `ZoomPaper` (shared with the parent's full-screen invoice).
 */
export function InvoicePaper({ draft, className, floating, inset }: { draft: Invoice; className?: string; /** floating, fading zoom buttons at the bottom */ floating?: boolean; inset?: { x: number; top: number; bottom: number } }) {
  return <ZoomPaper className={className} floating={floating} inset={inset}><div className="overflow-hidden rounded-xl"><PrintDocument kind="invoice" id={draft.id} bare preview={draft} /></div></ZoomPaper>
}

/** several invoices (one set) stacked in ONE zoomable box — zoom / pan moves them all together */
export function InvoicePapers({ drafts, className, floating, inset }: { drafts: Invoice[]; className?: string; floating?: boolean; inset?: { x: number; top: number; bottom: number } }) {
  return (
    <ZoomPaper className={className} pages={drafts.length} floating={floating} inset={inset}>
      <div className="flex flex-col" style={{ gap: PAGE_GAP }}>{drafts.map((d, i) => <div key={i} className="overflow-hidden rounded-xl" style={{ minHeight: PAGE_H }}><PrintDocument kind="invoice" id={d.id} bare preview={d} /></div>)}</div>
    </ZoomPaper>
  )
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
