"use client"

import { useMemo } from "react"
import { Pill } from "@/components/app/badges"
import { RICH_MENU, RICH_MENU_ORDER, type RichMenuKey } from "@/domain/rules/rich-menu"
import type { Branch } from "@/domain/types"
import { useToday } from "@/lib/hooks"
import { richMenuPeople } from "@/lib/rich-menu-state"
import { tx } from "@/lib/i18n"
import { useStore } from "@/store/store"

/**
 * Which Rich Menu each family sees (owner 2026-12-14: design "Line Rich Menu 1 / 2 / 3-1 / 3-2").
 * The answer comes from `richMenuFor` — the same rule that will switch the menu per person on LINE.
 */
export function RichMenuByStatus({ branch }: { branch: Branch }) {
  const families = useStore((s) => s.families)
  const students = useStore((s) => s.students)
  const leads = useStore((s) => s.leads)
  const invoices = useStore((s) => s.invoices)
  const entitlements = useStore((s) => s.entitlements)
  const leaves = useStore((s) => s.leaves)
  const staff = useStore((s) => s.staff)
  const today = useToday()
  const counts = useMemo(() => {
    const out: Record<RichMenuKey, number> = { lead: 0, parent: 0, driverKids: 0, driverNoKids: 0 }
    for (const p of richMenuPeople({ families, students, leads, invoices, entitlements, leaves, staff }, today)) if (p.branchIds.includes(branch.id) || (p.staffId && p.branchIds.length === 0)) out[p.key]++
    return out
  }, [families, students, leads, invoices, entitlements, leaves, staff, today, branch.id])

  return (
    <div className="mt-4 rounded-2xl border">
      <div className="border-b px-3 py-2">
        <p className="text-sm font-medium">{tx("เมนูตามสถานะ")}</p>
        <p className="text-xs text-muted-foreground">{tx("LINE จะสลับเมนูให้แต่ละครอบครัวตามสถานะ — ตารางนี้บอกว่าใครเห็นเมนูไหน และตอนนี้มีกี่ครอบครัว")}</p>
      </div>
      <ul className="divide-y">
        {RICH_MENU_ORDER.map((key) => {
          const m = RICH_MENU[key]
          return (
            <li key={key} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-x-3 gap-y-1 px-3 py-2.5 text-sm">
              <span className="font-medium">{m.name}</span>
              <span className="min-w-0">
                <span className="block truncate">{tx(m.who)}</span>
                <span className="mt-1 flex flex-wrap gap-1">{m.buttons.map((b) => <Pill key={b.id}>{tx(b.label)}</Pill>)}</span>
              </span>
              <span className="text-right tabular-nums text-muted-foreground" title={tx("ครอบครัว / คนขับในสาขานี้")}>{counts[key]}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
