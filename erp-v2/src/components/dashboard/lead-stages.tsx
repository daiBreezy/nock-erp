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
      <ul className="flex flex-col gap-2 @[14rem]:grid @[14rem]:grid-cols-3 @[14rem]:gap-x-3 @[14rem]:gap-y-0">
        {stages.map((s) => (
          <li key={s.key} className="flex min-w-0 flex-row-reverse items-center justify-between gap-3 @[14rem]:block">
            <p className="shrink-0 text-base leading-tight font-medium tabular-nums @[14rem]:text-lg">{s.value}</p>
            <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-muted-foreground @[14rem]:mt-0.5 @[14rem]:flex-none @[14rem]:text-xs">
              <span className="size-1.5 shrink-0 rounded-full" style={{ background: tagHex("leadStage", s.key) }} />
              <span className="truncate">{s.label}</span>
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
