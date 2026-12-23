"use client"

import { useState } from "react"
import { CheckIcon, ChevronDownIcon, DownloadIcon, EyeIcon, FileSpreadsheetIcon, Share2Icon, TriangleAlertIcon } from "lucide-react"
import { Pill } from "@/components/app/badges"
import { BranchCode } from "@/components/app/branch-scope"
import { InfoTip } from "@/components/app/info-tip"
import { NativeSelect } from "@/components/app/native-select"
import { RangeStepper, Segmented } from "@/components/app/page-layout"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { addMonths, endOfMonth, fmtDate, fmtDateTime, fmtMoney, fmtMonth, toDateStr } from "@/domain/dates"
import { BUSINESS_CODE, invoiceTotals } from "@/domain/rules/billing"
import { BUSINESS_LABEL, accountingOutstanding, receiptDate, taxSheetRows, type OutstandingReason } from "@/domain/rules/documents"
import { can, inBranch } from "@/domain/rules/permissions"
import { report } from "@/lib/feedback"
import { useNow } from "@/lib/hooks"
import { downloadTaxSheet, shareTaxSheet } from "@/lib/sales-tax-export"
import { tx, nm } from "@/lib/i18n"
import { useStore } from "@/store/store"

/** what the admin still has to do — and the colour of the pill */
const OUTSTANDING: Record<OutstandingReason, { label: string; tone: "gray" | "amber" | "blue" | "green" | "special" }> = {
  unconfirmed: { label: "เงินเข้าแล้ว รอยืนยัน · ยังไม่อยู่ในรายงาน", tone: "special" },
  draft: { label: "ร่าง · รอสร้าง PDF", tone: "gray" },
  pending_approval: { label: "รออนุมัติ", tone: "amber" },
  approved: { label: "รอส่งผู้ปกครอง", tone: "amber" },
  sent: { label: "รอชำระ", tone: "blue" },
}

/** share a link: the device's share sheet where there is one, otherwise copy it */
async function shareLink(path: string, title: string) {
  const url = new URL(path, location.origin).href
  try {
    if (navigator.share) await navigator.share({ title, url })
    else { await navigator.clipboard.writeText(url); report({ ok: true, value: undefined }, "คัดลอกลิงก์ชุดเอกสารแล้ว") }
  } catch (e) {
    if ((e as Error).name !== "AbortError") report({ ok: false, error: "แชร์ไม่สำเร็จ" }, "")
  }
}

/** a small icon button with a hover hint (Hover Card, like the rest of the app) */
function IconAction({ label, icon: Icon, onClick, href, disabled }: { label: string; icon: React.ComponentType<{ className?: string }>; onClick?: () => void; href?: string; disabled?: boolean }) {
  const cls = "size-8 rounded-full"
  return (
    <HoverCard>
      <HoverCardTrigger render={<span className="inline-flex" />}>
        {href && !disabled
          ? <Button variant="ghost" size="icon-s" className={cls} aria-label={label} nativeButton={false} render={<a href={href} target="_blank" rel="noreferrer" />}><Icon className="size-4" /></Button>
          : <Button variant="ghost" size="icon-s" className={cls} aria-label={label} disabled={disabled} onClick={onClick}><Icon className="size-4" /></Button>}
      </HoverCardTrigger>
      <HoverCardContent side="top" className="w-auto px-2.5 py-1.5 text-xs">{label}</HoverCardContent>
    </HoverCard>
  )
}

/**
 * Accounting pack for the outsourced accountant (owner 2026-09-30, reworked 2026-11-15): the whole company — every branch
 * the user can see — in one date range. Two tabs: the Sales Tax Report (.xlsx) and a document set per paid invoice
 * (Invoice → pay slip → Receipt). Unpaid invoices never block a send (the report is by the day the money arrived), but the
 * admin is told which ones are still open so they can be cleared first.
 * Header · Body · CTA bottom: only the body scrolls.
 */
/** `open`/`onOpenChange` = controlled (opened from a menu, no trigger button of its own); leave both off for the standalone button */
export function SalesTaxDialog({ open, onOpenChange, onOpenInvoice }: { open?: boolean; onOpenChange?: (open: boolean) => void; onOpenInvoice?: (id: string) => void } = {}) {
  const s = useStore()
  const me = s.me()
  const today = toDateStr(useNow(60_000))
  const [range, setRange] = useState(() => ({ from: today.slice(0, 8) + "01", to: endOfMonth(today) }))
  const [busy, setBusy] = useState(false)
  // everyone with billing access may PREVIEW; downloading / sharing the files needs billing.export (Director / Super Admin / Manager / Area Manager)
  const canSend = can(me, "billing.export")
  const [tab, setTab] = useState<"tax" | "sets">("tax")
  const [taxTab, setTaxTab] = useState("all")
  const [showOpen, setShowOpen] = useState(false)
  const branches = s.branches.filter((b) => inBranch(me, b.id))
  const ids = new Set(branches.map((b) => b.id))
  const ctx = {
    invoices: s.invoices.filter((i) => ids.has(i.branchId)), creditNotes: s.creditNotes.filter((n) => ids.has(n.branchId)),
    students: s.students, families: s.families, branches: s.branches,
    totalOf: (inv: (typeof s.invoices)[number]) => invoiceTotals(inv, { branch: s.branches.find((b) => b.id === inv.branchId)!, courses: s.courses, classes: s.classes, holidays: s.holidays }).total,
  }
  const stepMonth = (n: number) => { const from = addMonths(range.from.slice(0, 8) + "01", n); setRange({ from, to: endOfMonth(from) }) }
  const inRange = (d: string) => d >= range.from && d <= range.to
  // owner 2026-12-02: one sheet — tab "All" then one tab per branch · No. follows the real bank statement · counted by the day the customer really paid
  const all = taxSheetRows(range, ctx)
  const taxTabs = [{ id: "all", name: "All", rows: all }, ...branches.map((b) => ({ id: b.id, name: nm(b.name), rows: all.filter((r) => r.branchId === b.id) }))]
  const curTab = taxTabs.find((t) => t.id === taxTab) ?? taxTabs[0]
  const sent = s.taxSent ?? {}
  const unsent = all.filter((r) => !sent[r.key])
  const isSuper = !!me?.roles.includes("super_admin")
  const totals = { total: all.reduce((a, r) => a + r.amount, 0), byBusiness: (["nockacademy", "liclass"] as const).map((business) => ({ business, amount: all.filter((r) => s.branches.find((b) => b.id === r.branchId)?.brand === business).reduce((a, r) => a + r.amount, 0) })).filter((x) => x.amount) }
  // one document set per paid invoice — Invoice → pay slip → Receipt — by the day the money arrived
  const sets = ctx.invoices
    .filter((i) => i.status === "paid" && i.number && i.receiptNumber)
    .map((i) => ({ inv: i, date: receiptDate(i) }))
    .filter((x): x is { inv: typeof x.inv; date: string } => !!x.date && inRange(x.date))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.inv.number ?? "").localeCompare(b.inv.number ?? ""))
  const outstanding = accountingOutstanding(ctx.invoices, range.from, range.to)
  const batchPath = `/print/set/batch?ids=${sets.map((x) => x.inv.id).join(",")}`
  const spanLabel = `${fmtDate(range.from, { year: range.from.slice(0, 4) !== range.to.slice(0, 4) })} – ${fmtDate(range.to, { year: true })}`

  const sheetTabs = () => taxTabs.map((t) => ({ name: nm(t.name), rows: t.rows }))
  const fileName = `Sales Tax ${range.from} ถึง ${range.to}.xlsx`
  const download = async () => {
    setBusy(true)
    try {
      await downloadTaxSheet(sheetTabs(), fileName)
      report({ ok: true, value: undefined }, `ดาวน์โหลดรายงานภาษีขาย ${spanLabel} แล้ว`)
    } catch (e) {
      report({ ok: false, error: `สร้างไฟล์ไม่สำเร็จ — ${(e as Error).message}` }, "")
    } finally {
      setBusy(false)
    }
  }
  const share = async () => {
    setBusy(true)
    try {
      const shared = await shareTaxSheet(sheetTabs(), fileName)
      if (!shared) {
        await downloadTaxSheet(sheetTabs(), fileName)
        report({ ok: true, value: undefined }, "เครื่องนี้แชร์ไฟล์ตรงไม่ได้ — ดาวน์โหลดไฟล์ให้แทน นำไปส่งต่อได้เลย")
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") report({ ok: false, error: `แชร์ไม่สำเร็จ — ${(e as Error).message}` }, "")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open === undefined && <DialogTrigger render={<Button variant="outline" />}><FileSpreadsheetIcon /> รายงานภาษีขาย</DialogTrigger>}
      {/* owner 2026-11-15: Header · Body · CTA bottom — only the body scrolls, the buttons never leave the screen */}
      <DialogContent className="flex h-[90vh] flex-col gap-0 overflow-hidden p-0 lg:max-w-4xl">
        <div className="shrink-0 p-4 pb-3 lg:p-6 lg:pr-14 lg:pb-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-1.5">ส่งบัญชี (Accounting)
              <InfoTip text={<>ทั้งบริษัท ({s.system.company.nameTh}) · {branches.map((b) => b.name).join(", ")}<br />รายงานภาษีขายเรียงตามวันที่เงินเข้า · ใบลดหนี้เป็นแถวติดลบในเดือนที่ออก</>} />
            </DialogTitle>
            <DialogDescription>ทั้งบริษัท · {branches.length} สาขา</DialogDescription>
          </DialogHeader>
        </div>
        {/* toolbar band — its own row under the header (fixed-height modal: nothing jumps whether there is data or not) */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-6 group-data-[side=bottom]/dlg:px-0 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <Segmented label="ชุดรายงาน" value={tab} onChange={setTab} options={[{ value: "tax", label: "รายงานภาษีขาย" }, { value: "sets", label: "ชุดเอกสารต่อใบ" }]} />
            {tab === "tax" && (
              <NativeSelect className="w-40" aria-label="แท็บ (All / สาขา)" value={curTab.id} onChange={(e) => setTaxTab(e.target.value)}
                options={taxTabs.map((t) => { const b = branches.find((x) => x.id === t.id); return { value: t.id, label: `${b ? `${BUSINESS_CODE[b.brand]}-${b.code}` : "All"} (${t.rows.length})` } })} />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {outstanding.length > 0 && (
              <Button variant="outline" type="button" onClick={() => setShowOpen(true)}
                title="ใบที่ยังไม่ชำระ / ยังไม่ยืนยันสลิป — ไม่ถูก Export ในเดือนนี้ ไปรวมกับยอดเดือนถัดไป · Admin ต้องอัปโหลดสลิปให้ครบก่อนสิ้นเดือน">
                <TriangleAlertIcon className="text-warning-ink" /> ค้าง {outstanding.length}
              </Button>
            )}
            <RangeStepper todaySide="left" label={fmtMonth(range.from)} current={range.from <= today && today <= range.to}
              onPrev={() => stepMonth(-1)} onNext={() => stepMonth(1)} onToday={() => setRange({ from: today.slice(0, 8) + "01", to: endOfMonth(today) })}
              pick={{ from: range.from, to: range.to, onPick: setRange }} />
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 group-data-[side=bottom]/dlg:px-0 py-4">
          {tab === "sets" && (
            <table className="w-full rounded-xl border text-xs">
              <tbody>
                {sets.map(({ inv, date }) => {
                  const stu = s.students.find((x) => x.id === inv.studentId)
                  const path = `/print/set/${inv.id}`
                  return (
                    <tr key={inv.id} className="border-b last:border-0 [&>td]:px-3 [&>td]:py-1">
                      <td>{fmtDate(date)}</td><td className="font-mono">{inv.number}</td><td>{nm(stu?.nickname ?? "—")}</td>
                      <td className="text-muted-foreground">{inv.payments.filter((p) => p.slip).length} สลิป</td>
                      <td className="text-right whitespace-nowrap">
                        <IconAction label="ดูตัวอย่าง" icon={EyeIcon} href={path} />
                        <IconAction label={canSend ? "ดาวน์โหลด PDF" : "ดาวน์โหลด PDF — เฉพาะ Director / Super Admin"} icon={DownloadIcon} href={`${path}#download`} disabled={!canSend} />
                        <IconAction label={canSend ? "แชร์ลิงก์" : "แชร์ — เฉพาะ Director / Super Admin"} icon={Share2Icon} onClick={() => shareLink(path, inv.number ?? "")} disabled={!canSend} />
                      </td>
                    </tr>
                  )
                })}
                {!sets.length && <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={5}>ไม่มีใบที่รับเงิน + ออกใบเสร็จแล้วในช่วงนี้</td></tr>}
              </tbody>
            </table>
          )}
          {tab === "tax" && (
            <div className="space-y-2">
              <table className="w-full rounded-xl border text-xs">
                <thead className="text-left text-muted-foreground"><tr className="border-b [&>th]:px-2 [&>th]:py-1.5">
                  <th>No.</th><th>Date</th><th>Time</th><th>Receipt No.</th><th>Cust name</th><th className="text-right">Amount</th><th>Bank Ref</th><th>Send</th>
                </tr></thead>
                <tbody>
                  {curTab.rows.map((r, i) => {
                    const m = sent[r.key]
                    return (
                      <tr key={r.key} className="border-b last:border-0 [&>td]:px-2 [&>td]:py-1">
                        <td className="text-muted-foreground">{i + 1}</td><td className="whitespace-nowrap">{fmtDate(r.date)}</td><td>{r.time || "—"}</td>
                        <td className="font-mono">{r.receiptNo}</td><td>{r.customer}</td><td className="text-right tabular-nums">{fmtMoney(r.amount)}</td><td className="font-mono">{r.bankRef || "—"}</td>
                        <td>{m ? <Pill tone="green" title={fmtDateTime(m.at)}><CheckIcon className="size-3" /> ส่งแล้ว</Pill> : <span className="text-muted-foreground">ยังไม่ส่ง</span>}</td>
                      </tr>
                    )
                  })}
                  {!curTab.rows.length && <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={8}>ไม่มีรายการที่รับเงิน + ออกใบเสร็จแล้วในช่วงนี้</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <DialogFooter className="shrink-0 flex-row flex-wrap items-center gap-2 border-t p-4 px-6">
          {tab === "sets"
            ? <span className="mr-auto text-sm">{sets.length} ชุด <InfoTip text="1 ชุด = ใบแจ้งหนี้ → สลิปโอนเงิน → ใบเสร็จ · รวมใน PDF เดียว · เลือกช่วงตามวันที่เงินเข้า" /></span>
            : <div className="mr-auto flex items-end gap-5">
                <span className="flex flex-col"><span className="text-xs text-muted-foreground">รวม</span><b className="text-base tabular-nums">{fmtMoney(totals.total)}</b></span>
                {totals.byBusiness.map((b) => <span key={b.business} className="flex flex-col"><span className="text-xs text-muted-foreground">{BUSINESS_LABEL[b.business]}</span><span className="text-sm tabular-nums">{fmtMoney(b.amount)}</span></span>)}
              </div>}
          {!canSend && <InfoTip text="ดูตัวอย่างได้ทุกคนที่เห็นเมนูนี้ · ดาวน์โหลด / แชร์ได้เฉพาะ Director / Super Admin" />}
          {tab === "tax" ? (
            <>
              {isSuper && <Button variant="outline" disabled={!unsent.length} onClick={() => report(s.markTaxSent(unsent.map((r) => r.key), true), "ทำเครื่องหมายส่งบัญชีแล้ว")}><CheckIcon /> ส่งบัญชีแล้ว ({unsent.length})</Button>}
              {isSuper && unsent.length < all.length && <Button variant="ghost" onClick={() => report(s.markTaxSent(all.map((r) => r.key), false), "ล้างเครื่องหมายแล้ว")}>ล้างเครื่องหมาย</Button>}
              <Button variant="outline" disabled={!canSend || !all.length || busy} onClick={share}><Share2Icon /> แชร์</Button>
              <Button disabled={!canSend || !all.length || busy} onClick={download}><DownloadIcon /> ดาวน์โหลด .xlsx</Button>
            </>
          ) : (
            <>
              <Button variant="outline" disabled={!sets.length} nativeButton={false} render={<a href={batchPath} target="_blank" rel="noreferrer" />}><EyeIcon /> ดูทั้งหมด</Button>
              <Button disabled={!canSend || !sets.length} nativeButton={false} render={<a href={`${batchPath}#download`} target="_blank" rel="noreferrer" />}><DownloadIcon /> ดาวน์โหลดทั้งหมด (PDF)</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
      <Dialog open={showOpen} onOpenChange={setShowOpen}>
        <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 lg:max-w-xl">
          <div className="shrink-0 space-y-3 p-4 pb-3 lg:p-6 lg:pr-14 lg:pb-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><TriangleAlertIcon className="size-4 text-warning-ink" /> {tx("ค้าง {0} ใบ — ยังไม่เข้าไฟล์เดือนนี้", [outstanding.length])}</DialogTitle>
              <DialogDescription>รายงานนับตามวันที่ลูกค้าโอนจริง ใบเหล่านี้ยังไม่มีเงินเข้า (หรือเงินเข้าแล้วแต่ยังไม่ยืนยัน) จึงไม่ถูก Export เดือนนี้</DialogDescription>
            </DialogHeader>
            <ul className="space-y-1 rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
              <li>• เมื่อลูกค้าโอนและยืนยันสลิปแล้ว ใบจะไปอยู่ในไฟล์ของเดือนที่โอนจริง — ถ้าโอนเดือนหน้า ก็รวมกับยอดเดือนหน้า</li>
              <li>• Admin ต้องอัปโหลดสลิปและยืนยันให้ครบก่อนสิ้นเดือน เพื่อให้ยอดเดือนนี้ครบ</li>
              <li>• ใบที่เงินเข้าแล้วแต่รอยืนยัน ควรจัดการก่อนเป็นอันดับแรก</li>
            </ul>
          </div>
          <ul className="min-h-0 flex-1 divide-y overflow-y-auto border-t">
            {outstanding.map(({ inv, reason }) => {
              const stu = s.students.find((x) => x.id === inv.studentId)
              const r = OUTSTANDING[reason]
              return (
                <li key={inv.id} className="flex items-center gap-2 px-6 group-data-[side=bottom]/dlg:px-0 py-2 text-xs">
                  <BranchCode code={s.branches.find((b) => b.id === inv.branchId)?.code ?? ""} />
                  <span className="w-36 shrink-0 truncate font-mono">{inv.number ?? "ร่าง"}</span>
                  <span className="min-w-0 flex-1 truncate">{nm(stu?.nickname ?? "—")}</span>
                  <Pill tone={r.tone}>{r.label}</Pill>
                  {onOpenInvoice && <Button variant="outline" size="s" className="h-7 shrink-0" onClick={() => { setShowOpen(false); onOpenInvoice(inv.id) }}>เปิดใบ</Button>}
                </li>
              )
            })}
          </ul>
        </DialogContent>
      </Dialog>
    </Dialog>
  )
}
