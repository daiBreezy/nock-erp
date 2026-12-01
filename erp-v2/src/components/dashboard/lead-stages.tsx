"use client"

import { tagHex } from "@/components/app/tags"
import { tx } from "@/lib/i18n"

export type StageCount = { key: "contact" | "test" | "trial" | "closing"; label: string; value: number }

/**
 * owner 2026-12-01 — "where is each lead right now?": the leads still being chased, split by pipeline stage. A footer for the Lead card (same strip as the revenue card's yearly goal):
 * one stacked bar, then each stage with its count. The stage colours are the CRM tags' own colours (tags.ts — one tag, one colour). It is a "right now" figure — it does not follow the 7/30/90-day filter.
 */
export function LeadStages({ stages }: { stages: StageCount[] }) {
  const total = stages.reduce((a, s) => a + s.value, 0)
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="whitespace-nowrap font-medium">{tx("Lead ตามขั้นตอนตอนนี้")}</span>
        <span className="truncate whitespace-nowrap tabular-nums text-muted-foreground">{tx("กำลังตาม {0} ราย", [total])}</span>
      </div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={stages.map((s) => `${tx(s.label)} ${s.value}`).join(" · ")}>
        {stages.filter((s) => s.value > 0).map((s) => <span key={s.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(s.value / total) * 100}%`, background: tagHex("leadStage", s.key) }} />)}
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs tabular-nums">
        {stages.map((s) => (
          <span key={s.key} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground"><span className="size-2 shrink-0 rounded-full" style={{ background: tagHex("leadStage", s.key) }} /><span className="truncate">{tx(s.label)}</span></span>
            <span className="font-medium">{s.value}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
