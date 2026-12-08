"use client"
/* eslint-disable no-restricted-syntax -- ds-exception: printed paper — fixed black/white, never themed */

import qrcode from "qrcode-generator"
import type { CompanyInfo } from "@/domain/types"
import * as Doc from "@/domain/rules/documents"
import { nm } from "@/lib/i18n"

export type Kind = "invoice" | "receipt" | "credit-note"

const d = (s: string | null | undefined) => (s ? new Date(`${s}T00:00:00`).toLocaleDateString("en-GB") : "—")
const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** everything the A4 paper prints — plain data, so the same paper is drawn in the ERP (from the store) and on the parent's page (from the invoice copy that travels with the form) */
export interface DocumentPaperProps {
  kind: Kind
  /** shown inside a panel / page of a longer PDF: no screen shadow */
  embed?: boolean
  lang: Doc.DocLang
  company: CompanyInfo
  titlePrimary: string
  titleEn: string
  number: string
  date: string | null
  /** "REF." numbers under the date (a credit note's invoice, the invoices of a combined receipt) */
  refs?: string[]
  customer: Doc.DocParty
  /** the branch's LINE add-friend link — printed as a green QR on an invoice */
  lineUrl?: string
  items: Doc.DocItem[]
  total: number
  bank: { bank: string; branchName?: string; name: string; number: string; promptPayId?: string; qrImage?: string }
  memo: string
  dueBy: string
  signer: string
  authorizer: string
  refund?: { date: string; fromAccount: string; reference: string }
}

/** The A4 paper (owner template "INV + REC.xlsx") — layout only, no store, no toolbar. */
export function DocumentPaper({ kind, embed = false, lang, company, titlePrimary, titleEn, number, date, refs, customer, lineUrl, items, total, bank, memo, dueBy, signer, authorizer, refund }: DocumentPaperProps) {
  const L = Doc.DOC_LABELS[lang]
  // QR codes: the branch's LINE add-friend (template: top right of the invoice, green) · PromptPay payment with the amount (owner 2026-11-05)
  const qrOf = (data: string | null | undefined) => {
    if (!data) return null
    const q = qrcode(0, "M")
    q.addData(data)
    q.make()
    const n = q.getModuleCount()
    return { n, dark: Array.from({ length: n * n }, (_, i) => [i % n, Math.floor(i / n)] as const).filter(([x, y]) => q.isDark(y, x)) }
  }
  const qrCells = qrOf(lineUrl)
  // owner 2026-11-24: an uploaded QR image (System › การเงิน › Bank Account) is printed as it is; otherwise the PromptPay QR is generated with the amount
  const qrImg = kind === "invoice" ? bank.qrImage : undefined
  const payQr = kind === "invoice" && !qrImg ? qrOf(bank.promptPayId ? Doc.promptPayPayload(bank.promptPayId, total) : null) : null
  const rows: (typeof items[number] | null)[] = [...items]
  return (
    <article className={`mx-auto min-h-[297mm] w-[210mm] bg-white p-[12mm] print:min-h-0 text-2xs leading-snug text-neutral-900 print:w-auto print:p-0 print:shadow-none ${embed ? "" : "shadow"}`}>
      {/* logo left · company name + addresses right-aligned */}
      <header className="flex items-start justify-between gap-6">
        {/* eslint-disable-next-line @next/next/no-img-element -- static brand asset in a print page */}
        <img src="/brand/invoice-logo.svg" alt="" className="h-[20mm] w-auto shrink-0" />
        <div className="text-right">
          {/* Liclass parents cannot read Thai (Pin, 6 Oct): the Japanese paper drops the Thai name + address, English stays */}
          {lang === "th" && <p className="text-sm font-bold">{company.nameTh}</p>}
          <p className="text-sm font-bold">{company.nameEn}</p>
          {lang === "th" && <p className="text-2xs">{company.addressTh} ({company.office.split("/")[0].trim()})</p>}
          <p className="text-2xs">{company.addressEn} ({company.office.split("/").pop()?.trim()})</p>
        </div>
      </header>

      <section className="mt-5 grid grid-cols-[1fr_auto_1fr] items-start gap-4">
        <div>
          {/* one line for the label, the number on the second line — left aligned */}
          <p>{L.taxId} / Tax ID Number</p>
          <p className="mt-0.5 w-56 border border-neutral-700 px-2 py-0.5 text-xs tabular-nums">{company.taxId}</p>
        </div>
        <div className="pt-4 text-center">
          <p className="text-sm font-semibold">{titlePrimary}</p>
          <p className="text-xs">{titleEn}</p>
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-end gap-1"><span className="text-xs">NO.</span><span className="w-60 whitespace-nowrap border border-neutral-700 px-2 py-0.5 text-right text-xs font-mono">{number}</span></div>
          <div className="flex items-center justify-end gap-1"><span className="text-xs">DATE</span><span className="w-60 border border-neutral-700 px-2 py-0.5 text-right text-xs">{d(date)}</span></div>
          {refs && refs.length > 0 && <p className="text-right text-2xs">REF. <span className="font-mono">{refs.join(", ")}</span></p>}
        </div>
      </section>

      <section className="mt-4 grid grid-cols-[1fr_auto] items-start gap-4">
        <div className="space-y-1.5 text-xs">
          <p><span>{L.customerName} / Customer Name</span><span className="ml-6 font-semibold text-[#3f6bb5]">{nm(customer.name)}</span></p>
          <p><span>{L.address} / Address</span>{customer.address ? <span className="ml-6">{customer.address}</span> : null}</p>
          <p><span>{L.taxId} / Tax ID Number</span>{customer.taxId ? <span className="ml-6">{customer.taxId}</span> : null}</p>
        </div>
        {kind === "invoice" && qrCells && (
          <svg viewBox={`0 0 ${qrCells.n + 2} ${qrCells.n + 2}`} className="size-[24mm] shrink-0" shapeRendering="crispEdges" aria-label="LINE">
            <rect width="100%" height="100%" fill="#fff" />
            {qrCells.dark.map(([x, y]) => <rect key={`${x}-${y}`} x={x + 1} y={y + 1} width="1" height="1" fill="#06C755" />)}
          </svg>
        )}
      </section>

      <table className="mt-2 w-full table-fixed border border-neutral-700 [&_td]:px-2 [&_th]:border-b [&_th]:border-neutral-700 [&_th]:px-2 [&_th]:py-1 [&_th+th]:border-l [&_td+td]:border-l [&_td+td]:border-neutral-700">
        <thead className="text-center">
          <tr><th className="w-12">{L.item}<br /><span className="font-normal">Item</span></th><th>{L.description}<br /><span className="font-normal">Description</span></th><th className="w-16">{L.qty}<br /><span className="font-normal">Q&apos;ty</span></th><th className="w-28">{L.unitPrice}<br /><span className="font-normal">Unit Price</span></th><th className="w-32">{L.amount}<br /><span className="font-normal">Amount (Baht)</span></th></tr>
        </thead>
        <tbody>
          {rows.map((it, i) => (
            <tr key={i} className="align-top">
              <td className="py-0.5 text-center">{it ? i + 1 : ""}</td>
              <td className="relative py-0.5 text-left">{it?.description}</td>
              <td className="py-0.5 text-center tabular-nums">{it ? it.qty : ""}</td>
              <td className="py-0.5">{it && <span className="flex justify-between tabular-nums"><span>฿</span><span>{money(it.unitPrice)}</span></span>}</td>
              <td className="py-0.5">{it && <span className="flex justify-between tabular-nums"><span>฿</span><span>{money(it.amount)}</span></span>}</td>
            </tr>
          ))}
          {/* the open space of the table — a receipt carries its PAID stamp here */}
          <tr className="align-top">
            <td className="h-[46mm]" />
            <td className="relative">
              {kind === "receipt" && <span className="absolute bottom-3 left-1/2 -translate-x-1/2 -rotate-6 rounded-sm border-2 border-[#c0392b] px-3 py-0.5 text-xl font-bold tracking-widest text-[#c0392b] opacity-80">PAID</span>}
            </td>
            <td /><td /><td />
          </tr>
        </tbody>
      </table>

      {/* the totals box is exactly as wide as the last two columns (unit price 7rem + amount 8rem), so its left line continues the column line above */}
      <section className="grid grid-cols-[1fr_15rem] border-x border-b border-neutral-700">
        <div className="p-2">
          {/* payment QR on the left, the bank account beside it on the same line */}
          {kind === "invoice" && (payQr || qrImg || bank.number) && (
            <div className="flex items-start gap-3">
              {qrImg && (
                // eslint-disable-next-line @next/next/no-img-element -- data URL, printed as it is
                <img src={qrImg} alt="QR" className="size-[26mm] shrink-0 object-contain" />
              )}
              {payQr && (
                <svg viewBox={`0 0 ${payQr.n + 2} ${payQr.n + 2}`} className="size-[26mm] shrink-0" shapeRendering="crispEdges" aria-label="PromptPay">
                  <rect width="100%" height="100%" fill="#fff" />
                  {payQr.dark.map(([x, y]) => <rect key={`${x}-${y}`} x={x + 1} y={y + 1} width="1" height="1" fill="#000" />)}
                </svg>
              )}
              {/* beside the QR, top to bottom: the bank account, then the scan-to-pay sub text */}
              <div className="flex min-h-[26mm] flex-col justify-between">
                {bank.number && (
                  <p className="whitespace-pre-line text-2xs">
                    {L.bank}：{bank.bank}{"\n"}{bank.branchName ? `${bank.branchName}\n` : ""}{L.accountNo}：{bank.number}{"\n"}{L.accountName}：{nm(bank.name)}
                  </p>
                )}
                {(payQr || qrImg) && (
                  <p className="text-2xs leading-snug text-neutral-700">{L.scanToPay}<br />Scan to pay · PromptPay</p>
                )}
              </div>
            </div>
          )}
          {kind === "credit-note" && refund && <p><b>{L.refund}:</b> {d(refund.date)} · {refund.fromAccount} · {refund.reference}</p>}
        </div>
        {/* labels on the left, amounts on the right — no VAT any more */}
        <table className="w-full border-l border-neutral-700 [&_td]:px-2 [&_td]:py-1.5 [&_tr+tr_td]:border-t [&_tr+tr_td]:border-neutral-700">
          <tbody>
            <tr><td className="text-left">{L.subTotal} / Sub Total</td><td className="w-24"><span className="flex justify-between tabular-nums"><span>฿</span><span>{money(total)}</span></span></td></tr>
            <tr className="font-semibold"><td className="text-left">{L.total} / Total</td><td><span className="flex justify-between tabular-nums"><span>฿</span><span>{money(total)}</span></span></td></tr>
          </tbody>
        </table>
      </section>

      <div className="mt-1 border border-neutral-700 px-2 py-1">
        {/* owner 2026-11-24: the memo is small print — smaller than the rest of the page */}
        <p className="whitespace-pre-line text-[9px] leading-snug"><b className="text-2xs">Memo :</b> {memo}</p>
      </div>

      {kind === "invoice" && <p className="mt-2 text-right"><b>*Total Due By</b>   <span className="ml-4 text-xs">{d(dueBy)}</span></p>}

      {/* signatures side by side, on the right of the page: handwriting-style real name, role (TH/JP + EN) under the line */}
      <footer className="mt-6 flex justify-end gap-8 text-center">
        {([[kind === "receipt" ? L.payeeBy : L.preparedBy, kind === "receipt" ? "PAYEE BY" : "PREPARED BY", signer], [L.authorized, "AUTHORIZED SIGNATURE", authorizer]] as const).map(([th, en2, name]) => (
          <div key={en2} className="w-[52mm]">
            <p className="min-h-[11mm] border-b border-dotted border-neutral-500 pb-0.5 text-2xl leading-none" style={{ fontFamily: "var(--font-sign), cursive" }}>{name}</p>
            <p className="mt-1">{th} / {en2}</p>
          </div>
        ))}
      </footer>
    </article>
  )
}
