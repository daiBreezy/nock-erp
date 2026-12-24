"use client"
/* eslint-disable no-restricted-syntax -- ds-exception: printed paper — fixed black/white, never themed */

import { useSyncExternalStore } from "react"
import type { Invoice } from "@/domain/types"
import { PrinterIcon } from "@/components/icons"
import { invoiceTotals, invoicesOnReceipt } from "@/domain/rules/billing"
import * as Doc from "@/domain/rules/documents"
import { creditNoteTotal } from "@/domain/rules/refunds"
import { useStore } from "@/store/store"
import { Button } from "@/components/ui/button"
import { DocumentPaper, type Kind } from "./document-paper"
import { nm } from "@/lib/i18n"

export type { Kind }

const TITLE: Record<Kind, [string, string]> = {
  invoice: ["ใบแจ้งหนี้", "INVOICE"],
  receipt: ["ใบเสร็จรับเงิน", "RECEIPT"],
  "credit-note": ["ใบลดหนี้", "CREDIT NOTE"],
}

/**
 * The paper document (owner template "INV + REC.xlsx"): A4, issued by the parent company, same number on the invoice
 * and its receipt. "Print / Save as PDF" uses the browser — the file name defaults to "<number> <customer>".
 */
export function PrintDocument({ kind, id, bare = false, preview }: { kind: Kind; id: string; /** no toolbar / backdrop — pages of a longer PDF */ bare?: boolean; /** owner 2026-11-23: an invoice not saved yet — shown as the paper with no running number ("DRAFT"), nothing is stored */ preview?: Invoice }) {
  const s = useStore()
  // #embed = shown inside the invoice panel (thumbnail / viewer): no toolbar, no grey backdrop
  const hashEmbed = useSyncExternalStore(() => () => {}, () => location.hash === "#embed", () => false)
  const embed = bare || hashEmbed
  const cn = kind === "credit-note" ? s.creditNotes.find((x) => x.id === id) : undefined
  const inv = preview ?? s.invoices.find((x) => x.id === (cn ? cn.invoiceId : id))
  const branch = s.branches.find((b) => b.id === inv?.branchId)
  const stu = s.students.find((x) => x.id === inv?.studentId)
  const fam = s.families.find((f) => f.id === stu?.familyId)
  const company = s.system.company

  const ready = inv && branch && stu && (kind !== "receipt" || inv.receiptNumber) && (kind !== "credit-note" || cn)
  const baseCustomer = stu ? Doc.customerOf(stu, fam) : null
  const number = kind === "credit-note" ? cn?.number : kind === "receipt" ? inv?.receiptNumber : inv?.number ?? "DRAFT"

  if (!ready || !baseCustomer) return <p className="p-10 text-center text-sm text-muted-foreground">ไม่พบเอกสาร หรือยังออกเอกสารนี้ไม่ได้</p>

  const ctx = { branch, courses: s.courses, classes: s.classes, holidays: s.holidays }
  const totals = invoiceTotals(inv, ctx)
  // one slip for siblings (owner 2026-10-29): a combined receipt lists every invoice on it, each child's lines labelled
  const onReceipt = kind === "receipt" ? invoicesOnReceipt(inv.receiptNumber!, s.invoices).filter((x) => x.branchId === inv.branchId) : []
  const combined = onReceipt.length > 1
  // a combined receipt is the parent's (they paid for every child) unless the family has its own tax name
  const payer = fam?.parents.find((p) => p.primary) ?? fam?.parents[0]
  const customer = combined && !fam?.taxInfo?.customerName && payer?.name ? { ...baseCustomer, name: nm(payer.name) } : baseCustomer
  // owner Row 36 (2026-10-28): Liclass paper prints in Japanese, NockAcademy in Thai — English stays the 2nd line
  const lang = Doc.docLang(branch.brand)
  const L = Doc.DOC_LABELS[lang]
  const nick = (studentId: string) => s.students.find((x) => x.id === studentId)?.nickname ?? ""
  const items = cn ? Doc.creditNoteItems(cn, branch.brand)
    : combined ? Doc.mergeReceiptItems(onReceipt.map((x) => ({ invoiceId: x.id, items: Doc.invoiceItems(x, invoiceTotals(x, ctx), branch).map((it) => ({ ...it, description: `${nick(x.studentId)} · ${it.description}` })) })), onReceipt[0]?.receiptMerges)
    : kind === "receipt" ? Doc.mergeReceiptItems([{ invoiceId: inv.id, items: Doc.invoiceItems(inv, totals, branch) }], inv.receiptMerges)
    : Doc.invoiceItems(inv, totals, branch)
  const total = cn ? creditNoteTotal(cn) : combined ? onReceipt.reduce((a, x) => a + invoiceTotals(x, ctx).total, 0) : totals.total
  const { date: invDate, dueBy } = Doc.invoiceDates(inv)
  const date = kind === "receipt" ? (combined ? onReceipt.map((x) => Doc.receiptDate(x) ?? "").sort().at(-1) || null : Doc.receiptDate(inv)) : kind === "credit-note" ? cn!.createdAt.slice(0, 10) : invDate
  // real first name + surname on the signature lines (owner 2026-11-05)
  const signer = Doc.signatureName((cn ?? inv).createdBy, s.staff)
  const authorizer = Doc.signatureName((cn ?? inv).approvedBy, s.staff)
  const [, en] = TITLE[kind]
  const titlePrimary = kind === "credit-note" ? L.creditNote : L[kind]
  const memo = [Doc.invoiceMemo(inv, { brandMemo: s.system.invoiceMemos[branch.brand], branch, courses: s.courses, classes: s.classes }).memo, kind === "credit-note" ? `${L.invRef} ${inv.number} · ${[...cn!.reasons, cn!.remark].filter(Boolean).join(", ")}` : combined ? `${L.invRef} ${onReceipt.map((x) => x.number).join(", ")}` : inv.noteToParent].filter(Boolean).join("\n")
  // owner 2026-11-24: an invoice that has left the office prints the account it was sent with; before that, the branch's current account
  const bank = (kind === "invoice" ? inv?.bankSnapshot : undefined) ?? branch.bankAccount
  return (
    <div className={embed ? "bg-white" : "min-h-screen bg-neutral-200 py-6 print:bg-white print:py-0"}>
      {/* React 19 hoists <title> — the saved PDF is named like the template: "<number> <customer>" */}
      {!bare && <title>{Doc.documentFileName(number!, customer.name)}</title>}
      <style>{`@page { size: A4; margin: 12mm } @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact } }`}</style>
      <div className={embed ? "hidden" : "mx-auto mb-4 flex max-w-[210mm] items-center gap-3 px-2 print:hidden"}>
        <span className="text-sm text-neutral-600">{Doc.documentFileName(number!, customer.name)}.pdf</span>
        <Button onClick={() => window.print()} className="ml-auto gap-2 bg-neutral-900 px-4 text-white hover:bg-neutral-800"><PrinterIcon className="size-4" /> พิมพ์ / บันทึก PDF</Button>
      </div>

      {/* Layout follows the owner's template (Invocie asset/INV Test.jpg · RE Test.jpg): logo on top, company name + addresses
          centred, Tax ID box left / NO. + DATE boxes right with the title in the middle, customer block (+ LINE QR on an
          invoice), a tall bordered items table, bank info / PAID stamp, totals, Memo, signatures */}
      <DocumentPaper kind={kind} embed={embed} lang={lang} company={company} titlePrimary={titlePrimary} titleEn={en} number={number!} date={date}
        refs={cn ? [inv.number ?? ""] : combined ? onReceipt.map((x) => x.number ?? "") : undefined} customer={customer} lineUrl={branch.lineOa?.addFriendUrl}
        items={items} total={total} bank={bank} memo={memo} dueBy={dueBy} signer={signer} authorizer={authorizer} refund={cn?.refund ? { date: cn.refund.date, fromAccount: cn.refund.fromAccount, reference: cn.refund.reference } : undefined} />
    </div>
  )
}
