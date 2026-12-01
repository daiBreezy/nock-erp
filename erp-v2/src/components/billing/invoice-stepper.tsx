"use client"

import { BadgeCheckIcon, BanknoteIcon, LinkIcon, ReceiptTextIcon, SendIcon, type LucideIcon } from "lucide-react"
import { Fragment } from "react"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import type { InvoiceStep, StepKey, StepState } from "@/domain/rules/invoice-steps"
import { cn } from "@/lib/utils"
import { tx } from "@/lib/i18n"

const ICON: Record<StepKey, LucideIcon> = { approve: BadgeCheckIcon, send: SendIcon, pay: BanknoteIcon, receipt: ReceiptTextIcon }
/** the colour language of every status (components/app/badges.tsx › STATUS): gray idle · amber our move · blue waiting for the parent · violet money to confirm · green done */
const DISC: Record<StepState, string> = {
  idle: "bg-muted text-muted-foreground/60",
  todo: "bg-warning-soft text-warning-ink",
  waiting: "bg-info-soft text-info-ink",
  money: "bg-special-soft text-special-ink",
  done: "bg-success-soft text-success-ink",
}

/**
 * owner 2026-12-01 — an invoice's life as four icons joined by a line (อนุมัติ → ส่ง → ชำระ → ใบเสร็จ). Each disc takes its colour from the step's state; the line is solid
 * green up to the last finished step and dashed after. A finished step that went BY HAND (no LINE) keeps its green and carries a small link badge at the top right.
 * Hover an icon for what it means. `null` (a void invoice) shows a dash.
 */
export function InvoiceStepper({ steps }: { steps: InvoiceStep[] | null }) {
  if (!steps) return <span className="text-muted-foreground">—</span>
  return (
    <span className="inline-flex items-center" role="list" aria-label={tx("ขั้นตอนของใบแจ้งหนี้")}>
      {steps.map((s, i) => {
        const Icon = ICON[s.key]
        return (
          <Fragment key={s.key}>
            {i > 0 && <span aria-hidden className={cn("h-0 w-2 border-t-2", steps[i - 1].state === "done" ? "border-success/60" : "border-dashed border-border")} />}
            <HoverCard>
              <HoverCardTrigger render={<span role="listitem" tabIndex={0} aria-label={`${s.label}: ${s.detail}`} className={cn("relative grid size-6 shrink-0 cursor-default place-items-center rounded-full", DISC[s.state])} />}>
                <Icon className="size-3" />
                {s.manual && <span className="absolute -right-1 -top-1 grid size-3.5 place-items-center rounded-full bg-card text-muted-foreground ring-1 ring-border"><LinkIcon className="size-2" /></span>}
              </HoverCardTrigger>
              <HoverCardContent side="top" className="w-auto max-w-64 px-3 py-2 text-xs"><b>{tx(s.label)}</b><br />{s.detail}</HoverCardContent>
            </HoverCard>
          </Fragment>
        )
      })}
    </span>
  )
}
