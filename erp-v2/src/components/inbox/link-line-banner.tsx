"use client"

import { useMemo } from "react"
import Link from "next/link"
import { LinkIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { fmtDateTime } from "@/domain/dates"
import { tx } from "@/lib/i18n"
import { useStore } from "@/store/store"
import type { Conversation, ID } from "@/domain/types"

export type LinkTarget = { kind: "lead" | "family" | "student"; id: ID }

/**
 * owner 2026-12-15 — the round chat button of a person with NO chat sends you here: "?linkTo=<kind>:<id>".
 * A parent who added the OA but never wrote has no chat for us to read (LINE gives the account only with a message), so this says
 * what to ask for, and lists every LINE chat that is not yet linked to anyone — one tap on "ผูก" starts the link to this person.
 */
export function LinkLineBanner({ target, conversations, onPick, onClose }: { target: LinkTarget; conversations: Conversation[]; onPick: (c: Conversation, familyId: ID | null) => void; onClose: () => void }) {
  const family = useStore((s) => (target.kind === "family" ? s.families.find((f) => f.id === target.id) : target.kind === "student" ? s.families.find((f) => f.id === s.students.find((k) => k.id === target.id)?.familyId) : undefined))
  const lead = useStore((s) => (target.kind === "lead" ? s.leads.find((l) => l.id === target.id) : undefined))
  const student = useStore((s) => (target.kind === "student" ? s.students.find((k) => k.id === target.id) : undefined))
  const name = lead?.name ?? (target.kind === "student" ? student?.nickname ?? student?.name : family?.name) ?? ""
  const unlinked = useMemo(() => conversations.filter((c) => !c.familyId && !c.leadId && !c.group && c.id.startsWith("line_")).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)), [conversations])
  const missingFamily = target.kind === "student" && !family
  return (
    <div className="space-y-2 rounded-xl bg-primary/5 p-3 text-sm">
      <div className="flex items-start gap-2">
        <LinkIcon className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="font-semibold">{tx("ผูก LINE ให้ {0}", [name])}</p>
          <p className="text-xs text-muted-foreground">{tx("ถ้าผู้ปกครองเพิ่มเพื่อนแล้วแต่ยังไม่เห็นแชท ให้เขาพิมพ์ข้อความมาหาเรา 1 ครั้งก่อน แล้วแชทจะขึ้นที่นี่ — กด “ผูก” ที่แชทของเขา")}</p>
        </div>
        <Button size="icon-xs" variant="ghost" type="button" aria-label={tx("ปิด")} onClick={onClose}><XIcon /></Button>
      </div>
      {missingFamily ? (
        <p className="text-xs text-warning-ink">{tx("นักเรียนคนนี้ยังไม่มีครอบครัว — สร้างครอบครัวก่อนจึงผูก LINE ได้")}</p>
      ) : unlinked.length === 0 ? (
        <p className="text-xs text-muted-foreground">{tx("ยังไม่มีแชท LINE ที่รอผูก")}</p>
      ) : (
        <ul className="space-y-1">
          {unlinked.map((c) => (
            <li key={c.id} className="flex items-center gap-2 rounded-lg bg-background px-2.5 py-1.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{c.lineName ?? c.name}</p>
                <p className="text-2xs text-muted-foreground">{fmtDateTime(c.lastMessageAt)}</p>
              </div>
              <Button size="xs" variant="outline" type="button" onClick={() => onPick(c, family?.id ?? null)}>{tx("ผูก")}</Button>
            </li>
          ))}
        </ul>
      )}
      <Button size="xs" variant="ghost" type="button" className="text-muted-foreground" nativeButton={false} render={<Link href="/inbox" />}>{tx("ไปดูแชททั้งหมด")}</Button>
    </div>
  )
}
