"use client"

import { BanknoteIcon } from "lucide-react"
import { kpiMoney } from "@/components/app/kpi"
import { fmtMoney } from "@/domain/dates"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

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
    <div className={cn("relative flex h-full min-w-0 flex-col gap-4 rounded-[1.125rem] bg-card p-5 shadow-sm ring-1 ring-foreground/5", className)}>
      <p className="flex items-center gap-1.5 text-xs leading-4 text-muted-foreground"><BanknoteIcon className="size-3.5 shrink-0" aria-hidden />{tx("การเงิน")}</p>
      {/* owner 2026-12-01: every figure is NUMBER on top, its name under it, and the groups run left → right */}
      <div className="grid grid-cols-2 gap-x-6">
        <div className="min-w-0">
          <p className="text-3xl leading-tight font-semibold tracking-tight tabular-nums">{kpiMoney(received)}</p>
          <p className="mt-1 truncate text-sm text-muted-foreground">{tx("รับแล้วเดือนนี้")} <span className="tabular-nums">· {tx("{0} ใบ", [receivedN])}</span></p>
        </div>
        <div className="min-w-0">
          <p className="text-3xl leading-tight font-semibold tracking-tight tabular-nums text-foreground/50">{kpiMoney(owed)}</p>
          <p className="mt-1 truncate text-sm text-muted-foreground">{tx("รอชำระ")} <span className="tabular-nums">· {tx("{0} ใบ", [waitingN + soonN + lateN])}</span></p>
        </div>
      </div>
      {/* the owed money by how close it is to its due date — three columns, left → right */}
      <ul className="mt-auto grid grid-cols-3 gap-x-4 border-t pt-3">
        {rows.map((r) => (
          <li key={r.key} className="min-w-0">
            <p className={cn("text-lg leading-tight font-medium tabular-nums", r.red ? "text-danger-ink" : "text-foreground/55")}>{fmtMoney(r.value)}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("size-1.5 shrink-0 rounded-full", r.dot)} />
              <span className="truncate">{r.label} <span className="tabular-nums">· {tx("{0} ใบ", [r.n])}</span></span>
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
