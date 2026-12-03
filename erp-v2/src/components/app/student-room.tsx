"use client"

import { useState } from "react"
import { ArrowRightIcon, CalendarClockIcon, CheckCheckIcon, CreditCardIcon, FileTextIcon, GraduationCapIcon, NotebookPenIcon, ReceiptIcon, StickyNoteIcon, TrendingUpIcon, UserCheckIcon } from "lucide-react"
import { InvoiceSheet } from "@/components/billing/invoice-sheet"
import { Kpi, KpiGroup } from "@/components/app/kpi"
import { SessionSheet } from "@/components/app/session-sheet"
import { Button } from "@/components/ui/button"
import { daysBetween, fmtDate, fmtMoney, TH_DAYS_FULL, toDateStr } from "@/domain/dates"
import * as Att from "@/domain/rules/attendance"
import * as Bill from "@/domain/rules/billing"
import { creditDue } from "@/domain/rules/credit"
import * as Exam from "@/domain/rules/exams"
import { familySnapshot, mergeSameCourse } from "@/domain/rules/family-overview"
import { can } from "@/domain/rules/permissions"
import { creditTotal } from "@/domain/rules/session-credit"
import type { Entitlement, ID, Session, Student } from "@/domain/types"
import { useEntitlements, useNow } from "@/lib/hooks"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { Pill } from "./badges"
import { CreditTag } from "./credit-tag"
import { daysLeftTone } from "./student-facts"

export type RoomSeg = "overview" | "info" | "class" | "billing" | "exam" | "note" | "timeline"

/**
 * owner 2026-12-03: the Overview is the student's own ROOM — a few boxes, each one a snapshot of a tab (Class · Billing · Exam · Note), big numbers first.
 * Reading it should answer, at a glance: what is this child studying, how far along, how many leaves, when is the next class and is there a note for it,
 * what is owed, how did the exams go. Each box has a link to the tab that holds the full story.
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
  const creditTone = !worst ? "gray" : (worst.days ?? 1) < 0 ? "red" : (worst.days ?? 9) <= 3 ? "amber" : "sky"

  return (
    <div className="@container space-y-3">
      {/* the headline numbers — what a teacher / admin reads first */}
      <KpiGroup className="grid grid-cols-2 gap-2 @lg:grid-cols-4">
        <Kpi variant="tonal" label={tx("คาบถัดไป")} icon={CalendarClockIcon} value={snap.next ? `${fmtDate(snap.next.session.date)} · ${snap.next.session.start}` : "-"}
          sub={snap.next ? tx(daysBetween(today, snap.next.session.date) === 0 ? "วันนี้" : "อีก {0} วัน", [daysBetween(today, snap.next.session.date)]) : null}
          onClick={snap.next ? () => setOpenSession(snap.next!.session.id) : undefined} go />
        <Kpi variant="tonal" label={tx("เข้าเรียน")} icon={UserCheckIcon} value={a.rate === null ? "-" : `${Math.round(a.rate * 100)}%`} sub={a.rate === null ? null : `${tx("มา")} ${a.present} · ${tx("ลา")} ${a.leave}`} />
        <Kpi variant="tonal" label={tx("คาบที่เหลือ")} icon={GraduationCapIcon} value={`${snap.sessionsLeft} ${tx("คาบ")}`} sub={`${hours} ${tx("ชม.")}`} />
        <Kpi variant="tonal" label="Credit" icon={CreditCardIcon} tone={creditTone} emphasis={creditTone === "red" || creditTone === "amber"}
          value={owed.length ? fmtMoney(owedSum) : csOpen.length ? `${csSum.sessions} ${tx("คาบ")}` : tx("ไม่มีค้าง")}
          sub={owed.length ? worst?.text : csOpen.length ? "Credit Session" : null} onClick={owed.length || csOpen.length ? () => onGoto("billing") : undefined} go={owed.length > 0 || csOpen.length > 0} />
      </KpiGroup>

      <div className="grid gap-3 @lg:grid-cols-2">
        <NextClassBox stu={stu} today={today} onOpen={setOpenSession} onAll={() => onGoto("class")} />
        <FinanceBox stu={stu} owed={owed} paused={paused} csOpenCount={csOpen.length} csSum={csSum} onAll={() => onGoto("billing")} />
      </div>
      <CoursesBox stu={stu} ents={ents} today={today} onAll={() => onGoto("class")} />
      <div className="grid gap-3 @lg:grid-cols-2">
        <AttendanceBox stu={stu} today={today} onAll={() => onGoto("class")} />
        <ExamBox stu={stu} onAll={() => onGoto("exam")} />
      </div>
      <NotesBox stu={stu} onAll={() => onGoto("note")} />
      <SessionSheet sessionId={openSession} onClose={() => setOpenSession(null)} />
    </div>
  )
}

/** one snapshot box: a title, the story, and the way to the tab that holds all of it */
function Box({ icon: Icon, title, onAll, children, className }: { icon: React.ComponentType<{ className?: string }>; title: string; onAll?: () => void; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-2 rounded-2xl bg-card p-3.5 shadow-sm ring-1 ring-foreground/10", className)}>
      <div className="flex items-center gap-2">
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{tx(title)}</h3>
        {onAll && <Button variant="ghost" size="inline" type="button" onClick={onAll} className="inline-flex items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground">{tx("ดูทั้งหมด")}<ArrowRightIcon className="size-3" /></Button>}
      </div>
      {children}
    </section>
  )
}

const Empty = ({ children }: { children: React.ReactNode }) => <p className="py-2 text-sm text-muted-foreground">{tx(String(children))}</p>

// ---------------------------------------------------------------- Next class (Class tab)
function NextClassBox({ stu, today, onOpen, onAll }: { stu: Student; today: string; onOpen: (id: ID) => void; onAll: () => void }) {
  const sessions = useStore((s) => s.sessions)
  const staff = useStore((s) => s.staff)
  const calendarNotes = useStore((s) => s.calendarNotes)
  const now = useNow(60_000)
  const up = sessions.filter((x) => x.studentIds.includes(stu.id) && !x.cancelled && x.date >= today && !x.trial && Att_upcoming(x, now)).sort((p, q) => (p.date + p.start).localeCompare(q.date + q.start))
  const next = up[0]
  const names = (s: Session) => [s.teacherId, ...s.coTeacherIds].filter((x): x is ID => !!x).map((id) => staff.find((p) => p.id === id)?.nickname).filter(Boolean).join(", ")
  const notes = next ? [
    ...(next.notes?.[stu.id] ? [next.notes[stu.id]] : []),
    ...calendarNotes.filter((n) => n.studentId === stu.id && ((n.kind === "temporary" && n.sessionId === next.id) || (n.kind === "permanent" && !!next.classId && n.classId === next.classId))).map((n) => n.text),
  ] : []
  return (
    <Box icon={CalendarClockIcon} title="คาบถัดไป" onAll={onAll}>
      {!next ? <Empty>ยังไม่มีคาบข้างหน้า</Empty> : (
        <>
          <button type="button" onClick={() => onOpen(next.id)} className="rounded-xl text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/40">
            <p className="text-2xl font-light tabular-nums">{fmtDate(next.date, { weekday: true })} <span className="font-medium">{next.start}</span></p>
            <p className="text-sm text-muted-foreground">{next.subject}{names(next) && <> · {tx("ครู")} {names(next)}</>}</p>
          </button>
          {notes.length > 0 ? (
            <ul className="space-y-1">{notes.map((n, i) => <li key={i} className="flex items-start gap-1.5 rounded-lg bg-warning-soft/60 px-2 py-1.5 text-sm text-warning-ink"><StickyNoteIcon className="mt-0.5 size-3.5 shrink-0" />{n}</li>)}</ul>
          ) : <p className="text-xs text-muted-foreground">{tx("คาบนี้ยังไม่มีโน้ตของนักเรียน")}</p>}
          {up.length > 1 && <p className="mt-auto border-t pt-1.5 text-xs text-muted-foreground">{tx("ถัดไปอีก")} {up.slice(1, 3).map((x) => `${fmtDate(x.date)} ${x.start}`).join(" · ")}</p>}
        </>
      )}
    </Box>
  )
}
import { sessionState } from "@/domain/rules/scheduling"
const Att_upcoming = (s: Session, now: Date) => sessionState(s, now) === "upcoming"

// ---------------------------------------------------------------- Money (Billing tab)
function FinanceBox({ stu, owed, paused, csOpenCount, csSum, onAll }: { stu: Student; owed: Entitlement[]; paused: boolean; csOpenCount: number; csSum: { sessions: number; money: number }; onAll: () => void }) {
  const me = useStore((s) => s.me())
  const invoices = useStore((s) => s.invoices)
  const courses = useStore((s) => s.courses)
  const today = toDateStr(useNow())
  const pending = can(me, "billing.view") ? invoices.filter((i) => i.studentId === stu.id).map((inv) => ({ inv, next: Bill.invoiceNextStep(inv) })).filter((x) => !!x.next) : []
  if (!can(me, "billing.view")) return null
  const clean = owed.length === 0 && csOpenCount === 0 && pending.length === 0 && !paused
  return (
    <Box icon={ReceiptIcon} title="การเงิน" onAll={onAll}>
      {clean && <p className="flex items-center gap-1.5 py-2 text-sm text-muted-foreground"><CheckCheckIcon className="size-4 text-success-ink" />{tx("ไม่มีเรื่องค้างด้านการเงิน")}</p>}
      <ul className="space-y-1.5 text-sm">
        {owed.map((e) => {
          const d = creditDue(e, invoices, today)
          return (
            <li key={e.id} className="flex items-center gap-2">
              <CreditTag className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{courses.find((c) => c.id === e.courseId)?.name ?? "คอร์ส"}<span className="block truncate text-xs text-muted-foreground">{d.text}</span></span>
              <span className="shrink-0 font-semibold tabular-nums">{fmtMoney(e.credit?.amount ?? 0)}</span>
              <Pill tone={d.tone === "red" ? "red" : d.tone === "amber" ? "amber" : "gray"}>{d.days !== null && d.days < 0 ? tx("เลยกำหนด") : tx("ค้าง")}</Pill>
            </li>
          )
        })}
        {paused && <li className="flex items-center gap-2 text-warning-ink"><CreditCardIcon className="size-4 shrink-0" />{tx("จ่ายแล้วแต่ยังพักเรียนอยู่ — ไปคืนสิทธิ์เข้าเรียน")}</li>}
        {csOpenCount > 0 && <li className="flex items-center gap-2"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-violet-100 text-violet-800"><CreditCardIcon className="size-3" /></span><span className="flex-1">Credit Session {csSum.sessions} {tx("คาบ")} · {tx("รอเลือกวิธีใช้")}</span><span className="tabular-nums">{fmtMoney(csSum.money)}</span></li>}
        {pending.slice(0, 2).map(({ inv, next }) => (
          <li key={inv.id} className="flex items-center gap-2"><ReceiptIcon className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate"><span className="font-mono text-xs text-muted-foreground">{inv.number ?? tx("ร่าง")}</span> · {next!.todo}</span><Pill tone={next!.tone}>{next!.stage}</Pill></li>
        ))}
        {pending.length > 2 && <li className="text-xs text-muted-foreground">{tx("และอีก {0} ใบ", [pending.length - 2])}</li>}
      </ul>
    </Box>
  )
}

// ---------------------------------------------------------------- Courses — one story each (Class tab)
function CoursesBox({ stu, ents, today, onAll }: { stu: Student; ents: Entitlement[]; today: string; onAll: () => void }) {
  const courses = useStore((s) => s.courses)
  const classes = useStore((s) => s.classes)
  const sessions = useStore((s) => s.sessions)
  const attendance = useStore((s) => s.attendance)
  const leaves = useStore((s) => s.leaves)
  const staff = useStore((s) => s.staff)
  const me = useStore((s) => s.me())
  const [renewing, setRenewing] = useState<ID | null>(null)
  const current = mergeSameCourse(ents.filter((e) => e.studentId === stu.id && e.to >= today)).sort((x, y) => x.to.localeCompare(y.to))
  return (
    <Box icon={GraduationCapIcon} title="คอร์สที่เรียน" onAll={onAll}>
      {current.length === 0 && <Empty>ไม่มีคอร์สที่ใช้อยู่</Empty>}
      <div className="grid gap-2.5 @lg:grid-cols-2">
        {current.map((e) => {
          const course = courses.find((c) => c.id === e.courseId)
          const covered = sessions.filter((x) => Att.packageCovers(e, x) && x.studentIds.includes(stu.id) && !x.cancelled)
          const held = covered.filter((x) => x.date <= today)
          const marks = attendance.filter((m) => m.studentId === stu.id && held.some((x) => x.id === m.sessionId))
          const present = marks.filter((m) => m.status === "present").length
          const leave = marks.filter((m) => m.status === "leave").length
          const total = covered.length
          const left = Math.max(0, total - marks.length)
          const daysLeft = Math.max(0, daysBetween(today, e.to))
          const quota = Att.leaveUnlimited(e, classes) ? null : Att.leaveQuota(e)
          const used = Att.leavesUsed(e, sessions, attendance, leaves)
          const renewal = daysLeft <= 7 || left <= 1
          const days = [...new Set(e.classIds.map((id) => classes.find((k) => k.id === id)).filter((k): k is NonNullable<typeof k> => !!k).map((k) => `${TH_DAYS_FULL[k.weekday].replace("วัน", "")} ${k.start}`))]
          const teachers = [...new Set(e.classIds.flatMap((id) => { const k = classes.find((x) => x.id === id); return k ? [k.teacherId, ...k.coTeacherIds] : [] }).filter((x): x is ID => !!x))].map((id) => staff.find((p) => p.id === id)?.nickname).filter(Boolean).join(", ")
          const pct = (n: number) => `${total ? (n / total) * 100 : 0}%`
          return (
            <article key={e.id} className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-muted/40 p-3">
              <div className="flex items-center gap-1.5">
                <h4 className="min-w-0 flex-1 truncate text-sm font-semibold">{course?.name ?? "คอร์ส"}</h4>
                {e.credit && !e.invoiceId && <CreditTag className="shrink-0" />}
                {renewal && <Pill tone="amber">Renewal</Pill>}
              </div>
              {/* the story in numbers: studied · leave · left, out of the whole course */}
              <p className="flex items-baseline gap-1 tabular-nums"><span className="text-2xl font-light">{left}</span><span className="text-sm text-muted-foreground">{tx("คาบที่เหลือ · จาก {0} คาบ", [total])}</span></p>
              <div className="flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${tx("มา")} ${present} ${tx("ลา")} ${leave} ${tx("เหลือ")} ${left}`}>
                <span className="bg-success-ink/70" style={{ width: pct(present) }} /><span className="bg-warning-ink/60" style={{ width: pct(leave) }} />
              </div>
              <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums">
                <span><span className="mr-1 inline-block size-2 rounded-full bg-success-ink/70" />{tx("เรียนแล้ว")} {present}</span>
                <span><span className="mr-1 inline-block size-2 rounded-full bg-warning-ink/60" />{tx("ลา")} {quota === null ? used : `${used}/${quota}`}</span>
                <span className={cn("ml-auto", daysLeftTone(daysLeft))}>{tx("จบ")} {fmtDate(e.to)} · {tx("อีก {0} วัน", [daysLeft])}</span>
              </p>
              {(days.length > 0 || teachers) && <p className="truncate text-xs text-muted-foreground">{days.join(" · ")}{teachers && <> · {tx("ครู")} {teachers}</>}</p>}
              {renewal && can(me, "billing.manage") && <Button size="xs" variant="outline" className="mt-0.5 self-start" onClick={() => setRenewing(e.id)}>{tx("ต่ออายุ")}</Button>}
            </article>
          )
        })}
      </div>
      {renewing && <InvoiceSheet id="new" defaultStudentId={stu.id} renewEntitlementId={renewing} onClose={() => setRenewing(null)} />}
    </Box>
  )
}

// ---------------------------------------------------------------- Attendance strip
function AttendanceBox({ stu, today, onAll }: { stu: Student; today: string; onAll: () => void }) {
  const sessions = useStore((s) => s.sessions)
  const attendance = useStore((s) => s.attendance)
  const recent = sessions.filter((x) => x.studentIds.includes(stu.id) && !x.cancelled && !x.trial && x.date <= today).sort((p, q) => (q.date + q.start).localeCompare(p.date + p.start)).slice(0, 14).reverse()
  const status = (id: ID) => attendance.find((m) => m.studentId === stu.id && m.sessionId === id)?.status
  const leaves = recent.filter((x) => status(x.id) === "leave").length
  return (
    <Box icon={UserCheckIcon} title="การเข้าเรียนล่าสุด" onAll={onAll}>
      {recent.length === 0 ? <Empty>ยังไม่มีคาบที่เรียนไปแล้ว</Empty> : (
        <>
          <div className="flex flex-wrap gap-1.5" role="img" aria-label={tx("การเข้าเรียน {0} คาบล่าสุด", [recent.length])}>
            {recent.map((x) => { const st = status(x.id); return <span key={x.id} title={`${fmtDate(x.date)} · ${st === "present" ? tx("มา") : st === "leave" ? tx("ลา") : tx("ยังไม่เช็ค")}`} className={cn("size-5 rounded-md", st === "present" ? "bg-success-ink/70" : st === "leave" ? "bg-warning-ink/60" : "bg-muted")} /> })}
          </div>
          <p className="text-xs text-muted-foreground">{tx("{0} คาบล่าสุด", [recent.length])} · {tx("ลา {0} ครั้ง", [leaves])}</p>
        </>
      )}
    </Box>
  )
}

// ---------------------------------------------------------------- Exams (Exam tab)
function ExamBox({ stu, onAll }: { stu: Student; onAll: () => void }) {
  const results = useStore((s) => s.examResults).filter((r) => r.studentId === stu.id)
  const rows = results.map((r) => ({ r, avg: Exam.examAverage(r) })).filter((x): x is { r: typeof x.r; avg: number } => x.avg !== null)
    .sort((p, q) => p.r.year * 4 + Exam.EXAM_TERMS.findIndex((t) => t.id === p.r.term) - (q.r.year * 4 + Exam.EXAM_TERMS.findIndex((t) => t.id === q.r.term)))
  const last = rows[rows.length - 1]
  const prev = rows[rows.length - 2]
  const termName = (x: { r: { year: number; term: string } }) => `${Exam.EXAM_TERMS.find((t) => t.id === x.r.term)?.short ?? ""} ${String((x.r.year + 543) % 100)}`
  return (
    <Box icon={FileTextIcon} title="ผลสอบ" onAll={onAll}>
      {!last ? <Empty>ยังไม่มีผลสอบ</Empty> : (
        <>
          <p className="flex items-baseline gap-2"><span className="text-3xl font-light tabular-nums">{+last.avg.toFixed(1)}</span><span className="text-sm text-muted-foreground">{tx("เฉลี่ย")} · {termName(last)}</span>
            {prev && <span className={cn("ml-auto flex items-center gap-0.5 text-xs tabular-nums", last.avg >= prev.avg ? "text-success-ink" : "text-danger-ink")}><TrendingUpIcon className={cn("size-3.5", last.avg < prev.avg && "-scale-y-100")} />{last.avg >= prev.avg ? "+" : ""}{+(last.avg - prev.avg).toFixed(1)}</span>}</p>
          <div className="flex h-10 items-end gap-1.5" role="img" aria-label={tx("คะแนนเฉลี่ยแต่ละการสอบ")}>
            {rows.slice(-6).map((x) => <span key={x.r.id} title={`${termName(x)} · ${+x.avg.toFixed(1)}`} className="min-w-3 flex-1 rounded-t bg-primary/50" style={{ height: `${Math.max(8, Math.min(100, x.avg))}%` }} />)}
          </div>
        </>
      )}
    </Box>
  )
}

// ---------------------------------------------------------------- Notes (Note tab)
function NotesBox({ stu, onAll }: { stu: Student; onAll: () => void }) {
  const notes = useStore((s) => s.notes).filter((n) => n.studentId === stu.id).sort((p, q) => q.at.localeCompare(p.at)).slice(0, 2)
  const staff = useStore((s) => s.staff)
  return (
    <Box icon={NotebookPenIcon} title="โน้ตล่าสุด" onAll={onAll}>
      {stu.note && <p className="flex items-start gap-1.5 rounded-lg bg-warning-soft/60 px-2 py-1.5 text-sm text-warning-ink"><StickyNoteIcon className="mt-0.5 size-3.5 shrink-0" />{stu.note}</p>}
      {notes.length === 0 && !stu.note && <Empty>ยังไม่มีโน้ต</Empty>}
      <ul className="space-y-1.5">
        {notes.map((n) => (
          <li key={n.id} className="text-sm"><p className="line-clamp-2">{n.text}</p><p className="text-xs text-muted-foreground">{staff.find((p) => p.id === n.by)?.nickname ?? "—"} · {fmtDate(n.at.slice(0, 10))}</p></li>
        ))}
      </ul>
    </Box>
  )
}
