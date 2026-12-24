"use client"

import { useState } from "react"
import { SunIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { tx } from "@/lib/i18n"

/**
 * ผลกระทบ (owner 2026-12-01: "แสดงเป็น Icon Button ดีกว่า"): the Special-Period / year-change impact is not a block on the page — an icon button with the count as a badge,
 * a hover says what it is, a click opens the rows. Same pattern as the ความเคลื่อนไหว button (ActivityButton). `children` get a `close` so a row can shut the list when it opens something.
 */
export function ImpactButton({ total, children }: { total: number; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <HoverCard>
        <HoverCardTrigger render={<Button variant="outline" size="icon-s" className="relative" aria-label={tx("ผลกระทบ")} onClick={() => setOpen(true)} />}>
          <SunIcon />
          {total > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-primary px-1 text-2xs leading-4 font-semibold text-primary-foreground tabular-nums">{total}</span>}
        </HoverCardTrigger>
        <HoverCardContent>{tx("ผลกระทบ")}</HoverCardContent>
      </HoverCard>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto lg:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><SunIcon className="size-5" /> {tx("ผลกระทบ")}</DialogTitle>
            <DialogDescription>{tx("ช่วงพิเศษและการเลื่อนชั้นที่จะกระทบนักเรียน")}</DialogDescription>
          </DialogHeader>
          <ul className="space-y-0">{children(() => setOpen(false))}</ul>
        </DialogContent>
      </Dialog>
    </>
  )
}
