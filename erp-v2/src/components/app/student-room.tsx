"use client"

import { useId, useState } from "react"
import { ArrowRightIcon, CalendarClockIcon, ChevronDownIcon, ChevronUpIcon, CircleCheckIcon, RefreshCwIcon, FileTextIcon, GraduationCapIcon, NotebookPenIcon, ReceiptIcon, StickyNoteIcon, TrendingUpIcon, UserCheckIcon } from "lucide-react"
import { InvoiceSheet } from "@/components/billing/invoice-sheet"
import { SessionSheet } from "@/components/app/session-sheet"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { addDays, daysBetween, endTime, fmtDate, fmtMoney, toDateStr, weekdayOf, weekdayShort } from "@/domain/dates"
import * as Att from "@/domain/rules/attendance"
import * as Bill from "@/domain/rules/billing"
import { creditDue } from "@/domain/rules/credit"
import * as Exam from "@/domain/rules/exams"
import { familySnapshot, mergeSameCourse } from "@/domain/rules/family-overview"
import { can } from "@/domain/rules/permissions"
import { sessionState } from "@/domain/rules/scheduling"
import { creditTotal } from "@/domain/rules/session-credit"
import type { Entitlement, ID, Session, Student } from "@/domain/types"
import { useEntitlements, useNow } from "@/lib/hooks"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { Pill } from "./badges"
import { TipFacts } from "./info-tip"
import { CreditTag } from "./credit-tag"
import { subjectColor } from "./subject-color"
import { daysLeftTone } from "./student-facts"

export type RoomSeg = "overview" | "info" | "class" | "billing" | "exam" | "note" | "timeline"

/**
 * owner 2026-12-03: the Overview is the student's own ROOM — a few boxes, each one a snapshot of a tab (Class · Billing · Exam · Note), big numbers first,
 * the look of the Dashboard cards (soft glow, light visual). Hierarchy: the three headline numbers → next class · money → courses → exam · note (quiet, "sub").
 * Reading it should answer at a glance: how far along, what is owed, when is the next class (and is there a note for it), which courses end when.
 */
export function StudentRoom({ stu, owed, paused, onGoto }: { stu: Student; owed: Entitlement[]; /** paid but still paused */ paused: boolean; onGoto: (s: RoomSeg) => void }) {
  const ents = useEntitlements()
  const invoices = useStore((s) => s.invoices)
  const leaves = useStore((s) => s.leaves)
  const sessions = useStore((s) => s.sessions)
  const attendance = useStore((s) => s.attendance)
  const classes = useStore((s) => s.classes)
  const renewalDays = useStore((s) => s.system.settings.renewalDaysBefore)
  const now = useNow(60_000)
  const today = toDateStr(now)
  const [openSession, setOpenSession] = useState<ID | null>(null)
  const snap = familySnapshot({ kids: [stu], ents, invoices, leaves, sessions, attendance, classes, today, now, renewalDays })
  const hours = +(snap.minutesLeft / 60).toFixed(1)
  // owner 2026-12-03: the 3rd KPI — how soon the nearest running course ends (hidden when nothing is running)
  const courseList = useStore((s) => s.courses)
  const soonest = mergeSameCourse(ents.filter((e) => e.studentId === stu.id && e.to >= today)).sort((x, y) => x.to.localeCompare(y.to))[0]
  const endIn = soonest ? Math.max(0, daysBetween(today, soonest.to)) : null
  const endTone: Tone = endIn === null ? "gray" : endIn <= 3 ? "red" : endIn <= 7 ? "amber" : "sky"
  const a = snap.attendance
  const csOpen = useStore((s) => s.sessionCredits ?? []).filter((c) => c.studentId === stu.id && c.status === "open")
  const csSum = creditTotal(csOpen)

  // light visual 1 — attendance rate as the child went: cumulative present ÷ (present + leave), session by session
  const marks = sessions.filter((x) => x.studentIds.includes(stu.id) && !x.cancelled && !x.trial && x.date <= today).sort((p, q) => (p.date + p.start).localeCompare(q.date + q.start))
    .map((x) => attendance.find((m) => m.studentId === stu.id && m.sessionId === x.id)?.status).filter((s) => s === "present" || s === "leave")
  let pres = 0
  const rateLine = marks.map((s, i) => { if (s === "present") pres++; return pres / (i + 1) }).slice(-24)
  // light visual 2 — how much of the running courses is already studied
  const running = mergeSameCourse(ents.filter((e) => e.studentId === stu.id && e.to >= today))
  const covered = running.flatMap((e) => sessions.filter((x) => Att.packageCovers(e, x) && x.studentIds.includes(stu.id) && !x.cancelled).map((x) => ({ e, x })))
  const doneShare = covered.length ? covered.filter(({ x }) => attendance.some((m) => m.studentId === stu.id && m.sessionId === x.id)).length / covered.length : 0

  return (
    <div className="@container space-y-6">
      <div className={cn("grid gap-2.5", soonest ? "grid-cols-3" : "grid-cols-2")}>
        <SoftStat icon={UserCheckIcon} label={tx("เข้าเรียน")} tone="green" value={a.rate === null ? "-" : `${Math.round(a.rate * 100)}%`} sub={a.rate === null ? null : `${tx("ลา")} ${a.leave} ${tx("คาบ")}`}>
          {rateLine.length > 1 && <Spark values={rateLine} />}
        </SoftStat>
        <SoftStat icon={GraduationCapIcon} label={tx("คาบที่เหลือ")} tone="sky" value={`${snap.sessionsLeft} ${tx("คาบ")}`} sub={`${hours} ${tx("ชม.")}`}>
          {covered.length > 0 && <ShareBar share={doneShare} />}
        </SoftStat>
        {soonest && <SoftStat icon={CalendarClockIcon} label={tx("คอร์สหมดใน")} tone={endTone} strong={endTone === "red"} value={endIn === 0 ? tx("วันนี้") : `${endIn} ${tx("วัน")}`}
          sub={courseList.find((c) => c.id === soonest.courseId)?.name ?? tx("คอร์ส")} onClick={() => onGoto("class")} />}
      </div>

      {/* owner 2026-12-03: every topic in a two-column grid — Next class | Courses, Finance | Exam, Notes; a hidden box simply lets the next one move up */}
      <div className="-mb-6 grid @lg:grid-cols-2 @lg:[&>*:nth-child(odd)]:pr-6 @lg:[&>*:nth-child(even)]:border-l @lg:[&>*:nth-child(even)]:pl-6">
        <NextClassBox kids={[stu]} today={today} onOpen={setOpenSession} onAll={() => onGoto("class")} />
        <CoursesBox kids={[stu]} ents={ents} today={today} onAll={() => onGoto("class")} />
        <FinanceBox stu={stu} owed={owed} paused={paused} csOpenCount={csOpen.length} csSum={csSum} onAll={() => onGoto("billing")} />
        <ExamBox stu={stu} onAll={() => onGoto("exam")} />
        <NotesBox kids={[stu]} onAll={() => onGoto("note")} />
      </div>
      <SessionSheet sessionId={openSession} onClose={() => setOpenSession(null)} />
    </div>
  )
}

export type Tone = "green" | "sky" | "red" | "amber" | "gray"
const TONE_INK: Record<Tone, string> = { green: "text-success", sky: "text-info", red: "text-danger", amber: "text-warning", gray: "text-muted-foreground" }

/** a headline number in the look of the Dashboard cards: white card, a soft glow from the bottom-right corner, a light visual behind the number */
export function SoftStat({ icon: Icon, label, value, sub, tone, strong, muted, onClick, children }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; sub?: React.ReactNode; tone: Tone; strong?: boolean; muted?: boolean; onClick?: () => void; children?: React.ReactNode }) {
  const Tag = onClick ? "button" : "div"
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick} className={cn("relative flex min-h-24 min-w-0 flex-col gap-0.5 overflow-hidden rounded-[1.125rem] bg-card p-3 text-left ring-1 ring-foreground/10", onClick && "transition hover:ring-foreground/20", TONE_INK[tone])}>
      {/* the soft glow only frames a light visual (a trend line / a progress bar) — a card with no visual stays plain white; urgency is told by the number's own colour */}
      {children && <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(120% 90% at 100% 100%, color-mix(in oklab, currentColor 14%, transparent), transparent 65%)" }} />}
      {children}
      <p className="relative flex min-w-0 items-center gap-1.5 text-xs leading-4 text-muted-foreground"><Icon className="size-3.5 shrink-0" /><span className="truncate">{label}</span></p>
      <p className={cn("relative truncate text-2xl leading-tight tabular-nums", muted ? "text-lg font-normal text-muted-foreground" : strong ? "font-light text-danger-ink" : !children && tone === "amber" ? "font-light text-warning-ink" : !children && tone === "red" ? "font-light text-danger-ink" : "font-light text-foreground")}>{value}</p>
      {sub != null && <p className="relative truncate text-xs leading-4 text-muted-foreground">{sub}</p>}
    </Tag>
  )
}

/** the Dashboard's trend line in miniature: a faint area + line fading in from the left */
function Spark({ values }: { values: number[] }) {
  const id = useId()
  const lo = Math.min(...values), hi = Math.max(...values, lo + 0.01)
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - lo) / (hi - lo)) * 20}`)
  return (
    <svg aria-hidden viewBox="0 0 100 30" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 w-full [mask-image:linear-gradient(to_right,transparent_15%,black_65%)]">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity={0.25} /><stop offset="100%" stopColor="currentColor" stopOpacity={0} /></linearGradient></defs>
      <polygon points={`0,30 ${pts.join(" ")} 100,30`} fill={`url(#${id})`} />
      <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** a light bar along the bottom: how much of the running courses is already studied */
function ShareBar({ share }: { share: number }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-3 bottom-2.5 h-1 overflow-hidden rounded-full bg-current/10">
      <span className="block h-full rounded-full bg-current/40" style={{ width: `${Math.round(share * 100)}%` }} />
    </span>
  )
}

/** one snapshot section (owner 2026-12-03: no card): a title, ONE big number, then the list under it. `quiet` = a secondary section (exam · note) */
export function Box({ icon: Icon, title, big, unit, onAll, children, quiet, className, tone }: { className?: string; /** colours the icon + the big number: the section is something to ACT on (money), not just to read */ tone?: "danger" | "warning"; icon: React.ComponentType<{ className?: string }>; title: string; /** the headline number */ big?: React.ReactNode; /** small text after the number */ unit?: React.ReactNode; onAll?: () => void; children?: React.ReactNode; quiet?: boolean }) {
  const Head = onAll ? "button" : "div"
  return (
    <section className={cn("flex min-w-0 flex-col gap-3 border-t pt-6 pb-6", className)}>
      {/* owner 2026-12-03: the WHOLE header bar is the click target (not just the arrow) */}
      <Head {...(onAll ? { type: "button" as const, onClick: onAll, title: tx("ดูทั้งหมด"), "aria-label": `${tx(title)} · ${tx("ดูทั้งหมด")}` } : {})}
        className={cn("flex items-center gap-2 text-left", onAll && "-mx-2 -my-1.5 w-[calc(100%+1rem)] cursor-pointer rounded-lg px-2 py-1.5 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/40")}>
        <Icon className={cn("size-4 shrink-0", tone === "danger" ? "text-danger" : tone === "warning" ? "text-warning-ink" : "text-muted-foreground")} />
        <h3 className={cn("min-w-0 truncate text-sm", quiet ? "font-medium text-muted-foreground" : "font-semibold", tone === "danger" && "text-danger-ink", tone === "warning" && "text-warning-ink")}>{tx(title)}</h3>
        <span className="flex-1" />
        {onAll && <ArrowRightIcon className="size-3.5 shrink-0 text-muted-foreground" />}
      </Head>
      {big != null && <p className="flex items-baseline gap-2"><span className={cn("text-5xl leading-none font-light tabular-nums", tone === "danger" && "text-danger-ink", tone === "warning" && "text-warning-ink")}>{big}</span>{unit != null && <span className="flex min-w-0 flex-1 items-baseline gap-2 truncate text-sm text-muted-foreground">{unit}</span>}</p>}
      {children}
    </section>
  )
}

/**
 * owner 2026-12-03: a list in the room shows at most 3 rows; "ดูเพิ่มเติม" opens the rest, "ย่อ" folds it back to 3. `start` = the row the 3-row window begins at
 * (the next class, not last Monday's) — kept inside the list so the window is always full.
 */
export function CapList({ items, start = 0, limit = 3 }: { items: React.ReactNode[]; start?: number; limit?: number }) {
  const [open, setOpen] = useState(false)
  const over = items.length > limit
  const from = Math.max(0, Math.min(start, items.length - limit))
  return (
    <>
      <ul className="divide-y text-sm">{open || !over ? items : items.slice(from, from + limit)}</ul>
      {over && (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
          className="-mt-1 flex items-center gap-1 self-start rounded-md px-1 py-0.5 text-xs text-muted-foreground outline-none hover:bg-muted/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40">
          {open ? <ChevronUpIcon className="size-3.5" /> : <ChevronDownIcon className="size-3.5" />}
          {open ? tx("ย่อ") : `${tx("ดูเพิ่มเติม")} (${items.length - limit})`}
        </button>
      )}
    </>
  )
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-1 text-sm text-muted-foreground">{tx(String(children))}</p>

// ---------------------------------------------------------------- Next class (Class tab)
export function NextClassBox({ kids, today, onOpen, onAll, className }: { kids: Student[]; className?: string; today: string; onOpen: (id: ID) => void; onAll: () => void }) {
  const sessions = useStore((s) => s.sessions)
  const staff = useStore((s) => s.staff)
  const calendarNotes = useStore((s) => s.calendarNotes)
  const now = useNow(60_000)
  // owner 2026-12-03: the WHOLE week (Mon–Sun), the ones already held too — big number = held / all of the week
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7))
  const sunday = addDays(monday, 6)
  const ids = kids.map((k) => k.id)
  const multi = kids.length > 1
  const week = sessions.filter((x) => x.studentIds.some((i) => ids.includes(i)) && !x.cancelled && !x.trial && x.date >= monday && x.date <= sunday).sort((p, q) => (p.date + p.start).localeCompare(q.date + q.start))
  const isPast = (x: Session) => sessionState(x, now) !== "upcoming"
  const held = week.filter(isPast).length
  const nextId = week.find((x) => !isPast(x))?.id
  const notesOf = (s: Session) => kids.filter((k) => s.studentIds.includes(k.id)).flatMap((stu) => [
    ...(s.notes?.[stu.id] ? [s.notes[stu.id]] : []),
    ...calendarNotes.filter((n) => n.studentId === stu.id && ((n.kind === "temporary" && n.sessionId === s.id) || (n.kind === "permanent" && !!s.classId && n.classId === s.classId))).map((n) => n.text),
  ])
  return (
    <Box className={className} icon={CalendarClockIcon} title="คาบสัปดาห์นี้" onAll={onAll} big={week.length ? `${held}/${week.length}` : undefined} unit={week.length ? tx("คาบ") : undefined}>
      {week.length === 0 ? <Empty>ไม่มีคาบในสัปดาห์นี้</Empty> : (
        <CapList start={Math.max(0, week.findIndex((x) => x.id === nextId))} items={week.map((s) => {
            const notes = isPast(s) ? [] : notesOf(s)
            return (
              <li key={s.id} className={cn("flex min-h-10 flex-col justify-center py-1", isPast(s) && "opacity-55")}>
                {/* owner 2026-12-03 rule: a list lines up in COLUMNS — fixed widths, so every row starts each column at the same x */}
                <button type="button" onClick={() => onOpen(s.id)} className={cn("grid w-full items-center gap-2 rounded-md px-1 py-1 text-left outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/40", multi ? "grid-cols-[0.5rem_1.5rem_7.25rem_minmax(0,1fr)_5rem]" : "grid-cols-[0.5rem_1.5rem_7.25rem_minmax(0,1fr)]")}>
                  <span className={cn("size-2 rounded-full", subjectColor(s.subject).bar)} />
                  <span className="text-xs text-muted-foreground">{weekdayShort(weekdayOf(s.date))}</span>
                  <span className="tabular-nums text-muted-foreground">{s.start}–{endTime(s.start, s.minutes)}</span>
                  {/* owner 2026-12-03: day · time on the left, subject on the right with a note icon in front (fixed slot) — hover for the note */}
                  <span className="flex min-w-0 items-center justify-end gap-1.5">
                    {notes.length > 0 && (
                      <HoverCard>
                        <HoverCardTrigger render={<span role="img" aria-label={tx("โน้ต")} className="grid size-5 shrink-0 place-items-center rounded-full bg-warning-soft text-warning-ink" />}><StickyNoteIcon className="size-3" /></HoverCardTrigger>
                        <HoverCardContent className="w-64 space-y-1 text-xs">{notes.map((n, i) => <p key={i}>{n}</p>)}</HoverCardContent>
                      </HoverCard>
                    )}
                    <span className={cn("truncate", s.id === nextId ? "font-semibold" : "font-medium")}>{s.subject}</span>
                  </span>
                  {/* family panel: whose class it is — a fixed last column so every row lines up */}
                  {multi && <span className="truncate text-xs text-muted-foreground">{kids.filter((k) => s.studentIds.includes(k.id)).map((k) => k.nickname).join(", ")}</span>}
                </button>
              </li>
            )
          })} />
      )}
    </Box>
  )
}

// ---------------------------------------------------------------- Money (Billing tab) — three short lines, never a wall of statuses
function FinanceBox({ stu, owed, paused, csOpenCount, csSum, onAll }: { stu: Student; owed: Entitlement[]; paused: boolean; csOpenCount: number; csSum: { sessions: number; money: number }; onAll: () => void }) {
  const me = useStore((s) => s.me())
  const invoices = useStore((s) => s.invoices)
  const today = toDateStr(useNow())
  if (!can(me, "billing.view")) return null
  const pending = invoices.filter((i) => i.studentId === stu.id && !!Bill.invoiceNextStep(i)).length
  const ds = owed.map((e) => creditDue(e, invoices, today))
  const worst = ds.sort((x, y) => (x.days ?? 999) - (y.days ?? 999))[0]
  const late = worst?.days != null && worst.days < 0
  // owner 2026-12-03: nothing owed = nothing to show — the box is hidden instead of saying "all clear"
  if (owed.length === 0 && csOpenCount === 0 && pending === 0 && !paused) return null
  const Row = ({ icon, label, note, value, bad, warn }: { icon: React.ReactNode; label: string; note?: string; value: string; bad?: boolean; warn?: boolean }) => (
    <li className="flex min-h-10 items-center gap-2.5 py-1">
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}{note && <span className={cn("ml-1.5 text-xs", bad ? "text-danger-ink" : "text-muted-foreground")}>{note}</span>}</span>
      <span className={cn("shrink-0 font-semibold tabular-nums", bad && "text-danger-ink", warn && "text-warning-ink")}>{value}</span>
    </li>
  )
  return (
    <Box icon={ReceiptIcon} title="การเงิน" onAll={onAll} big={owed.length + csOpenCount + pending} tone={late ? "danger" : "warning"}
      unit={<><span>{tx("รายการ")}</span><span className={cn("truncate font-medium", late ? "text-danger-ink" : "text-warning-ink")}>· {tx("ต้องจัดการ")}</span></>}>
      <ul className="divide-y text-sm">
        {owed.length > 0 && <Row icon={<CreditTag className="shrink-0" />} label={tx("เรียนก่อนจ่าย")} bad={late} warn={!late} value={fmtMoney(owed.reduce((m, e) => m + (e.credit?.amount ?? 0), 0))}
          note={worst?.days == null ? tx("ยังไม่มีกำหนด") : late ? tx("เลย {0} วัน", [-worst.days]) : tx("อีก {0} วัน", [worst.days])} />}
        {csOpenCount > 0 && <Row icon={<CreditTag kind="cs" className="shrink-0" />} label="Credit Session" note={`${csSum.sessions} ${tx("คาบ")}`} value={fmtMoney(csSum.money)} warn />}
        {pending > 0 && <Row icon={<span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><ReceiptIcon className="size-3" /></span>} label={tx("ใบแจ้งหนี้รอดำเนินการ")} value={tx("{0} ใบ", [pending])} warn />}
        {paused && <li className="text-xs text-warning-ink">{tx("จ่ายแล้วแต่ยังพักเรียนอยู่ — ไปคืนสิทธิ์เข้าเรียน")}</li>}
      </ul>
    </Box>
  )
}

// ---------------------------------------------------------------- Courses — name · end date · status, one line each (Class tab)
export function CoursesBox({ kids, ents, today, onAll, className }: { kids: Student[]; className?: string; ents: Entitlement[]; today: string; onAll: () => void }) {
  const courses = useStore((s) => s.courses)
  const sessions = useStore((s) => s.sessions)
  const attendance = useStore((s) => s.attendance)
  const leaves = useStore((s) => s.leaves)
  const klasses = useStore((s) => s.classes)
  const me = useStore((s) => s.me())
  const [renewing, setRenewing] = useState<ID | null>(null)
  const multi = kids.length > 1
  const current = mergeSameCourse(ents.filter((e) => kids.some((k) => k.id === e.studentId) && e.to >= today)).sort((x, y) => x.to.localeCompare(y.to))
  return (
    <Box className={className} icon={GraduationCapIcon} title="คอร์สที่เรียน" onAll={onAll} big={current.length} unit={tx("คอร์ส")}>
      {current.length === 0 && <Empty>ไม่มีคอร์สที่ใช้อยู่</Empty>}
      <CapList items={current.map((e) => {
          const stu = kids.find((k) => k.id === e.studentId)!
          const covered = sessions.filter((x) => Att.packageCovers(e, x) && x.studentIds.includes(stu.id) && !x.cancelled)
          const left = Math.max(0, covered.length - attendance.filter((m) => m.studentId === stu.id && covered.some((x) => x.id === m.sessionId)).length)
          const used = covered.length - left
          const courseName = courses.find((c) => c.id === e.courseId)?.name ?? "คอร์ส"
          const leaveUsed = Att.leavesUsed(e, sessions, attendance, leaves)
          const daysLeft = Math.max(0, daysBetween(today, e.to))
          const renewal = daysLeft <= 7 || left <= 1
          const canRenew = renewal && can(me, "billing.manage")
          return (
            <HoverCard key={e.id}>
              <HoverCardTrigger render={<li className="flex min-h-10 flex-col justify-center py-1" />}>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-medium">{courseName}</span>
                  {/* fixed slots (list-alignment rule): CC icon · status icon sit at the same x on every row */}
                  <span className="grid size-5 shrink-0 place-items-center">{e.credit && !e.invoiceId && <CreditTag />}</span>
                  {renewal
                    ? <button type="button" disabled={!canRenew} onClick={() => setRenewing(e.id)} title={canRenew ? `Renewal — ${tx("ต่ออายุ")}` : "Renewal"} aria-label="Renewal" className="grid size-5 shrink-0 place-items-center rounded-full bg-warning-soft text-warning-ink outline-none hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-default disabled:hover:brightness-100"><RefreshCwIcon className="size-3" /></button>
                    : <span title={tx("กำลังเรียน")} aria-label={tx("กำลังเรียน")} role="img" className="grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success-ink"><CircleCheckIcon className="size-3" /></span>}
                </div>
                <p className="text-xs tabular-nums text-muted-foreground">{multi && <>{stu.nickname} · </>}{used}/{covered.length} {tx("คาบ")} · <span className={daysLeftTone(daysLeft)}>{tx("อีก {0} วัน", [daysLeft])}</span></p>
              </HoverCardTrigger>
              <HoverCardContent side="bottom" align="start" className="max-w-72 leading-relaxed">
                <TipFacts title={courseName} value={<>{used}/{covered.length} <span className="text-sm font-normal text-muted-foreground">{tx("คาบ")}</span></>}
                  rows={[
                    { label: tx("ช่วงเรียน"), value: `${fmtDate(e.from)} – ${fmtDate(e.to)}` },
                    { label: tx("เหลืออีก"), value: tx("{0} วัน", [daysLeft]) },
                    { label: tx("คาบที่เหลือ"), value: `${left} ${tx("คาบ")}` },
                    { label: tx("ลาไปแล้ว"), value: Att.leaveUnlimited(e, klasses) ? `${leaveUsed}` : `${leaveUsed}/${Att.leaveQuota(e)}` },
                    ...(Att.leaveUnlimited(e, klasses) ? [] : [{ label: tx("ลาได้อีก"), value: `${Math.max(0, Att.leaveQuota(e) - leaveUsed)}` }]),
                  ]} />
              </HoverCardContent>
            </HoverCard>
          )
        })} />
      {renewing && <InvoiceSheet id="new" defaultStudentId={ents.find((x) => x.id === renewing)?.studentId} renewEntitlementId={renewing} onClose={() => setRenewing(null)} />}
    </Box>
  )
}

// ---------------------------------------------------------------- Exams (Exam tab) — a quiet box
function ExamBox({ stu, onAll }: { stu: Student; onAll: () => void }) {
  const results = useStore((s) => s.examResults).filter((r) => r.studentId === stu.id)
  const rows = results.map((r) => ({ r, avg: Exam.examAverage(r) })).filter((x): x is { r: typeof x.r; avg: number } => x.avg !== null)
    .sort((p, q) => p.r.year * 4 + Exam.EXAM_TERMS.findIndex((t) => t.id === p.r.term) - (q.r.year * 4 + Exam.EXAM_TERMS.findIndex((t) => t.id === q.r.term)))
  const last = rows[rows.length - 1]
  const prev = rows[rows.length - 2]
  const termName = (x: { r: { year: number; term: string } }) => `${Exam.EXAM_TERMS.find((t) => t.id === x.r.term)?.short ?? ""} ${String((x.r.year + 543) % 100)}`
  return (
    <Box icon={FileTextIcon} title="ผลสอบ" onAll={onAll} quiet big={last ? +last.avg.toFixed(1) : undefined}
      unit={last ? <><span>{tx("เฉลี่ย")} · {termName(last)}</span>{prev && <span className={cn("ml-auto flex shrink-0 items-center gap-0.5 text-xs tabular-nums", last.avg >= prev.avg ? "text-success-ink" : "text-danger-ink")}><TrendingUpIcon className={cn("size-3.5", last.avg < prev.avg && "-scale-y-100")} />{last.avg >= prev.avg ? "+" : ""}{+(last.avg - prev.avg).toFixed(1)}</span>}</> : undefined}>
      {!last && <Empty>ยังไม่มีผลสอบ</Empty>}
      {rows.length > 1 && (
        <ul className="divide-y text-sm">
          {rows.slice(-4, -1).reverse().map((x) => <li key={x.r.id} className="flex min-h-10 items-center justify-between py-1"><span className="text-muted-foreground">{termName(x)}</span><span className="font-medium tabular-nums">{+x.avg.toFixed(1)}</span></li>)}
        </ul>
      )}
    </Box>
  )
}

// ---------------------------------------------------------------- Notes (Note tab) — a quiet box
export function NotesBox({ kids, onAll, className }: { kids: Student[]; className?: string; onAll: () => void }) {
  const all = useStore((s) => s.notes).filter((n) => kids.some((k) => k.id === n.studentId)).sort((p, q) => q.at.localeCompare(p.at))
  const staff = useStore((s) => s.staff)
  const multi = kids.length > 1
  const nick = (id: ID) => kids.find((k) => k.id === id)?.nickname
  // owner 2026-12-03: the notes themselves, no big number — max 3 rows, "ดูเพิ่มเติม" for the rest
  const rows = [
    ...kids.filter((k) => k.note).map((stu) => <li key={`pin-${stu.id}`} className="flex min-h-10 flex-col justify-center py-1"><p className="flex items-start gap-1.5 rounded-lg bg-warning-soft/60 px-2 py-1.5 text-warning-ink"><StickyNoteIcon className="mt-0.5 size-3.5 shrink-0" />{multi && <b className="font-semibold">{stu.nickname}</b>}{stu.note}</p></li>),
    ...all.map((n) => <li key={n.id} className="flex min-h-10 flex-col justify-center py-1"><p className="truncate">{n.text}</p><p className="text-xs text-muted-foreground">{multi && <>{nick(n.studentId)} · </>}{staff.find((p) => p.id === n.by)?.nickname ?? "—"} · {fmtDate(n.at.slice(0, 10))}</p></li>),
  ]
  return (
    <Box icon={NotebookPenIcon} title="โน้ต" onAll={onAll} quiet className={className ?? "@lg:col-span-2 @lg:border-l-0! @lg:pr-0! @lg:pl-0!"}>
      {rows.length === 0 ? <Empty>ยังไม่มีโน้ต</Empty> : <CapList items={rows} />}
    </Box>
  )
}
