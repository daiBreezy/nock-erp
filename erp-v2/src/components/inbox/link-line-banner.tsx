"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { LinkIcon, XIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fmtDateTime } from "@/domain/dates"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import type { Conversation, ID } from "@/domain/types"

export type LinkTarget = { kind: "lead" | "family" | "student"; id: ID }

/**
 * owner 2026-12-15 — the round chat button of a person with NO chat sends you here: "?linkTo=<kind>:<id>".
 * A parent who added the OA but never wrote has no chat for us to read (LINE gives the account only with a message), so this says
 * what to ask for, and lists every LINE chat that is not yet linked to anyone — one tap on "ผูก" starts the link to this person.
 */
type Props = { target: LinkTarget; conversations: Conversation[]; onPick: (c: Conversation, familyId: ID | null) => void; onClose: () => void }

/** `sheet` = the same content inside a bottom sheet: the sheet brings its own title + ✕, so the card frame, the title row and the ✕ are left out */
function LinkLineContent({ target, conversations, onPick, onClose, sheet }: Props & { sheet?: boolean }) {
  const family = useStore((s) => (target.kind === "family" ? s.families.find((f) => f.id === target.id) : target.kind === "student" ? s.families.find((f) => f.id === s.students.find((k) => k.id === target.id)?.familyId) : undefined))
  const lead = useStore((s) => (target.kind === "lead" ? s.leads.find((l) => l.id === target.id) : undefined))
  const student = useStore((s) => (target.kind === "student" ? s.students.find((k) => k.id === target.id) : undefined))
  const name = lead?.name ?? (target.kind === "student" ? student?.nickname ?? student?.name : family?.name) ?? ""
  const unlinked = useMemo(() => conversations.filter((c) => !c.familyId && !c.leadId && !c.group && c.id.startsWith("line_")).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)), [conversations])
  const missingFamily = target.kind === "student" && !family
  return (
    <div className={cn("space-y-2 text-sm", !sheet && "rounded-xl bg-primary-soft p-3")}>
      {sheet ? <p className="text-xs text-muted-foreground">{tx("ถ้าผู้ปกครองเพิ่มเพื่อนแล้วแต่ยังไม่เห็นแชท ให้เขาพิมพ์ข้อความมาหาเรา 1 ครั้งก่อน แล้วแชทจะขึ้นที่นี่ — กด “ผูก” ที่แชทของเขา")}</p> : <div className="flex items-start gap-2">
        <LinkIcon className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="font-semibold">{tx("ผูก LINE ให้ {0}", [name])}</p>
          <p className="text-xs text-muted-foreground">{tx("ถ้าผู้ปกครองเพิ่มเพื่อนแล้วแต่ยังไม่เห็นแชท ให้เขาพิมพ์ข้อความมาหาเรา 1 ครั้งก่อน แล้วแชทจะขึ้นที่นี่ — กด “ผูก” ที่แชทของเขา")}</p>
        </div>
        <Button size="icon-s" variant="ghost" type="button" aria-label={tx("ปิด")} onClick={onClose}><XIcon /></Button>
      </div>}
      {missingFamily ? (
        <p className="text-xs text-warning-ink">{tx("นักเรียนคนนี้ยังไม่มีครอบครัว — สร้างครอบครัวก่อนจึงผูก LINE ได้")}</p>
      ) : unlinked.length === 0 ? (
        <p className="text-xs text-muted-foreground">{tx("ยังไม่มีแชท LINE ที่รอผูก")}</p>
      ) : (
        <ul className="space-y-1">
          {unlinked.map((c) => (
            <li key={c.id} className={cn("flex items-center gap-2 rounded-lg px-2.5 py-1.5", sheet ? "bg-muted/50" : "bg-background")}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{c.lineName ?? c.name}</p>
                <p className="text-2xs text-muted-foreground">{fmtDateTime(c.lastMessageAt)}</p>
              </div>
              <Button size="xs" variant="outline" type="button" className="max-sm:h-10 max-sm:px-4" onClick={() => onPick(c, family?.id ?? null)}>{tx("ผูก")}</Button>
            </li>
          ))}
        </ul>
      )}
      {/* the link reloads /inbox WITHOUT ?linkTo (ends the helper). In the sheet the ✕ already does that, so it is only on the card */}
      {!sheet && <Button size="xs" variant="ghost" type="button" className="text-muted-foreground" nativeButton={false} render={<Link href="/inbox" />}>{tx("ไปดูแชททั้งหมด")}</Button>}
    </div>
  )
}

/** desktop / tablet: the card above the chat list (a phone gets the icon button below instead) */
export function LinkLineBanner(props: Props) {
  return <div className="max-sm:hidden"><LinkLineContent {...props} /></div>
}

/**
 * owner 2026-12-23: on a phone the banner is an icon button in the header row, next to ⋯ — it opens the same list in a bottom sheet
 * (opens by itself the first time, since the person came here to link). Closing the sheet keeps the button; picking a chat ends the link.
 */
export function LinkLineButton(props: Props) {
  const [open, setOpen] = useState(false)
  useEffect(() => { setOpen(true) }, []) // eslint-disable-line react-hooks/set-state-in-effect
  const name = useStore((s) => {
    const t = props.target
    if (t.kind === "lead") return s.leads.find((l) => l.id === t.id)?.name
    if (t.kind === "student") { const k = s.students.find((x) => x.id === t.id); return k?.nickname ?? k?.name }
    return s.families.find((f) => f.id === t.id)?.name
  }) ?? ""
  return (
    <>
      <Button variant="ghost" size="icon-s" type="button" aria-label={tx("ผูก LINE ให้ {0}", [name])} onClick={() => setOpen(true)} className="relative shrink-0 text-primary sm:hidden">
        <LinkIcon />
        <span className="absolute top-2 right-2 size-2 rounded-full bg-primary" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:hidden">
          <DialogHeader>
            <DialogTitle>{tx("ผูก LINE ให้ {0}", [name])}</DialogTitle>
            <DialogDescription>{tx("เลือกแชท LINE ที่ยังไม่ผูก")}</DialogDescription>
          </DialogHeader>
          <LinkLineContent {...props} sheet onClose={() => { setOpen(false); props.onClose() }} />
        </DialogContent>
      </Dialog>
    </>
  )
}
