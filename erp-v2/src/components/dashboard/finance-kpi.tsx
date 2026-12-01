"use client"

import { BanknoteIcon } from "lucide-react"
import { kpiMoney } from "@/components/app/kpi"
import { Delta } from "@/components/reports/charts"
import { fmtMoney } from "@/domain/dates"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/**
 * owner 2026-12-01 — the BIG money card of the top row (2 columns × 2 rows): money in and money still owed together, with the owed money split by how close it is to its due date.
 * It answers "where is the money right now?" (the revenue card down in the movement section answers "where is it heading?" — the 30-day trend and the yearly goal).
 * Same shell as the KPI cards, only larger; numbers, no chart.
 */
export function FinanceKpi({ received, change, waiting, soon, late, className }: {
  /** received this month */
  received: number
  /** % against the same day of last month; null = nothing to compare */
  change: number | null
  /** owed, not yet due / due within 3 days / past due */
  waiting: number; soon: number; late: number
  className?: string
}) {
  const owed = waiting + soon + late
  const rows = [
    { key: "waiting", label: tx("ยังไม่ถึงกำหนด"), value: waiting, dot: "bg-muted-foreground/40", red: false },
    { key: "soon", label: tx("ใกล้ครบ (ใน 3 วัน)"), value: soon, dot: "bg-warning", red: false },
    { key: "late", label: tx("เลยกำหนด"), value: late, dot: "bg-danger", red: late > 0 },
  ]
  return (
    <div className={cn("relative flex h-full min-w-0 flex-col gap-4 rounded-xl bg-card p-5 shadow-sm ring-1 ring-foreground/5", className)}>
      <p className="flex items-center gap-1.5 text-xs leading-4 text-muted-foreground"><BanknoteIcon className="size-3.5 shrink-0" aria-hidden />{tx("การเงิน")}</p>
      <div className="grid grid-cols-2 gap-x-6">
        <div className="min-w-0 space-y-1">
          <p className="truncate text-sm text-muted-foreground">{tx("รับแล้วเดือนนี้")}</p>
          <p className="text-3xl leading-tight font-semibold tracking-tight tabular-nums">{kpiMoney(received)}</p>
          <p className="flex min-h-4 items-center gap-1 text-xs text-muted-foreground">{change !== null && isFinite(change) ? <><Delta value={Math.round(change)} /><span className="truncate">{tx("เทียบเดือนก่อน วันเดียวกัน")}</span></> : null}</p>
        </div>
        <div className="min-w-0 space-y-1">
          <p className="truncate text-sm text-muted-foreground">{tx("รอชำระ")}</p>
          <p className="text-3xl leading-tight font-semibold tracking-tight tabular-nums">{kpiMoney(owed)}</p>
          <p className={cn("min-h-4 truncate text-xs", late > 0 ? "text-danger-ink" : "text-muted-foreground")}>{late > 0 ? tx("เลยกำหนด {0}", [fmtMoney(late)]) : tx("ยังไม่มีใบเลยกำหนด")}</p>
        </div>
      </div>
      {/* the owed money by how close it is to its due date */}
      <ul className="mt-auto space-y-1.5 border-t pt-3 text-sm">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2">
            <span className={cn("size-1.5 shrink-0 rounded-full", r.dot)} />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{r.label}</span>
            <span className={cn("tabular-nums font-medium", r.red ? "text-danger-ink" : "text-foreground")}>{fmtMoney(r.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
