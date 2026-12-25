"use client"

import { BanknoteIcon } from "@/components/icons"
import { kpiMoney } from "@/components/app/kpi"
import { fmtMoney } from "@/domain/dates"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** the box of the big cards on the Dashboard's top row (FinanceKpi + StatKpi). Written once, so /kit can change it for both. */
export const BIG_KPI_CARD = "relative flex h-full min-w-0 flex-col gap-4 rounded-card bg-card p-5 shadow-sm ring-1 ring-foreground/5 max-sm:rounded-none max-sm:bg-transparent max-sm:shadow-none max-sm:ring-0 max-sm:px-0 max-sm:py-5"

/**
 * owner 2026-12-01 — the BIG money card of the top row (2 columns × 2 rows): money in and money still owed together, with the owed money split by how close it is to its due date.
 * It answers "where is the money right now?" (the revenue card down in the movement section answers "where is it heading?" — the 30-day trend and the yearly goal).
 * ACTUAL figures only (owner 2026-12-01): no comparison, no chart — what has been paid, what is still owed and how many invoices that is.
 */
export function FinanceKpi({ received, receivedN, waiting, soon, late, waitingN, soonN, lateN, className }: {
  /** received this month, and in how many invoices */
  received: number; receivedN: number
  /** owed, not yet due / due within 3 days / past due — the money and the number of invoices */
  waiting: number; soon: number; late: number
  waitingN: number; soonN: number; lateN: number
  className?: string
}) {
  const owed = waiting + soon + late
  const rows = [
    { key: "waiting", label: tx("ยังไม่ถึงกำหนด"), value: waiting, n: waitingN, dot: "bg-muted-foreground/40", red: false },
    { key: "soon", label: tx("ใกล้ครบ (ใน 3 วัน)"), value: soon, n: soonN, dot: "bg-warning", red: false },
    { key: "late", label: tx("เลยกำหนด"), value: late, n: lateN, dot: "bg-danger", red: late > 0 },
  ]
  return (
    <div className={cn(BIG_KPI_CARD, className)}>
      <p className="flex items-center gap-1.5 text-xs leading-4 text-muted-foreground"><BanknoteIcon className="size-3.5 shrink-0" aria-hidden />{tx("การเงิน")}</p>
      {/* owner 2026-12-01: every figure is NUMBER on top, its name under it, and the groups run left → right */}
      <div className="grid grid-cols-2 gap-x-6">
        <div className="min-w-0">
          <p className="text-3xl leading-tight font-semibold tracking-tight tabular-nums">{kpiMoney(received)}</p>
          <p className="mt-1 truncate text-sm text-muted-foreground">{tx("รับแล้วเดือนนี้")} <span className="tabular-nums">· {tx("{0} ใบ", [receivedN])}</span></p>
        </div>
        {/* owner 2026-12-23 (phone): the owed column hugs the right edge, in line with the amounts of the rows below */}
        <div className="min-w-0 max-sm:text-right">
          <p className="text-3xl leading-tight font-semibold tracking-tight tabular-nums text-foreground/50 max-sm:font-medium">{kpiMoney(owed)}</p>
          <p className="mt-1 truncate text-sm text-muted-foreground">{tx("รอชำระ")} <span className="tabular-nums">· {tx("{0} ใบ", [waitingN + soonN + lateN])}</span></p>
        </div>
      </div>
      {/* the owed money by how close it is to its due date — three columns, left → right */}
      {/* the money labels are long ("ใกล้ครบ (ใน 3 วัน) · 3 ใบ") — three columns only when the card is wide enough to show them whole (28rem), else one row each like the lead card */}
      <div className="@container mt-auto border-t pt-3">
      <ul className="flex flex-col gap-2 @[28rem]:grid @[28rem]:grid-cols-3 @[28rem]:gap-x-4 @[28rem]:gap-y-0">
        {rows.map((r) => (
          <li key={r.key} className="flex min-w-0 flex-row-reverse items-center justify-between gap-3 @[28rem]:block">
            <p className={cn("shrink-0 text-base leading-tight font-medium tabular-nums @[28rem]:text-lg", r.red ? "text-danger-ink" : "text-foreground/55")}>{fmtMoney(r.value)}</p>
            <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-muted-foreground @[28rem]:mt-0.5 @[28rem]:flex-none @[28rem]:text-xs">
              <span className={cn("size-1.5 shrink-0 rounded-full", r.dot)} />
              <span className="truncate">{r.label} <span className="tabular-nums">· {tx("{0} ใบ", [r.n])}</span></span>
            </p>
          </li>
        ))}
      </ul>
      </div>
    </div>
  )
}
