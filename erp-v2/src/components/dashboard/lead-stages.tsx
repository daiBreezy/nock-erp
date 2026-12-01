"use client"

import { tagHex } from "@/components/app/tags"

export type StageCount = { key: "contact" | "test" | "trial" | "closing"; label: string; value: number }

/**
 * owner 2026-12-01 — "where is each lead right now?": the leads still being chased, split by pipeline stage — on the "leads being chased" KPI card (it is the important one, so the detail lives
 * on the card itself). Each stage as a small number with its name under it (no bar — owner 2026-12-01), left → right (the same order as the finance card's columns). The stage colours are the CRM
 * tags' own colours (tags.ts — one tag, one colour). A "right now" figure.
 */
export function LeadStageColumns({ stages }: { stages: StageCount[] }) {
  return (
    <div>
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
