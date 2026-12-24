"use client"

import { ChevronDownIcon } from "@/components/icons"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/** A titled block of the invoice form / detail (owner 2026-11-05): Student · Promotion · Course · Advance · Bus · Summary —
 *  accordion rows, one open at a time; the collapsed row shows a one-line summary. Content stays mounted when closed. */
export function Section({ n, title, hint, summary, open, onToggle, children }: { n: number; title: string; hint?: string; summary: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section className="border-b last:border-b-0">
      <Button variant="row" size="inline" type="button" aria-expanded={open} onClick={onToggle} className={cn("flex min-h-12 w-full items-center gap-2 py-3 text-left", open && "sticky -top-4 z-10 rounded-none bg-popover hover:bg-popover")}>
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-foreground text-2xs text-background">{n}</span>
        <span className="text-sm font-semibold">{title}</span>
        {hint && <span className="text-xs text-muted-foreground">· {hint}</span>}
        {!open && <span className="ml-auto truncate text-xs text-muted-foreground tabular-nums">{summary}</span>}
        <ChevronDownIcon className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open ? "ml-auto" : "-rotate-90")} />
      </Button>
      <div hidden={!open} className="space-y-3 pb-4">{children}</div>
    </section>
  )
}
