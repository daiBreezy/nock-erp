"use client"

// Advanced session pick (owner 2026-12-17). Normally the start date lets the system pick the sessions by itself until the package is used up.
// Here the admin sees them in a MONTH CALENDAR: a box on every day a chosen class meets (coloured by subject), everything the system picked is ticked,
// and any box can be un-ticked / ticked — also on other days. A summary always says how much is picked vs. what the package needs, and what that does to the price.
// Modal = Header · Body · CTA (Design System).
import { useMemo, useState } from "react"
import { CheckIcon, CalendarCheckIcon, RotateCcwIcon } from "lucide-react"
import { enUS, ja, th } from "react-day-picker/locale"
import { Calendar } from "@/components/ui/calendar"
import { FilterChipGroup } from "@/components/app/filter-chip-group"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { InfoTip } from "@/components/app/info-tip"
import { subjectColor, subjectHex } from "@/components/app/subject-color"
import { addMonths, fmtDate, fmtMoney, fmtMonth, monthKey, parseDate, toDateStr, weekdayOf } from "@/domain/dates"
import { isHoliday } from "@/domain/rules/scheduling"
import { pickWindow, quoteLine, type CourseQuote, type LineQuote } from "@/domain/rules/billing"
import type { Course, CourseLine, Klass } from "@/domain/types"
import { nm, sj, useUiLang } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const LOCALES = { th, en: enUS, ja } as const
const subjectsOf = (k: Klass) => (k.subjects?.length ? k.subjects : [k.subject])
/** one short, consistent label for a box: subject(s) + grade — NOT the class's free-text name (some classes are named after their teacher) */
const labelOf = (k: Klass) => `${subjectsOf(k).map((x) => sj(x, true)).join("+")}${k.grades.length ? ` ${k.grades.length > 1 ? `${k.grades[0]}–${k.grades[k.grades.length - 1]}` : k.grades[0]}` : ""}`
type Ctx = Parameters<typeof quoteLine>[1]

const keyOf = (date: string, classId: string) => `${date}|${classId}`

export function SessionPickDialog({ open, onClose, course, klasses, candidates, line, auto, ctx, onSave }: {
  open: boolean; onClose: () => void
  course: Course; klasses: Klass[]
  /** every class that fits this course (the chosen ones + the other related classes) — each gets a box on its weekday */
  candidates: Klass[]
  /** the invoice line as it is now (with or without a hand pick) */
  line: CourseLine
  /** what the system picks on its own — the default */
  auto: CourseQuote
  ctx: Ctx
  /** `undefined` = back to automatic */
  onSave: (picks: string[] | undefined) => void
}) {
  const initial = useMemo(() => new Set(line.pickSlots?.length ? line.pickSlots : auto.slots.map((s) => keyOf(s.date, s.classId))), [line.pickSlots, auto])
  const [picks, setPicks] = useState<Set<string>>(initial)
  const win = useMemo(() => pickWindow({ course, klasses, startDate: line.startDate, periods: line.periods }), [course, klasses, line.startDate, line.periods])
  const firstDate = auto.slots[0]?.date ?? line.startDate
  const lastAuto = auto.slots[auto.slots.length - 1]?.date ?? firstDate
  // the calendar opens on the month the package starts; month / week packs may not leave their own window, the others may run on
  const minMonth = monthKey(line.startDate)
  const maxMonth = monthKey(win?.to ?? addMonths(lastAuto, 12))
  const [month, setMonth] = useState(monthKey(firstDate))
  // nothing before the start date can be picked (change the start date to go back — that has its own reason rule)
  const lower = line.startDate

  // the live price/summary: the same engine the invoice uses, on the picks as they are now
  const live: LineQuote = useMemo(() => quoteLine({ ...line, pickSlots: [...picks] }, ctx), [line, picks, ctx])
  const liveQuote = live.quote
  const normal = quoteLine({ ...line, pickSlots: undefined }, ctx)
  const edited = !(picks.size === initial.size && [...picks].every((k) => initial.has(k)))
  const isAuto = picks.size === auto.slots.length && auto.slots.every((s) => picks.has(keyOf(s.date, s.classId)))

  const lang = useUiLang((st) => st.lang)
  const chosen = useMemo(() => new Set(line.classIds), [line.classIds])
  const all = useMemo(() => [...new Map([...klasses, ...candidates].map((k) => [k.id, k])).values()], [klasses, candidates])
  const subjects = useMemo(() => [...new Set(all.flatMap(subjectsOf))], [all])
  const [subject, setSubject] = useState("all")
  const monthDate = parseDate(`${month}-01`)
  const klassOn = (d: string) => all.filter((k) => k.weekday === weekdayOf(d) && (subject === "all" || subjectsOf(k).includes(subject))).sort((a, b) => a.start.localeCompare(b.start))
  const toggle = (k: string) => setPicks((p) => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n })

  const m = liveQuote?.manual
  const otherCount = [...picks].filter((k) => !chosen.has(k.split("|")[1])).length
  const total = liveQuote?.total ?? 0
  const normalTotal = normal.quote?.total ?? 0
  const hours = (min: number) => `${+(min / 60).toFixed(2)} ชม.`
  // complete / short / over — the whole point of the summary
  const status = (() => {
    if (!m) return null
    if (m.needMinutes !== undefined) return m.pickedMinutes === m.needMinutes ? { ok: true, text: `ครบ ${hours(m.needMinutes)}` } : m.pickedMinutes < m.needMinutes ? { ok: false, text: `ยังขาด ${hours(m.needMinutes - m.pickedMinutes)}` } : { ok: false, text: `เกินมา ${hours(m.pickedMinutes - m.needMinutes)}` }
    if (m.needCount !== undefined) return m.pickedCount === m.needCount ? { ok: true, text: `ครบ ${m.needCount} คาบ` } : m.pickedCount < m.needCount ? { ok: false, text: `ยังขาด ${m.needCount - m.pickedCount} คาบ` } : { ok: false, text: `เกินมา ${m.pickedCount - m.needCount} คาบ` }
    return null
  })()

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 lg:max-w-3xl">
        <DialogHeader className="shrink-0 border-b p-4">
          <DialogTitle className="flex items-center gap-2"><CalendarCheckIcon className="size-5" /> เลือกคาบเรียนเอง</DialogTitle>
          <DialogDescription>{nm(course.name)} · {klasses.map((k) => nm(k.name)).join(", ")} · เริ่ม {fmtDate(line.startDate, { weekday: true, year: true })}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {/* subject filter (its dot = the subject's colour in the calendar) · reset to the system's pick */}
          <div className="flex items-center justify-between gap-2">
            {subjects.length > 1 ? (
              <FilterChipGroup value={subject} onChange={setSubject}
                options={[{ value: "all", label: "ทุกวิชา" }, ...subjects.map((x) => ({ value: x, label: <span className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full" style={{ background: subjectHex(x) }} />{sj(x)}</span> }))]} />
            ) : <span />}
            <Button variant="ghost" size="sm" type="button" disabled={isAuto && !line.pickSlots?.length} onClick={() => { onSave(undefined); onClose() }}><RotateCcwIcon /> ให้ระบบเลือก</Button>
          </div>

          {/* the shared Calendar (ui/calendar.tsx) — each day shows a box for every class that meets that weekday */}
          <Calendar mode="single" locale={LOCALES[lang]} showOutsideDays={false} month={monthDate} onMonthChange={(d) => setMonth(monthKey(toDateStr(d)))}
            startMonth={parseDate(`${minMonth}-01`)} endMonth={parseDate(`${maxMonth}-01`)}
            formatters={{ formatCaption: (d) => fmtMonth(toDateStr(d)) }}
            className="w-full rounded-2xl border p-0 [--cell-size:--spacing(9)]"
            classNames={{
              root: "w-full", months: "relative flex w-full flex-col", month: "flex w-full flex-col gap-0",
              nav: "absolute inset-x-0 top-0 flex h-12 w-full items-center justify-between px-2",
              month_caption: "flex h-12 w-full items-center justify-center px-12",
              month_grid: "block w-full border-collapse [&_tbody]:block [&_thead]:block",
              weekdays: "flex border-y bg-muted/40", weekday: "flex-1 py-1.5 text-center text-xs font-normal text-muted-foreground",
              week: "flex w-full border-b last:border-b-0",
              day: "relative min-h-24 flex-1 basis-0 border-l p-1 select-none first:border-l-0",
              today: "rounded-none bg-muted/50",
            }}
            components={{
              DayButton: ({ day }) => {
                const d = toDateStr(day.date)
                const ks = klassOn(d)
                const outside = d < lower || (!!win && d > win.to)
                return (
                  <div className={cn("flex min-h-20 flex-col gap-1 text-left", outside && "opacity-50")}>
                    <span className="px-0.5 text-2xs tabular-nums text-muted-foreground">{Number(d.slice(8))}</span>
                    {ks.map((k) => {
                      const key = keyOf(d, k.id)
                      const on = picks.has(key)
                      const mine = chosen.has(k.id)
                      const closedDay = !!isHoliday(d, k.branchId, ctx.holidays)
                      const c = subjectColor(k.subject)
                      const dead = outside || closedDay
                      return (
                        <Button key={key} variant="ghost" size="inline" type="button" aria-pressed={on} disabled={dead} onClick={() => toggle(key)}
                          title={`${fmtDate(d, { weekday: true })} ${k.start} · ${nm(k.name)} · ${subjectsOf(k).map((x) => sj(x)).join(" + ")}${mine ? "" : " · คลาสอื่น (ไม่ได้ลงทะเบียนคลาสนี้)"}${closedDay ? " · วันหยุด" : ""}`}
                          className={cn("flex h-auto w-full min-w-0 flex-col items-start gap-0 rounded-lg border px-1.5 py-1 text-left text-2xs leading-tight font-normal",
                            dead ? "border-transparent bg-transparent text-muted-foreground/50 line-through"
                              // chosen class: ticked = subject colour · un-ticked = dashed outline · another class: faint, no border, until it is ticked
                              : on ? cn(c.soft, c.text, "font-medium", !mine && "border-dashed")
                                : mine ? "border-dashed bg-transparent text-muted-foreground hover:bg-muted/60"
                                  : "border-transparent bg-transparent text-muted-foreground/60 hover:bg-muted/40 hover:text-muted-foreground")}>
                          <span className="flex w-full items-center gap-1 tabular-nums">
                            <span className={cn("grid size-3 shrink-0 place-items-center rounded-sm border", on && !dead ? "border-current bg-current/90" : "border-current/40")}>{on && !dead && <CheckIcon className="size-2.5 text-background" />}</span>
                            {k.start}
                          </span>
                          <span className="w-full truncate">{closedDay ? "หยุด" : labelOf(k)}</span>
                        </Button>
                      )
                    })}
                  </div>
                )
              },
            }} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="คำอธิบายสัญลักษณ์">
            <span className="flex items-center gap-1.5"><i className="size-3.5 rounded border border-primary/30 bg-primary/15" />เลือกแล้ว (สีตามวิชา)</span>
            <span className="flex items-center gap-1.5"><i className="size-3.5 rounded border border-dashed border-muted-foreground/60" />คลาสของนักเรียน — ยังไม่เลือก</span>
            <span className="flex items-center gap-1.5"><i className="size-3.5 rounded bg-muted" />คลาสอื่น (ไม่ได้ลงทะเบียน)</span>
            <span className="flex items-center gap-1.5"><i className="h-px w-3.5 bg-muted-foreground/60" />วันหยุด / นอกแพ็กเกจ</span>
          </div>
        </div>

        {/* summary — one line: how many (complete or not) · the price; a second line only when something needs a word */}
        <div className="shrink-0 space-y-1 border-t bg-muted/30 px-4 py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="flex flex-wrap items-center gap-2">
              <b className="tabular-nums">{m?.pickedCount ?? 0} คาบ · {hours(m?.pickedMinutes ?? 0)}</b>
              {m?.needCount !== undefined || m?.needMinutes !== undefined ? <span className="text-xs text-muted-foreground tabular-nums">/ {m?.needCount !== undefined ? `${m.needCount} คาบ` : hours(m!.needMinutes!)}</span> : null}
              {status ? <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", status.ok ? "bg-success-soft text-success-ink" : "bg-warning-soft text-warning-ink")}>{status.text}</span> : null}
              {!isAuto && <span className="text-xs text-muted-foreground">{auto.slots.length === (m?.pickedCount ?? 0) ? "ต่างจากระบบ (สลับคาบ)" : `ต่างจากระบบ ${Math.abs(auto.slots.length - (m?.pickedCount ?? 0))} คาบ`}</span>}
            </span>
            <span className="flex items-center gap-1.5 tabular-nums">
              <b className="text-base">{fmtMoney(total)}</b>
              {total !== normalTotal && <span className="text-xs text-muted-foreground">ปกติ {fmtMoney(normalTotal)}</span>}
              <InfoTip text={course.unit === "month" && liveQuote ? `รายเดือนคิดตามสัปดาห์ที่มีเรียนจริง: ${liveQuote.periods.map((p) => `${p.weeks?.length ?? 0} สัปดาห์ → ${Math.round(p.factor * 100)}%`).join(" · ")}` : course.unit === "week" ? "รายสัปดาห์: ราคาแพ็กเกจเท่าเดิม" : "ราคาแพ็กเกจเท่าเดิมไม่ว่าจะเลือกกี่คาบ — ถ้าไม่ครบจะขึ้นว่ายังขาด"} />
            </span>
          </div>
          {otherCount > 0 && <p className="text-xs text-warning-ink">รวม {otherCount} คาบของคลาสอื่น — นักเรียนยังไม่ได้ลงทะเบียนคลาสนั้น แอดมินต้องจัดเข้าเอง</p>}
        </div>

        <DialogFooter className="shrink-0 border-t p-4 sm:justify-end">
          <div className="flex gap-2">
            <Button variant="outline" type="button" onClick={onClose}>ยกเลิก</Button>
            <Button type="button" disabled={picks.size === 0 || (!edited && !line.pickSlots?.length)} onClick={() => { onSave(isAuto ? undefined : [...picks]); onClose() }}>ใช้รายการนี้</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
