"use client"

// Suggestion chips above the Inbox composer (owner 2026-12-15) — one short chip per case that is true now; a click fills the
// composer with the full text (staff review / edit / send). The last chip opens every message of this family with its Log.
import { BellRingIcon, ListChecksIcon, SparklesIcon } from "lucide-react"
import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fmtDate, fmtDateTime } from "@/domain/dates"
import { alreadySent, catalogRows, resendOn, SUGGEST_KIND_LABEL, SUGGEST_KIND_NEEDS, suggestChips, type Suggestion } from "@/domain/rules/suggestions"
import type { Conversation, Student } from "@/domain/types"
import { useNow } from "@/lib/hooks"
import { nm, tx } from "@/lib/i18n"
import { useStore } from "@/store/store"

function useSuggestionCtx(kids: Student[], branchId: string) {
  const sessions = useStore((s) => s.sessions)
  const attendance = useStore((s) => s.attendance)
  const classes = useStore((s) => s.classes)
  const entitlements = useStore((s) => s.entitlements)
  const courses = useStore((s) => s.courses)
  const holidays = useStore((s) => s.holidays)
  const staff = useStore((s) => s.staff)
  const settings = useStore((s) => s.system.settings)
  const branches = useStore((s) => s.branches)
  const log = useStore((s) => s.messageLog)
  const now = useNow()
  const today = now.toISOString().slice(0, 10)
  const ctx = useMemo(() => ({
    today, brand: branches.find((b) => b.id === branchId)?.brand, branchId, kids, sessions, attendance, classes, entitlements, courses, holidays,
    teachers: staff, thresholds: { low: settings.lowSessionThreshold, days: settings.renewalDaysBefore }, log: log ?? [],
  }), [today, branches, branchId, kids, sessions, attendance, classes, entitlements, courses, holidays, staff, settings, log])
  return { ctx, now }
}

/** the case chips (scroll with the quick replies) */
/** `shrink` 0 → 1: how far the row has scrolled (0 = at the start, the full chip · 1 = icon only) — the chip closes smoothly with the scroll, not in one jump */
export function SuggestionChips({ conversation, kids, branchId, draft, shrink, onUse }: { conversation: Conversation; kids: Student[]; branchId: string; draft: string; shrink: number; onUse: (s: Suggestion) => void }) {
  const { ctx, now } = useSuggestionCtx(kids, branchId)
  const chips = useMemo(() => suggestChips(ctx, conversation.id, now), [ctx, conversation.id, now])
  if (!chips.length) return null
  // owner 2026-12-15: pinned to the left while the row scrolls (icon only by then); the chips going under it fade out, they do not get cut.
  // A chip whose text is already in the composer stays but is disabled (no double add).
  return (
    <div className="sticky left-0 z-10 flex shrink-0 gap-1.5 bg-card after:pointer-events-none after:absolute after:inset-y-0 after:left-full after:w-10 after:bg-gradient-to-r after:from-card after:to-transparent">
      {chips.map((s) => <CaseChip key={s.key} s={s} shrink={shrink} disabled={draft.includes(s.text)} onUse={onUse} />)}
    </div>
  )
}

function CaseChip({ s, shrink, disabled, onUse }: { s: Suggestion; shrink: number; disabled: boolean; onUse: (s: Suggestion) => void }) {
  const label = tx(s.label, s.labelArgs)
  // natural width of the label, measured once while the chip is open
  const [full, setFull] = useState(0)
  const open = 1 - shrink
  return (
    <Button size="sm" variant="ghost" aria-label={label} title={shrink > 0.5 ? label : undefined} disabled={disabled}
      className="h-8 min-w-8 shrink-0 justify-start gap-0 rounded-full bg-primary/10 px-2 font-normal text-primary transition-none hover:bg-primary/15"
      onClick={() => onUse(s)}>
      <BellRingIcon />
      <span ref={(el) => { if (el && open === 1 && el.scrollWidth !== full) setFull(el.scrollWidth) }} className="overflow-hidden whitespace-nowrap"
        style={{ maxWidth: full ? full * open : undefined, opacity: open, paddingInline: 4 * open }}>{label}</span>
    </Button>
  )
}

/** owner 2026-12-15: icon only, "ทั้งหมด" slides out on hover; pinned at the end of the chip row (never scrolls) */
export function AllMessagesChip({ conversation, kids, branchId, onUse }: { conversation: Conversation; kids: Student[]; branchId: string; onUse: (s: Suggestion) => void }) {
  const { ctx, now } = useSuggestionCtx(kids, branchId)
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="sm" variant="ghost" aria-label={tx("ข้อความทั้งหมด")} className="group/all h-8 min-w-8 shrink-0 gap-0 rounded-full bg-muted px-0 font-normal text-muted-foreground hover:gap-1 hover:bg-muted/70 hover:px-3" onClick={() => setOpen(true)}>
        <ListChecksIcon />
        <span className="max-w-0 overflow-hidden whitespace-nowrap transition-[max-width] duration-200 group-hover/all:max-w-24">{tx("ทั้งหมด")}</span>
      </Button>
      {open && <AllMessagesDialog conversation={conversation} ctx={ctx} now={now} onClose={() => setOpen(false)} onUse={(s) => { onUse(s); setOpen(false) }} />}
    </>
  )
}

function AllMessagesDialog({ conversation, ctx, now, onClose, onUse }: { conversation: Conversation; ctx: ReturnType<typeof useSuggestionCtx>["ctx"]; now: Date; onClose: () => void; onUse: (s: Suggestion) => void }) {
  const staff = useStore((s) => s.staff)
  const who = (id: string) => nm(staff.find((x) => x.id === id)?.nickname ?? "—")
  const { rows, rowless } = catalogRows(ctx)
  const history = ctx.log.filter((l) => l.conversationId === conversation.id).toSorted((a, b) => b.at.localeCompare(a.at))
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 lg:max-w-lg">
        <DialogHeader className="border-b px-5 pb-3 pt-5">
          <DialogTitle>{tx("ข้อความถึงผู้ปกครอง")}</DialogTitle>
          <DialogDescription>{tx("เรื่องที่เกิดขึ้นตอนนี้ + ประวัติที่ส่งไปแล้ว — ระบบไม่ส่งเอง Staff กดส่งเสมอ")}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-3 text-sm">
          {/* every kind of message is listed here: the ones true now first, then the ones staff can still make by hand; a click puts the text in the chat bar */}
          {([[true, "เกิดขึ้นตอนนี้"], [false, "สร้างเองได้"]] as const).map(([active, title]) => {
            const list = rows.filter((r) => r.active === active)
            if (!list.length && !(active === false && rowless.length)) return null
            return (
              <section key={title} className="space-y-2">
                <h3 className="text-sm font-semibold">{tx(title)}</h3>
                {list.map((s) => {
                  const sent = alreadySent(ctx.log, conversation.id, s.key, s.kind, now)
                  const last = ctx.log.filter((l) => l.conversationId === conversation.id && l.key === s.key).toSorted((a, b) => b.at.localeCompare(a.at))[0]
                  const again = last ? resendOn(last) : null
                  return (
                    <div key={s.key} className="flex items-start gap-3 rounded-2xl bg-muted/50 p-3">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-medium">{tx(s.label, s.labelArgs)}</p>
                        <p className="text-xs text-muted-foreground">
                          {tx(SUGGEST_KIND_LABEL[s.kind])} ·{" "}
                          {last ? tx("ส่งแล้ว {0} · {1}", [fmtDateTime(last.at), who(last.by)]) : tx("ยังไม่ได้ส่ง")}
                          {last && (again ? ` · ${tx("ส่งซ้ำได้ {0}", [fmtDate(again)])}` : ` · ${tx("ส่งครั้งเดียว")}`)}
                        </p>
                      </div>
                      <Button size="sm" variant={sent ? "ghost" : "outline"} onClick={() => onUse(s)}>{sent ? tx("ส่งซ้ำ") : tx("ใช้ข้อความนี้")}</Button>
                    </div>
                  )
                })}
                {/* a kind with nothing to write about still shows, greyed, with what it is waiting for */}
                {!active && rowless.map((k) => (
                  <div key={k} className="flex items-start gap-3 rounded-2xl bg-muted/30 p-3 opacity-60">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-medium">{tx(SUGGEST_KIND_LABEL[k])}</p>
                      <p className="text-xs text-muted-foreground">{tx(SUGGEST_KIND_NEEDS[k])}</p>
                    </div>
                    <Button size="sm" variant="outline" disabled>{tx("ใช้ข้อความนี้")}</Button>
                  </div>
                ))}
              </section>
            )
          })}
          <section className="space-y-2 border-t pt-4">
            <h3 className="text-sm font-semibold">{tx("ประวัติการส่ง")}</h3>
            {history.length === 0 && <p className="text-xs text-muted-foreground">{tx("ยังไม่เคยส่งข้อความแนะนำในแชทนี้")}</p>}
            {history.map((l) => (
              <div key={l.id} className="space-y-0.5 border-b pb-2 last:border-b-0">
                <p className="text-xs text-muted-foreground"><SparklesIcon className="mr-1 inline size-3" />{tx(SUGGEST_KIND_LABEL[l.kind])} · {fmtDateTime(l.at)} · {who(l.by)}</p>
                <p className="line-clamp-2 whitespace-pre-wrap text-sm">{l.text}</p>
              </div>
            ))}
          </section>
        </div>
        <DialogFooter className="items-center border-t px-6 py-4"><Button variant="outline" onClick={onClose}>{tx("ปิด")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
