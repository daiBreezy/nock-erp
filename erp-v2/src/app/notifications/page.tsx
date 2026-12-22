"use client"

import { MenuSheet, SheetRadioRow } from "@/components/app/menu-sheet"
import { ParentRequestsList } from "@/components/app/parent-requests"
import { Page, PageHeader, Tabs } from "@/components/app/page-layout"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { UsersIcon, ChevronDownIcon, AlertTriangleIcon, BellIcon, ChevronRightIcon, ClipboardPenIcon, CalendarDaysIcon, CheckCheckIcon, ClipboardListIcon, FileTextIcon, MessageSquareIcon, MessageSquarePlusIcon, NotebookPenIcon, ReceiptIcon, RefreshCwIcon, SendIcon, ShieldAlertIcon, WalletIcon, XIcon } from "lucide-react"
import { NativeSelect } from "@/components/app/native-select"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { NotificationKind, Role } from "@/domain/types"
import { report } from "@/lib/feedback"
import { addDays, fmtDate, toDateStr } from "@/domain/dates"
import * as Att from "@/domain/rules/attendance"
import { canApprove } from "@/domain/rules/billing"
import { isUnread, notificationHref, visibleTo, type MessageTarget } from "@/domain/rules/notifications"
import { can, ROLE_LABEL, seesAllSessions } from "@/domain/rules/permissions"
import { useBranch, useEntitlements, useNow, useQueryState } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { renewHref } from "@/domain/rules/people"
import { Empty } from "@/components/app/empty"
import { nm, tx } from "@/lib/i18n"

/** filter chips (owner 2026-10-07): one topic per kind of notification, for both the to-do list and the history */
type Topic = "requests" | "teaching" | "approval" | "student" | "renewal" | "schedule" | "forms" | "message" | "other"
const TOPICS: { key: Topic; label: string; icon: typeof BellIcon }[] = [
  // owner 2026-10-14: แจ้งลา / แจ้งลาออก sent by parents from LINE
  { key: "requests", label: "คำขอผู้ปกครอง (LINE)", icon: ClipboardPenIcon },
  { key: "teaching", label: "เช็คชื่อ & สรุป", icon: ClipboardListIcon },
  { key: "approval", label: "รออนุมัติ", icon: ReceiptIcon },
  { key: "student", label: "นักเรียน", icon: UsersIcon },
  { key: "renewal", label: "ต่อคอร์ส", icon: RefreshCwIcon },
  { key: "schedule", label: "ตารางเรียน", icon: CalendarDaysIcon },
  { key: "forms", label: "ฟอร์มผู้ปกครอง", icon: FileTextIcon },
  { key: "message", label: "ข้อความทีม", icon: MessageSquareIcon },
  { key: "other", label: "อื่นๆ", icon: BellIcon },
]
const KIND_TOPIC: Record<NotificationKind, Topic> = {
  low_sessions: "renewal", session_cancelled: "schedule", holiday_impact: "schedule", student_leave: "schedule",
  approval_needed: "approval", force_approved: "approval", form_submitted: "forms", message: "message", info: "other", nock: "message", student_exit: "student", parent_request: "requests", student_note: "teaching",
}

interface Alert {
  topic: Topic
  key: string
  icon: typeof BellIcon
  tone: string
  title: string
  /** owner 2026-12-23: a Noti is [Nickname]・[Grade] ([Family]) / [Topic] / [Course] — who first (bold), then what happened */
  who?: string
  /** one line per person (e.g. the students who gave notice): [Nickname] [Grade]・[Last date] */
  lines?: string[]
  /** a collapsed group: the row opens to list these (owner 2026-12-23) */
  items?: { key: string; who: string; title: string; detail?: string; day?: string; at?: number }[]
  /** when it happened: a real timestamp (ms), or `day` when only the date is known */
  at?: number
  day?: string
  detail: string
  href: string
}

/** chat-style time (owner 2026-12-23): เมื่อสักครู่ → N นาทีที่แล้ว → N ชั่วโมงที่แล้ว → เมื่อวาน → 2 ธ.ค. 69 (no clock time, owner 2026-12-23) */
function agoText(now: number, at?: number, day?: string): string {
  const nowDay = toDateStr(new Date(now))
  if (at === undefined && day) {
    if (day === nowDay) return tx("วันนี้")
    if (day === addDays(nowDay, -1)) return tx("เมื่อวาน")
    return fmtDate(day, { year: true })
  }
  if (at === undefined) return ""
  const min = Math.max(0, Math.floor((now - at) / 60_000))
  if (min < 1) return tx("เมื่อสักครู่")
  if (min < 60) return tx("{0} นาทีที่แล้ว", [min])
  const d = new Date(at)
  const dDay = toDateStr(d)
  if (dDay === nowDay) return tx("{0} ชั่วโมงที่แล้ว", [Math.floor(min / 60)])
  if (dDay === addDays(nowDay, -1)) return tx("เมื่อวาน")
  return fmtDate(dDay, { year: true })
}

/**
 * Two parts: live "to do" alerts derived from data (always correct, disappear when done),
 * and the history of events (cancellations, holidays, approvals needed).
 */
export default function NotificationsPage() {
  const now = useNow()
  const today = toDateStr(now)
  const branch = useBranch()
  const me = useStore((s) => s.me())
  const s = useStore()
  const router = useRouter()
  const entitlements = useEntitlements()
  const mineOnly = !seesAllSessions(me)

  const alerts: Alert[] = []
  const recent = s.sessions.filter((x) => x.branchId === branch.id && x.date >= addDays(today, -14) && x.date <= today && (!mineOnly || x.teacherId === me.id))
  if (can(me, "summary.approve")) {
    const pendingSum = s.summaries.filter((x) => x.status === "submitted" && x.authorId !== me.id && recent.some((r) => r.id === x.sessionId))
    const n = pendingSum.length
    if (n) alerts.push({ topic: "approval", key: "sa", icon: NotebookPenIcon, tone: "text-info", title: `สรุปรออนุมัติ ${n} รายการ`, detail: "อนุมัติแล้วส่งผู้ปกครองได้", href: "/summaries",
      items: pendingSum.map((x) => { const stu = s.students.find((t) => t.id === x.studentId); const ses = recent.find((r) => r.id === x.sessionId)
        return { key: x.id, who: stu ? `${stu.nickname}・${stu.grade} (${s.families.find((f) => f.id === stu.familyId)?.name ?? "—"})` : "—", title: "รออนุมัติ", detail: `โดย ${s.staff.find((t) => t.id === x.authorId)?.nickname ?? "—"}`, day: ses?.date } }) })
  }
  if (can(me, "billing.approve")) {
    const inv = s.invoices.filter((i) => i.branchId === branch.id && canApprove(i, me).ok)
    // one invoice = its own row; two or more = one collapsible row (same rule as the summaries)
    const invRow = (i: (typeof inv)[number]) => {
      const stu = s.students.find((t) => t.id === i.studentId)
      return { who: i.number ?? "ใบแจ้งหนี้ร่าง", title: "รออนุมัติ", detail: `${stu ? `${stu.nickname}・${stu.grade}` : "—"} · โดย ${s.staff.find((t) => t.id === i.createdBy)?.nickname ?? "—"}`, at: new Date(i.createdAt).getTime() }
    }
    if (inv.length === 1) alerts.push({ topic: "approval", key: `inv-${inv[0].id}`, icon: ReceiptIcon, tone: "text-info", href: "/billing", ...invRow(inv[0]) })
    else if (inv.length > 1) alerts.push({ topic: "approval", key: "inv", icon: ReceiptIcon, tone: "text-info", title: `ใบแจ้งหนี้รออนุมัติ ${inv.length} ใบ`, detail: "ตรวจแล้วอนุมัติได้", href: "/billing",
      items: inv.map((i) => ({ key: i.id, ...invRow(i) })) })
    const pay = s.invoices.filter((i) => i.branchId === branch.id && i.payments.some((p) => !p.confirmedBy && p.recordedBy !== me.id))
    if (pay.length) alerts.push({ topic: "approval", key: "pay", icon: WalletIcon, tone: "text-special-ink", at: Math.max(...pay.flatMap((i) => i.payments.filter((p) => !p.confirmedBy && p.recordedBy !== me.id).map((p) => new Date(p.recordedAt).getTime()))), title: `ยอดเงินรอยืนยัน ${pay.length} ใบ`, detail: "คนบันทึกยืนยันเองไม่ได้", href: "/billing" })
  }
  if (!mineOnly) {
    // owner 2026-10-14: students who gave notice and are still open — talk to the family, then close it
    const exiting = s.students.filter((x) => x.branchId === branch.id && Att.exitPending(x, today))
    exiting.forEach((x) => alerts.push({ topic: "student", key: `exit-${x.id}`, icon: AlertTriangleIcon, tone: "text-danger", at: new Date(x.exit!.sentAt).getTime(),
      who: `${x.nickname}・${x.grade} (${s.families.find((f) => f.id === x.familyId)?.name ?? "—"})`,
      title: `แจ้งออก · ออกวันที่ ${fmtDate(x.exit!.lastDate)}${x.exit!.lastDate < today ? " (เลยแล้ว)" : ""}`, detail: "รอคุย / ปิดเรื่อง", href: "/students?status=exiting" }))
    // F4: session packs running low, subscriptions expiring — each a renewal opportunity
    entitlements.forEach((e) => {
      const stu = s.students.find((x) => x.id === e.studentId)
      if (!stu || stu.branchId !== branch.id || e.to < today) return
      const msg = Att.lowBalanceAlert(e, Att.balance(e, s.sessions, s.attendance, s.classes), today)
      const course = s.courses.find((c) => c.id === e.courseId)?.name ?? "คอร์ส"
      if (msg) alerts.push({ topic: "renewal", key: e.id, icon: AlertTriangleIcon, tone: "text-warning", ...(e.kind === "sessions"
        // a pack running low: it became low when the last class was marked (real timestamp)
        ? { at: Math.max(0, ...s.attendance.filter((a) => a.studentId === stu.id).map((a) => new Date(a.markedAt).getTime())) || undefined }
        : { day: addDays(e.to, -7) }), title: e.kind === "sessions" ? msg : `หมดอายุ ${fmtDate(e.to)}`, who: `${stu.nickname}・${stu.grade} (${s.families.find((f) => f.id === stu.familyId)?.name ?? "—"})`, detail: course, href: renewHref(stu.id, e.id) })
    })
  }

  const allHistory = s.notifications.filter((n) => visibleTo(n, me))
  const [topic, setTopic] = useQueryState<Topic | "all">("topic", "all")
  const [composing, setComposing] = useState(false)
  const pendingRequests = (s.parentRequests ?? []).filter((r) => r.status === "new" && (r.branchId ?? s.students.find((x) => x.id === r.studentId)?.branchId) === branch.id).length
  // owner 2026-12-23: two kinds — "แจ้งเตือน" (what needs doing now) and "ประวัติ" (what already happened)
  const [open, setOpen] = useState<string[]>([])
  const [showAll, setShowAll] = useState<string[]>([])
  const [view, setView] = useQueryState<"todo" | "history">("view", "todo")
  const countOf = (t: Topic) => view === "todo" ? alerts.filter((a) => a.topic === t).length + (t === "requests" ? pendingRequests : 0) : allHistory.filter((n) => KIND_TOPIC[n.kind] === t).length
  const totalOf = view === "todo" ? alerts.length : allHistory.length
  // owner 2026-12-23: approvals pinned on top, then newest first — a group counts as its newest item; rows with no time go last
  const when = (x: { at?: number; day?: string }) => x.at ?? (x.day ? new Date(`${x.day}T12:00:00`).getTime() : 0)
  const newest = (a: Alert) => Math.max(when(a), ...(a.items ?? []).map(when))
  const shownAlerts = (topic === "all" ? alerts : alerts.filter((a) => a.topic === topic)).sort((a, b) => Number(b.topic === "approval") - Number(a.topic === "approval") || newest(b) - newest(a))
  // owner 2026-12-23: like a chat — a row is "new" (bold + dot) until the person opens it; newer activity makes it new again
  const opened = s.openedAlerts ?? {}
  const itemKey = (a: Alert, it: NonNullable<Alert["items"]>[number]) => `${a.key}/${it.key}`
  const itemNew = (a: Alert, it: NonNullable<Alert["items"]>[number]) => (opened[`${me.id}|${itemKey(a, it)}`] ?? -1) < when(it)
  // a group is "new" while any item inside it is still unopened — the items carry their own dots when it is expanded
  const isNew = (a: Alert) => a.items?.length ? a.items.some((it) => itemNew(a, it)) : (opened[`${me.id}|${a.key}`] ?? -1) < when(a)
  const markOpened = (a: Alert) => s.openAlert(a.key, when(a))
  // owner 2026-12-23: one flat list — no group headers; the icon in front of each row is its topic's icon
  const topicIcon = (t: Topic) => TOPICS.find((x) => x.key === t)?.icon ?? BellIcon
  const history = topic === "all" ? allHistory : allHistory.filter((n) => KIND_TOPIC[n.kind] === topic)
  const unread = history.filter((n) => isUnread(n, me))
  const who = (id?: string) => s.staff.find((x) => x.id === id)?.nickname

  return (
    <Page className="max-w-4xl space-y-6">
      {/* owner 2026-12-23: the Nav row + the tabs stay pinned on a phone while the list scrolls */}
      <div className="space-y-3 max-sm:sticky max-sm:top-0 max-sm:z-30 max-sm:-mx-4 max-sm:-mt-4 max-sm:mb-4 max-sm:bg-background max-sm:px-4 max-sm:pt-4">
        <PageHeader pinned={false} title="แจ้งเตือน" description="งานที่ต้องจัดการ และประวัติแจ้งเตือนของคุณ"
          actions={!composing && <Button onClick={() => setComposing(true)}><MessageSquarePlusIcon /> ส่งข้อความถึงทีม</Button>} />
        <Tabs value={view} onChange={(v) => { setView(v); setTopic("all") }}
          options={[{ value: "todo" as const, label: <TabLabel label="แจ้งเตือน" count={alerts.length} /> }, { value: "history" as const, label: <TabLabel label="ประวัติ" count={allHistory.length} /> }]} />
      </div>
      {TOPICS.filter((t) => countOf(t.key) > 0 || topic === t.key).length > 1 && (
        <TopicFilter value={topic} onChange={setTopic} total={totalOf} allLabel={view === "todo" ? "แจ้งเตือนทั้งหมด" : "ประวัติทั้งหมด"}
          options={TOPICS.filter((t) => countOf(t.key) > 0 || topic === t.key).map((t) => ({ key: t.key, label: t.label, count: countOf(t.key) }))} />
      )}

      {composing && <TeamMessage onClose={() => setComposing(false)} />}

      {view === "todo" && (topic === "all" || topic === "requests") && <ParentRequestsList branchId={branch.id} showDone={topic === "requests"} />}

      {view === "todo" && <section>
        {shownAlerts.length === 0 && <Empty>ไม่มีงานค้าง</Empty>}
        <div className="divide-y overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-foreground/5 max-sm:overflow-visible max-sm:rounded-none max-sm:bg-transparent max-sm:shadow-none max-sm:ring-0">
          {shownAlerts.map((a) => {
            const Icon = topicIcon(a.topic)
            const isOpen = open.includes(a.key)
            const toggle = () => { setOpen((o) => isOpen ? o.filter((k) => k !== a.key) : [...o, a.key]) }
            const fresh = isNew(a)
            const head = (
              <>
                {/* the topic icon sits in the narrow-and-tall area like the ☰ menu button (32 wide × 40 high), no background, its centre in line with the ☰ */}
                <span className={cn("grid h-10 w-8 shrink-0 place-items-center", a.tone)}><Icon className="size-4.5" /></span>
                <span className="relative min-w-0 flex-1 text-left">
                  {/* new = dark + bold · opened = plain grey, regular weight (no dot, icon unchanged — owner 2026-12-23) */}
                  <span className="flex items-baseline justify-between gap-3">
                    <span className={cn("min-w-0 text-sm", fresh ? "font-semibold" : "font-normal text-muted-foreground")}>{a.who ?? a.title}</span>
                  </span>
                  {a.who && <span className={cn("block truncate text-sm", !fresh && "font-normal text-muted-foreground")}>{a.title}<span className={fresh ? "text-muted-foreground" : "font-normal text-muted-foreground"}> · {a.detail}</span></span>}
                  {a.lines?.map((l) => <span key={l} className={cn("block text-sm", !fresh && "font-normal text-muted-foreground")}>{l}</span>)}
                  {/* owner 2026-12-23: title · detail share one line, the time is its own last line */}
                  {!a.who && <span className={cn("mt-0.5 block truncate text-xs", fresh ? "text-muted-foreground" : "font-normal text-muted-foreground")}>{a.detail}</span>}
                  {(a.at !== undefined || a.day) && <span className={cn("mt-0.5 block text-xs", fresh ? "text-muted-foreground" : "font-normal text-muted-foreground")}>{agoText(now.getTime(), a.at, a.day)}</span>}
                </span>
              </>
            )
            if (!a.items?.length) return <Link key={a.key} href={a.href} onClick={() => markOpened(a)} className="flex items-start gap-3 p-3 hover:bg-muted/40 max-sm:px-0">{head}</Link>
            return (
              <div key={a.key}>
                <div className="flex items-center gap-1 hover:bg-muted/40">
                  <Button variant="row" size="inline" onClick={toggle} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-start gap-3 p-3 max-sm:px-0">
                    {head}
                  </Button>
                  {/* the arrow is a real icon button: its own 40px area, so the tap target is clear */}
                  <Button variant="ghost" size="icon" aria-label={isOpen ? tx("ย่อ") : tx("ดูทั้งหมด")} aria-expanded={isOpen} onClick={toggle} className="mr-1 h-10 w-8 shrink-0 rounded-full text-muted-foreground">
                    <ChevronDownIcon className={cn("size-4.5 transition-transform", isOpen && "rotate-180")} />
                  </Button>
                </div>
                {isOpen && (
                  <div className="divide-y border-t bg-muted/50 max-sm:-mx-4 max-sm:px-4">
                    {(showAll.includes(a.key) ? a.items : a.items.slice(0, 4)).map((it) => (
                      <Link key={it.key} href={a.href} onClick={() => s.openAlert(itemKey(a, it), when(it))} className="flex items-start gap-3 p-3 hover:bg-muted/40 max-sm:px-0">
                        <span className={cn("grid h-10 w-8 shrink-0 place-items-center", "text-muted-foreground/50")}><Icon className="size-4.5" /></span>
                        <span className="relative min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className={cn("min-w-0 text-sm", itemNew(a, it) ? "font-semibold" : "font-normal text-muted-foreground")}>{it.who}</span>
                        </span>
                        <span className={cn("block truncate text-sm", !itemNew(a, it) && "font-normal text-muted-foreground")}>{it.title}{it.detail && <span className={itemNew(a, it) ? "text-muted-foreground" : "font-normal text-muted-foreground"}> · {it.detail}</span>}</span>
                        {(it.at !== undefined || it.day) && <span className={cn("mt-0.5 block text-xs", itemNew(a, it) ? "text-muted-foreground" : "font-normal text-muted-foreground")}>{agoText(now.getTime(), it.at, it.day)}</span>}
                      </span>
                      </Link>
                    ))}
                    {a.items.length > 4 && (
                      <Button variant="row" size="inline" onClick={() => setShowAll((o) => o.includes(a.key) ? o.filter((k) => k !== a.key) : [...o, a.key])}
                        className="block w-full py-3 pl-11 text-left text-sm text-muted-foreground hover:bg-muted/40 sm:pl-14">
                        {showAll.includes(a.key) ? tx("ย่อ") : `${tx("ดูทั้งหมด")} (${a.items.length})`}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>}

      {view === "history" && <section>
        <div className="mb-2 flex items-center">
          {unread.length > 0 && <Button size="sm" variant="ghost" className="ml-auto" onClick={() => s.markNotificationsRead(unread.map((n) => n.id))}><CheckCheckIcon /> อ่านทั้งหมด</Button>}
        </div>
        {history.length === 0 && <Empty>{topic === "all" ? "ยังไม่มีแจ้งเตือน" : "ไม่มีแจ้งเตือนในหัวข้อนี้"}</Empty>}
        <div className="divide-y overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-foreground/5 max-sm:rounded-none max-sm:bg-transparent max-sm:shadow-none max-sm:ring-0">
          {history.map((n) => {
            const unreadForMe = isUnread(n, me)
            const go = notificationHref(n)
            return (
            <Button variant="row" size="inline" key={n.id} onClick={() => { s.markNotificationsRead([n.id]); if (go) router.push(go) }} className={cn("flex w-full items-start gap-3 p-3 text-left hover:bg-muted/40 max-sm:px-0", go && "cursor-pointer", unreadForMe && "bg-primary/5", n.kind === "force_approved" && "border-l-4 border-warning")}>
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", unreadForMe ? "bg-primary" : "bg-transparent")} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                  {n.kind === "force_approved" && <ShieldAlertIcon className="size-4 text-warning" />}
                  {n.kind === "message" && <MessageSquareIcon className="size-4 text-info" />}
                  {n.title}
                  {n.fromId && <span className="text-xs font-normal text-muted-foreground">· จาก {who(n.fromId) ?? "?"}</span>}
                </span>
                <span className="block text-xs whitespace-pre-wrap text-muted-foreground">{n.body}</span>
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">{agoText(now.getTime(), new Date(n.at).getTime())}</span>
              <ChevronRightIcon className={cn("size-4 shrink-0 text-muted-foreground", !go && "invisible")} />
            </Button>
            )
          })}
        </div>
      </section>}
    </Page>
  )
}

/** the topic filter — the branch select's look (44px grey pill, icon inside on the left): what is listed on the left ("แจ้งเตือนทั้งหมด (21)"), the picked topic short on the right */
function TopicFilter({ value, onChange, total, allLabel, options }: { value: Topic | "all"; onChange: (v: Topic | "all") => void; total: number; allLabel: string; options: { key: Topic; label: string; count: number }[] }) {
  const [open, setOpen] = useState(false)
  const cur = options.find((o) => o.key === value)
  const pick = (v: Topic | "all") => { onChange(v); setOpen(false) }
  return (
    <div className="mb-1 flex items-center justify-between gap-3">
      <p className="min-w-0 truncate text-sm font-medium">{allLabel} <span className="text-muted-foreground tabular-nums">({cur?.count ?? total})</span></p>
      <MenuSheet picker title="หัวข้อ" open={open} onOpenChange={setOpen} align="end" trigger={(T) => (
        <T render={<Button variant="ghost" type="button" data-slot="select-trigger" aria-label="หัวข้อ" className="h-10 max-w-[55%] shrink-0 justify-between gap-1.5 rounded-3xl bg-input/50 px-3 text-sm font-normal hover:bg-input/70 sm:h-9" />}>
          <span className="truncate">{cur?.label ?? "ทั้งหมด"}</span>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
        </T>
      )}>
        <SheetRadioRow label={<>ทั้งหมด <span className="text-muted-foreground tabular-nums">{total}</span></>} on={value === "all"} onSelect={() => pick("all")} />
        {options.map((o) => <SheetRadioRow key={o.key} label={<>{o.label} <span className="text-muted-foreground tabular-nums">{o.count}</span></>} on={value === o.key} onSelect={() => pick(o.key)} />)}
      </MenuSheet>
    </div>
  )
}

function TabLabel({ label, count }: { label: string; count: number }) {
  return <>{label}<span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular-nums">{count}</span></>
}

/** Team communication: anyone can message the whole branch, one role, or specific people — opened from the
 *  "ส่งข้อความถึงทีม" button (owner 2026-10-07), closes after sending. */
function TeamMessage({ onClose }: { onClose: () => void }) {
  const branch = useBranch()
  const me = useStore((s) => s.me())
  const staff = useStore((s) => s.staff)
  const sendMsg = useStore((s) => s.sendTeamMessage)
  const [to, setTo] = useState<string>("branch")
  const [people, setPeople] = useState<string[]>([])
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const colleagues = staff.filter((x) => x.active && x.id !== me.id && x.branchIds.includes(branch.id))
  const roles: Role[] = ["manager", "admin", "teacher"]
  const target: MessageTarget = to === "branch" ? { kind: "branch" } : to === "people" ? { kind: "people", staffIds: people } : { kind: "role", role: to as Role }

  const send = () => {
    if (report(sendMsg(target, title, body), "ส่งข้อความถึงทีมแล้ว")) {
      setTitle("")
      setBody("")
      setPeople([])
      onClose()
    }
  }

  return (
    <section className="space-y-2 rounded-3xl bg-card p-4 shadow-sm ring-1 ring-foreground/5">
      <div className="flex items-center">
        <h2 className="flex items-center gap-2 font-semibold"><MessageSquareIcon className="size-4" /> ส่งข้อความถึงทีม</h2>
        <Button size="icon-sm" variant="ghost" className="ml-auto" aria-label="ปิด" onClick={onClose}><XIcon /></Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <NativeSelect className="h-9 w-48" value={to} onChange={(e) => setTo(e.target.value)}
          options={[
            { value: "branch", label: `ทุกคนในสาขา${nm(branch.name)}` },
            ...roles.map((r) => ({ value: r, label: `${ROLE_LABEL[r]} ทุกคน (สาขานี้)` })),
            { value: "people", label: "เลือกเป็นรายคน" },
          ]} />
        <Input className="h-9 min-w-40 flex-1" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="หัวข้อ (ไม่ใส่ก็ได้)" />
      </div>
      {to === "people" && (
        <div className="flex flex-wrap gap-3 rounded-lg border p-2">
          {colleagues.map((c) => (
            <label key={c.id} className="flex items-center gap-1.5 text-sm">
              <Checkbox checked={people.includes(c.id)} onCheckedChange={() => setPeople(people.includes(c.id) ? people.filter((x) => x !== c.id) : [...people, c.id])} />
              {nm(c.nickname)}
            </label>
          ))}
        </div>
      )}
      <Textarea rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="เช่น พรุ่งนี้ห้อง 2 แอร์เสีย ย้ายคาบ 13:00 ไปห้อง 3" />
      <div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={onClose}>ยกเลิก</Button><Button size="sm" disabled={!body.trim()} onClick={send}><SendIcon /> ส่ง</Button></div>
    </section>
  )
}
