"use client"

import { useEffect, useState } from "react"
import { AlertTriangleIcon, CheckIcon, UserIcon } from "@/components/icons"
import { subjectColor } from "@/components/app/subject-color"
import { RoomMeta, StudentsMeta } from "@/components/calendar/session-meta"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { useSidebarOptional } from "@/components/ui/sidebar"
import { ResponsiveSheetContent } from "@/components/ui/bottom-sheet"
import { PanelBody, PanelFooter, PanelHeader } from "@/components/app/form-shell"
import { InfoTip } from "@/components/app/info-tip"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { endTime, fmtDate } from "@/domain/dates"
import { findConflicts, sessionState, subjectsOf } from "@/domain/rules/scheduling"
import { suggestFixes } from "@/domain/rules/suggest"
import type { ID, Result, Session } from "@/domain/types"
import { report } from "@/lib/feedback"
import { useBranch, useLookup, useNow } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { useConflictFix, type SessionPatch } from "@/store/conflict-fix"

type Option = { key: string; label: string; detail: string; apply: () => Result<unknown>; preview: Record<ID, SessionPatch> }

/** Clashes that still matter: every session involved is still ahead (past ones can't be fixed — owner 2026-10-01). */
export function liveConflicts(ids: ID[], sessions: Session[], ctx: { branch: ReturnType<typeof useBranch>; staff: ReturnType<typeof useStore.getState>["staff"]; now: Date }) {
  const dates = new Set(sessions.filter((x) => ids.includes(x.id)).map((x) => x.date))
  return findConflicts(sessions.filter((x) => dates.has(x.date)), ctx.branch, ctx.staff)
    .filter((c) => c.sessionIds.some((id) => ids.includes(id)))
    .filter((c) => c.sessionIds.every((id) => { const x = sessions.find((y) => y.id === id); return !!x && sessionState(x, ctx.now) === "upcoming" }))
}

/**
 * Fix clashes in one place (owner 2026-10-01): what happened, then a way out per clash — merge (same teacher twice),
 * move room / teacher / time (pre-checked suggestions), or cancel one — applied one by one or all at once.
 */
export function ConflictResolver({ sessionIds, onClose, onOpen, variant = "dialog" }: { sessionIds: ID[]; onClose: () => void; onOpen?: (id: ID) => void; variant?: "dialog" | "panel" }) {
  const setPreview = useConflictFix((st) => st.setPreview)
  // owner 2026-12-21: the side panel takes the room — the left menu folds while it is open, and comes back after (only if it was open before)
  const sidebar = useSidebarOptional()
  useEffect(() => {
    if (variant !== "panel" || !sidebar?.open) return
    sidebar.setOpen(false)
    return () => sidebar.setOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant])

  const sessions = useStore((s) => s.sessions)
  const staff = useStore((s) => s.staff)
  const holidays = useStore((s) => s.holidays)
  const klasses = useStore((s) => s.classes)
  const attendance = useStore((s) => s.attendance)
  const act = useStore.getState
  const branch = useBranch()
  const now = useNow(60_000)
  const L = useLookup()
  const conflicts = liveConflicts(sessionIds, sessions, { branch, staff, now })
  // owner 2026-12-21: the floating fixer dims the rest of the page and keeps the clashing classes (and the previewed result) lit
  const preview = useConflictFix((st) => st.preview)
  const focusKey = [...new Set([...conflicts.flatMap((c) => c.sessionIds), ...Object.keys(preview ?? {})])].join(",")
  type Box = { id: string; x: number; y: number; w: number; h: number }
  const [spots, setSpots] = useState<Box[]>([])
  useEffect(() => {
    if (variant !== "panel") return
    let raf = 0, last = ""
    const rects = (key: string): Box[] => key.split(",").filter(Boolean).flatMap((id) => {
      const el = document.querySelector(`[data-session-id="${id}"]`)
      if (!el) return []
      const r = el.getBoundingClientRect()
      return r.width > 0 ? [{ id, x: Math.round(r.left) - 3, y: Math.round(r.top) - 3, w: Math.round(r.width) + 6, h: Math.round(r.height) + 6 }] : []
    })
    const tick = () => {
      const rs = rects(focusKey)
      const k = JSON.stringify(rs)
      if (k !== last) {
        last = k
        setSpots(rs)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [variant, focusKey])
  const [pick, setPick] = useState<Record<number, string>>({})

  const optionsFor = (c: (typeof conflicts)[number]): Option[] => {
    const involved = c.sessionIds.map((id) => sessions.find((x) => x.id === id)!).filter(Boolean)
    const out: Option[] = []
    // the same teacher twice at the same time → one session (the one with more students keeps its room)
    if (c.kind === "teacher" && involved.length === 2) {
      const [keep, drop] = [...involved].sort((a, b) => b.studentIds.length - a.studentIds.length)
      out.push({ key: `merge-${drop.id}`, label: "รวมเป็นคาบเดียว", detail: `ย้ายนักเรียน ${drop.studentIds.length} คนของ ${subjectsOf(drop).join("+")} ${drop.start} เข้า ${L.room(keep.roomId)} (ห้องที่มีคนมากกว่า)`, apply: () => act().mergeSessions(keep.id, drop.id), preview: { [keep.id]: { studentIds: [...new Set([...keep.studentIds, ...drop.studentIds])] }, [drop.id]: { cancelled: true } } })
    }
    for (const x of involved) {
      for (const f of suggestFixes(x.id, { sessions, branch, staff, holidays, now, attendance }, 1)) {
        out.push({ key: `${x.id}-${f.kind}`, label: `${f.label} · ${subjectsOf(x).join("+")} ${x.start}`, detail: f.detail + (f.clearsAll ? "" : " (ยังชนบางส่วน)"), apply: () => act().moveSession(x.id, f.target, "one"), preview: { [x.id]: { date: f.target.date, start: f.target.start, ...(f.target.teacherId !== undefined && { teacherId: f.target.teacherId }), ...(f.target.roomId !== undefined && { roomId: f.target.roomId }) } } })
      }
    }
    for (const x of involved) out.push({ key: `cancel-${x.id}`, label: `ยกเลิกคาบ ${subjectsOf(x).join("+")} ${x.start}`, detail: `นักเรียน ${x.studentIds.length} คน · ต้องแจ้งผู้ปกครอง`, apply: () => act().cancelSession(x.id, "ยกเลิกเพื่อแก้คาบชน"), preview: { [x.id]: { cancelled: true } } })
    return out
  }
  const all = conflicts.map((c, i) => ({ c, i, opts: optionsFor(c) }))
  const chosen = (i: number, opts: Option[]) => opts.find((o) => o.key === pick[i])

  const picked = all.filter(({ i, opts }) => chosen(i, opts)).length
  const applyOne = (i: number, opts: Option[]) => { const o = chosen(i, opts); setPreview(null); if (o) report(o.apply(), `แก้แล้ว: ${o.label}`) }
  const applyAll = () => {
    setPreview(null)
    let done = 0
    for (const { i, opts } of all.filter(({ i, opts }) => chosen(i, opts))) {
      const o = chosen(i, opts)
      if (!o) continue
      const r = o.apply()
      if (r.ok) done++
      else report(r, "")
    }
    if (done) report({ ok: true, value: undefined }, `แก้คาบชนแล้ว ${done} จุด`)
    if (done === picked) onClose()
  }

  const sectionsEl = all.map(({ c, i, opts }) => {
    const involved = c.sessionIds.map((id) => sessions.find((x) => x.id === id)!).filter(Boolean)
    return (
      <section key={i} className={cn("min-w-0 space-y-2", variant === "panel" ? "[&:not(:first-child)]:border-t [&:not(:first-child)]:pt-4" : "rounded-2xl border p-3")}>
        <p className="text-sm font-medium text-danger">{fmtDate(involved[0].date, { weekday: true })} · {c.message}</p>
        {/* owner 2026-12-21: the clashing classes first, as real class cards (base information) — then the ways out */}
        <div className="grid gap-2 sm:grid-cols-2">
          {involved.map((x) => {
            const col = subjectColor(x.subject)
            const t = L.teacher(x.teacherId)
            const name = klasses.find((k) => k.id === x.classId)?.name ?? subjectsOf(x).join(" + ")
            return (
              <Button variant="ghost" size="inline" key={x.id} type="button" disabled={!onOpen} onClick={() => onOpen?.(x.id)} title={subjectsOf(x).join(" + ")}
                className={cn("relative h-auto w-full flex-col items-stretch justify-start gap-0 overflow-hidden rounded-xl border px-3 py-2 pl-4 text-left text-xs font-normal whitespace-normal disabled:opacity-100", col.soft)}>
                <span className={cn("absolute inset-y-0 left-0 w-1.5", col.bar)} />
                <span className={cn("truncate text-sm font-semibold", col.text)}>{name}</span>
                <span className="tabular-nums text-muted-foreground">{x.start}–{endTime(x.start, x.minutes)}</span>
                <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                  <span className="inline-flex min-w-0 items-center gap-1" title={t.label}><UserIcon className="size-3.5 shrink-0" /><span className="truncate">{t.label}</span></span>
                  <StudentsMeta n={x.studentIds.length} />
                  <RoomMeta roomId={x.roomId} />
                </span>
              </Button>
            )
          })}
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1.5" onMouseLeave={() => variant === "panel" && setPreview(chosen(i, opts)?.preview ?? null)}>
          {opts.map((o) => {
            const on = chosen(i, opts)?.key === o.key
            return (
              <Button variant="row" size="inline" key={o.key} type="button" aria-pressed={on} onClick={() => { setPick((p) => ({ ...p, [i]: o.key })); if (variant === "panel") setPreview(o.preview) }}
                onMouseEnter={() => variant === "panel" && setPreview(o.preview)} onFocus={() => variant === "panel" && setPreview(o.preview)}
                className={cn("flex h-auto w-full items-start justify-start gap-2 rounded-xl border text-left text-sm whitespace-normal", "p-2", on ? "border-primary bg-primary-soft" : "hover:bg-muted/50")}>
                <span className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border", on && "border-primary bg-primary text-primary-foreground")}>{on && <CheckIcon className="size-3" />}</span>
                <span className="min-w-0 flex-1"><span className="font-medium">{o.label}</span><span className="block text-xs text-muted-foreground">{o.detail}</span></span>
              </Button>
            )
          })}
        </div>
        {all.length > 1 && <div className="flex justify-end"><Button size="xs" variant="outline" disabled={!chosen(i, opts)} onClick={() => applyOne(i, opts)}>แก้จุดนี้</Button></div>}
      </section>
    )
  })
  const desc = conflicts.length ? `${conflicts.length} จุด` : "ไม่มีคาบชนแล้ว"

  if (variant === "panel")
    return (
      <>
      <svg aria-hidden className="fixed inset-0 z-30 size-full" onClick={onClose}>
        <defs>
          <mask id="conflict-spot">
            <rect width="100%" height="100%" fill="white" />
            {spots.map((r) => <rect key={r.id} rx={10} fill="black" style={{ x: r.x, y: r.y, width: r.w, height: r.h }} />)}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(0,0,0,0.45)" mask="url(#conflict-spot)" />
      </svg>
      {/* owner 2026-12-21: the DS side panel — Header · Body · Bottom (CTA); no dim layer of its own, the spotlight above is the dimming */}
      <Sheet open onOpenChange={(o) => !o && onClose()}>
        <ResponsiveSheetContent sidePanel overlay={false} rightClassName="data-[side=right]:sm:max-w-[26rem]">
          <PanelHeader title="แก้คาบชน" info={<InfoTip text="เลือกวิธีแก้ของแต่ละจุด · ชี้ที่วิธีแก้เพื่อดูตัวอย่างบนปฏิทิน" />} description={desc} />
          <PanelBody>{sectionsEl}</PanelBody>
          <PanelFooter>
            <Button className="ml-auto" disabled={picked === 0} onClick={applyAll}>{all.length > 1 ? `แก้ที่เลือก (${picked})` : "แก้ปัญหา"}</Button>
          </PanelFooter>
        </ResponsiveSheetContent>
      </Sheet>
      </>
    )

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto lg:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><AlertTriangleIcon className="size-5 text-danger" /> แก้คาบชน</DialogTitle>
          <DialogDescription>{conflicts.length ? `${conflicts.length} จุด · เลือกวิธีแก้ของแต่ละจุด แล้วแก้ทีละจุดหรือทั้งหมด` : "ไม่มีคาบชนที่ต้องแก้แล้ว"}</DialogDescription>
        </DialogHeader>
        {sectionsEl}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>ปิด</Button>
          {all.length > 0 && <Button disabled={picked === 0} onClick={applyAll}>{all.length > 1 ? `แก้ที่เลือก (${picked})` : "แก้ปัญหา"}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

