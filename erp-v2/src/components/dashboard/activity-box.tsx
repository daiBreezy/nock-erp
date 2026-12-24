"use client"

import { useInlineMenus } from "@/components/ui/inline-menu-context"
import Link from "next/link"
import { useState } from "react"
import { ActivityIcon } from "@/components/icons"
import { toDateStr } from "@/domain/dates"
import type { ActivityEvent } from "@/domain/rules/activity"
import { useStore } from "@/store/store"
import { tx } from "@/lib/i18n"
import { Button } from "@/components/ui/button"
import { LogPanel } from "@/components/logs/log-view"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"

/**
 * ความเคลื่อนไหว (owner 2026-11-27: "data ที่ไหลเหมือนน้ำ ไม่ควรเป็น Section — แค่ Icon กดดูเมื่อจำเป็น") — an icon in the page header
 * (badge = today's count) that opens the feed. The events are the shared `buildActivity` ones, already cut down to this role + branch.
 */
export function ActivityButton({ events, today, branchIds, studentIds }: { events: ActivityEvent[]; today: string; /** the branches in view */ branchIds: string[]; /** a teacher: only their own students */ studentIds?: Set<string> }) {
  const [open, setOpen] = useState(false)
  const branches = useStore((st) => st.branches)
  const todayCount = events.filter((e) => toDateStr(new Date(e.at)) === today).length
  // inside the phone options sheet: a list row (icon · name · today's count), not an icon button with a hover tip
  const inRow = useInlineMenus().inline
  return (
    <>
      {inRow ? (
        <Button variant="ghost" type="button" data-keep-sheet onClick={() => setOpen(true)}>
          <ActivityIcon />{tx("ความเคลื่อนไหว")}
          {todayCount > 0 && <span className="ml-auto rounded-full bg-muted px-2 text-sm text-muted-foreground tabular-nums">{todayCount}</span>}
        </Button>
      ) : (
      <HoverCard>
        <HoverCardTrigger render={<Button variant="outline" size="icon-s" className="relative" aria-label={tx("ความเคลื่อนไหว")} onClick={() => setOpen(true)} />}>
          <ActivityIcon />
          {todayCount > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-4 rounded-full bg-primary px-1 text-2xs leading-4 font-semibold text-primary-foreground tabular-nums">{todayCount}</span>}
        </HoverCardTrigger>
        <HoverCardContent>{tx("ความเคลื่อนไหว")}</HoverCardContent>
      </HoverCard>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] grid-cols-[minmax(0,1fr)] overflow-y-auto lg:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ActivityIcon className="size-5" /> {tx("ความเคลื่อนไหว")}</DialogTitle>
            <DialogDescription>{tx("สิ่งที่เกิดขึ้นล่าสุดตามสิทธิ์และสาขาของคุณ")} · <Link href="/logs" className="underline underline-offset-2" onClick={() => setOpen(false)}>Logs &amp; Timeline</Link></DialogDescription>
          </DialogHeader>
          {open && <LogPanel id="log-dashboard" scope={{ branchIds, feed: events, studentIds, system: false }} branchCode={branchIds.length > 1 ? (id) => branches.find((b) => b.id === id)?.code ?? "" : undefined} defaultRange="week" pageSize={15} />}
        </DialogContent>
      </Dialog>
    </>
  )
}
