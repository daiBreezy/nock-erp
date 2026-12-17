// Billing rules: one pricing function feeds Create, Edit, Detail and PDF (BL-2, BL-3, BL-4).

import { addMonths, endOfMonth, fmtDate, fmtMoney, fromMinutes, monthKey, nextWeekday, addDays, toMinutes, weekdayOf } from "../dates"
import type { SpecialPeriod, AdvanceItem, Branch, BusAddOn, Entitlement, Leftover, Student, Weekday, BusLeg, Course, CourseLine, DateStr, Fee, Holiday, ID, Invoice, Klass, Payment, PriceUnit, Result, Role, Staff } from "../types"
import { purchaseOf } from "./course"
import { seatTotal, seatWindows } from "./seats"
import { requireForceRemark } from "./notifications"
import { inBranch } from "./permissions"
import { isHoliday } from "./scheduling"
import { busRate } from "./settings"

/** Dev rule: monthly price by sessions left in the month — 3+ = 100%, 2 = 60%, 1 = 30%. */
export function prorateFactor(sessionsInMonth: number) {
  if (sessionsInMonth >= 3) return 1
  if (sessionsInMonth === 2) return 0.6
  if (sessionsInMonth === 1) return 0.3
  return 0
}

export interface PeriodLine {
  month: string // YYYY-MM
  sessions: DateStr[]
  /** monthly packs: the weeks with class in this month (week keys) — the pro-rate counts weeks, not sessions */
  weeks?: DateStr[]
  factor: number
  amount: number
}

/** One real class meeting the package pays for. */
export interface QuoteSlot {
  date: DateStr
  classId: ID
  start: string
  minutes: number
}

export interface CourseQuote {
  /** one date per class meeting (two classes the same day = the date twice) */
  sessions: DateStr[]
  slots: QuoteSlot[]
  /** dates skipped because of holidays */
  skipped: DateStr[]
  /** owner 2026-12-17: set when the admin picked the sessions by hand (CourseLine.pickSlots) — what the package needs vs what was picked */
  manual?: { pickedMinutes: number; pickedCount: number; needMinutes?: number; needCount?: number }
  /** the sessions the system would pick on its own from the start date (the default of the hand-pick calendar) */
  autoSlots?: QuoteSlot[]
  /** owner 2026-11-25: dates a REGULAR class does not meet because a Special Period is Active — not billed (a monthly month fully inside one costs 0) */
  periodSkipped: DateStr[]
  from: DateStr
  to: DateStr
  hours: number
  periods: PeriodLine[]
  total: number
  /** hour packs: minutes bought (incl. carried in) that don't fill a whole next session — the admin decides
   *  (line.leftover): carry to the next package, one more session free ("extra", already in `slots`), or drop */
  leftoverMinutes: number
  /** minutes kept for the student's next package of this course (leftover = "carry") */
  carryOut: number
}

/** the Active Special Period covering a date (a regular class does not meet then) — local copy so billing needs nothing from period-impact */
const activePeriodOn = (periods: SpecialPeriod[] | undefined, d: DateStr) => (periods ?? []).find((p) => p.active && p.from <= d && d <= p.to)

type QuoteClass = Pick<Klass, "id" | "weekday" | "minutes" | "branchId" | "start"> & { periodId?: Klass["periodId"] }

/**
 * Where a week starts for pro-rating: the branch's first open day of that Mon–Sun week (open Mon–Fri → Monday,
 * opens from Wednesday → Wednesday). The week is billed in the month of that day. Owner 2026-09-30 ("นายตัดสินใจไปก่อน").
 */
export function weekKey(date: DateStr, openDays: Weekday[]): DateStr {
  const monday = addDays(date, -((weekdayOf(date) + 6) % 7))
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i)
    if (openDays.includes(weekdayOf(d))) return d
  }
  return monday
}

/** Every meeting of these classes from `from`, skipping holidays, in date + time order, until `stop` says enough. */
function classSlots(klasses: QuoteClass[], from: DateStr, holidays: Holiday[], stop: (d: DateStr, taken: QuoteSlot[]) => boolean, periods?: SpecialPeriod[]) {
  const slots: QuoteSlot[] = [], skipped: DateStr[] = [], periodSkipped: DateStr[] = []
  for (let d = from, guard = 0; guard < 3660 && !stop(d, slots); d = addDays(d, 1), guard++) {
    for (const k of [...klasses].sort((a, b) => a.start.localeCompare(b.start))) {
      if (weekdayOf(d) !== k.weekday) continue
      if (isHoliday(d, k.branchId, holidays)) skipped.push(d)
      else if (!k.periodId && activePeriodOn(periods, d)) periodSkipped.push(d) // a regular class is stopped while a Special Period is Active
      else slots.push({ date: d, classId: k.id, start: k.start, minutes: k.minutes })
    }
  }
  return { slots, skipped: [...new Set(skipped)], periodSkipped: [...new Set(periodSkipped)] }
}

/**
 * The window a hand-pick may use (owner 2026-12-17): a monthly pack = its own month(s), a weekly pack = its own weeks; hour / session packs have no fixed end (null).
 */
export function pickWindow(opts: { course: Pick<Course, "unit" | "duration">; klasses: QuoteClass[]; startDate: DateStr; periods: number }): { from: DateStr; to: DateStr } | null {
  if (!opts.klasses.length) return null
  const first = opts.klasses.map((k) => nextWeekday(opts.startDate, k.weekday)).sort()[0]
  if (opts.course.unit === "month") return { from: monthKey(first) + "-01", to: endOfMonth(addMonths(first, opts.periods - 1)) }
  if (opts.course.unit === "week") return { from: first, to: addDays(first, opts.course.duration * 7 * opts.periods - 1) }
  return null
}

export function quoteCourse(opts: {
  course: Pick<Course, "unit" | "duration" | "price">
  /** one or more classes (one course can run on several classes — each counted as its own class) */
  klasses: QuoteClass[]
  startDate: DateStr
  periods: number
  holidays: Holiday[]
  /** branch open weekdays — where a pro-rate week starts. Default Mon–Sun. */
  openDays?: Weekday[]
  /** hour packs: minutes carried in from the previous package */
  carryIn?: number
  /** hour packs: free minutes from a bonus-hours promotion — added to what is bought, price unchanged */
  bonusMinutes?: number
  leftover?: Leftover
  /** owner 2026-11-25: the branch's Special Periods — a regular class does not meet (and is not billed) on days an Active one covers */
  specialPeriods?: SpecialPeriod[]
  /** owner 2026-12-17: the sessions picked by hand (`${date}|${classId}`) — replaces the automatic pick */
  pickSlots?: string[]
}): Result<CourseQuote> {
  const { course, klasses, startDate, holidays } = opts
  if (!Number.isInteger(opts.periods) || opts.periods < 1) return { ok: false, error: "จำนวนงวดต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป" } // BL-5
  if (!klasses.length) return { ok: false, error: "เลือกคลาสอย่างน้อย 1 คลาส" }
  const openDays = opts.openDays ?? ([0, 1, 2, 3, 4, 5, 6] as Weekday[])
  const first = klasses.map((k) => nextWeekday(startDate, k.weekday)).sort()[0]

  // owner 2026-12-17 — sessions picked BY HAND (calendar): exactly these meetings, no automatic fill-up. Only real meetings count (right weekday, not a holiday,
  // not a regular class inside an Active Special Period). Monthly / weekly packs stay inside their own window; hour / session packs say how far from "complete" it is.
  if (opts.pickSlots?.length) {
    const win = pickWindow(opts)
    const picked: QuoteSlot[] = []
    for (const key of new Set(opts.pickSlots)) {
      const [date, classId] = key.split("|")
      const k = klasses.find((c) => c.id === classId)
      if (!k || weekdayOf(date) !== k.weekday || isHoliday(date, k.branchId, holidays)) continue
      if (!k.periodId && activePeriodOn(opts.specialPeriods, date)) continue
      if (date < startDate || (win && date > win.to)) continue
      picked.push({ date, classId, start: k.start, minutes: k.minutes })
    }
    picked.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
    const from = picked[0]?.date ?? first
    const until = picked[picked.length - 1]?.date ?? first
    const pickedMinutes = picked.reduce((a, x) => a + x.minutes, 0)
    const res = (r: Result<CourseQuote>, need: { needMinutes?: number; needCount?: number }) => (r.ok ? { ok: true as const, value: { ...r.value, manual: { pickedMinutes, pickedCount: picked.length, ...need } } } : r)
    if (course.unit === "month") {
      const months = Array.from({ length: opts.periods }, (_, i) => monthKey(addMonths(first, i)))
      const monthOf = (d: DateStr) => { const m = monthKey(weekKey(d, openDays)); return m < months[0] ? months[0] : m }
      const periods = months.map((m) => {
        const inMonth = picked.filter((x) => monthOf(x.date) === m)
        const weeks = [...new Set(inMonth.map((x) => weekKey(x.date, openDays)))]
        const factor = prorateFactor(weeks.length)
        return { month: m, sessions: inMonth.map((x) => x.date), weeks, factor, amount: Math.round(course.price * factor) }
      })
      return res(done(picked, [], from, win?.to ?? until, periods, 0, 0), {})
    }
    if (course.unit === "week") {
      return res(done(picked, [], from, win?.to ?? until, [{ month: monthKey(from), sessions: picked.map((x) => x.date), factor: opts.periods, amount: course.price * opts.periods }], 0, 0), {})
    }
    if (course.unit === "session") {
      const need = course.duration * opts.periods
      return res(done(picked, [], from, until, [{ month: monthKey(from), sessions: picked.map((x) => x.date), factor: opts.periods, amount: course.price * opts.periods }], 0, 0), { needCount: need })
    }
    const bought = course.duration * 60 * opts.periods + (opts.carryIn ?? 0) + (opts.bonusMinutes ?? 0)
    return res(done(picked, [], from, until, [{ month: monthKey(from), sessions: picked.map((x) => x.date), factor: opts.periods, amount: course.price * opts.periods }], Math.max(0, bought - pickedMinutes), 0), { needMinutes: bought })
  }

  if (course.unit === "month") {
    // months count from the first real session, not the typed start date (E2E 2026-09-28)
    const to = endOfMonth(addMonths(first, opts.periods - 1))
    const { slots, skipped, periodSkipped } = classSlots(klasses, first, holidays, (d) => d > to, opts.specialPeriods)
    const months = Array.from({ length: opts.periods }, (_, i) => monthKey(addMonths(first, i)))
    // each class week is billed in the month its week starts (a week starting 30 Sep belongs to September);
    // weeks that start before the first month count in the first month
    const monthOf = (d: DateStr) => { const m = monthKey(weekKey(d, openDays)); return m < months[0] ? months[0] : m }
    const periods = months.map((m) => {
      const inMonth = slots.filter((x) => monthOf(x.date) === m)
      const weeks = [...new Set(inMonth.map((x) => weekKey(x.date, openDays)))]
      const factor = prorateFactor(weeks.length) // owner 2026-09-30: count weeks with class, not sessions
      return { month: m, sessions: inMonth.map((x) => x.date), weeks, factor, amount: Math.round(course.price * factor) }
    })
    return done(slots, skipped, first, to, periods, 0, 0, periodSkipped)
  }

  // week packs: every session inside N weeks from the first session — any number of sessions (owner 2026-09-28)
  if (course.unit === "week") {
    const to = addDays(first, course.duration * 7 * opts.periods - 1)
    const { slots, skipped, periodSkipped } = classSlots(klasses, first, holidays, (d) => d > to, opts.specialPeriods)
    // owner 2026-11-25: a weekly pack is handled like a monthly one — a week in which the school stops every regular class (a Special Period) is not billed.
    // The price is per week (pack price ÷ its weeks); weeks that are stopped are left out, every other week (holiday weeks included) is billed as before.
    const totalWeeks = course.duration * opts.periods
    const stopped = Array.from({ length: totalWeeks }, (_, i) => {
      const a = addDays(first, 7 * i), b = addDays(first, 7 * i + 6)
      const inWeek = (d: DateStr) => d >= a && d <= b
      return periodSkipped.some(inWeek) && !slots.some((x) => inWeek(x.date))
    }).filter(Boolean).length
    const billedWeeks = totalWeeks - stopped
    const amount = stopped === 0 ? course.price * opts.periods : Math.round((course.price / Math.max(1, course.duration)) * billedWeeks)
    return done(slots, skipped, first, to, [{ month: monthKey(first), sessions: slots.map((x) => x.date), factor: stopped === 0 ? opts.periods : billedWeeks / Math.max(1, course.duration), amount }], 0, 0, periodSkipped)
  }

  // session packs (owner 2026-11-26): the pack IS its sessions — N sessions per period bought, taken in real class order across every class, one off per
  // session attended whatever its length (an hour pack is paid in minutes). Leaves / make-ups follow the Hourly rules; the course's own start–end window is its expiry.
  if (course.unit === "session") {
    const want = course.duration * opts.periods
    const { slots, skipped, periodSkipped } = classSlots(klasses, first, holidays, (_, taken) => taken.length > want, opts.specialPeriods)
    const paid = slots.slice(0, want)
    const lastDate = paid[paid.length - 1]?.date
    return done(paid, skipped.filter((d) => !lastDate || d <= lastDate), first, lastDate ?? first,
      [{ month: monthKey(first), sessions: paid.map((x) => x.date), factor: opts.periods, amount: course.price * opts.periods }],
      0, 0, periodSkipped.filter((d) => !lastDate || d <= lastDate))
  }

  // hour packs: whole sessions the minutes pay for, in real class order across every class, at each class's real
  // length (24 h at 1:30 = 16 sessions) · what doesn't fill the next session is the leftover (owner 2026-09-30)
  const bought = course.duration * 60 * opts.periods + (opts.carryIn ?? 0) + (opts.bonusMinutes ?? 0)
  // scan until the meetings found go past what was bought — the first one over is the "next session"
  const { slots, skipped, periodSkipped } = classSlots(klasses, first, holidays, (_, taken) => taken.reduce((a, x) => a + x.minutes, 0) > bought, opts.specialPeriods)
  let used = 0
  const fit: QuoteSlot[] = []
  for (const x of slots) { if (used + x.minutes > bought) break; fit.push(x); used += x.minutes }
  const next = slots[fit.length]
  const leftoverMinutes = bought - used
  const extra = leftoverMinutes > 0 && opts.leftover === "extra" && next ? [next] : []
  const paid = [...fit, ...extra]
  const to = paid[paid.length - 1]?.date ?? first
  const lastDate = paid[paid.length - 1]?.date
  return done(paid, skipped.filter((d) => !lastDate || d <= lastDate), first, to,
    [{ month: monthKey(first), sessions: paid.map((x) => x.date), factor: opts.periods, amount: course.price * opts.periods }],
    leftoverMinutes, opts.leftover === "carry" ? leftoverMinutes : 0, periodSkipped.filter((d) => !lastDate || d <= lastDate))

  function done(s: QuoteSlot[], sk: DateStr[], from: DateStr, until: DateStr, periods: PeriodLine[], leftoverMinutes: number, carryOut: number, pSkipped: DateStr[] = []): Result<CourseQuote> {
    return {
      ok: true,
      value: {
        sessions: s.map((x) => x.date),
        slots: s,
        skipped: sk,
        periodSkipped: pSkipped,
        from,
        to: until,
        hours: s.reduce((a, x) => a + x.minutes, 0) / 60, // BL-2: hours from real sessions × real duration
        periods,
        total: periods.reduce((a, p) => a + p.amount, 0),
        leftoverMinutes,
        carryOut,
      },
    }
  }
}

/** BL-6: bus legs start unticked unless the student profile says they ride the bus. */
export function defaultBusLegs(sessions: DateStr[], usesBus: boolean): BusLeg[] {
  return sessions.map((date) => ({ date, pickup: usesBus, dropoff: usesBus }))
}

/** Tick (or untick) every leg — "this student does not use the bus at all" = all unticked, no bus fee on the invoice. */
export const setAllBusLegs = (legs: BusLeg[], on: boolean): BusLeg[] => legs.map((l) => ({ ...l, pickup: on, dropoff: on }))
export const usesNoBus = (legs: BusLeg[]) => legs.every((l) => !l.pickup && !l.dropoff)

export function busTotal(legs: BusLeg[], perLeg: number) {
  return legs.reduce((a, l) => a + (l.pickup ? perLeg : 0) + (l.dropoff ? perLeg : 0), 0)
}

const promoActive = (p: Branch["promotions"][number], purchase: { unit: PriceUnit; amount: number }, date: DateStr) =>
  p.active && p.unit === purchase.unit && purchase.amount >= p.minDuration && (!p.from || p.from <= date) && (!p.to || date <= p.to)

/** Best active money promotion (pct / amount) for this package type whose minimum duration the purchase reaches */
export function bestPromotion(branch: Branch, purchase: { unit: PriceUnit; amount: number }, courseAmount: number, date: DateStr) {
  const eligible = (branch.promotions ?? []).filter((p) => p.type !== "bonus_hours" && promoActive(p, purchase, date))
  const value = (p: (typeof eligible)[number]) => (p.type === "pct" ? Math.round((courseAmount * p.value) / 100) : Math.min(p.value, courseAmount))
  const best = eligible.sort((a, b) => value(b) - value(a))[0]
  return best ? { promotion: best, discount: value(best) } : null
}

/** Best bonus-hours promotion (owner 2026-11-05): free hours on an hour pack — no money off, more time in the entitlement */
export function bestBonusHours(branch: Branch, purchase: { unit: PriceUnit; amount: number }, date: DateStr) {
  if (purchase.unit !== "hour") return null
  const best = (branch.promotions ?? []).filter((p) => p.type === "bonus_hours" && p.value > 0 && promoActive(p, purchase, date)).sort((a, b) => b.value - a.value)[0]
  return best ? { promotion: best, minutes: Math.round(best.value * 60) } : null
}

/** Family Promotion (owner 2026-11-05, #53): system-wide, not per branch. Strictly MORE than the hours counts
 *  (72 h exactly = no discount). Tiers are a constant so the owner can tune them in one place. */
export const FAMILY_PROMO_TIERS: { overHours: number; pct: number }[] = [
  { overHours: 72, pct: 10 },
  { overHours: 96, pct: 15 },
]

export interface FamilyPromo { pct: number; overHours: number; /** which hours reached it */ basis: "family" | "single"; hours: number }

/** Siblings invoiced the same day + the hours each buys → the tier the family reaches, from the family total or any
 *  one child, whichever gets there first (i.e. the higher tier). The discount then goes to EVERY sibling invoiced. */
export function familyPromotion(members: { studentId: ID; hours: number }[]): FamilyPromo | null {
  const total = members.reduce((a, m) => a + m.hours, 0)
  const top = Math.max(0, ...members.map((m) => m.hours))
  let found: FamilyPromo | null = null
  for (const t of [...FAMILY_PROMO_TIERS].sort((a, b) => a.overHours - b.overHours)) {
    // one child over the line implies the family total is over it too — "single" is the more specific reason
    if (top > t.overHours) found = { pct: t.pct, overHours: t.overHours, basis: "single", hours: top }
    else if (total > t.overHours) found = { pct: t.pct, overHours: t.overHours, basis: "family", hours: total }
  }
  return found
}

/** Hours a set of invoices buys (real sessions × real length), for the family tier */
export const invoiceHours = (t: Pick<InvoiceTotals, "lines">) => t.lines.reduce((a, l) => a + (l.quote?.hours ?? 0), 0)

/** One course line priced: the same quote feeds the editor, the invoice sheet, the PDF and enrolment on payment. */
export interface LineQuote {
  line: CourseLine
  course?: Course
  klasses: Klass[]
  quote: CourseQuote | null
  amount: number
  courseFee: number
  promotion: number
  promotionName?: string
  /** bonus-hours promotion: free minutes added to this hour pack (money unchanged) */
  bonusMinutes: number
  bonusName?: string
  /** this line's promotion is the Family Promotion */
  family?: boolean
}

export interface InvoiceTotals {
  course: number
  courseFee: number
  promotion: number
  bus: number
  /** extra bus days from earlier (BusAddOn) billed on this invoice */
  busExtra: number
  book: number
  advance: number
  concession: number
  /** course credit from Credit Notes taken off */
  credit: number
  /** owner Row 34 (2026-10-28): Liclass rounds the invoice total up to the nearest ฿10 — this is how much was added (0 otherwise) */
  rounding: number
  total: number
  lines: LineQuote[]
}

/** round up to the nearest `step` (owner Row 34: Liclass bills up to the next ฿10 — 3,524 → 3,530) */
export const roundUpTo = (n: number, step: number) => (step > 0 ? Math.ceil(n / step) * step : n)

export type FamilyMode = NonNullable<Invoice["familyMode"]>

export function quoteLine(line: CourseLine, ctx: { branch: Branch; courses: Course[]; classes: Klass[]; holidays: Holiday[] }, promotions = true, familyPct = 0, familyMode: FamilyMode = "best"): LineQuote {
  const course = ctx.courses.find((c) => c.id === line.courseId)
  // a student who attends part of a class (1 of 2 hours) is quoted on their own part — sessions follow their minutes
  const klasses = line.classIds.map((id) => ctx.classes.find((c) => c.id === id)).filter((k): k is Klass => !!k)
    .map((k) => { const seat = line.seats?.[k.id]; return seat ? { ...k, minutes: seatTotal(seat), start: fromMinutes(toMinutes(k.start) + seatWindows(seat)[0].offset) } : k })
  // bonus-hours promotion: free minutes on top of the hours bought (chosen from the course + periods, not from the quote)
  const purchase = course ? purchaseOf(course, line.periods) : null
  const bonus = course && purchase && promotions ? bestBonusHours(ctx.branch, purchase, line.startDate) : null
  let quote: CourseQuote | null = null
  if (course && klasses.length) {
    // hand-picked sessions may come from other related classes (one-off) — they are quoted with their own class data
    const extra = [...new Set((line.pickSlots ?? []).map((k) => k.split("|")[1]))].filter((id) => !klasses.some((k) => k.id === id)).map((id) => ctx.classes.find((c) => c.id === id)).filter((k): k is Klass => !!k)
    const base = { course, klasses: [...klasses, ...extra], startDate: line.startDate, periods: line.periods, holidays: ctx.holidays, openDays: openDaysOf(ctx.branch), carryIn: line.carryIn, bonusMinutes: bonus?.minutes, leftover: line.leftover, specialPeriods: ctx.branch.specialPeriods }
    const auto = quoteCourse({ ...base, klasses }) // the automatic pick only ever uses the chosen classes
    const r = line.pickSlots?.length ? quoteCourse({ ...base, pickSlots: line.pickSlots }) : auto
    if (r.ok) quote = { ...r.value, autoSlots: auto.ok ? auto.value.slots : r.value.slots }
  }
  const amount = quote?.total ?? 0
  // each course gets its own best promotion (a promotion is per package type + duration)
  const promo = course && purchase && promotions ? bestPromotion(ctx.branch, purchase, amount, line.startDate) : null
  // Family Promotion: % off the tuition only. The admin picks how it meets a branch promotion (owner 2026-11-17):
  // best (system's pick) = the bigger one wins · both = stacked (never more than the tuition) · family = Family only
  const fam = familyPct > 0 ? Math.round((amount * familyPct) / 100) : 0
  const branchOff = promo?.discount ?? 0
  const stack = familyMode === "both" && fam > 0 && branchOff > 0
  const useFamily = fam > 0 && (familyMode === "family" || stack || fam > branchOff)
  const famName = `Family Promotion −${familyPct}%`
  // course fee (equipment) is charged on top of the price on every purchase
  return {
    line, course, klasses, quote, amount, courseFee: course?.courseFee ?? 0,
    promotion: stack ? Math.min(amount, fam + branchOff) : useFamily ? fam : branchOff,
    promotionName: stack ? `${promo!.promotion.name} + ${famName}` : useFamily ? famName : promo?.promotion.name,
    family: useFamily || undefined,
    bonusMinutes: bonus?.minutes ?? 0, bonusName: bonus?.promotion.name,
  }
}

export function invoiceTotals(inv: Invoice, ctx: { branch: Branch; courses: Course[]; classes: Klass[]; holidays: Holiday[] }): InvoiceTotals {
  const lines = inv.lines.map((l) => quoteLine(l, ctx, inv.promotionId !== null, inv.familyPromoPct ?? 0, inv.familyMode))
  const sum = (f: (l: LineQuote) => number) => lines.reduce((a, l) => a + f(l), 0)
  const course = sum((l) => l.amount), courseFee = sum((l) => l.courseFee), promotion = sum((l) => l.promotion)
  const bus = busTotal(inv.bus, busRate(ctx.branch, inv.busFeeId))
  const advance = inv.advance.reduce((a, x) => a + x.amount, 0)
  const busExtra = (inv.busExtras ?? []).reduce((a, x) => a + x.amount, 0)
  const concession = inv.concession?.amount ?? 0
  const credit = (inv.creditsUsed ?? []).reduce((a, x) => a + x.amount, 0)
  const raw = course + courseFee - promotion + bus + busExtra + inv.bookFee + advance - concession - credit
  // owner Row 34: Liclass rounds the whole invoice up to the next ฿10; the delta is shown as its own "ปัดเศษ" line
  const total = ctx.branch.brand === "liclass" ? roundUpTo(raw, 10) : raw
  return { course, courseFee, promotion, bus, busExtra, book: inv.bookFee, advance, concession, credit, rounding: total - raw, total, lines }
}

/** Why a class is not an obvious fit for this course — never a block (owner 2026-09-30: "we're very flexible", any
 *  student can sit in any class); the admin just sees the reasons. A teacher-block class fits any subject its
 *  teachers teach and any grade; a subject class fits its own subjects and grades. */
export function classFit(course: Pick<Course, "subjects" | "grades" | "format">, klass: Klass, staff: Pick<Staff, "id" | "subjects">[] = [], studentGrade?: string): string[] {
  const out: string[] = []
  if (klass.layout === "teacher") {
    const taught = new Set([klass.teacherId, ...klass.coTeacherIds].flatMap((id) => staff.find((t) => t.id === id)?.subjects ?? []))
    const missing = course.subjects.filter((x) => !taught.has(x))
    if (missing.length) out.push(`ครูในคลาสนี้ไม่ได้สอน${missing.join(", ")}`)
  } else {
    const missing = course.subjects.filter((x) => ![klass.subject, ...(klass.subjects ?? [])].includes(x))
    if (missing.length) out.push(`คลาสนี้เป็นวิชา${[klass.subject, ...(klass.subjects ?? [])].filter((v, i, a) => a.indexOf(v) === i).join(" + ")}`)
    if (studentGrade && klass.grades.length && !klass.grades.includes(studentGrade)) out.push(`คลาสนี้สำหรับชั้น ${klass.grades.join(", ")}`)
  }
  if (course.format === "single" && klass.type !== "single") out.push("คอร์สเรียนเดี่ยว แต่คลาสนี้ไม่ได้ติดป้ายเรียนเดี่ยว")
  if (course.format === "group" && klass.type === "single") out.push("คลาสนี้ติดป้ายเรียนเดี่ยว")
  return out
}

/** Every active class of the branch a line can enrol into, best fits first, each with its warnings. */
export function classChoices(course: Course | undefined, classes: Klass[], branchId: ID, staff: Pick<Staff, "id" | "subjects">[] = [], studentGrade?: string) {
  if (!course) return []
  return classes
    .filter((k) => k.branchId === branchId && k.active && k.kind === "learning")
    .map((klass) => ({ klass, warnings: classFit(course, klass, staff, studentGrade) }))
    .sort((a, b) => a.warnings.length - b.warnings.length || Number(b.klass.courseId === course.id) - Number(a.klass.courseId === course.id) || a.klass.weekday - b.klass.weekday || a.klass.start.localeCompare(b.klass.start))
}

/** The classes that fit a course with no warning (auto-picked when there is exactly one). */
export function classOptionsFor(course: Course | undefined, classes: Klass[], branchId: ID, staff: Pick<Staff, "id" | "subjects">[] = []): Klass[] {
  return classChoices(course, classes, branchId, staff).filter((c) => !c.warnings.length).map((c) => c.klass)
}

/** Why this student pays no entry fee: a paid invoice already had it (Staging), or the student came in with the
 *  import of the old system — an old student who already bought courses with us (owner 2026-09-30). */
export type EntryWaiver = { reason: "paid"; invoice: Invoice } | { reason: "imported"; at: string; source: string }

export function entryFeeWaiver(student: Pick<Student, "id" | "imported"> | undefined, invoices: Invoice[], fees: Fee[], exceptInvoiceId?: ID): EntryWaiver | null {
  if (!student) return null
  const entry = new Set(fees.filter((f) => f.kind === "entry").map((f) => f.id))
  const paid = invoices.find((i) => i.id !== exceptInvoiceId && i.studentId === student.id && i.status === "paid" && i.advance.some((a) => entry.has(a.feeId)))
  if (paid) return { reason: "paid", invoice: paid }
  if (student.imported) return { reason: "imported", ...student.imported }
  return null
}

/** Default Advance Optional items for a new invoice: every entry fee unless waived — mock tests are opt-in. */
export function defaultAdvance(branch: Branch, student: Pick<Student, "id" | "imported"> | undefined, invoices: Invoice[]): AdvanceItem[] {
  if (!student || entryFeeWaiver(student, invoices, branch.fees)) return []
  return branch.fees.filter((f) => f.kind === "entry").map((f) => ({ feeId: f.id, name: f.name, amount: f.price }))
}

/** The branch's regular open weekdays (where a pro-rate week starts). */
export const openDaysOf = (b: Pick<Branch, "hours">) => (Object.keys(b.hours).map(Number) as Weekday[]).filter((w) => b.hours[w])

/** Hour-pack minutes this student kept on a course (leftover = "carry") and has not used on another invoice yet. */
export function carriedMinutes(studentId: ID, courseId: ID, ents: Entitlement[], invoices: Invoice[], exceptInvoiceId?: ID): number {
  const kept = ents.filter((e) => e.studentId === studentId && e.courseId === courseId).reduce((a, e) => a + (e.carryMinutes ?? 0), 0)
  const used = invoices
    .filter((i) => i.id !== exceptInvoiceId && i.studentId === studentId && i.status !== "void")
    .flatMap((i) => i.lines).filter((l) => l.courseId === courseId).reduce((a, l) => a + (l.carryIn ?? 0), 0)
  return Math.max(0, kept - used)
}

/** The message to the parent from this student's latest earlier invoice — shown again on the next one so staff can keep,
 *  edit or clear it before sending (owner 2026-11-05). */
export function lastNoteFor(studentId: ID, invoices: Pick<Invoice, "id" | "studentId" | "status" | "noteToParent" | "createdAt">[], exceptInvoiceId?: ID): string {
  const prev = invoices
    .filter((i) => i.id !== exceptInvoiceId && i.studentId === studentId && i.status !== "void" && i.noteToParent.trim())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  return prev?.noteToParent.trim() ?? ""
}

/** Duplicate / renewal (owner 2026-11-05): a finished invoice → a NEW draft with the same courses, classes, periods and
 *  message. Each course starts the day after the old one ends (never before today); everything that belonged to that one
 *  moment — payments, bus legs, extra bus days, credit, one-off discount, the Family % and the entry fee — is left out for
 *  the admin to decide. */
export function renewalDraft(inv: Invoice, o: { id: ID; today: DateStr; nowIso: string; createdBy: ID; ctx: { branch: Branch; courses: Course[]; classes: Klass[]; holidays: Holiday[] }; newId: () => ID }): Invoice {
  const q = invoiceTotals(inv, o.ctx).lines
  const lines = inv.lines.map((l, i) => {
    const end = q[i]?.quote?.to
    const next = end ? addDays(end, 1) : o.today
    return { id: o.newId(), courseId: l.courseId, classIds: l.classIds, startDate: next > o.today ? next : o.today, periods: l.periods, leftover: l.leftover, seats: l.seats }
  })
  const entry = new Set(o.ctx.branch.fees.filter((f) => f.kind === "entry").map((f) => f.id))
  return {
    id: o.id, branchId: inv.branchId, studentId: inv.studentId, number: null, lines, bus: [], busFeeId: inv.busFeeId ?? null, busExtras: [],
    bookFee: inv.bookFee, advance: inv.advance.filter((a) => !entry.has(a.feeId)), concession: null, promotionId: inv.promotionId,
    noteToParent: inv.noteToParent, status: "draft", pdf: "none", createdBy: o.createdBy, createdAt: o.nowIso, payments: [], duplicatedFrom: inv.id,
  }
}

/** The student's last finished (paid) invoice that has courses — what a sibling Draft is made from. */
export const lastPaidInvoice = (studentId: ID, invoices: Invoice[]): Invoice | undefined =>
  invoices.filter((i) => i.studentId === studentId && i.status === "paid" && i.lines.length > 0).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]

/** Who can be renewed (owner 2026-11-05): each student's LATEST live invoice with courses, when it is paid — i.e. nothing
 *  newer (a draft already waiting counts) — with the day its last course ends. Soonest-ending first. */
export function renewalCandidates(invoices: Invoice[], ctxFor: (branchId: ID) => { branch: Branch; courses: Course[]; classes: Klass[]; holidays: Holiday[] }): { inv: Invoice; end: DateStr }[] {
  const latest = new Map<ID, Invoice>()
  for (const i of invoices.filter((x) => x.status !== "void" && x.lines.length > 0)) {
    const cur = latest.get(i.studentId)
    if (!cur || i.createdAt > cur.createdAt) latest.set(i.studentId, i)
  }
  return [...latest.values()].filter((i) => i.status === "paid").map((inv) => {
    const ends = invoiceTotals(inv, ctxFor(inv.branchId)).lines.map((l) => l.quote?.to).filter((d): d is DateStr => !!d).sort()
    return { inv, end: ends[ends.length - 1] ?? inv.createdAt.slice(0, 10) }
  }).sort((a, b) => a.end.localeCompare(b.end))
}

/** Legs × the bus fee type's price. */
export const busAddOnAmount = (a: Pick<BusAddOn, "pickup" | "dropoff">, rate: number) => (Number(a.pickup) + Number(a.dropoff)) * rate

export function validateBusAddOn(a: Pick<BusAddOn, "date" | "pickup" | "dropoff">): string | null {
  if (!a.date) return "เลือกวันที่ใช้รถ"
  if (!a.pickup && !a.dropoff) return "ติ๊กรับหรือส่งอย่างน้อย 1 เที่ยว"
  return null
}

/** The same leg (pickup / drop-off) on the same day can only be added once per student. */
export function duplicateBusDay(studentId: ID, days: Pick<BusAddOn, "date" | "pickup" | "dropoff">[], existing: BusAddOn[]): DateStr | null {
  const seen = existing.filter((a) => a.studentId === studentId && !a.cancel && !a.companion).map((a) => ({ ...a }))
  for (const d of days) {
    if (seen.some((a) => a.date === d.date && ((a.pickup && d.pickup) || (a.dropoff && d.dropoff)))) return d.date
    seen.push({ ...d } as BusAddOn)
  }
  return null
}

/** Extra bus days still waiting to be charged: not on any invoice that isn't void (the one being edited doesn't count). */
export function pendingBusAddOns(studentId: ID, addOns: BusAddOn[], invoices: Invoice[], exceptInvoiceId?: ID): BusAddOn[] {
  const billed = new Set(invoices.filter((i) => i.id !== exceptInvoiceId && i.status !== "void").flatMap((i) => (i.busExtras ?? []).map((x) => x.addOnId)))
  // a cancelled ride (owner 2026-10-19) is never charged
  return addOns.filter((a) => a.studentId === studentId && !a.cancel && !a.companion && !billed.has(a.id)).sort((a, b) => a.date.localeCompare(b.date))
}

/** Which invoice charged this add-on (undefined = still pending). */
export const billedOn = (addOnId: ID, invoices: Invoice[]) => invoices.find((i) => i.status !== "void" && (i.busExtras ?? []).some((x) => x.addOnId === addOnId))

/** Every class date the invoice covers, once per day — bus legs follow these (two courses the same day = one trip). */
export function invoiceSessionDates(lines: LineQuote[]): DateStr[] {
  return [...new Set(lines.flatMap((l) => l.quote?.sessions ?? []))].sort()
}

// ---------- workflow rules ----------

/** owner 2026-09-26: every office role approves — but only for its own branch (Area Manager+ any branch) */
export const APPROVER_ROLES: Role[] = ["super_admin", "director", "area_manager", "manager", "admin"]

/** Retroactive invoice (sheet row 56): any start date before today is allowed, with a reason. */
export const isBackdated = (startDate: DateStr, today?: DateStr) => !!today && startDate < today

export function validateInvoiceDraft(inv: Invoice, totals: InvoiceTotals, opts: { lastAssessment?: DateStr | null; today?: DateStr } = {}): string[] {
  const errs: string[] = []
  if (!inv.lines.length && totals.total === 0) errs.push("ยังไม่มีรายการในใบแจ้งหนี้")
  const many = totals.lines.length > 1
  totals.lines.forEach((l, i) => {
    const tag = many ? `คอร์สที่ ${i + 1} (${l.course?.name ?? "—"}): ` : ""
    if (!l.line.classIds.length) errs.push(`${tag}เลือกคลาสและวันเริ่มเรียน`)
    if (l.quote && l.quote.leftoverMinutes > 0 && !l.line.leftover) errs.push(`${tag}ชั่วโมงเหลือเศษ ${l.quote.leftoverMinutes} นาที — เลือกว่าจะเก็บไว้ / เพิ่ม 1 คาบ / ตัดทิ้ง`)
    // Test → Trial → Invoice: paid classes start after the last test/trial, so a trial is never billed (owner 2026-09-28)
    if (l.quote && opts.lastAssessment && l.quote.from <= opts.lastAssessment)
      errs.push(`${tag}วันเริ่มเรียนต้องหลังวันสอบ/ทดลองเรียน (${fmtDate(opts.lastAssessment)}) — เลื่อนวันเริ่มเรียน`)
    if (l.line.classIds.length && l.quote && l.quote.sessions.length === 0) errs.push(`${tag}ช่วงที่เลือกไม่มีคาบเรียนเลย (ติดวันหยุดทั้งหมด) — เลื่อนวันเริ่มหรือเพิ่มจำนวนงวด`)
    if (!Number.isInteger(l.line.periods) || l.line.periods < 1) errs.push(`${tag}จำนวนงวดต้องตั้งแต่ 1 ขึ้นไป`)
    if (isBackdated(l.line.startDate, opts.today) && !l.line.backdateRemark?.trim()) errs.push(`${tag}วันเริ่มเรียนย้อนหลัง (ก่อนวันนี้) — ใส่เหตุผล`)
  })
  const keys = inv.lines.flatMap((l) => l.classIds.map((c) => `${l.courseId}|${c}`))
  if (new Set(keys).size < keys.length) errs.push("มีคอร์ส + คลาสเดียวกันซ้ำในใบนี้ — รวมเป็นรายการเดียวแล้วเพิ่มจำนวนงวด")
  if (inv.concession && inv.concession.amount > 0 && !inv.concession.remark.trim()) errs.push("ส่วนลดพิเศษ (Concession) ต้องใส่เหตุผล")
  if (inv.concession && inv.concession.amount < 0) errs.push("ส่วนลดติดลบไม่ได้")
  if (totals.total < 0) errs.push("ยอดรวมติดลบ")
  return errs
}

/** Business type in document numbers (owner 2026-09-30): NA = NockAcademy, LI = Liclass */
export const BUSINESS_CODE: Record<Branch["brand"], string> = { nockacademy: "NAS", liclass: "LIS" }

/** พ.ศ. 2 digits + month + day: 2026-11-05 → "691105" */
export const buddhistYmd = (date: DateStr) => String((Number(date.slice(0, 4)) + 543) % 100).padStart(2, "0") + date.slice(5, 7) + date.slice(8, 10)

/** One place that writes a document number (owner 2026-11-05): [type]-[business]-[branch]-[yymmdd]-[running 3 digits]
 *  e.g. INV-LIS-TL-691105-002 */
export const documentNumber = (kind: "INV" | "CN" | "RC", branch: Pick<Branch, "brand" | "code">, date: DateStr, running: number) =>
  `${kind}-${BUSINESS_CODE[branch.brand]}-${branch.code}-${buddhistYmd(date)}-${String(running).padStart(3, "0")}`

/** The receipt carries its invoice's number with the RC prefix: INV-LIS-TL-691105-002 → RC-LIS-TL-691105-002 */
export const receiptNumberOf = (invoiceNumber: string | null | undefined) => (invoiceNumber ?? "").replace(/^INV-/, "RC-")

/**
 * owner 2026-12-01 — what the Billing list shows for a SET of invoices: only the running numbers (`010, 011` · 3 or more in a row on one day → `010–012`).
 * The day + business + branch are left out (the full numbers are in the hover). Unnumbered (draft) members are skipped; a number of another shape is kept whole.
 */
export function shortNumbers(numbers: (string | null | undefined)[]): string {
  const days: { ymd: string; seqs: number[] }[] = []
  const odd: string[] = []
  for (const n of numbers.filter((x): x is string => !!x).sort()) {
    const m = /^[A-Z]{2,3}-[A-Z]+-[A-Z]+-(\d{6})-(\d{3})$/.exec(n)
    if (!m) { odd.push(n); continue }
    const day = days.find((d) => d.ymd === m[1]) ?? (days.push({ ymd: m[1], seqs: [] }), days[days.length - 1])
    day.seqs.push(Number(m[2]))
  }
  const pad = (n: number) => String(n).padStart(3, "0")
  const parts = days.map(({ seqs }) => {
    const run = seqs.length >= 3 && seqs.every((q, i) => i === 0 || q === seqs[i - 1] + 1)
    return run ? `${pad(seqs[0])}–${pad(seqs[seqs.length - 1])}` : seqs.map(pad).join(", ")
  })
  return [...parts, ...odd].join(", ")
}

/**
 * owner 2026-12-01 — one number as the column narrows, always from the FRONT: `INV-LIS-TL-691201-001` → `INV…691201-001` → `691201-001` → `001` (widest first).
 * A number of another shape has just itself.
 */
export function numberVariants(n: string): string[] {
  const m = /^([A-Z]{2,3})-[A-Z]+-[A-Z]+-(\d{6})-(\d{3})$/.exec(n)
  return m ? [n, `${m[1]}…${m[2]}-${m[3]}`, `${m[2]}-${m[3]}`, m[3]] : [n]
}

/**
 * Issued the moment the invoice is created (a real document from then on: problems are voided, never deleted). The
 * running number restarts each day per business + branch · 3 digits.
 */
export function nextInvoiceNumber(kind: "INV" | "CN", branch: Pick<Branch, "brand" | "code">, date: DateStr, existing: (string | undefined | null)[]) {
  const head = documentNumber(kind, branch, date, 0).slice(0, -3)
  const max = existing.filter((n): n is string => !!n && n.startsWith(head)).reduce((m, n) => Math.max(m, Number(n.slice(head.length)) || 0), 0)
  return documentNumber(kind, branch, date, max + 1)
}

const OLD_DOC_NUMBER = /^(CN-)?(\d{6})-(01|02)-(\d{3})-(\d+)$/

/**
 * Old-format numbers (yymmdd-01|02-001-0001, owner 2026-09-30) → the new format (owner 2026-11-05) for data saved in a
 * browser. Numbers already in the new format stay exactly as they are; the old ones take the next free running numbers
 * of their day + branch, oldest first, so nothing collides. Receipts follow their invoice's new number (RC-…).
 */
export function renumberDocuments<T extends { invoices: Invoice[]; creditNotes: { id: ID; number: string; branchId: ID; createdAt: string }[]; branches: Pick<Branch, "id" | "brand" | "code">[] }>(s: T): T {
  const branchOf = (id: ID) => s.branches.find((b) => b.id === id)
  const headOf = (kind: "INV" | "CN", ymd: string, b: Pick<Branch, "brand" | "code">) => `${kind}-${BUSINESS_CODE[b.brand]}-${b.code}-${ymd}-`
  const used = new Map<string, number>() // head → highest running already taken (new format)
  const take = (n: string | null | undefined) => {
    const m = n?.match(/^(.*-)(\d+)$/)
    if (m && /^(INV|CN)-[A-Z]{3}-[A-Z]{2,3}-\d{6}-$/.test(m[1])) used.set(m[1], Math.max(used.get(m[1]) ?? 0, Number(m[2])))
  }
  s.invoices.forEach((i) => take(i.number))
  s.creditNotes.forEach((c) => take(c.number))
  const map = new Map<string, string>() // old number → new number
  const assign = <R extends { number: string | null; createdAt: string; branchId: ID }>(rows: R[]) => {
    const old = rows.filter((r) => r.number && OLD_DOC_NUMBER.test(r.number) && branchOf(r.branchId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.number!.localeCompare(b.number!))
    for (const r of old) {
      const m = r.number!.match(OLD_DOC_NUMBER)!
      const head = headOf(m[1] ? "CN" : "INV", m[2], branchOf(r.branchId)!)
      const next = (used.get(head) ?? 0) + 1
      used.set(head, next)
      map.set(r.number!, `${head}${String(next).padStart(3, "0")}`)
    }
  }
  assign(s.invoices)
  assign(s.creditNotes.map((c) => ({ ...c, number: c.number as string | null })))
  const mapped = (n: string | null | undefined) => (n ? map.get(n) ?? n : n)
  return {
    ...s,
    invoices: s.invoices.map((i) => ({ ...i, number: mapped(i.number) ?? null, receiptNumber: i.receiptNumber && map.has(i.receiptNumber) ? receiptNumberOf(map.get(i.receiptNumber)) : i.receiptNumber })),
    creditNotes: s.creditNotes.map((c) => ({ ...c, number: mapped(c.number) as string })),
  }
}

/** BL-14: approver must be a different person with an approver role. */
export function canApprove(inv: Invoice, user: Staff): Result {
  if (inv.status !== "pending_approval") return { ok: false, error: "ใบนี้ไม่ได้อยู่ในสถานะรออนุมัติ" }
  if (inv.createdBy === user.id) return { ok: false, error: "คนสร้างใบอนุมัติใบของตัวเองไม่ได้ — ให้คนอื่นอนุมัติ" }
  if (!user.roles.some((r) => APPROVER_ROLES.includes(r))) return { ok: false, error: "บทบาทของคุณไม่มีสิทธิ์อนุมัติใบแจ้งหนี้" }
  if (!inBranch(user, inv.branchId)) return { ok: false, error: "อนุมัติได้เฉพาะใบแจ้งหนี้ของสาขาตัวเอง" }
  return { ok: true, value: undefined }
}

/** Force Approve: the creator approves their own invoice — every other approval rule still applies. */
export function canForceApprove(inv: Invoice, user: Staff, remark: string): Result {
  const r = canApprove(inv, user)
  if (r.ok) return { ok: false, error: "อนุมัติแบบปกติได้ — ไม่ต้อง Force" }
  if (inv.createdBy !== user.id) return r // blocked for a reason Force does not bypass
  const rest = canApprove({ ...inv, createdBy: "" }, user)
  if (!rest.ok) return rest
  const miss = requireForceRemark(remark)
  return miss ? { ok: false, error: miss } : { ok: true, value: undefined }
}

/** owner 2026-11-24: an approved invoice has no running number yet — the Admin issues it as the Official Invoice (number + PDF) */
export function canIssue(inv: Pick<Invoice, "status" | "number">): Result {
  if (inv.status !== "approved") return { ok: false, error: "ออกเลขได้เฉพาะใบที่อนุมัติแล้ว" }
  if (inv.number) return { ok: false, error: "ใบนี้ออกเลขแล้ว" }
  return { ok: true, value: undefined }
}

export function canSend(inv: Invoice): Result {
  if (inv.status !== "approved" && inv.status !== "sent") return { ok: false, error: "ต้องอนุมัติและออกเลข Official ก่อนส่ง" }
  if (!inv.number) return { ok: false, error: "ต้องออกเลข Official ก่อนส่ง" }
  if (!inv.noteToParent.trim()) return { ok: false, error: "กรอกข้อความถึงผู้ปกครองก่อนส่ง" } // BL-16
  return { ok: true, value: undefined }
}

/** owner 2026-11-24: an invoice WITHOUT a running number is not a real document yet — it can be deleted for good (a numbered one is voided with a reason, never deleted) */
export const hasNoRunNo = (inv: Pick<Invoice, "status" | "number" | "payments">) => !inv.number && inv.payments.length === 0 && ["draft", "pending_approval", "approved"].includes(inv.status)
export function canDeleteInvoice(inv: Pick<Invoice, "status" | "number" | "payments">): Result {
  if (inv.status === "void") return { ok: false, error: "ใบนี้ถูกยกเลิกไปแล้ว" }
  if (!hasNoRunNo(inv)) return { ok: false, error: "ใบที่มีเลขรัน (Run no.) แล้วลบไม่ได้ — ยกเลิก (Void) พร้อมเหตุผลแทน" }
  return { ok: true, value: undefined }
}

/** merging invoices into one family set (and taking one out of a set) is only for invoices without a running number, in one family and one branch */
export function canMergeInvoices(list: Pick<Invoice, "status" | "number" | "payments" | "branchId">[], touchedByBundle: Pick<Invoice, "status" | "number" | "payments">[], familyIds: (string | null | undefined)[]): Result {
  if (list.length < 2) return { ok: false, error: "เลือกใบแจ้งหนี้อย่างน้อย 2 ใบ" }
  if ([...list, ...touchedByBundle].some((x) => !hasNoRunNo(x))) return { ok: false, error: "รวมเป็นชุด / ถอดออกจากชุดได้เฉพาะใบที่ยังไม่มีเลขรัน (Run no.)" }
  const fam = new Set(familyIds.map((f, i) => f || `solo-${i}`))
  if (fam.size > 1 || [...fam][0]?.startsWith("solo-")) return { ok: false, error: "รวมได้เฉพาะใบของคนในครอบครัวเดียวกัน" }
  if (new Set(list.map((x) => x.branchId)).size > 1) return { ok: false, error: "รวมได้เฉพาะใบของสาขาเดียวกัน" }
  return { ok: true, value: undefined }
}

export function canVoid(inv: Invoice, reason: string): Result {
  if (inv.status === "void") return { ok: false, error: "ใบนี้ถูกยกเลิกแล้ว" }
  if (inv.payments.length) return { ok: false, error: "มีการชำระเงินแล้ว ยกเลิกไม่ได้ — ใช้การคืนเงิน/ลดหนี้แทน" }
  if (!reason.trim()) return { ok: false, error: "กรอกเหตุผลการยกเลิก" } // BL-7
  return { ok: true, value: undefined }
}

export function paidAmount(inv: Invoice, confirmedOnly = true) {
  return inv.payments.filter((p) => !confirmedOnly || p.confirmedBy).reduce((a, p) => a + p.amount, 0)
}

export function canRecordPayment(inv: Invoice, amount: number, total: number): Result {
  if (!["approved", "sent"].includes(inv.status)) return { ok: false, error: "ต้องอนุมัติใบแจ้งหนี้ก่อนรับเงิน" }
  if (!(amount > 0)) return { ok: false, error: "จำนวนเงินต้องมากกว่า 0" }
  const pending = inv.payments.reduce((a, p) => a + p.amount, 0)
  if (pending + amount > total) return { ok: false, error: `ยอดเกิน — ค้างชำระ ${total - pending} บาท` }
  return { ok: true, value: undefined }
}

/**
 * One slip, several invoices (owner 2026-10-29): siblings keep their own invoices, the parent transfers once.
 * Same family + same branch (one bank account), every invoice payable, and the slip covers exactly what they still owe.
 */
export function canRecordGroupPayment(invs: { inv: Invoice; familyId: ID | null | undefined; owed: number }[], amount: number): Result {
  if (invs.length < 2) return { ok: false, error: "เลือกใบแจ้งหนี้อย่างน้อย 2 ใบ" }
  const fam = invs[0].familyId
  if (!fam || invs.some((x) => x.familyId !== fam)) return { ok: false, error: "จ่ายรวมได้เฉพาะใบแจ้งหนี้ของครอบครัวเดียวกัน" }
  if (invs.some((x) => x.inv.branchId !== invs[0].inv.branchId)) return { ok: false, error: "จ่ายรวมได้เฉพาะใบแจ้งหนี้สาขาเดียวกัน" }
  if (invs.some((x) => !["approved", "sent"].includes(x.inv.status))) return { ok: false, error: "ต้องอนุมัติใบแจ้งหนี้ทุกใบก่อนรับเงิน" }
  if (invs.some((x) => x.owed <= 0)) return { ok: false, error: "มีใบที่ไม่มียอดค้างแล้ว" }
  const sum = invs.reduce((a, x) => a + x.owed, 0)
  if (amount !== sum) return { ok: false, error: `ยอดในสลิปต้องเท่ากับยอดค้างรวม ${fmtMoney(sum)}` }
  return { ok: true, value: undefined }
}

/** owed = total − everything recorded (confirmed or not) */
export const owedOn = (inv: Invoice, total: number) => total - paidAmount(inv, false)

/** invoices paid with the same slip as this one (itself included), oldest number first */
export function paymentGroup(inv: Invoice, all: Invoice[]): Invoice[] {
  const ids = new Set(inv.payments.map((p) => p.groupId).filter(Boolean))
  if (!ids.size) return [inv]
  return all.filter((x) => x.payments.some((p) => p.groupId && ids.has(p.groupId))).sort((a, b) => (a.number ?? "").localeCompare(b.number ?? ""))
}

/**
 * Receipts for one slip: the admin picks which invoices share one receipt (default: all of them).
 * A combined receipt takes the number of its first invoice (receipt number = invoice number, owner 13 Jul); the rest keep their own.
 */
export function receiptNumbersFor(group: Pick<Invoice, "id" | "number">[], combinedIds: ID[]): Map<ID, string> {
  const sorted = [...group].sort((a, b) => (a.number ?? "").localeCompare(b.number ?? ""))
  const head = sorted.find((x) => combinedIds.includes(x.id))
  const together = combinedIds.length >= 2 && head
  return new Map(sorted.map((x) => [x.id, receiptNumberOf(together && combinedIds.includes(x.id) ? head.number : x.number)]))
}

/** the invoices printed on this receipt (same receipt number, paid) */
export const invoicesOnReceipt = (receiptNumber: string, all: Invoice[]) =>
  all.filter((x) => x.status === "paid" && x.receiptNumber === receiptNumber).sort((a, b) => (a.number ?? "").localeCompare(b.number ?? ""))

/** BL-18: the person who recorded a payment cannot confirm it. */
/** owner 2026-11-24: every transfer carries the Ref ID printed on its pay slip — it ties the invoice to the slip (the real system reads it with OCR; staff can type it when needed).
 *  Without it the amount cannot be confirmed. Cash has no slip, so no Ref ID. */
export const PAYMENT_REF_MISSING = "ใส่เลขอ้างอิง (Ref ID) จากสลิปก่อน — ใช้ผูกสลิปกับใบแจ้งหนี้"
export const normalizeRef = (r: string) => r.replace(/\s+/g, "").toUpperCase()
export function paymentRefError(p: { method?: Payment["method"]; reference?: string }): string | null {
  return p.method === "transfer" && !p.reference?.trim() ? PAYMENT_REF_MISSING : null
}
/** is this Ref ID already on another payment? (one slip = one Ref ID; payments of the same slip group share it) */
export function refInUse(reference: string, invoices: Pick<Invoice, "status" | "payments">[], except?: { paymentId?: ID; groupId?: ID }): boolean {
  const key = normalizeRef(reference)
  if (!key) return false
  return invoices.some((i) => i.status !== "void" && i.payments.some((p) => p.method === "transfer" && normalizeRef(p.reference ?? "") === key && p.id !== except?.paymentId && !(except?.groupId && p.groupId === except.groupId)))
}

export function canConfirmPayment(p: { recordedBy: ID; confirmedBy?: ID; method?: Payment["method"]; reference?: string }, user: Staff, branchId: ID): Result {
  if (p.confirmedBy) return { ok: false, error: "ยืนยันแล้ว" }
  if (p.recordedBy === user.id) return { ok: false, error: "คนบันทึกยืนยันยอดเงินของตัวเองไม่ได้" }
  if (!user.roles.some((r) => APPROVER_ROLES.includes(r))) return { ok: false, error: "บทบาทของคุณยืนยันยอดเงินไม่ได้" }
  if (!inBranch(user, branchId)) return { ok: false, error: "ยืนยันยอดเงินได้เฉพาะสาขาตัวเอง" }
  const noRef = paymentRefError(p)
  if (noRef) return { ok: false, error: noRef }
  return { ok: true, value: undefined }
}

/** owner 2026-11-24: reject a recorded payment that is not confirmed yet (wrong amount, wrong or unreadable slip) — needs a reason; the recorder then records it again */
export function canRejectPayment(p: { confirmedBy?: ID }, user: Staff, branchId: ID, reason: string): Result {
  if (p.confirmedBy) return { ok: false, error: "ยืนยันยอดแล้ว — ปฏิเสธไม่ได้" }
  if (!user.roles.some((r) => APPROVER_ROLES.includes(r))) return { ok: false, error: "บทบาทของคุณปฏิเสธรายการรับเงินไม่ได้" }
  if (!inBranch(user, branchId)) return { ok: false, error: "ปฏิเสธได้เฉพาะรายการของสาขาตัวเอง" }
  if (!reason.trim()) return { ok: false, error: "ใส่เหตุผลที่ปฏิเสธ" }
  return { ok: true, value: undefined }
}

/** Force: the recorder confirms their own payment — role and branch rules still apply. */
export function canForceConfirmPayment(p: { recordedBy: ID; confirmedBy?: ID }, user: Staff, branchId: ID, remark: string): Result {
  const r = canConfirmPayment(p, user, branchId)
  if (r.ok) return { ok: false, error: "ยืนยันแบบปกติได้ — ไม่ต้อง Force" }
  if (p.recordedBy !== user.id) return r
  const rest = canConfirmPayment({ ...p, recordedBy: "" }, user, branchId)
  if (!rest.ok) return rest
  const miss = requireForceRemark(remark)
  return miss ? { ok: false, error: miss } : { ok: true, value: undefined }
}

/** Where an invoice stands and what the office does next (owner 2026-11-19) — shown on the student's panel so the next step is
 *  obvious. null = nothing left to do (void, or paid with its receipt issued). */
export function invoiceNextStep(inv: Pick<Invoice, "status" | "pdf" | "payments" | "delivery" | "receiptNumber"> & { number?: string | null }): { stage: string; todo: string; tone: "gray" | "blue" | "amber" | "green" | "red" } | null {
  switch (inv.status) {
    case "void": return null
    case "draft": return { stage: "ใบร่าง", todo: "ตรวจใบ แล้วกดสร้างใบแจ้งหนี้", tone: "gray" }
    case "pending_approval": return { stage: "รออนุมัติ", todo: "ให้คนอื่นอนุมัติ (ยังไม่มีเลข)", tone: "amber" }
    case "approved": return inv.number === null ? { stage: "รอออกเลข", todo: "Admin ออกเลข Official", tone: "amber" } : { stage: "รอส่ง", todo: "ส่งใบให้ผู้ปกครอง", tone: "amber" }
    case "sent":
      if (inv.payments.some((p) => !p.confirmedBy)) return { stage: "มีการรับเงิน", todo: "ยืนยันยอดเงิน (อีกคนที่ไม่ใช่คนบันทึก)", tone: "amber" }
      if (inv.delivery === "no_line") return { stage: "ส่งเอง (ไม่มี LINE)", todo: "ผู้ปกครองไม่มี LINE — Admin ส่งใบทางอื่นแล้ว รอชำระ", tone: "blue" }
      if (inv.delivery === "failed") return { stage: "ยังไม่ถึงผู้ปกครอง", todo: "ส่งใบอีกครั้ง หรือส่งเองทางอื่น", tone: "amber" }
      return { stage: "ส่งแล้ว", todo: "รอผู้ปกครองชำระ — ส่งซ้ำได้ถ้าเขายังไม่เห็น", tone: "blue" }
    case "paid": return inv.receiptNumber ? null : { stage: "ชำระครบ", todo: "ออกใบเสร็จ", tone: "green" }
  }
}

export const INVOICE_STATUS_LABEL: Record<Invoice["status"], string> = {
  draft: "ร่าง",
  pending_approval: "รออนุมัติ",
  approved: "รอส่ง",
  sent: "รอชำระ",
  paid: "ชำระครบ",
  void: "ยกเลิก",
}

/** owner 2026-11-24: approved but no running number yet = "รอออกเลข" (the Admin still has to issue the Official number) */
export function invoiceStatusLabel(inv: Pick<Invoice, "status" | "number">): string {
  return inv.status === "approved" && !inv.number ? "รอออกเลข" : INVOICE_STATUS_LABEL[inv.status]
}

// ---------- course summary before the PDF (owner 2026-11-20) ----------

/** what the parent is shown in the summary — course · classes · start · periods · money. A change to any of it makes the old summary stale. */
export function agreementHash(inv: Invoice, totals: InvoiceTotals): string {
  return JSON.stringify([
    inv.lines.map((l) => [l.courseId, [...l.classIds].sort(), l.startDate, l.periods, l.leftover ?? null]).sort(),
    inv.bus.length, totals.total, inv.advance.map((a) => [a.name, a.amount]),
  ])
}

/** owner 2026-11-24: why the course summary cannot be sent right now (null = it can). It goes out only from a Draft — the invoice (or every invoice of the set) not created yet —
 *  and only when every child has a course with a class, and the family has LINE (the summary is a LINE text). */
export function agreementBlockReason(items: { inv: Pick<Invoice, "status" | "lines">; totals: Pick<InvoiceTotals, "lines">; student?: Pick<Student, "nickname">; family?: { parents: { lineLinked?: boolean }[] } | null }[]): string | null {
  if (items.some((x) => x.inv.status !== "draft")) return "สร้างใบแจ้งหนี้แล้ว — ส่งสรุปได้เฉพาะตอนยังเป็นร่าง"
  const nick = (x: (typeof items)[number]) => x.student?.nickname ?? "ลูก"
  const empty = items.find((x) => !x.inv.lines.length)
  if (empty) return `${nick(empty)} ยังไม่มีคอร์ส — เติมคอร์สให้ครบก่อน (ยังสร้างใบไม่เสร็จ)`
  const noClass = items.find((x) => x.totals.lines.some((l) => !l.klasses.length))
  if (noClass) return `${nick(noClass)} มีคอร์สที่ยังไม่เลือกคลาส — เลือกคลาสก่อน`
  const fam = items[0]?.family
  if (!fam) return "ยังไม่ผูกครอบครัว — ส่งสรุปทาง LINE ไม่ได้"
  if (!fam.parents.some((p) => p.lineLinked)) return "ครอบครัวนี้ยังไม่เชื่อม LINE — ส่งสรุปทาง LINE ไม่ได้ (แจ้งผู้ปกครองทางอื่นแทน)"
  return null
}

export type AgreementState = "none" | "sent" | "confirmed" | "stale"
/** none = never sent · sent = waiting for the parent · confirmed = parent agreed · stale = the draft changed after it was sent */
export function agreementState(inv: Invoice, totals: InvoiceTotals): AgreementState {
  const a = inv.agreement
  if (!a) return "none"
  if (a.hash !== agreementHash(inv, totals)) return "stale"
  return a.confirmedAt ? "confirmed" : "sent"
}
export const AGREEMENT_LABEL: Record<AgreementState, string> = { none: "ยังไม่ส่งสรุปคอร์ส", sent: "ส่งสรุปแล้ว · รอผู้ปกครองยืนยัน", confirmed: "ผู้ปกครองยืนยันแล้ว", stale: "แก้ใบหลังส่งสรุป — ต้องส่งสรุปใหม่" }


// ---------------- Following up a sent invoice (owner 2026-11-26) ----------------

/** the pay-by date: the one the creator chose; older invoices that were never given one count 14 days from when they were sent (or created) */
export function dueDateOf(inv: Pick<Invoice, "dueDate" | "sentAt" | "createdAt">): { date: DateStr; assumed: boolean } {
  if (inv.dueDate) return { date: inv.dueDate, assumed: false }
  return { date: addDays((inv.sentAt ?? inv.createdAt).slice(0, 10), 14), assumed: true }
}

/** days from today to the due date (negative = overdue) */
export const daysToDue = (due: DateStr, today: DateStr) => Math.round((new Date(`${due}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) / 86_400_000)

/** colour of the follow-up icon: under 3 days (or overdue) red · under 7 yellow · 7+ grey */
export const dueTone = (days: number): "red" | "amber" | "gray" => (days < 3 ? "red" : days < 7 ? "amber" : "gray")

/**
 * owner 2026-12-01 — the small line under the pay-by date in the Billing list: only when the date is close (under 7 days) or past.
 * Under 3 days / overdue = red · 3–6 days = yellow · 7+ days = nothing (the date alone, grey).
 */
export function dueCountdown(days: number): { text: string; tone: "red" | "amber" } | null {
  if (days >= 7) return null
  const text = days < 0 ? `เกิน ${-days} วัน` : days === 0 ? "วันนี้" : days === 1 ? "พรุ่งนี้" : `อีก ${days} วัน`
  return { text, tone: days < 3 ? "red" : "amber" }
}

/** an invoice that LEFT the office (sent to the parent) and is not cleared yet — what the Invoice column follows */
export const isFollowed = (inv: Pick<Invoice, "status">) => inv.status === "sent"

export interface FollowedInvoice { id: string; studentId: string; number: string | null; owed: number; due: DateStr; assumed: boolean; days: number; tone: "red" | "amber" | "gray"; slipWaiting: boolean; delivery?: Invoice["delivery"] }

/** the sent-and-unpaid invoices of some children, soonest due first */
export function followedInvoices(invoices: Invoice[], studentIds: Set<string>, today: DateStr, owedOf: (inv: Invoice) => number): FollowedInvoice[] {
  return invoices
    .filter((i) => studentIds.has(i.studentId) && isFollowed(i))
    .map((i) => {
      const { date, assumed } = dueDateOf(i)
      const days = daysToDue(date, today)
      return { id: i.id, studentId: i.studentId, number: i.number, owed: owedOf(i), due: date, assumed, days, tone: dueTone(days), slipWaiting: i.payments.some((p) => !p.confirmedBy), delivery: i.delivery }
    })
    .sort((a, b) => a.days - b.days)
}
