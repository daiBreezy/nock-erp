"use client"

import { useMemo } from "react"
import { FileTextIcon } from "@/components/icons"
import { CreditTag } from "@/components/app/credit-tag"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { fmtDate, fmtMoney } from "@/domain/dates"
import * as Bill from "@/domain/rules/billing"
import type { DateStr, ID } from "@/domain/types"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

/**
 * owner 2026-11-26 — following up the invoices that were SENT to a parent and are not paid yet. The Invoice column of the Student / Family lists draws one
 * receipt icon per row (none when nothing is waiting); its colour follows the nearest pay-by date: under 3 days (or overdue) red · under 7 yellow · 7+ grey.
 * Hover = every such invoice (number · child · owed · pay-by date · what is holding it).
 */
const TONE_INK = { red: "text-danger", amber: "text-warning", gray: "text-muted-foreground" } as const

/** every sent-and-unpaid invoice, grouped by child — built once per page, then each row just looks its children up */
export function useFollowedByStudent(today: DateStr) {
  const invoices = useStore((s) => s.invoices)
  const branches = useStore((s) => s.branches)
  const courses = useStore((s) => s.courses)
  const classes = useStore((s) => s.classes)
  const holidays = useStore((s) => s.holidays)
  return useMemo(() => {
    const all = new Set(invoices.filter(Bill.isFollowed).map((i) => i.studentId))
    const list = Bill.followedInvoices(invoices, all, today, (i) => {
      const b = branches.find((x) => x.id === i.branchId)
      return b ? Math.max(0, Bill.owedOn(i, Bill.invoiceTotals(i, { branch: b, courses, classes, holidays }).total)) : 0
    })
    const m = new Map<ID, Bill.FollowedInvoice[]>()
    for (const f of list) m.set(f.studentId, [...(m.get(f.studentId) ?? []), f])
    return (ids: ID[]) => ids.flatMap((id) => m.get(id) ?? []).sort((a, b) => a.days - b.days)
  }, [invoices, branches, courses, classes, holidays, today])
}

/** one Credit Course (CC) of the child, as the merged INV column needs it (owner 2026-12-02) */
export interface CreditFollow { id: ID; course: string; amount: number; /** "ติดมา … · เลยกำหนด …" line */ text: string; reason: string; /** overdue → the CC icon turns red */ overdue: boolean; /** the invoice that carries it (none = "ยังไม่มีใบ") */ invoiceId?: ID; /** its number, or null while it is only a draft */ invoiceNumber?: string | null }

/**
 * owner 2026-12-02 — ONE finance column: the sent-and-unpaid invoices (file icon, coloured by the nearest pay-by date) + Credit Course (pink icon, red when
 * overdue) + Credit Session (violet icon with the session count). Icons only, no background; hover = the lists BY INVOICE: each invoice with the CC / CS it carries.
 * `invoiceSessions` = CS already spent on an invoice (a Credit Note from Credit Session); `sessions` = CS still open (not on any invoice).
 */
export function InvoiceFollowCell({ items, nameOf, credit = [], sessions = 0, invoiceSessions = {} }: { items: Bill.FollowedInvoice[]; nameOf: (studentId: ID) => string; credit?: CreditFollow[]; sessions?: number; invoiceSessions?: Record<ID, number> }) {
  const usedCs = Object.values(invoiceSessions).reduce((a, n) => a + n, 0)
  if (!items.length && !credit.length && sessions === 0 && usedCs === 0) return null
  const worst = items[0]
  const when = (f: Bill.FollowedInvoice) => (f.days < 0 ? tx("เกินกำหนด {0} วัน", [-f.days]) : f.days === 0 ? tx("ครบกำหนดวันนี้") : tx("อีก {0} วัน", [f.days]))
  const total = items.reduce((a, f) => a + f.owed, 0)
  // groups: the followed invoices first, then invoices that carry only a CC / CS (drafts …), then CC with no invoice at all
  const followed = new Map(items.map((f) => [f.id, f]))
  const otherIds = [...new Set([...credit.map((c) => c.invoiceId), ...Object.keys(invoiceSessions)].filter((id): id is ID => !!id && !followed.has(id)))]
  const noInvoice = credit.filter((c) => !c.invoiceId)
  const ccRows = (list: CreditFollow[]) => (
    <ul className="space-y-1">
      {list.map((c) => (
        <li key={c.id} className="text-xs">
          <p className="flex items-center gap-1.5 text-foreground"><CreditTag kind="cc" plain tone={c.overdue ? "red" : undefined} /><span className="min-w-0 flex-1 truncate">{c.course}</span><span className="tabular-nums">{fmtMoney(c.amount).replace("฿", "")}</span></p>
          <p className={cn("pl-5", c.overdue ? "text-danger" : "text-muted-foreground")}>{c.text}</p>
          <p className="pl-5 text-muted-foreground">{tx("นัดจ่าย:")} {c.reason}</p>
        </li>
      ))}
    </ul>
  )
  const csRow = (n: number) => <p className="flex items-center gap-1.5 text-xs text-foreground"><CreditTag kind="cs" plain /> Credit Session (CS) · {n} {tx("คาบ")} <span className="text-muted-foreground">— {tx("ใช้ลดในใบนี้")}</span></p>
  return (
    <HoverCard>
      <HoverCardTrigger render={<span tabIndex={0} className="inline-flex cursor-default items-center gap-2" />}>
        {worst && (
          <span role="img" aria-label={tx("ใบแจ้งหนี้ที่ส่งแล้วยังไม่ชำระ {0} ใบ", [items.length])} className={cn("inline-flex items-center gap-0.5", TONE_INK[worst.tone])}>
            <FileTextIcon className="size-4" />
            {items.length > 1 && <span className="text-xs font-medium tabular-nums">{items.length}</span>}
          </span>
        )}
        {credit.length > 0 && <CreditTag kind="cc" plain tone={credit.some((c) => c.overdue) ? "red" : undefined} />}
        {sessions + usedCs > 0 && <CreditTag kind="cs" plain days={String(sessions + usedCs)} />}
      </HoverCardTrigger>
      <HoverCardContent side="bottom" align="start" className="w-96 space-y-0 divide-y leading-relaxed">
        {items.length > 0 && (
          <p className="flex items-baseline justify-between gap-3 pb-2"><span className="font-medium text-foreground">{tx("ส่งแล้ว ยังไม่ชำระ")} ({items.length})</span><span className="font-semibold tabular-nums text-foreground">{fmtMoney(total)}</span></p>
        )}
        {items.map((f) => (
          <div key={f.id} className="space-y-1.5 py-2 first:pt-0">
            <div className="space-y-0.5">
              <p className="flex items-baseline justify-between gap-3"><span className="min-w-0 truncate font-medium text-foreground">{f.number ?? tx("ใบร่าง")} · {nameOf(f.studentId)}</span><span className="shrink-0 tabular-nums text-foreground">{fmtMoney(f.owed)}</span></p>
              <p className={cn("text-xs", TONE_INK[f.tone])}>{tx("ครบกำหนด {0}", [fmtDate(f.due)])} · {when(f)}{f.assumed && <span className="text-muted-foreground"> · {tx("ไม่ได้ระบุ นับ 14 วันจากวันที่ส่ง")}</span>}</p>
              {(f.slipWaiting || f.delivery === "failed" || f.delivery === "no_line") && (
                <p className="text-xs text-muted-foreground">{f.slipWaiting ? tx("มีสลิปรอยืนยันยอดที่ Billing") : f.delivery === "failed" ? tx("ส่ง LINE ไม่สำเร็จ") : tx("ไม่มี LINE — ยังไม่ถึงผู้ปกครอง")}</p>
              )}
            </div>
            {(credit.some((c) => c.invoiceId === f.id) || invoiceSessions[f.id]) && (
              <div className="space-y-1 border-l-2 pl-2.5">
                {ccRows(credit.filter((c) => c.invoiceId === f.id))}
                {invoiceSessions[f.id] > 0 && csRow(invoiceSessions[f.id])}
              </div>
            )}
          </div>
        ))}
        {otherIds.map((id) => {
          const list = credit.filter((c) => c.invoiceId === id)
          return (
            <div key={id} className="space-y-1.5 py-2 first:pt-0">
              <p className="text-xs"><span className="font-medium text-foreground">{list[0]?.invoiceNumber ?? tx("ใบร่าง")}</span> <span className="text-muted-foreground">— {tx("ยังไม่ได้ส่งผู้ปกครอง")}</span></p>
              <div className="space-y-1 border-l-2 pl-2.5">
                {ccRows(list)}
                {invoiceSessions[id] > 0 && csRow(invoiceSessions[id])}
              </div>
            </div>
          )
        })}
        {noInvoice.length > 0 && (
          <div className="space-y-1.5 py-2 first:pt-0">
            <p className="text-xs font-medium text-foreground">{tx("ยังไม่มีใบแจ้งหนี้")}</p>
            <div className="border-l-2 pl-2.5">{ccRows(noInvoice)}</div>
          </div>
        )}
        {sessions > 0 && (
          <p className="flex items-center gap-1.5 pt-2 text-xs first:pt-0"><CreditTag kind="cs" plain /> <span className="font-medium text-foreground">Credit Session (CS) · {sessions} {tx("คาบ")}</span> — {tx("คาบที่โรงเรียนติดผู้ปกครอง ยังไม่ได้ใช้")}</p>
        )}
      </HoverCardContent>
    </HoverCard>
  )
}

/** the ⓘ of the column header: what the colours mean */
export function InvoiceFollowInfo() {
  return <span className="block whitespace-pre-line">{tx("ใบแจ้งหนี้ที่ส่งแล้วยังไม่ชำระ · สีตามวันครบกำหนด\nแดง: ไม่ถึง 3 วัน / เกินกำหนด\nเหลือง: ไม่ถึง 7 วัน\nเทา: 7 วันขึ้นไป\nไอคอนชมพู = CC เรียนก่อนจ่าย (แดงเมื่อเลยกำหนด) · ไอคอนม่วง = CS คาบที่โรงเรียนติดผู้ปกครอง (ตัวเลข = จำนวนคาบ)\nไม่มีอะไรค้าง = ไม่แสดง icon")}</span>
}
