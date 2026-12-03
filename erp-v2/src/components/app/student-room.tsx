"use client"

import { useId, useState } from "react"
import { ArrowRightIcon, CalendarClockIcon, CreditCardIcon, FileTextIcon, GraduationCapIcon, NotebookPenIcon, ReceiptIcon, StickyNoteIcon, TrendingUpIcon, UserCheckIcon } from "lucide-react"
import { InvoiceSheet } from "@/components/billing/invoice-sheet"
import { SessionSheet } from "@/components/app/session-sheet"
import { SessionCard } from "@/components/dashboard/day-sessions"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { daysBetween, endTime, fmtDate, fmtMoney, toDateStr } from "@/domain/dates"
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
  const a = snap.attendance
  const worst = owed.map((e) => creditDue(e, invoices, today)).sort((x, y) => (x.days ?? 999) - (y.days ?? 999))[0]
  const owedSum = owed.reduce((m, e) => m + (e.credit?.amount ?? 0), 0)
  const csOpen = useStore((s) => s.sessionCredits ?? []).filter((c) => c.studentId === stu.id && c.status === "open")
  const csSum = creditTotal(csOpen)
  const hasCredit = owed.length > 0 || csOpen.length > 0 // owner 2026-12-03: no Credit = no card (an empty "ไม่มีค้าง" card is just clutter)
  const creditTone: Tone = !worst ? "gray" : (worst.days ?? 1) < 0 ? "red" : (worst.days ?? 9) <= 3 ? "amber" : "sky"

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
      <div className={cn("grid gap-2.5", hasCredit ? "grid-cols-3" : "grid-cols-2")}>
        <SoftStat icon={UserCheckIcon} label={tx("เข้าเรียน")} tone="green" value={a.rate === null ? "-" : `${Math.round(a.rate * 100)}%`} sub={a.rate === null ? null : `${tx("ลา")} ${a.leave} ${tx("คาบ")}`}>
          {rateLine.length > 1 && <Spark values={rateLine} />}
        </SoftStat>
        <SoftStat icon={GraduationCapIcon} label={tx("คาบที่เหลือ")} tone="sky" value={`${snap.sessionsLeft} ${tx("คาบ")}`} sub={`${hours} ${tx("ชม.")}`}>
          {covered.length > 0 && <ShareBar share={doneShare} />}
        </SoftStat>
        {hasCredit && <SoftStat icon={CreditCardIcon} label="Credit" tone={creditTone} strong={creditTone === "red"}
          value={owed.length ? fmtMoney(owedSum) : csOpen.length ? `${csSum.sessions} ${tx("คาบ")}` : tx("ไม่มีค้าง")} muted={!owed.length && !csOpen.length}
          sub={owed.length ? worst?.text : csOpen.length ? "Credit Session" : null} onClick={() => onGoto("billing")} />}
      </div>

      {/* owner 2026-12-03: every topic in a two-column grid — Next class | Finance, Courses | Exam, Notes; a hidden box simply lets the next one move up */}
      <div className="grid gap-x-8 gap-y-6 @lg:grid-cols-2">
        <NextClassBox stu={stu} today={today} onOpen={setOpenSession} onAll={() => onGoto("class")} />
        <FinanceBox stu={stu} owed={owed} paused={paused} csOpenCount={csOpen.length} csSum={csSum} onAll={() => onGoto("billing")} />
        <CoursesBox stu={stu} ents={ents} today={today} onAll={() => onGoto("class")} />
        <ExamBox stu={stu} onAll={() => onGoto("exam")} />
        <NotesBox stu={stu} onAll={() => onGoto("note")} />
      </div>
      <SessionSheet sessionId={openSession} onClose={() => setOpenSession(null)} />
    </div>
  )
}

type Tone = "green" | "sky" | "red" | "amber" | "gray"
const TONE_INK: Record<Tone, string> = { green: "text-success", sky: "text-info", red: "text-danger", amber: "text-warning", gray: "text-muted-foreground" }

/** a headline number in the look of the Dashboard cards: white card, a soft glow from the bottom-right corner, a light visual behind the number */
function SoftStat({ icon: Icon, label, value, sub, tone, strong, muted, onClick, children }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; sub?: React.ReactNode; tone: Tone; strong?: boolean; muted?: boolean; onClick?: () => void; children?: React.ReactNode }) {
  const Tag = onClick ? "button" : "div"
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick} className={cn("relative flex min-h-24 min-w-0 flex-col gap-0.5 overflow-hidden rounded-[1.125rem] bg-card p-3 text-left ring-1 ring-foreground/10", onClick && "transition hover:ring-foreground/20", TONE_INK[tone])}>
      <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(120% 90% at 100% 100%, color-mix(in oklab, currentColor 14%, transparent), transparent 65%)" }} />
      {children}
      <p className="relative flex min-w-0 items-center gap-1.5 text-xs leading-4 text-muted-foreground"><Icon className="size-3.5 shrink-0" /><span className="truncate">{label}</span></p>
      <p className={cn("relative truncate text-2xl leading-tight tabular-nums", muted ? "text-lg font-normal text-muted-foreground" : strong ? "font-light text-danger-ink" : "font-light text-foreground")}>{value}</p>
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

/** one snapshot section (owner 2026-12-03: no card — a divider line above each section): a title and the way to the tab that holds all of it. `quiet` = a secondary section (exam · note) */
function Box({ icon: Icon, title, hint, onAll, children, quiet }: { icon: React.ComponentType<{ className?: string }>; title: string; /** quiet text after the title on the same line (saves a row) */ hint?: React.ReactNode; onAll?: () => void; children: React.ReactNode; quiet?: boolean }) {
  const Head = onAll ? "button" : "div"
  return (
    <section className="flex min-w-0 flex-col gap-3 border-t pt-6">
      {/* owner 2026-12-03: the WHOLE header bar is the click target (not just the arrow) */}
      <Head {...(onAll ? { type: "button" as const, onClick: onAll, title: tx("ดูทั้งหมด"), "aria-label": `${tx(title)} · ${tx("ดูทั้งหมด")}` } : {})}
        className={cn("flex items-center gap-2 text-left", onAll && "-mx-2 -my-1.5 w-[calc(100%+1rem)] cursor-pointer rounded-lg px-2 py-1.5 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/40")}>
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <h3 className={cn("min-w-0 truncate text-sm", quiet ? "font-medium text-muted-foreground" : "font-semibold")}>{tx(title)}</h3>
        {hint && <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{hint}</span>}
        {!hint && <span className="flex-1" />}
        {onAll && <ArrowRightIcon className="size-3.5 shrink-0 text-muted-foreground" />}
      </Head>
      {children}
    </section>
  )
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-1 text-sm text-muted-foreground">{tx(String(children))}</p>

// ---------------------------------------------------------------- Next class (Class tab)
function NextClassBox({ stu, today, onOpen, onAll }: { stu: Student; today: string; onOpen: (id: ID) => void; onAll: () => void }) {
  const sessions = useStore((s) => s.sessions)
  const staff = useStore((s) => s.staff)
  const calendarNotes = useStore((s) => s.calendarNotes)
  const attendance = useStore((s) => s.attendance)
  const now = useNow(60_000)
  const up = sessions.filter((x) => x.studentIds.includes(stu.id) && !x.cancelled && x.date >= today && !x.trial && sessionState(x, now) === "upcoming").sort((p, q) => (p.date + p.start).localeCompare(q.date + q.start))
  // owner 2026-12-03: a day can hold several classes — show EVERY class of the next day, not only the first
  const day = up[0]?.date
  const todays = day ? up.filter((x) => x.date === day) : []
  const names = (s: Session) => [s.teacherId, ...s.coTeacherIds].filter((x): x is ID => !!x).map((id) => staff.find((p) => p.id === id)?.nickname).filter(Boolean).join(", ")
  const notesOf = (s: Session) => [
    ...(s.notes?.[stu.id] ? [s.notes[stu.id]] : []),
    ...calendarNotes.filter((n) => n.studentId === stu.id && ((n.kind === "temporary" && n.sessionId === s.id) || (n.kind === "permanent" && !!s.classId && n.classId === s.classId))).map((n) => n.text),
  ]
  const away = day ? daysBetween(today, day) : 0
  return (
    <Box icon={CalendarClockIcon} title="คาบถัดไป" onAll={onAll} hint={day ? <>· {fmtDate(day, { weekday: true })} · {away === 0 ? tx("วันนี้") : tx("อีก {0} วัน", [away])}{todays.length > 1 && <> · {tx("{0} คาบ", [todays.length])}</>}</> : undefined}>
      {!day ? <Empty>ยังไม่มีคาบข้างหน้า</Empty> : (
        <>
          {/* each class of that day is the Dashboard's own session card (several classes = several cards) */}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,13rem))] gap-2.5">
            {todays.map((s) => {
              const notes = notesOf(s)
              return (
                <SessionCard key={s.id} s={s} now={now} attendance={attendance} onOpen={() => onOpen(s.id)} className="w-full outline-foreground/10!"
                  footer={notes.length > 0 ? <ul className="space-y-1 border-t px-3 py-2">{notes.map((n, i) => <li key={i} className="flex items-start gap-1.5 rounded-lg bg-warning-soft/60 px-2 py-1 text-xs text-warning-ink">{n}</li>)}</ul> : undefined} />
              )
            })}
          </div>
        </>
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
  const Row = ({ icon, label, note, value, bad }: { icon: React.ReactNode; label: string; note?: string; value: string; bad?: boolean }) => (
    <li className="flex items-center gap-2.5">
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}{note && <span className={cn("ml-1.5 text-xs", bad ? "text-danger-ink" : "text-muted-foreground")}>{note}</span>}</span>
      <span className={cn("shrink-0 font-semibold tabular-nums", bad && "text-danger-ink")}>{value}</span>
    </li>
  )
  return (
    <Box icon={ReceiptIcon} title="การเงิน" onAll={onAll}>
      <ul className="space-y-2 text-sm">
        {owed.length > 0 && <Row icon={<CreditTag className="shrink-0" />} label={tx("เรียนก่อนจ่าย")} bad={late} value={fmtMoney(owed.reduce((m, e) => m + (e.credit?.amount ?? 0), 0))}
          note={worst?.days == null ? tx("ยังไม่มีกำหนด") : late ? tx("เลย {0} วัน", [-worst.days]) : tx("อีก {0} วัน", [worst.days])} />}
        {csOpenCount > 0 && <Row icon={<CreditTag kind="cs" className="shrink-0" />} label="Credit Session" note={`${csSum.sessions} ${tx("คาบ")}`} value={fmtMoney(csSum.money)} />}
        {pending > 0 && <Row icon={<span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><ReceiptIcon className="size-3" /></span>} label={tx("ใบแจ้งหนี้รอดำเนินการ")} value={tx("{0} ใบ", [pending])} />}
        {paused && <li className="text-xs text-warning-ink">{tx("จ่ายแล้วแต่ยังพักเรียนอยู่ — ไปคืนสิทธิ์เข้าเรียน")}</li>}
      </ul>
    </Box>
  )
}

// ---------------------------------------------------------------- Courses — name · end date · status, one line each (Class tab)
function CoursesBox({ stu, ents, today, onAll }: { stu: Student; ents: Entitlement[]; today: string; onAll: () => void }) {
  const courses = useStore((s) => s.courses)
  const sessions = useStore((s) => s.sessions)
  const attendance = useStore((s) => s.attendance)
  const leaves = useStore((s) => s.leaves)
  const klasses = useStore((s) => s.classes)
  const me = useStore((s) => s.me())
  const [renewing, setRenewing] = useState<ID | null>(null)
  const current = mergeSameCourse(ents.filter((e) => e.studentId === stu.id && e.to >= today)).sort((x, y) => x.to.localeCompare(y.to))
  return (
    <Box icon={GraduationCapIcon} title="คอร์สที่เรียน" onAll={onAll}>
      {current.length === 0 && <Empty>ไม่มีคอร์สที่ใช้อยู่</Empty>}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,13rem))] gap-2.5">
        {current.map((e) => {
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
            <HoverCardTrigger render={<article className="@container flex min-w-0 flex-col gap-2 rounded-2xl bg-card px-3 py-2.5 outline outline-1 -outline-offset-1 outline-foreground/10" />}>
              <h4 className="line-clamp-2 min-h-10 min-w-0 text-sm font-semibold">{courseName}</h4>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-light leading-none tabular-nums">{used}/{covered.length}</span>
                <span className="hidden text-xs text-muted-foreground @[11rem]:inline">{tx("คาบ")}</span>
                {/* squeezed card: drop "คาบ" and "อีก", and "วัน" becomes "ว" */}
                <span className={cn("ml-auto whitespace-nowrap text-sm tabular-nums", daysLeftTone(daysLeft))}><span className="hidden @[11rem]:inline">{tx("อีก {0} วัน", [daysLeft])}</span><span className="@[11rem]:hidden">{tx("{0}ว", [daysLeft])}</span></span>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-1.5">
                {renewal
                  ? <button type="button" disabled={!canRenew} onClick={() => setRenewing(e.id)} title={canRenew ? tx("ต่ออายุ") : undefined} className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/40"><Pill tone="amber" className={canRenew ? "hover:brightness-95" : undefined}>Renewal</Pill></button>
                  : <Pill tone="green" className="shrink-0">{tx("กำลังเรียน")}</Pill>}
                {e.credit && !e.invoiceId && <CreditTag className="shrink-0" />}
              </div>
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
        })}
      </div>
      {renewing && <InvoiceSheet id="new" defaultStudentId={stu.id} renewEntitlementId={renewing} onClose={() => setRenewing(null)} />}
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
    <Box icon={FileTextIcon} title="ผลสอบ" onAll={onAll} quiet>
      {!last ? <Empty>ยังไม่มีผลสอบ</Empty> : (
        <p className="flex items-baseline gap-2"><span className="text-2xl font-light tabular-nums">{+last.avg.toFixed(1)}</span><span className="text-sm text-muted-foreground">{tx("เฉลี่ย")} · {termName(last)}</span>
          {prev && <span className={cn("ml-auto flex items-center gap-0.5 text-xs tabular-nums", last.avg >= prev.avg ? "text-success-ink" : "text-danger-ink")}><TrendingUpIcon className={cn("size-3.5", last.avg < prev.avg && "-scale-y-100")} />{last.avg >= prev.avg ? "+" : ""}{+(last.avg - prev.avg).toFixed(1)}</span>}</p>
      )}
    </Box>
  )
}

// ---------------------------------------------------------------- Notes (Note tab) — a quiet box
function NotesBox({ stu, onAll }: { stu: Student; onAll: () => void }) {
  const notes = useStore((s) => s.notes).filter((n) => n.studentId === stu.id).sort((p, q) => q.at.localeCompare(p.at)).slice(0, 1)
  const staff = useStore((s) => s.staff)
  return (
    <Box icon={NotebookPenIcon} title="โน้ตล่าสุด" onAll={onAll} quiet>
      {stu.note && <p className="flex items-start gap-1.5 rounded-lg bg-warning-soft/60 px-2 py-1.5 text-sm text-warning-ink"><StickyNoteIcon className="mt-0.5 size-3.5 shrink-0" />{stu.note}</p>}
      {notes.length === 0 && !stu.note && <Empty>ยังไม่มีโน้ต</Empty>}
      {notes.map((n) => <div key={n.id} className="text-sm"><p className="line-clamp-2">{n.text}</p><p className="text-xs text-muted-foreground">{staff.find((p) => p.id === n.by)?.nickname ?? "—"} · {fmtDate(n.at.slice(0, 10))}</p></div>)}
    </Box>
  )
}
