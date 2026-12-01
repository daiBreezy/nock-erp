"use client"

import { tagHex } from "@/components/app/tags"

export type StageCount = { key: "contact" | "test" | "trial" | "closing"; label: string; value: number }

/**
 * owner 2026-12-01 — "where is each lead right now?": the leads still being chased, split by pipeline stage — on the "leads being chased" KPI card (it is the important one, so the detail lives
 * on the card itself). One stacked bar, then each stage as a small number with its name under it, left → right (the same order as the finance card's columns). The stage colours are the CRM
 * tags' own colours (tags.ts — one tag, one colour). A "right now" figure.
 */
export function LeadStageColumns({ stages }: { stages: StageCount[] }) {
  const total = stages.reduce((a, s) => a + s.value, 0)
  return (
    <div className="space-y-3">
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={stages.map((s) => `${s.label} ${s.value}`).join(" · ")}>
        {stages.filter((s) => s.value > 0).map((s) => <span key={s.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(s.value / total) * 100}%`, background: tagHex("leadStage", s.key) }} />)}
      </div>
      <ul className="grid grid-cols-3 gap-x-3">
        {stages.map((s) => (
          <li key={s.key} className="min-w-0">
            <p className="text-lg leading-tight font-medium tabular-nums">{s.value}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-1.5 shrink-0 rounded-full" style={{ background: tagHex("leadStage", s.key) }} />
              <span className="truncate">{s.label}</span>
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
