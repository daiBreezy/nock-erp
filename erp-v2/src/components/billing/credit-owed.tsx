"use client"

import { ReceiptIcon } from "@/components/icons"
import { CreditTag } from "@/components/app/credit-tag"
import { Pill } from "@/components/app/badges"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fmtDate, fmtMoney, toDateStr } from "@/domain/dates"
import { creditAgeDays, creditDue, creditOwedTotal, creditState, creditSummary, invoiceOfCredit } from "@/domain/rules/credit"
import { can } from "@/domain/rules/permissions"
import type { Entitlement, ID } from "@/domain/types"
import { useNow } from "@/lib/hooks"
import { useStore } from "@/store/store"
import { nm } from "@/lib/i18n"

/** the credit courses of these branches that still owe money (not invoiced, or invoiced and unpaid) */
export function useCreditOwed(branchIds: ID[]): Entitlement[] {
  const ents = useStore((s) => s.entitlements)
  const invoices = useStore((s) => s.invoices)
  const students = useStore((s) => s.students)
  return ents.filter((e) => {
    const st = creditState(e, invoices)
    return (st === "open" || st === "invoiced") && branchIds.includes(students.find((x) => x.id === e.studentId)?.branchId ?? "")
  })
}

/** Billing › Credit Course card opens this (owner 2026-11-19): who studies before paying, how long, and a shortcut to invoice them */
export function CreditOwedDialog({ branchIds, onClose, onInvoice }: { branchIds: ID[]; onClose: () => void; onInvoice: (studentId: ID, invoiceId?: ID) => void }) {
  const today = toDateStr(useNow(60_000))
  const me = useStore((s) => s.me())
  const invoices = useStore((s) => s.invoices)
  const students = useStore((s) => s.students)
  const courses = useStore((s) => s.courses)
  const owed = useCreditOwed(branchIds)
  const sum = creditSummary(owed, invoices, today)
  const byStudent = [...new Map(owed.map((e) => [e.studentId, owed.filter((x) => x.studentId === e.studentId)])).entries()]
    .map(([studentId, list]) => ({ student: students.find((x) => x.id === studentId), list, age: Math.max(...list.map((e) => creditAgeDays(e, today))), hasOpen: list.some((e) => creditState(e, invoices) === "open"), due: list.map((e) => creditDue(e, invoices, today)).sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999))[0] }))
    .sort((a, b) => b.age - a.age)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto lg:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CreditTag /> เรียนก่อนจ่าย · ค้าง {fmtMoney(sum.chased)}</DialogTitle>
          <DialogDescription>นักเรียนที่เรียนไปก่อนโดยยังไม่ชำระ — เรียงตามค้างนานสุด</DialogDescription>
        </DialogHeader>
        {(sum.chased > 0 || sum.badDebt > 0) && (
          <dl className="grid grid-cols-2 gap-2 rounded-xl bg-muted/40 p-2.5 text-xs sm:grid-cols-4" aria-label="สรุปยอด CC ตามอายุหนี้">
            {([["ยังไม่ถึงกำหนด", sum.notDue], ["ยังไม่มีกำหนดชำระ", sum.noDue], ["เลย 1–7 วัน", sum.over1to7], ["เลยเกิน 7 วัน", sum.over8plus]] as const).map(([k, v]) => (
              <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold tabular-nums">{fmtMoney(v)}</dd></div>
            ))}
            <div className="col-span-2 sm:col-span-4"><dt className="inline text-muted-foreground">หนี้เสีย (แยกจากยอดค้าง) </dt><dd className="inline font-semibold tabular-nums">{fmtMoney(sum.badDebt)}</dd></div>
          </dl>
        )}
        {byStudent.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">ไม่มีนักเรียนที่ค้าง Credit</p>}
        <ul className="divide-y divide-border">
          {byStudent.map(({ student, list, hasOpen, due }) => (
            <li key={student?.id} className="flex items-center gap-2 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{nm(student?.nickname)} <span className="font-normal text-muted-foreground">{nm(student?.name)}</span></p>
                <p className="truncate text-xs text-muted-foreground">
                  {list.map((e) => courses.find((c) => c.id === e.courseId)?.name ?? "คอร์ส").join(", ")} · เริ่ม {fmtDate(list.map((e) => e.from).sort()[0])}
                  {list.some((e) => invoiceOfCredit(e, invoices)) && " · มีใบแล้ว"}
                </p>
              </div>
              <Pill tone={due.tone}>{due.text}</Pill>
              <span className="shrink-0 font-semibold tabular-nums">{fmtMoney(creditOwedTotal(list))}</span>
              {(() => {
                const live = list.map((e) => invoiceOfCredit(e, invoices)).find(Boolean)
                if (live) return <Button size="xs" variant="outline" onClick={() => onInvoice(student!.id, live.id)}><ReceiptIcon /> เปิดใบ</Button>
                return hasOpen && can(me, "billing.manage") ? <Button size="xs" variant="outline" onClick={() => onInvoice(student!.id)}><ReceiptIcon /> ออกใบ</Button> : null
              })()}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
