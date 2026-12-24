"use client"

import { kidForStudent, lineFromWish } from "@/domain/rules/crm"
import { InvoicePaper, InvoicePapers, InvoicePreview } from "./invoice-preview"
import { useEdgeDrag } from "@/components/ui/sheet"
import * as Bank from "@/domain/rules/bank-accounts"
import { CustomerItem, CustomerPicker } from "@/components/app/customer-picker"
import { COURSE_FORMAT_LABEL, packageLabel, priceUnitSuffix } from "@/domain/rules/course"
import { CoursePicker } from "./course-picker"
import { autoCredits } from "@/domain/rules/refunds"
import { PackageBadge } from "@/components/app/package-badge"
import { branchHasBus, busRate } from "@/domain/rules/settings"
import { useIsPhone, useSidePanel } from "@/hooks/use-mobile"
import { BottomSheet, BottomSheetBody, BottomSheetContent, BottomSheetHeader } from "@/components/ui/bottom-sheet"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { AlertTriangleIcon, BusIcon, CalendarIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, ClockIcon, SaveIcon, EyeIcon, HistoryIcon, MapPinIcon, PlusIcon, SunIcon, Trash2Icon, UserRoundSearchIcon, XIcon } from "@/components/icons"
import { NativeSelect } from "@/components/app/native-select"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FormShell, useInPanel } from "@/components/app/form-shell"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { addDays, fmtDate, fmtMoney, fmtMonth, toDateStr, weekdayLong, weekdayOf } from "@/domain/dates"
import * as Att from "@/domain/rules/attendance"
import { quoteLine } from "@/domain/rules/billing"
import { SessionPickDialog } from "./session-pick-dialog"
import { busTotal, carriedMinutes, lastNoteFor, lastPaidInvoice, familyPromotion, invoiceHours, FAMILY_PROMO_TIERS, pendingBusAddOns, classChoices, classOptionsFor, defaultAdvance, isBackdated, defaultBusLegs, setAllBusLegs, usesNoBus, entryFeeWaiver, invoiceSessionDates, invoiceTotals, validateInvoiceDraft, type LineQuote } from "@/domain/rules/billing"
import { lastAssessmentDate } from "@/domain/rules/forms"
import type { Holiday, SpecialPeriod, AdvanceItem, BusExtraLine, BusLeg, Course, CourseLine, Entitlement, Family, Invoice, Klass, Leftover, Result, Seat } from "@/domain/types"
import { isPartial, seatLabel } from "@/domain/rules/seats"
import { SeatHours } from "@/components/app/seat-hours"
import { CAPACITY, closesBranch } from "@/domain/rules/scheduling"
import { StartDatePicker } from "@/components/app/start-date-picker"
import { Segmented } from "@/components/app/page-layout"
import { uid } from "@/data/seed"
import { report } from "@/lib/feedback"
import { useBranch, useEntitlements, useNow } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { AI_TONE, AiIcon } from "@/components/app/ai"
import { useStore } from "@/store/store"
import { InfoTip, IssueTip } from "@/components/app/info-tip"
import { RangeStepper } from "@/components/app/page-layout"
import { busZone, checkRide, distanceKm, rideTimes, type RoundCheck } from "@/domain/rules/bus"
import { BusMap } from "./bus-map"
import { Section } from "./section"
import { MenuSheet, SheetAction } from "@/components/app/menu-sheet"
import { CreditTag } from "@/components/app/credit-tag"
import { creditAgeDays, creditsAvailable } from "@/domain/rules/credit"
import { familyDisplay } from "@/domain/rules/people"
import { nm } from "@/lib/i18n"

const PAPER_INSET = { x: 16, top: 64, bottom: 16 }
// eslint-disable-next-line no-restricted-syntax -- ds-exception: the printed paper sits on a paper-grey backdrop (same grey as ZoomPaper)
const PAPER_BACKDROP = "@[48rem]:bg-neutral-200/70"

export type LineDraft = { id: string; courseId: string; classIds: string[]; startDate: string; periodsText: string; overlapRemark: string; backdateRemark?: string; leftover?: Leftover; seats?: Record<string, Seat>; creditId?: string; pickSlots?: string[] }

/** owner 2026-12-01: on a wide editor the eye button shows / hides the paper preview beside the form (no modal); remembered, and shared by every tab of a set */
const PAPER_KEY = "nockerp-invoice-paper-hidden"
const paperListeners = new Set<() => void>()
/** the width (px) the side panel should fold to while the paper is hidden — reported by the mounted editor, read by InvoiceSheet; null = no override */
let panelShrink: number | null = null
const shrinkListeners = new Set<() => void>()
const setPanelShrink = (w: number | null) => { if (panelShrink === w) return; panelShrink = w; shrinkListeners.forEach((f) => f()) }
export function useInvoicePanelShrink(): number | null {
  return useSyncExternalStore((cb) => { shrinkListeners.add(cb); return () => { shrinkListeners.delete(cb) } }, () => panelShrink, () => null)
}
function usePaperHidden(): [boolean, (v: boolean) => void] {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    const read = () => setHidden(localStorage.getItem(PAPER_KEY) === "1")
    read(); paperListeners.add(read)
    return () => { paperListeners.delete(read) }
  }, [])
  return [hidden, (v) => { localStorage.setItem(PAPER_KEY, v ? "1" : "0"); paperListeners.forEach((f) => f()) }]
}

/**
 * owner 2026-11-30: the editor can be one TAB of a "new invoice" workspace (several children at once). It hands its state up (`onStatus`), lets the workspace save it
 * (`api`) and lets the workspace lay out the top (tabs · the add-a-sibling prompt · the set / split switch) and, for a set, the ONE footer.
 */
export interface EditorApi { save: (create: boolean) => Result<Invoice>; preview: () => void }
export interface EditorStatus { studentId: string; /** what blocks CREATING (and why) */ errors: string[]; /** what blocks saving a DRAFT */ draftErrors: string[]; hours: number; /** the live draft — for the "preview all tabs" option */ draft?: Invoice }
export interface EditorWorkspace {
  /** called after every render with the editor's current save / preview functions */
  registerApi: (api: EditorApi) => void
  onStatus: (s: EditorStatus) => void
  /** this tab's key + every tab's key in order + the others' live drafts (for previewing all the invoices of the set) */
  tabKey: string; order: string[]; drafts: Record<string, Invoice | undefined>
  /** show every tab's paper next to the form, or only this one */
  previewAll: boolean
  /** the switch (this one / all) that sits above the preview */
  previewBar?: React.ReactNode
  top: React.ReactNode
  /** replaces the footer buttons (a set has one button for all the tabs) */
  footer?: React.ReactNode
  /** the other tabs' drafts — their hours count for the Family Promotion like invoices made the same day */
  others: { studentId: string; hours: number }[]
}

export function InvoiceEditor({ invoice, defaultStudentId, renewEntitlementId, defaultCourseIds, onClose, onSaved, workspace }: { invoice?: Invoice; defaultStudentId?: string; renewEntitlementId?: string; defaultCourseIds?: string[]; onClose: () => void; onSaved: (inv: Invoice) => void; workspace?: EditorWorkspace }) {
  const branch = useBranch()
  // NockAcademy has no bus service (owner 2026-11-05): no legs, no extra bus days, no Bus section
  const busOn = branchHasBus(branch)
  const now = useNow(60_000)
  const today = toDateStr(now)
  const me = useStore((s) => s.userId)
  const students = useStore((s) => s.students).filter((s) => s.branchId === branch.id)
  const families = useStore((s) => s.families)
  const courses = useStore((s) => s.courses).filter((c) => c.branchId === branch.id && (c.active || !!invoice?.lines.some((l) => l.courseId === c.id)))
  const classes = useStore((s) => s.classes)
  const staff = useStore((s) => s.staff)
  const holidays = useStore((s) => s.holidays)
  const entitlements = useEntitlements()
  const assessments = useStore((s) => s.assessments)
  const save = useStore((s) => s.saveInvoice)
  const duplicate = useStore((s) => s.duplicateInvoice)
  const leadToStudent = useStore((s) => s.convertLeadToStudent)
  const [picking, setPicking] = useState(false)
  const [pickingCourses, setPickingCourses] = useState(false)
  // Test → Trial → Invoice: the paid period starts after the last test/trial (owner 2026-09-28)
  const firstStart = (sid: string) => { const last = lastAssessmentDate(sid, assessments); return last && last >= today ? addDays(last, 1) : today }
  // renewal from a package (dashboard / student window): same course + class, from the day after it ends
  const renewFrom = renewEntitlementId ? entitlements.find((e) => e.id === renewEntitlementId) : undefined
  const renewStart = (e: Entitlement) => (addDays(e.to, 1) > today ? addDays(e.to, 1) : today)

  const [newId] = useState(() => invoice?.id ?? uid("inv"))
  const [studentId, setStudentId] = useState(invoice?.studentId ?? renewFrom?.studentId ?? defaultStudentId ?? "")
  const [lines, setLines] = useState<LineDraft[]>(() =>
    invoice ? invoice.lines.map((l) => ({ id: l.id, courseId: l.courseId, classIds: l.classIds, startDate: l.startDate, periodsText: String(l.periods), overlapRemark: l.overlapRemark ?? "", backdateRemark: l.backdateRemark, leftover: l.leftover, seats: l.seats, creditId: l.creditId, pickSlots: l.pickSlots }))
      : renewFrom ? [{ id: uid("ln"), courseId: renewFrom.courseId, classIds: renewFrom.classIds, startDate: renewStart(renewFrom), periodsText: "1", overlapRemark: "" }]
        : [])
  const [bus, setBus] = useState<BusLeg[]>(invoice?.bus ?? [])
  // a draft made from an enrolment (no bus legs yet) starts from the student's bus default (owner 2026-10-16)
  const [busTouched, setBusTouched] = useState(!!invoice && !(invoice.status === "draft" && invoice.bus.length === 0))
  const [bookFee, setBookFee] = useState(invoice?.bookFee ?? 0)
  // owner 2026-11-26: every invoice has a pay-by date — the creator picks it every time: 14 days · 30 days · own date (counted from the day the invoice is made)
  const dueBase = (invoice?.createdAt ?? now.toISOString()).slice(0, 10)
  const dueGap = (d: string) => Math.round((new Date(`${d}T00:00:00`).getTime() - new Date(`${dueBase}T00:00:00`).getTime()) / 86_400_000)
  const [dueMode, setDueMode] = useState<"14" | "30" | "custom" | null>(() => (!invoice?.dueDate ? null : dueGap(invoice.dueDate) === 14 ? "14" : dueGap(invoice.dueDate) === 30 ? "30" : "custom"))
  const [dueCustom, setDueCustom] = useState(invoice?.dueDate ?? "")
  const dueDate = dueMode === "14" ? addDays(dueBase, 14) : dueMode === "30" ? addDays(dueBase, 30) : dueMode === "custom" && dueCustom ? dueCustom : undefined
  // "" = follow the distance band of the family's pin (owner 2026-10-16) until the admin picks a type
  const [busFeeId, setBusFeeId] = useState(invoice?.busFeeId ?? "")
  // Advance Optional: follows the default (entry fee unless already paid) until the admin ticks something
  const [advancePicked, setAdvancePicked] = useState<AdvanceItem[] | null>(invoice ? invoice.advance : null)
  const invoices = useStore((s) => s.invoices)
  const busAddOns = useStore((s) => s.busAddOns)
  const creditNotes = useStore((s) => s.creditNotes)
  const [creditSkip, setCreditSkip] = useState<string[]>([])
  // extra bus days from before: all pulled in by default, untick to leave them for a later invoice
  const [extrasPicked, setExtrasPicked] = useState<string[] | null>(invoice ? (invoice.busExtras ?? []).map((x) => x.addOnId) : null)
  // Family Promotion: switched on from the banner below (owner 2026-11-05); the % follows the tier the hours reach
  // sections work like an FAQ: opening one closes the others (owner 2026-11-05)
  const [openSec, setOpenSec] = useState(studentId ? 3 : 1)
  // owner 2026-11-30: how wide the form column is (the rest is the paper) — dragged on the divider, remembered per browser
  const inPanel = useInPanel()
  const gridRef = useRef<HTMLDivElement>(null)
  const [paperHidden, setPaperHidden] = usePaperHidden()
  // wide editor (the paper sits beside the form) → the eye toggles that paper; a phone → the paper opens over the form
  const sidePanel = useSidePanel()
  const canSplit = () => (inPanel ? sidePanel : !!gridRef.current && getComputedStyle(gridRef.current).display === "grid")
  const togglePreview = () => { if (canSplit()) setPaperHidden(!paperHidden); else setPreviewing(true) }
  const [formW, setFormW] = useState<number | null>(() => { try { const v = Number(localStorage.getItem("nockerp-invoice-form-width")); return v > 0 ? v : null } catch { return null } })
  const saveFormW = (w: number | null) => { setFormW(w); try { if (w) localStorage.setItem("nockerp-invoice-form-width", String(w)); else localStorage.removeItem("nockerp-invoice-form-width") } catch {} }
  // owner 2026-12-01: paper hidden → the SIDE PANEL itself folds to the form's width (it does not stretch the form over the empty half)
  // 540 = the footer buttons (cancel · eye · save draft · create) always fit on one row
  useEffect(() => { setPanelShrink(inPanel && sidePanel && paperHidden ? Math.max(540, (formW ?? 448) + 32) : null); return () => setPanelShrink(null) }, [inPanel, sidePanel, paperHidden, formW])
  const startDrag = useEdgeDrag((x) => { const r = gridRef.current?.getBoundingClientRect(); if (r) saveFormW(Math.round(Math.min(Math.max(r.right - x, 320), Math.max(r.width - 260, 320)))) })
  const [previewing, setPreviewing] = useState(false) // owner 2026-11-23: paper preview before Create
  const [familyOn, setFamilyOn] = useState(invoice?.familyPromoPct != null)
  // how Family Promotion meets a branch promotion — the admin decides (owner 2026-11-17); the system starts on "best"
  const [familyMode, setFamilyMode] = useState<NonNullable<Invoice["familyMode"]>>(invoice?.familyMode ?? "best")
  const [concession, setConcession] = useState(invoice?.concession?.amount ?? 0)
  const [concessionRemark, setConcessionRemark] = useState(invoice?.concession?.remark ?? "")

  const student = students.find((s) => s.id === studentId)
  // every package this student ever bought — one chip each, to renew/re-buy like a new invoice
  const pastPackages = student
    ? [...new Map(entitlements.filter((e) => e.studentId === student.id).sort((a, b) => a.to.localeCompare(b.to)).map((e) => [`${e.courseId}|${e.classIds.join("+")}`, e])).values()].reverse()
    : []
  // carry on from the student's current package of this course (same class, the day after it ends)
  const currentOf = (sid: string, courseId: string) => entitlements.filter((x) => x.studentId === sid && x.courseId === courseId && x.to >= today).sort((a, b) => b.to.localeCompare(a.to))[0]
  const startFor = (sid: string, courseId: string) => { const cur = sid ? currentOf(sid, courseId) : undefined; return cur ? addDays(cur.to, 1) : sid ? firstStart(sid) : today }
  const pickStudent = (sid: string) => {
    setStudentId(sid); setBusTouched(false)
    if (!invoice) setLines((ls) => ls.filter((l) => !l.creditId).map((l) => ({ ...l, startDate: startFor(sid, l.courseId), classIds: l.classIds.length ? l.classIds : (currentOf(sid, l.courseId)?.classIds ?? []) })))
  }
  const family = families.find((f) => f.id === student?.familyId)
  // Credit Course the student already studies (owner 2026-11-19): shown here so it can be invoiced — each goes on one live invoice
  const creditsOpen = studentId ? creditsAvailable(studentId, entitlements, invoices, invoice?.id) : []
  const addCredit = (e: Entitlement) => {
    const c = e.credit!
    setLines((ls) => (ls.some((l) => l.creditId === e.id) ? ls : [...ls, { id: uid("ln"), courseId: e.courseId, classIds: e.classIds, startDate: c.startDate, periodsText: String(c.periods), overlapRemark: "", leftover: c.leftover, seats: c.seats, creditId: e.id }]))
    setBusTouched(false)
  }
  const patchLine = (id: string, patch: Partial<LineDraft>) => { setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l))); setBusTouched(false) }
  const removeLine = (id: string) => { setLines((ls) => ls.filter((l) => l.id !== id)); setBusTouched(false) }
  // seats only for classes still chosen, and only when they are really part of the class
  const pickSeats = (l: LineDraft) => {
    const out = Object.fromEntries(Object.entries(l.seats ?? {}).filter(([cid, seat]) => { const k = classes.find((x) => x.id === cid); return l.classIds.includes(cid) && !!k && isPartial(seat, k.minutes) }))
    return Object.keys(out).length ? out : undefined
  }
  const allLeads = useStore((st) => st.leads)
  const lineFor = (courseId: string): LineDraft => {
    const options = classOptionsFor(courses.find((c) => c.id === courseId), classes, branch.id, staff)
    // owner 2026-11-25: what the parent agreed in the chat (days / times / start) comes in as the default — staff can still change it here
    const wish = lineFromWish(kidForStudent(allLeads, students.find((x) => x.id === studentId))?.wishes?.[courseId], options)
    const cur = studentId ? currentOf(studentId, courseId) : undefined
    return {
      id: uid("ln"), courseId, periodsText: "1", overlapRemark: "",
      classIds: cur?.classIds || (wish.classIds.length ? wish.classIds : options.length === 1 ? [options[0].id] : []),
      startDate: cur ? startFor(studentId, courseId) : wish.startDate ?? startFor(studentId, courseId),
    }
  }
  // owner 2026-11-20: a new invoice starts with the courses the family was interested in already ticked — staff only change what differs
  const [seeded, setSeeded] = useState(false)
  const leadKidsAll = useStore((st) => st.leads).flatMap((l) => l.kids ?? [])
  if (!seeded) {
    setSeeded(true)
    // a blank Draft of a family set (no course yet) is filled the same way; the child's own interested courses win over the caller's list
    const own = leadKidsAll.find((k) => k.studentId === studentId)?.courseIds
    const wanted = own?.length ? own : defaultCourseIds ?? []
    const ok = (invoice && invoice.lines.length) || renewFrom ? [] : wanted.filter((id) => courses.some((c) => c.id === id))
    if (ok.length) setLines(ok.map(lineFor))
  }
  const renewPackage = (e: Entitlement) => {
    const line = { courseId: e.courseId, classIds: e.classIds, startDate: renewStart(e) }
    const same = lines.find((l) => l.courseId === e.courseId && !l.creditId)
    if (same) patchLine(same.id, line)
    else { setLines((ls) => [...ls, { id: uid("ln"), periodsText: "1", overlapRemark: "", ...line }]); setBusTouched(false) }
  }

  const advance = advancePicked ?? defaultAdvance(branch, student, invoices)
  const waiver = entryFeeWaiver(student, invoices, branch.fees, invoice?.id)
  const advanceFees = branch.fees.filter((f) => f.kind === "entry" || f.kind === "mock")
  const busFees = branch.fees.filter((f) => f.kind === "bus")
  const pendingExtras = busOn && studentId ? pendingBusAddOns(studentId, busAddOns, invoices, invoice?.id) : []
  const extraIds = extrasPicked ?? pendingExtras.map((a) => a.id)
  const busExtras: BusExtraLine[] = pendingExtras.filter((a) => extraIds.includes(a.id)).map((a) => ({ addOnId: a.id, date: a.date, pickup: a.pickup, dropoff: a.dropoff, amount: a.amount }))
  // owner 2026-10-16: distance from the branch → which bus fee type (or outside the bus area)
  const homeKm = family?.location && branch.location ? distanceKm(branch.location, family.location) : null
  const zone = homeKm !== null ? busZone(branch.fees, homeKm) : null
  const feeId = busFeeId || zone?.fee?.id || busFees[0]?.id || ""
  const rate = busRate(branch, feeId)

  const courseLines: CourseLine[] = lines.map((l) => {
    const periods = Number(l.periodsText)
    const overlap = !l.creditId && studentId && Att.activeEntitlements(studentId, entitlements, l.startDate).some((e) => e.courseId === l.courseId)
    // hour packs: minutes this student kept from the previous package of this course come in automatically
    const course = courses.find((c) => c.id === l.courseId)
    const carryIn = !l.creditId && course?.unit === "hour" && studentId ? carriedMinutes(studentId, l.courseId, entitlements, invoices, invoice?.id) : 0
    return { id: l.id, courseId: l.courseId, classIds: l.classIds, startDate: l.startDate, periods: Number.isInteger(periods) && periods >= 1 ? periods : 0, overlapRemark: overlap ? l.overlapRemark : undefined, backdateRemark: isBackdated(l.startDate, today) ? (l.creditId ? "Credit Course — เรียนก่อนจ่าย" : l.backdateRemark) : undefined, carryIn: carryIn || undefined, leftover: l.leftover, seats: pickSeats(l), creditId: l.creditId, pickSlots: l.pickSlots?.length ? l.pickSlots : undefined }
  })
  const base: Invoice = {
    id: newId,
    branchId: branch.id,
    studentId,
    number: invoice?.number ?? null,
    lines: courseLines,
    bus: [],
    busFeeId: feeId || null,
    busExtras,
    bookFee, advance,
    concession: concession > 0 ? { amount: concession, remark: concessionRemark } : null,
    dueDate,
    noteToParent: invoice?.noteToParent ?? lastNoteFor(studentId, invoices),
    status: "draft",
    pdf: "none",
    createdBy: invoice?.createdBy ?? me,
    createdAt: invoice?.createdAt ?? now.toISOString(),
    payments: [],
    // editing must not drop what links this invoice to its family set / its sent summary (it used to — the child fell out of the set on Save)
    bundleId: invoice?.bundleId, duplicatedFrom: invoice?.duplicatedFrom, agreement: invoice?.agreement,
  }
  const ctx = { branch, courses, classes, holidays }
  // bus legs follow the real class days of every course, once per day; default ticked only if the student rides the bus (BL-6)
  const baseLines = invoiceTotals(base, ctx).lines
  const busDates = busOn ? invoiceSessionDates(baseLines) : []
  // course credit from Credit Notes: taken automatically, the admin can untick a course
  const credits = studentId ? autoCredits(studentId, baseLines, creditNotes, invoices, invoice?.id) : []
  const creditsUsed = credits.filter((c) => !creditSkip.includes(c.courseId))
  const legs: BusLeg[] = !busTouched ? defaultBusLegs(busDates, !!student?.usesBus) : busDates.map((d) => bus.find((b) => b.date === d) ?? { date: d, pickup: false, dropoff: false })
  const draft: Invoice = { ...base, bus: legs, creditsUsed }
  // (familyPromoPct is added to the saved invoice below, after the tier is known)
  // owner 2026-10-16: each class day — is there a bus run for that time, and is it full?
  const rounds = branch.busRounds ?? []
  const busCtx = { branchId: branch.id, invoices, busAddOns, classes, excludeInvoiceId: invoice?.id }
  const rideIds = lines.flatMap((l) => l.classIds)
  const rideChecks = legs.map((l) => {
    const t = rideTimes(classes, rideIds, l.date)
    return { pickup: checkRide("pickup", l.date, t, rounds, busCtx, studentId), dropoff: checkRide("dropoff", l.date, t, rounds, busCtx, studentId) }
  })
  const problemDays = rounds.length ? legs.filter((l, i) => (["pickup", "dropoff"] as const).some((k) => l[k] && (!rideChecks[i][k].round || rideChecks[i][k].full))).length : 0
  // Family Promotion: siblings invoiced the same day (other invoices still alive) + this draft's hours → the tier reached
  const siblingInvoices = student?.familyId
    ? invoices.filter((i) => i.id !== newId && i.status !== "void" && i.branchId === branch.id && i.createdAt.slice(0, 10) === (invoice?.createdAt ?? now.toISOString()).slice(0, 10)
      && students.find((x) => x.id === i.studentId)?.familyId === student.familyId && i.studentId !== studentId)
    : []
  // the other children of this family at this branch
  const brothers = student?.familyId ? students.filter((x) => x.familyId === student.familyId && x.id !== studentId) : []
  const siblingHours = siblingInvoices.map((i) => ({ inv: i, hours: invoiceHours(invoiceTotals(i, ctx)) }))
  const familyTier = studentId ? familyPromotion([{ studentId, hours: invoiceHours({ lines: baseLines }) }, ...siblingHours.map((s) => ({ studentId: s.inv.studentId, hours: s.hours })), ...(workspace?.others ?? []).filter((o) => o.studentId && o.studentId !== studentId)]) : null
  const familyPct = familyOn && familyTier ? familyTier.pct : 0
  const totals = invoiceTotals({ ...draft, familyPromoPct: familyPct || undefined, familyMode: familyPct ? familyMode : undefined }, ctx)
  const errors = [
    ...(!studentId ? ["เลือกนักเรียน"] : []),
    ...courseLines.filter((l) => l.overlapRemark !== undefined && !l.overlapRemark.trim()).map((l) => `นักเรียนมีแพ็กเกจ ${courses.find((c) => c.id === l.courseId)?.name ?? ""} อยู่แล้ว — ใส่เหตุผลที่ซื้อซ้ำ`),
    ...validateInvoiceDraft(draft, totals, { today, lastAssessment: studentId ? lastAssessmentDate(studentId, assessments) : null }),
  ]

  // creating (not drafting) needs the pay-by date
  const createErrors = [...errors, ...(!dueDate ? ["เลือกกำหนดชำระ (14 วัน / 30 วัน / เลือกวันที่)"] : dueDate < dueBase ? ["กำหนดชำระต้องไม่ก่อนวันที่ออกใบ"] : [])]
  // owner 2026-11-24: two different things — Draft (not created yet) vs Create Invoice (real data, pending approval, NO number until the Admin issues it)
  const full = { ...draft, familyPromoPct: familyPct || undefined, familyMode: familyPct ? familyMode : undefined }
  const submit = (create: boolean) => {
    const r = save(full, { submit: create })
    if (report(r, create ? "สร้างใบแจ้งหนี้แล้ว — ข้อมูลจริงครบ รอคนอื่นอนุมัติ แล้ว Admin ออกเลข Official" : "บันทึกร่างแล้ว")) onSaved(r.value)
  }
  // editing a created invoice (pending / approved without a number) keeps it created — editing an approved one sends it back for approval
  const wasCreated = !!invoice && invoice.status !== "draft"
  // owner 2026-11-24: no bank account at the branch → a Draft can be saved, but the invoice cannot be created until Global sends one
  const noBank = Bank.billingBlockReason(branch)
  // the workspace (several children in tabs) saves this editor through `api` and reads its state through `onStatus`
  const hoursNow = invoiceHours({ lines: baseLines })
  const draftKey = workspace ? JSON.stringify(full) : ""
  const statusKey = [studentId, createErrors.join("|"), errors.join("|"), !wasCreated && noBank ? noBank : "", hoursNow].join("§")
  useEffect(() => {
    workspace?.registerApi({ save: (create) => save(full, { submit: create }), preview: togglePreview })
  })
  useEffect(() => {
    workspace?.onStatus({ studentId, errors: [...createErrors, ...(!wasCreated && noBank ? [noBank] : [])], draftErrors: errors, hours: hoursNow, draft: full })
  }, [statusKey, draftKey]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <FormShell className="max-h-[92vh] sm:max-w-3xl lg:max-w-6xl" onClose={onClose} title={invoice ? `แก้ใบแจ้งหนี้ ${invoice.number ?? ""}` : "สร้างใบแจ้งหนี้"}
      description="ราคาและจำนวนคาบคำนวณจากตารางเรียนจริง (ข้ามวันหยุด) — ตัวเลขชุดเดียวกับที่จะอยู่ใน PDF"
      footer={workspace?.footer ?? <div className="flex w-full min-w-0 items-center gap-2">
        {/* owner 2026-11-24: Cancel sits on the left; the preview button is an icon only (tonal) */}
        <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
        <IssueTip lines={[...createErrors, ...(!wasCreated && noBank ? [noBank] : [])]} />
        <Button variant={paperHidden ? "outline" : "tonal"} size="icon-s" className={cn("max-sm:hidden", createErrors.length > 0 ? undefined : "ml-auto")} aria-label="ดูตัวอย่าง" title={paperHidden ? "แสดงตัวอย่าง" : "ดูตัวอย่าง"} disabled={!studentId} onClick={togglePreview}><EyeIcon /></Button>
        {!wasCreated && <Button variant="outline" className="max-sm:hidden" disabled={errors.length > 0} onClick={() => submit(false)}>บันทึกร่าง</Button>}
        <Button className="max-sm:hidden" disabled={createErrors.length > 0 || (!wasCreated && !!noBank)} onClick={() => submit(true)}>{wasCreated ? "บันทึก" : "สร้างใบแจ้งหนี้"}</Button>
        {/* owner 2026-12-17: on a phone create / save draft / preview are ONE button — it opens the actions as a bottom sheet */}
        <MenuSheet title="ดำเนินการ" trigger={(T) => <T render={<Button className="ml-auto sm:hidden" />}>ดำเนินการ <ChevronDownIcon /></T>}>
          <SheetAction icon={CheckIcon} disabled={createErrors.length > 0 || (!wasCreated && !!noBank)} onClick={() => submit(true)}>{wasCreated ? "บันทึก" : "สร้างใบแจ้งหนี้"}</SheetAction>
          {!wasCreated && <SheetAction icon={SaveIcon} disabled={errors.length > 0} onClick={() => submit(false)}>บันทึกร่าง</SheetAction>}
          <SheetAction icon={EyeIcon} disabled={!studentId} onClick={togglePreview}>ดูตัวอย่าง</SheetAction>
        </MenuSheet>
      </div>}>
        {previewing && <InvoicePreview draft={full} onClose={() => setPreviewing(false)} />}
        <div data-invoice-editor className="@container h-full">
        {/* owner 2026-11-24: no button — drag the panel wider and the preview appears by itself; the form stops at 28rem and every extra pixel goes to the preview */}
        <div ref={gridRef} style={{ "--form-w": `${formW ?? 448}px` } as React.CSSProperties} className={`@[48rem]:h-full @[48rem]:grid ${paperHidden ? "@[48rem]:grid-cols-[minmax(0,1fr)]" : "@[48rem]:grid-cols-[minmax(0,1fr)_minmax(0,var(--form-w))]"} ${inPanel ? "@[48rem]:gap-0" : "@[48rem]:gap-4"}`}>
        <div className={`relative min-w-0 space-y-4 ${inPanel ? "@[48rem]:pl-4" : "@[48rem]:border-l @[48rem]:pl-4"}`}>
        {/* owner 2026-11-30: the divider between the paper and the form is draggable like the panel edge (double-click = back to 28rem) */}
        <div role="separator" aria-orientation="vertical" aria-label="ลากเพื่อขยาย / ย่อ" title="ลากเพื่อขยาย / ย่อ · ดับเบิลคลิก = ขนาดเดิม" onPointerDown={startDrag} onDoubleClick={() => saveFormW(null)}
          className={`group/divider absolute z-10 hidden w-3 ${inPanel ? "-bottom-4 -left-1.5 -top-4" : "inset-y-0 -left-2.5"} cursor-col-resize touch-none ${paperHidden ? "" : "@[48rem]:block"}`}><span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-transparent transition-colors group-hover/divider:bg-primary/40 group-active/divider:bg-primary" /></div>
        {workspace?.top}

        <Section n={1} open={openSec === 1} onToggle={() => setOpenSec(openSec === 1 ? 0 : 1)} summary={student ? `${nm(student.nickname)} · ${student.grade}` : "ยังไม่ได้เลือก"} title="Student">
        <div className="space-y-1">
          <Label className="text-xs">นักเรียน *</Label>
          {student ? (
            // owner 2026-12-01: the chosen student looks like a student everywhere (CustomerItem: avatar · name · family · grade) and is a BUTTON — click it to pick another (a new invoice, alone or as a tab of a set); an invoice being edited keeps its student
            <div role={invoice ? undefined : "button"} tabIndex={invoice ? undefined : 0} title={invoice ? undefined : "กดเพื่อเลือกนักเรียนใหม่"}
              onClick={invoice ? undefined : () => setPicking(true)} onKeyDown={invoice ? undefined : (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPicking(true) } }}
              className={cn("rounded-2xl border p-2.5 text-sm", !invoice && "cursor-pointer hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none")}>
              <CustomerItem id={student.id} short={student.nickname} title={`${nm(student.name)} (${nm(student.nickname)})`}
                sub={family ? familyDisplay(family.name) : "ยังไม่ผูกครอบครัว"}
                noLine={!!family && !family.parents.some((p) => p.lineLinked)} grade={student.grade}
                trailing={<>
                  {student.imported && <span className="rounded-full bg-info-soft px-2 py-0.5 text-2xs text-info-ink">นักเรียนเก่า</span>}
                  {!invoice && <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />}
                </>} />
            </div>
          ) : (
            <Button type="button" variant="outline" className="w-full justify-start" onClick={() => setPicking(true)}><UserRoundSearchIcon /> เลือกนักเรียน / Lead</Button>
          )}
          {picking && (
            <CustomerPicker kinds={["student", "lead"]} customersOnly={false} title="เลือกลูกค้า" onClose={() => setPicking(false)}
              onConfirm={(row) => {
                // a set: the same child cannot sit in two tabs
                const other = workspace && Object.entries(workspace.drafts).find(([k, d]) => k !== workspace.tabKey && d?.studentId === row.id)
                if (row.kind !== "lead" && other) { report({ ok: false, error: "นักเรียนคนนี้อยู่ในอีกแท็บของชุดนี้แล้ว" }, ""); return }
                if (row.kind === "lead") {
                  // a lead gets its student + family now; it becomes "ลงทะเบียนแล้ว" when this invoice is paid
                  const r = leadToStudent(row.id)
                  if (!report(r, "สร้างนักเรียน + ครอบครัวจาก Lead แล้ว")) return
                  pickStudent(r.value.studentId)
                } else pickStudent(row.id)
                setPicking(false)
              }} />
          )}
        </div>

        </Section>

        <Section n={2} open={openSec === 2} onToggle={() => setOpenSec(openSec === 2 ? 0 : 2)} summary={totals.promotion + totals.credit + totals.concession > 0 ? `ลด ${fmtMoney(totals.promotion + totals.credit + totals.concession)}` : "ไม่มี"} title="Promotion" hint="ส่วนลด / โปรโมชัน">
        {!familyTier && siblingHours.length === 0 && credits.length === 0 && !totals.lines.some((l) => l.promotion > 0 || l.bonusMinutes > 0) && concession === 0 && (
          <p className="text-xs text-muted-foreground">ยังไม่มีโปรโมชันที่ใช้กับใบนี้ — โปรโมชันของสาขา (ลด % / ลดบาท / แถมชม.) จะใส่ให้อัตโนมัติตามคอร์สที่เลือก · ส่วนลดพิเศษใส่ได้ด้านล่าง</p>
        )}
        {totals.lines.some((l) => l.promotion > 0 || l.bonusMinutes > 0) && (
          <ul className="space-y-0.5 text-sm text-success">
            {totals.lines.filter((l) => l.promotion > 0 || l.bonusMinutes > 0).map((l) => (
              <li key={l.line.id} className="flex justify-between gap-2"><span>{nm(l.course?.name)} · {l.promotionName ?? l.bonusName}{l.bonusMinutes > 0 && l.promotion === 0 ? ` — แถม ${l.bonusMinutes / 60} ชม.` : ""}</span>{l.promotion > 0 && <span className="tabular-nums">−{fmtMoney(l.promotion)}</span>}</li>
            ))}
          </ul>
        )}
        {/* siblings (owner 2026-11-05): suggest asking the parent about the other children today — they share the Family Promotion */}
        {student?.familyId && brothers.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-info/40 p-3 text-sm">
            <p className={cn("flex items-center gap-2 font-semibold", AI_TONE.text)}><AiIcon className="size-6" /> ถามผู้ปกครองว่าจะต่อคอร์สของลูกอีกคนด้วยไหม — ได้รับ Family Promotion</p>
            {brothers.map((b) => {
              const has = siblingInvoices.some((i) => i.studentId === b.id)
              const last = lastPaidInvoice(b.id, invoices)
              return (
                <div key={b.id} className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-medium">{nm(b.nickname)}</span><span className="text-muted-foreground">{b.grade}</span>
                  {has ? <span className="ml-auto text-success">มีใบวันนี้แล้ว ✓</span>
                    : last ? <Button size="xs" variant="outline" className="ml-auto" onClick={() => report(duplicate(last.id), (v) => `สร้าง Draft ให้ ${b.nickname} แล้ว · ${v.number}`)}>สร้าง Draft ให้ {nm(b.nickname)} จากใบเดิม</Button>
                      : <span className="ml-auto text-muted-foreground">ยังไม่มีใบเดิม — สร้างใบใหม่เอง</span>}
                </div>
              )
            })}
          </div>
        )}

        {familyTier && (
          <div className={cn("flex flex-wrap items-center gap-3 rounded-xl border border-info/40 p-3 text-sm", AI_TONE.soft)}>
            <AiIcon />
            <div className="min-w-0 flex-1">
              <p className={cn("font-semibold", AI_TONE.text)}>Family Promotion −{familyTier.pct}% — ใส่ให้พี่น้องทุกคนที่ออกใบวันนี้</p>
              <p className="text-xs text-muted-foreground">
                {familyTier.basis === "single" ? `มีคนเรียน ${familyTier.hours} ชม. (เกิน ${familyTier.overHours} ชม.)` : `ชั่วโมงรวมทั้งครอบครัว ${familyTier.hours} ชม. (เกิน ${familyTier.overHours} ชม.)`} · ลดเฉพาะค่าเรียน
                {siblingHours.length > 0 && ` · ใบของพี่น้อง: ${siblingHours.map((s) => `${students.find((x) => x.id === s.inv.studentId)?.nickname ?? ""} ${s.inv.number ?? "ร่าง"}${s.inv.familyPromoPct ? " ✓" : " (ยังไม่ได้ใส่ — ต้องแก้ใบนั้นด้วย)"}`).join(", ")}`}
              </p>
            </div>
            <Button size="s" variant={familyOn ? "secondary" : "default"} onClick={() => setFamilyOn(!familyOn)}>{familyOn ? <><CheckIcon /> ใส่แล้ว (กดเพื่อเอาออก)</> : "ใส่ Family Promotion"}</Button>
            {/* owner 2026-11-17: the admin decides how it meets the branch promotion — the system's pick is "ใช้อันที่ลดมากกว่า" */}
            {familyOn && (
              <div className="flex w-full flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">ถ้าสาขามีโปรฯ ด้วย</span>
                <Segmented label="Family Promotion กับโปรสาขา" value={familyMode} onChange={setFamilyMode}
                  options={[{ value: "best", label: "ใช้อันที่ลดมากกว่า" }, { value: "both", label: "ใช้ทั้งคู่ (ซ้อน)" }, { value: "family", label: "เฉพาะ Family" }]} />
                <InfoTip text="ระบบเลือกให้ก่อน = อันที่ลดมากกว่า · Admin เปลี่ยนเป็นซ้อนทั้งคู่ หรือใช้เฉพาะ Family ได้ตามที่เห็นสมควร · ส่วนลดรวมไม่เกินค่าเรียน" />
              </div>
            )}
          </div>
        )}

        {!familyTier && siblingHours.length > 0 && (
          <div className={cn("flex items-center gap-3 rounded-xl border border-info/40 p-3 text-sm", AI_TONE.soft)}>
            <AiIcon />
            <p className="min-w-0 flex-1 text-xs text-muted-foreground">
              <span className={cn("font-semibold", AI_TONE.text)}>พี่น้องในครอบครัวเดียวกันออกใบวันนี้ — ยังไม่เข้า Family Promotion</span>{" "}
              (ต้องเกิน {FAMILY_PROMO_TIERS[0].overHours} ชม.: ครอบครัวรวม {Math.round((invoiceHours({ lines: baseLines }) + siblingHours.reduce((a, x) => a + x.hours, 0)) * 10) / 10} ชม. · คนที่เรียนมากสุด {Math.round(Math.max(invoiceHours({ lines: baseLines }), ...siblingHours.map((x) => x.hours)) * 10) / 10} ชม.)
            </p>
          </div>
        )}

        {credits.length > 0 && (
          <div className="space-y-1.5 rounded-lg border border-special/30 bg-special-soft/50 p-3">
            <p className="flex items-center gap-1 text-sm font-medium">เครดิตคอร์ส (จากใบลดหนี้) — หักให้อัตโนมัติ <InfoTip text="ติ๊กออกถ้ายังไม่ใช้เครดิตในใบนี้" /></p>
            {[...new Set(credits.map((c) => c.courseId))].map((cid) => {
              const amount = credits.filter((c) => c.courseId === cid).reduce((a, c) => a + c.amount, 0)
              const on = !creditSkip.includes(cid)
              return (
                <label key={cid} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={on} onCheckedChange={(v) => setCreditSkip(v ? creditSkip.filter((x) => x !== cid) : [...creditSkip, cid])} />
                  {nm(courses.find((c) => c.id === cid)?.name)}
                  <span className="ml-auto tabular-nums text-special-ink">−{fmtMoney(amount)}</span>
                </label>
              )
            })}
          </div>
        )}

        <div className="space-y-1 sm:max-w-xs"><Label className="text-xs">ส่วนลดพิเศษ (Concession)</Label><Input type="number" min={0} value={concession} onChange={(e) => setConcession(Math.max(0, Number(e.target.value)))} /></div>
        {concession > 0 && (
          <div className="space-y-1">
            <Label className="text-xs">เหตุผลของส่วนลด *</Label>
            <Textarea rows={2} value={concessionRemark} onChange={(e) => setConcessionRemark(e.target.value)} placeholder="ทุกส่วนลดต้องมีเหตุผล" aria-invalid={!concessionRemark.trim()} />
          </div>
        )}

        </Section>

        <Section n={3} open={openSec === 3} onToggle={() => setOpenSec(openSec === 3 ? 0 : 3)} summary={lines.length ? `${lines.length} คอร์ส · ${fmtMoney(totals.course + totals.courseFee)}` : "ยังไม่ได้เลือก"} title="Course">
        <div className="space-y-2 max-sm:space-y-4">
          <div className="flex items-center gap-2">
            <Label className="text-xs max-sm:text-sm">คอร์ส {lines.length > 0 && `(${lines.length})`}</Label>
            <Button size="xs" variant="outline" className="ml-auto" onClick={() => setPickingCourses(true)}><PlusIcon /> เลือกคอร์ส</Button>
          </div>
          {/* owner 2026-12-17: a past course already picked into this invoice leaves the list; remove the line and it comes back */}
          {!invoice && pastPackages.some((e) => !lines.some((l) => l.courseId === e.courseId && l.classIds.join("+") === e.classIds.join("+"))) && (
            <div className="space-y-1 max-sm:space-y-2">
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><HistoryIcon className="size-3" /> คอร์สที่เคยสมัคร — กดเพื่อต่ออายุ / ซื้อซ้ำ</p>
              <div className="flex flex-wrap gap-1.5 max-sm:gap-2">
                {pastPackages.map((e) => {
                  const c = courses.find((x) => x.id === e.courseId)
                  const on = lines.some((l) => l.courseId === e.courseId && l.classIds.join("+") === e.classIds.join("+"))
                  if (on) return null
                  return (
                    <Button variant="ghost" size="inline" key={e.id} type="button" onClick={() => renewPackage(e)}
                      className={cn("rounded-full border px-2.5 py-1 text-xs max-sm:min-h-9 max-sm:px-3 max-sm:text-left", on ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-muted")}>
                      {nm(c?.name ?? "คอร์ส")} · {classes.filter((k) => e.classIds.includes(k.id)).map((k) => k.name).join(" + ") || "—"} · {e.to < today ? "หมด" : "ถึง"} {fmtDate(e.to)}
                    </Button>
                  )
                })}
              </div>
            </div>
          )}
          {lines.length === 0 && (
            <Button variant="dashed" size="inline" type="button" onClick={() => setPickingCourses(true)} className="w-full rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground hover:bg-muted/40">
              ยังไม่มีคอร์ส — กดเพื่อเลือก (เลือกได้หลายคอร์ส) · หรือเว้นไว้ถ้าเก็บเฉพาะค่าอื่นๆ
            </Button>
          )}
          {creditsOpen.filter((e) => !lines.some((l) => l.creditId === e.id)).length > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-dashed p-3">
              <p className="flex flex-wrap items-center gap-2 text-xs font-semibold"><CreditTag /> เรียนไปแล้ว ยังไม่ได้เก็บเงิน — เอามาออกใบนี้ได้</p>
              {creditsOpen.filter((e) => !lines.some((l) => l.creditId === e.id)).map((e) => (
                <div key={e.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{nm(courses.find((c) => c.id === e.courseId)?.name ?? "คอร์ส")} <span className="text-xs text-muted-foreground">· {fmtDate(e.from)} – {fmtDate(e.to)} · ค้าง {fmtMoney(e.credit!.amount)} · {creditAgeDays(e, today)} วัน</span></span>
                  <Button size="xs" variant="outline" onClick={() => addCredit(e)}><PlusIcon /> ใส่ในใบนี้</Button>
                </div>
              ))}
            </div>
          )}
          {lines.map((l, i) => l.creditId ? (
            <CreditLineCard key={l.id} index={i} quote={totals.lines[i]} entitlement={entitlements.find((e) => e.id === l.creditId)} onRemove={() => removeLine(l.id)} />
          ) : (
            <LineCard key={l.id} index={i} draft={l} quote={totals.lines[i]} studentId={studentId} studentGrade={student?.grade}
              choices={classChoices(totals.lines[i]?.course, classes, branch.id, staff, student?.grade)}
              today={today} closed={holidays.filter((h) => closesBranch(h, branch.id))} specialPeriods={branch.specialPeriods} ctx={ctx} overlapTo={studentId ? Att.activeEntitlements(studentId, entitlements, l.startDate).find((e) => e.courseId === l.courseId)?.to : undefined}
              onChange={(patch) => patchLine(l.id, patch)} onRemove={() => removeLine(l.id)} />
          ))}
          {pickingCourses && (
            <CoursePicker branch={branch} today={today} studentGrade={student?.grade} studentId={studentId} onInvoice={lines.map((l) => l.courseId)} onClose={() => setPickingCourses(false)}
              onConfirm={(cs) => { setLines((ls) => [...ls, ...cs.map((c) => lineFor(c.id))]); setBusTouched(false); setPickingCourses(false) }} />
          )}
        </div>

        </Section>

        <Section n={4} open={openSec === 4} onToggle={() => setOpenSec(openSec === 4 ? 0 : 4)} summary={totals.advance + totals.book > 0 ? fmtMoney(totals.advance + totals.book) : "ไม่มี"} title="Advance" hint="ไม่บังคับ">
        {advanceFees.length > 0 && (
          <div className="space-y-1.5">
            <Label className="text-xs">Advance Optional (ค่าแรกเข้า / สอบ)</Label>
            <div className="flex flex-wrap gap-1.5">
              {advanceFees.map((f) => {
                const on = advance.some((a) => a.feeId === f.id)
                const paidBefore = f.kind === "entry" && waiver
                return (
                  <Button variant="ghost" size="inline" key={f.id} type="button" aria-pressed={on}
                    onClick={() => setAdvancePicked(on ? advance.filter((a) => a.feeId !== f.id) : [...advance, { feeId: f.id, name: nm(f.name), amount: f.price }])}
                    className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs", on ? "border-primary bg-primary-soft text-primary" : "hover:bg-muted")}>
                    {on && <CheckIcon className="size-3" />}{nm(f.name)} · {fmtMoney(advance.find((a) => a.feeId === f.id)?.amount ?? f.price)}
                    {paidBefore && <span className="text-muted-foreground">({waiver.reason === "imported" ? "นักเรียนเก่า" : "เคยจ่ายแล้ว"})</span>}
                  </Button>
                )
              })}
            </div>
            {waiver?.reason === "imported" && (
              <p className="flex items-start gap-1.5 rounded-lg bg-info-soft/60 p-2 text-xs text-info-ink">
                <HistoryIcon className="mt-0.5 size-3.5 shrink-0" />
                <span><b>นักเรียนเก่า</b> — นำเข้าจาก{waiver.source} ({fmtDate(waiver.at.slice(0, 10), { year: true })}) เคยซื้อคอร์สกับเราแล้ว <b>ไม่ต้องเก็บค่าแรกเข้า</b></span>
              </p>
            )}
            {waiver?.reason === "paid" && <p className="text-xs text-muted-foreground">ยกเว้นค่าแรกเข้าให้อัตโนมัติ — จ่ายแล้วในใบ {waiver.invoice.number}</p>}
            {!waiver && studentId && advancePicked === null && advance.length > 0 && <p className="text-xs text-muted-foreground">นักเรียนยังไม่เคยจ่ายค่าแรกเข้า — ใส่ให้แล้ว กดเพื่อเอาออกได้</p>}
          </div>
        )}

        <div className="space-y-1 sm:max-w-xs"><Label className="text-xs">ค่าหนังสือ</Label><Input type="number" min={0} value={bookFee} onChange={(e) => setBookFee(Math.max(0, Number(e.target.value)))} /></div>
        </Section>

        {busOn && (
        <Section n={5} open={openSec === 5} onToggle={() => setOpenSec(openSec === 5 ? 0 : 5)} summary={totals.bus + totals.busExtra > 0 ? fmtMoney(totals.bus + totals.busExtra) : "ไม่ใช้"} title="Bus" hint="ไม่บังคับ">
        {busDates.length > 0 && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={usesNoBus(legs)} onCheckedChange={(v) => { setBusTouched(true); setBus(setAllBusLegs(legs, !v)) }} />
            นักเรียนไม่ใช้รถรับส่ง (ไม่เก็บค่ารถ)
          </label>
        )}
        {busDates.length > 0 && (
          <details className="rounded-lg border" open={legs.some((l) => l.pickup || l.dropoff)}>
            <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm">
              <BusIcon className="size-4" /> ค่ารถ ({nm(busFees.find((f) => f.id === feeId)?.name ?? "ค่ารถ")} {fmtMoney(rate)}/เที่ยว)
              <InfoTip text={`${student?.usesBus ? "นักเรียนใช้รถ — ติ๊กให้ตามรอบเรียนแล้ว" : "นักเรียนไม่ได้ใช้รถ — ติ๊กเฉพาะรอบที่ต้องการ"} · วันที่มีหลายคอร์สนับเป็นรอบเดียว`} />
              <span className="ml-auto font-medium tabular-nums">{fmtMoney(busTotal(legs, rate))}</span>
            </summary>
            <div className="space-y-2 border-t px-3 py-2">
              <div className="grid gap-2 sm:grid-cols-[1fr_1.6fr]">
                <div className="space-y-1">
                  <Label className="text-xs">ประเภทค่ารถ</Label>
                  <NativeSelect value={feeId} onChange={(e) => setBusFeeId(e.target.value)}
                    placeholder={busFees.length ? undefined : `ค่าตั้งต้นของสาขา ${fmtMoney(branch.busFeePerLeg)}/เที่ยว`}
                    options={busFees.map((f) => ({ value: f.id, label: `${nm(f.name)} · ${fmtMoney(f.price)}/เที่ยว` }))} />
                </div>
                <BusDistance km={homeKm} zone={zone} feeId={feeId} onUse={setBusFeeId} />
              </div>
              <FamilyPin family={family} branchLoc={branch.location} radiusKm={zone?.maxKm} />
              {problemDays > 0 && <p className="flex items-center gap-1.5 rounded-lg bg-danger-soft/60 px-2 py-1.5 text-xs text-danger-ink"><AlertTriangleIcon className="size-3.5 shrink-0" />{`ไม่มีรอบรถ / รถเต็ม ${problemDays} วัน — แจ้งผู้ปกครองก่อนส่งใบ`}</p>}
              <div className="flex gap-2">
                <Button size="xs" variant="outline" onClick={() => { setBusTouched(true); setBus(legs.map((l) => ({ ...l, pickup: true, dropoff: true }))) }}>ติ๊กทุกรอบ</Button>
                <Button size="xs" variant="ghost" onClick={() => { setBusTouched(true); setBus(legs.map((l) => ({ ...l, pickup: false, dropoff: false }))) }}>ไม่ใช้รถ</Button>
              </div>
              <div className={cn("grid gap-1", !(branch.busRounds ?? []).length && "sm:grid-cols-2")}>
                {legs.map((l, i) => (
                  <div key={l.date} className="flex items-center gap-3 text-sm">
                    <span className="w-24">{fmtDate(l.date, { weekday: true })}</span>
                    {(["pickup", "dropoff"] as const).map((k) => (
                      <label key={k} className="flex min-w-36 items-center gap-1.5">
                        <Checkbox checked={l[k]} onCheckedChange={(v) => { setBusTouched(true); setBus(legs.map((x, j) => (j === i ? { ...x, [k]: !!v } : x))) }} />
                        {k === "pickup" ? "รับ" : "ส่ง"}
                        {rounds.length > 0 && <RoundChip check={rideChecks[i][k]} on={l[k]} />}
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </details>
        )}

        {pendingExtras.length > 0 && (
          <div className="space-y-1.5 rounded-lg border border-warning/40 bg-warning-soft/40 p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <BusIcon className="size-4" /> ค่ารถเพิ่ม (รอบก่อน · รอเรียกเก็บ) <InfoTip text="ติ๊กออกเพื่อเก็บไว้เรียกเก็บในใบหลัง" />
              <span className="ml-auto tabular-nums">{fmtMoney(busExtras.reduce((a, x) => a + x.amount, 0))}</span>
            </div>
            <div className="grid gap-1 sm:grid-cols-2">
              {pendingExtras.map((a) => (
                <label key={a.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={extraIds.includes(a.id)} onCheckedChange={(v) => setExtrasPicked(v ? [...extraIds, a.id] : extraIds.filter((x) => x !== a.id))} />
                  <span>{fmtDate(a.date, { weekday: true })} · {[a.pickup && "รับ", a.dropoff && "ส่ง"].filter(Boolean).join("+")}</span>
                  <span className="ml-auto tabular-nums text-muted-foreground">{fmtMoney(a.amount)}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {busDates.length === 0 && pendingExtras.length === 0 && <p className="text-xs text-muted-foreground">เลือกคอร์สและคลาสก่อน — ระบบจะแสดงรอบรับ-ส่งตามวันเรียนจริงให้ติ๊ก</p>}
        </Section>
        )}

        {/* owner 2026-12-02: Summary is the overview — always open, not a numbered step (the Due date lives here and must never be hidden) */}
        <section className="space-y-3 pt-4" aria-label="Summary">
        <h3 className="text-sm font-semibold">Summary</h3>
        <div className="space-y-1 rounded-lg bg-muted/50 p-3 text-sm tabular-nums">
          {[["ค่าเรียน", totals.course], ["Course fee", totals.courseFee], ["ค่ารถ", totals.bus], ["ค่ารถเพิ่ม (รอบก่อน)", totals.busExtra], ["ค่าหนังสือ", totals.book], ["Advance (ค่าแรกเข้า/สอบ)", totals.advance]].filter(([, v]) => (v as number) > 0).map(([l, v]) => (
            <div key={l as string} className="flex justify-between"><span>{l}</span><span>{fmtMoney(v as number)}</span></div>
          ))}
          {totals.promotion > 0 && <div className="flex justify-between text-success"><span>โปรโมชัน</span><span>−{fmtMoney(totals.promotion)}</span></div>}
          {totals.rounding > 0 && <div className="flex justify-between text-muted-foreground"><span>ปัดเศษ (Liclass ปัดขึ้นหลักสิบ)</span><span>+{fmtMoney(totals.rounding)}</span></div>}
          {totals.credit > 0 && <div className="flex justify-between text-special-ink"><span>หักเครดิตคอร์ส</span><span>−{fmtMoney(totals.credit)}</span></div>}
          {totals.concession > 0 && <div className="flex justify-between text-success"><span>ส่วนลดพิเศษ</span><span>−{fmtMoney(totals.concession)}</span></div>}
          <div className={cn("flex justify-between border-t pt-1 text-base font-semibold", totals.total < 0 && "text-danger")}><span>ยอดรวม</span><span>{fmtMoney(totals.total)}</span></div>
        </div>
        <div className="space-y-1.5 pt-3">
          <Label className="text-xs">กำหนดชำระ *</Label>
          <div className="flex flex-wrap items-center gap-1.5">
            {([["14", "14 วัน"], ["30", "30 วัน"]] as const).map(([k, label]) => (
              <Button key={k} variant="toggle" size="inline" type="button" aria-pressed={dueMode === k} onClick={() => setDueMode(k)} className="h-9 px-3 text-sm">{label}</Button>
            ))}
            {/* owner 2026-12-01: the date picker is always there (no "own date" button) — picking a day is the custom case; a day that is exactly 14 / 30 days out lights that chip */}
            <StartDatePicker value={dueDate ?? ""} today={today} closed={holidays.filter((h) => closesBranch(h, branch.id))} periods={branch.specialPeriods} className="w-52"
              onChange={(d) => { setDueCustom(d); const g = dueGap(d); setDueMode(g === 14 ? "14" : g === 30 ? "30" : "custom") }} />
          </div>
          <p className="text-xs text-muted-foreground">{dueDate ? `ชำระภายใน ${fmtDate(dueDate)}` : "เลือกทุกครั้งที่สร้างใบแจ้งหนี้ — ใช้ติดตามใบที่ส่งไปแล้วยังไม่จ่าย"}</p>
        </div>
        </section>
        </div>
        {/* owner 2026-11-24: the paper preview sits next to the form while filling it (wide screens); phones keep the "ดูตัวอย่าง" button */}
        <aside className={`hidden min-h-0 @[48rem]:order-first ${paperHidden ? "" : "@[48rem]:flex @[48rem]:flex-col"} ${inPanel ? `@[48rem]:relative @[48rem]:-my-4 @[48rem]:-ml-4 ${PAPER_BACKDROP}` : ""}`} aria-label="ตัวอย่างใบแจ้งหนี้">
          {/* owner 2026-11-30: the "no number yet" note is an ⓘ after the switch, not a line of text. In a panel the paper box fills the whole grey side and scrolls UNDER the switch, which always stays on top */}
          <div className={inPanel ? "absolute left-4 top-4 z-20 flex items-center gap-2 @[48rem]:[&>div]:mb-0" : "mb-2 flex items-center gap-2"}>{workspace?.previewBar}<InfoTip text="ตัวอย่างใบแจ้งหนี้ — ยังไม่มีเลข (Admin ออกเลขหลังอนุมัติ)" /></div>
          {workspace?.previewAll && workspace.order.length > 1 ? (
            <InvoicePapers floating className="min-h-0 flex-1 overflow-auto" inset={inPanel ? PAPER_INSET : undefined} drafts={workspace.order.map((k) => (k === workspace.tabKey ? full : workspace.drafts[k])).filter((d): d is Invoice => !!d?.studentId)} />
          ) : studentId ? <InvoicePaper floating draft={full} className="min-h-0 flex-1 overflow-auto" inset={inPanel ? PAPER_INSET : undefined} /> : <p className="grid h-48 place-items-center rounded-xl bg-muted/50 text-xs text-muted-foreground">เลือกนักเรียนเพื่อดูตัวอย่าง</p>}
        </aside>
        </div></div>
    </FormShell>
  )
}

/** One course on the invoice: its class, start date, periods and the real-schedule quote. */
const WEEKDAY_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."]
const LEFTOVER_CHOICES: [Leftover, string][] = [["carry", "เก็บไว้กับนักเรียน (รวมแพ็กถัดไป)"], ["extra", "เพิ่ม +1 คาบ (ไม่เก็บเงินเพิ่ม)"], ["drop", "ตัดเศษทิ้ง"]]

/** a Credit Course on the invoice: the package already exists — class, dates and periods are fixed (remove it to change them) */
function CreditLineCard({ index, quote, entitlement, onRemove }: { index: number; quote?: LineQuote; entitlement?: Entitlement; onRemove: () => void }) {
  const classes = useStore((s) => s.classes)
  const course = quote?.course
  if (!course) return null
  const q = quote?.quote
  const names = classes.filter((k) => quote!.line.classIds.includes(k.id)).map((k) => k.name).join(" + ")
  return (
    <div className="space-y-1 rounded-2xl border p-3">
      <div className="flex items-start gap-2">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">{index + 1}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 font-medium">{nm(course.name)} <PackageBadge course={course} /> <CreditTag /></div>
          <p className="text-xs text-muted-foreground">{names || "—"}{q && ` · ${fmtDate(q.from)} – ${fmtDate(q.to)} · ${q.sessions.length} คาบ`} · {quote!.line.periods} งวด</p>
          {entitlement?.credit && <p className="text-xs text-muted-foreground">เพิ่มเมื่อ {fmtDate(entitlement.credit.at.slice(0, 10))} · เหตุผล: {entitlement.credit.reason} · เรียนไปแล้ว แก้คลาส/วันที่ไม่ได้ (เอาออกถ้าไม่ใช้)</p>}
        </div>
        <Button size="icon-s" variant="ghost" aria-label="เอา Credit นี้ออกจากใบ" onClick={onRemove}><XIcon /></Button>
      </div>
    </div>
  )
}

/** names of the Special Periods covering these dates */
function periodNamesOn(periods: SpecialPeriod[] | undefined, dates: string[]) {
  return dates.flatMap((d) => (periods ?? []).filter((p) => p.active && p.from <= d && d <= p.to).map((p) => p.name))
}

export function LineCard({ index, draft, quote, studentId, studentGrade, choices, overlapTo, today, closed, specialPeriods, ctx, onChange, onRemove }: {
  index: number; draft: LineDraft; quote?: LineQuote; studentId: string; studentGrade?: string; choices: { klass: Klass; warnings: string[] }[]; overlapTo?: string; today: string; closed: Holiday[]; specialPeriods?: SpecialPeriod[]
  /** pricing context — the hand-pick calendar re-quotes live with it (owner 2026-12-17) */
  ctx?: Parameters<typeof quoteLine>[1]
  onChange: (patch: Partial<LineDraft>) => void; onRemove: () => void
}) {
  const staff = useStore((s) => s.staff)
  const course = quote?.course
  const [day, setDay] = useState<number | null>(null)
  const classes = choices.map((c) => c.klass)
  // any class is allowed (owner 2026-09-30) — the ones that fit show first, the rest behind one tap, with the reason
  const [showAll, setShowAll] = useState(false)
  const phone = useIsPhone()
  const [daysOf, setDaysOf] = useState<string | null>(null)   // phone: the period whose day list is open in a bottom sheet
  // owner 2026-12-17: advanced — the auto-picked meetings as a list; un-tick the ones the student will not attend
  const [adv, setAdv] = useState(false)
  // owner 2026-12-17: every picked course can fold to its header (name + one line of what was chosen)
  const [open, setOpen] = useState(true)
  const fits = choices.filter((c) => !c.warnings.length)
  const days = [...new Set(classes.map((k) => k.weekday))].sort()
  // owner 2026-12-17: each day says how many classes it has
  const dayOptions = [{ value: "all", label: `ทุกวัน (${classes.length})` }, ...days.map((d) => ({ value: String(d), label: `${WEEKDAY_SHORT[d]} (${classes.filter((k) => k.weekday === d).length} คลาส)` }))]
  const toggleClass = (id: string) => onChange({ classIds: draft.classIds.includes(id) ? draft.classIds.filter((x) => x !== id) : [...draft.classIds, id] })
  const periods = Number(draft.periodsText)
  const periodsValid = Number.isInteger(periods) && periods >= 1
  const q = quote?.quote
  const mismatch = studentGrade && course && !course.grades.includes(studentGrade)
  if (!course) return null
  // container queries (@…): the card reacts to ITS OWN width — a narrow side panel on a wide screen stays one row per class
  return (
    <div className={cn("@container space-y-3 rounded-2xl border p-3 max-sm:rounded-none max-sm:border-0 max-sm:p-0 max-sm:pb-4 max-sm:not-last:border-b", !open && "max-sm:pb-1 [&>*:not(:first-child)]:hidden")}>
      <div className="flex items-start gap-2 max-sm:items-center">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold max-sm:size-10 max-sm:text-sm">{draft.classIds.length > 0 ? <CheckIcon className="size-4 text-success max-sm:size-5" /> : index + 1}</span>
        <div className="min-w-0 flex-1 cursor-pointer" onClick={() => setOpen((v) => !v)}>
          <div className="flex flex-wrap items-center gap-2 font-medium">{nm(course.name)} <PackageBadge course={course} /></div>
          <p className="text-xs text-muted-foreground">
            {/* owner 2026-12-17: the header reads the same open or closed (the price/format detail moved into the body) */}
            {draft.classIds.length ? `เลือก ${draft.classIds.length} คลาส` : "ยังไม่ได้เลือกคลาส"}
            {draft.startDate && ` · เริ่ม ${fmtDate(draft.startDate)}`} · {draft.periodsText || 1} {course.unit === "month" ? "เดือน" : "แพ็ก"} · {fmtMoney(course.price)}
          </p>
          {mismatch && <p className="flex items-center gap-1 text-xs text-warning"><AlertTriangleIcon className="size-3" /> เกรด {studentGrade} ไม่ตรงกับคอร์ส ({course.grades.join(", ")})</p>}
        </div>
        <Button size="icon-s" variant="ghost" aria-label={open ? "ย่อคอร์สนี้" : "ขยายคอร์สนี้"} aria-expanded={open} className="aria-expanded:bg-transparent" onClick={() => setOpen((v) => !v)}><ChevronDownIcon className={cn("transition-transform", open && "rotate-180")} /></Button>
      </div>

      <p className="text-xs text-muted-foreground max-sm:-mt-1 max-sm:pl-12">
        {fmtMoney(course.price)} {priceUnitSuffix(course)}
        {course.courseFee > 0 && ` · Course fee ${fmtMoney(course.courseFee)}`} · {course.kind === "bundle" ? "Bundle" : "Single"} · เรียน{COURSE_FORMAT_LABEL[course.format]}
      </p>

      {/* one course, several classes (อ. + พฤ.) — each counted as its own class (owner 2026-09-30).
          2026-11-09: one row per class (a single line on a phone); the picked ones show alone, the rest open behind "เพิ่ม/เปลี่ยนคลาส" */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {days.length > 1 && (
            <>
              {/* wide: the shared segmented switch · phone: a dropdown (the 8 day pills did not fit) */}
              <Segmented className="hidden @lg:inline-flex" label="วัน" value={String(day ?? "all")} onChange={(v) => setDay(v === "all" ? null : Number(v))}
                options={dayOptions} />
              <NativeSelect className="ml-auto w-36 @lg:hidden" aria-label="วัน" value={String(day ?? "all")} onChange={(e) => setDay(e.target.value === "all" ? null : Number(e.target.value))}
                options={dayOptions} />
            </>
          )}
        </div>
        <div className="divide-y overflow-hidden rounded-xl border max-sm:rounded-none max-sm:border-x-0">
          {choices.filter(({ klass: k, warnings }) => ((showAll || !warnings.length || draft.classIds.includes(k.id)) && (day === null || k.weekday === day || draft.classIds.includes(k.id)))).map(({ klass: k, warnings }) => {
            const t = staff.find((x) => x.id === k.teacherId)
            const cap = CAPACITY[k.type]
            const over = k.studentIds.length >= cap && !k.studentIds.includes(studentId)
            const on = draft.classIds.includes(k.id)
            const notes = [...(t?.active ? [] : ["ยังไม่มีครู"]), ...(over ? [`เกินที่แนะนำ ${cap} คน`] : []), ...warnings]
            const seat = draft.seats?.[k.id] ?? { offset: 0, minutes: k.minutes }
            return (
              <div key={k.id} className="flex flex-wrap items-center gap-x-2 pr-3 max-sm:pr-0">
                <Button variant="row" size="inline" type="button" onClick={() => toggleClass(k.id)} aria-pressed={on}
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-none border-0 px-3 py-2 text-left text-sm hover:bg-muted/50 aria-pressed:bg-transparent max-sm:gap-3 max-sm:pr-0 max-sm:pl-0">
                  <span className={cn("grid size-4 shrink-0 place-items-center rounded border max-sm:size-6 max-sm:rounded-md", on && "border-primary bg-primary text-primary-foreground")}>{on && <CheckIcon className="size-3 max-sm:size-4" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate max-sm:whitespace-normal"><span className="font-medium">{WEEKDAY_SHORT[k.weekday]} {k.start}</span> · {nm(k.name)}</span>
                    <span className="block truncate text-xs text-muted-foreground max-sm:whitespace-normal">{t?.active ? `ครู${nm(t.nickname)}` : "ยังไม่มีครู"} · {k.minutes} นาที · {k.studentIds.length} คน</span>
                  </span>
                  {/* the icon slot is ALWAYS there (empty when no warning) so every row ends at the same x */}
                  <span className="grid size-4 shrink-0 place-items-center text-warning max-sm:size-10">
                    {notes.length > 0 && (
                      <HoverCard>
                        <HoverCardTrigger onClick={(e) => e.stopPropagation()} render={<span className="grid place-items-center max-sm:size-10" />}><AlertTriangleIcon className="size-4 max-sm:size-5" /></HoverCardTrigger>
                        <HoverCardContent className="w-auto max-w-64 space-y-0.5 text-xs">{notes.map((n) => <p key={n}>{n}</p>)}</HoverCardContent>
                      </HoverCard>
                    )}
                  </span>
                </Button>
                {/* the part-of-class button sits on the class's own row (always-reserved slot → the rows stay aligned); it opens the range — a bottom sheet on a phone (owner 2026-12-17), a popover from 640px up */}
                <span className="flex w-36 shrink-0 justify-end max-sm:w-auto max-sm:basis-full max-sm:justify-start max-sm:pb-2.5 max-sm:pl-9 empty:hidden">
                  {on && (
                    <MenuSheet title={`${WEEKDAY_SHORT[k.weekday]} ${k.start} · ${nm(k.name)}`} align="end" className="w-96 max-w-[calc(100vw-2rem)] space-y-2 p-3"
                      trigger={(T) => (
                        <T render={<Button variant="ghost" size="inline" type="button"
                        title={isPartial(seat, k.minutes) ? "เรียนเฉพาะบางส่วนของคาบ · กดเพื่อเปลี่ยน" : "กดเพื่อตั้งให้เรียนแค่บางชั่วโมง"}
                        className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium max-sm:w-full max-sm:h-9 max-sm:gap-1.5 max-sm:px-3.5 max-sm:text-sm", isPartial(seat, k.minutes) ? "bg-muted text-foreground" : "border border-dashed text-muted-foreground hover:bg-muted max-sm:border-solid max-sm:border-border max-sm:bg-background max-sm:text-foreground")} />}>
                          <ClockIcon className="hidden size-4 text-muted-foreground max-sm:block" />{seatLabel(seat, k.minutes)}<ChevronDownIcon className="hidden size-4 text-muted-foreground max-sm:block" />
                        </T>
                      )}>
                        <p className="text-sm font-medium max-sm:hidden">{WEEKDAY_SHORT[k.weekday]} {k.start} · {nm(k.name)}</p>
                        <SeatHours classMinutes={k.minutes} start={k.start} value={draft.seats?.[k.id]} note={isPartial(seat, k.minutes) ? "ราคาคอร์สเท่าเดิม · แพ็กชั่วโมงนับคาบตามเวลาที่เรียน" : undefined} onChange={(v) => { const rest = { ...draft.seats }; if (v) rest[k.id] = v; else delete rest[k.id]; onChange({ seats: rest }) }} />
                    </MenuSheet>
                  )}
                </span>
              </div>
            )
          })}
          {/* owner 2026-12-17: more / fewer lives at the foot of the list it expands */}
          {choices.length > fits.length && (
            <Button variant="ghost" size="inline" type="button" onClick={() => setShowAll((v) => !v)} className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-none text-sm text-muted-foreground hover:text-foreground">
              {showAll ? "ดูน้อยลง" : `ดูคลาสอื่นเพิ่ม (${choices.length - fits.length})`}
              <ChevronDownIcon className={cn("size-4 transition-transform", showAll && "rotate-180")} />
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 border-t pt-3 max-sm:border-t-0 max-sm:pt-0 @sm:grid-cols-2 @sm:gap-2">
        <div className="space-y-1">
          <Label className="text-xs">เริ่มเรียนตั้งแต่</Label>
          {/* the one date stepper (RangeStepper) — same look as Calendar / Sessions; the date in the middle opens the calendar */}
          <RangeStepper full label="" onPrev={() => onChange({ startDate: addDays(draft.startDate || today, -1) })} onNext={() => onChange({ startDate: addDays(draft.startDate || today, 1) })}
            field={<StartDatePicker centered className="rounded-none border-0 bg-transparent px-1 hover:bg-muted" value={draft.startDate} today={today} closed={closed} periods={specialPeriods} onChange={(d) => onChange({ startDate: d })} />} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">จำนวน{course.unit === "month" ? "เดือน" : "แพ็ก"} *</Label>
          <RangeStepper full plusMinus label="" prevDisabled={periodsValid && periods <= 1}
            onPrev={() => onChange({ periodsText: String(Math.max(1, (periodsValid ? periods : 2) - 1)) })} onNext={() => onChange({ periodsText: String((periodsValid ? periods : 0) + 1) })}
            field={<Input type="number" min={1} step={1} value={draft.periodsText} aria-invalid={!periodsValid} className="h-full rounded-none border-0 bg-transparent px-1 text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" onChange={(e) => onChange({ periodsText: e.target.value })} />} />
        </div>
      </div>

      {isBackdated(draft.startDate, today) && (
        <div className="space-y-1">
          <Label className="text-xs">หมายเหตุ (ใบแจ้งหนี้ย้อนหลัง) <InfoTip text="เริ่มเรียนก่อนวันนี้ — ใส่เหตุผลได้เลย" /></Label>
          <Textarea rows={2} value={draft.backdateRemark ?? ""} onChange={(e) => onChange({ backdateRemark: e.target.value })} placeholder="เช่น ลูกค้าจ่ายแล้ว ออกใบตามหลัง" />
        </div>
      )}

      {overlapTo && (
        <div className="space-y-1">
          <Label className="text-xs">หมายเหตุ (ซื้อซ้ำ) * <InfoTip text={`นักเรียนมีแพ็กเกจคอร์สนี้อยู่แล้วถึง ${fmtDate(overlapTo)} — ซื้อซ้ำได้แต่ต้องใส่เหตุผล`} /></Label>
          <Textarea rows={2} value={draft.overlapRemark} onChange={(e) => onChange({ overlapRemark: e.target.value })} placeholder="เช่น ต่อคอร์สล่วงหน้า" />
        </div>
      )}

      {q && course.unit === "hour" && (quote!.line.carryIn || q.leftoverMinutes > 0) && (
        <div className="space-y-1.5 rounded-lg border border-info/30 bg-info-soft/50 p-2 text-xs text-info-ink">
          {!!quote!.line.carryIn && <p>รวมเศษ <b>{quote!.line.carryIn} นาที</b> ที่เก็บไว้จากแพ็กก่อนของคอร์สนี้ให้แล้ว</p>}
          {q.leftoverMinutes > 0 && (
            <>
              <p>{course.duration * periods} ชม.{quote!.line.carryIn ? ` + ${quote!.line.carryIn} นาที` : ""} ได้ {q.slots.length - (draft.leftover === "extra" ? 1 : 0)} คาบเต็ม เหลือเศษ <b>{q.leftoverMinutes} นาที</b> — จะทำอย่างไรกับเศษนี้? *</p>
              <div className="flex flex-wrap gap-1.5">
                {LEFTOVER_CHOICES.map(([v, label]) => (
                  <Button variant="ghost" size="inline" key={v} type="button" aria-pressed={draft.leftover === v} onClick={() => onChange({ leftover: v })}
                    className={cn("rounded-full border px-2.5 py-1", draft.leftover === v ? "border-info bg-info text-white" : "border-info/40 bg-background hover:bg-info-soft")}>
                    {label}
                  </Button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {q && (
        <div className="rounded-xl border">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b bg-muted/40 px-3 py-1.5 text-xs">
            <span className="flex items-center gap-1 font-medium"><CalendarIcon className="size-3.5" /> {fmtDate(q.from, { weekday: true })} → {fmtDate(q.to, { year: true })}</span>
            <span>{q.sessions.length} คาบ · {q.hours} ชม.</span>
            {q.skipped.length > 0 && <span className="text-muted-foreground">ข้ามวันหยุด {q.skipped.map((d) => fmtDate(d)).join(", ")}</span>}
          </div>
          {/* owner 2026-11-25: the month falls inside an Active Special Period — the regular class does not meet, so those weeks are not billed */}
          {q.periodSkipped.length > 0 && (
            <p className="border-b px-3 py-1.5 text-xs text-muted-foreground">
              <SunIcon className="mr-1 inline size-3" />ช่วงพิเศษ {[...new Set(periodNamesOn(specialPeriods, q.periodSkipped))].join(", ")} — คลาสปกติหยุด {q.periodSkipped.length} วัน ไม่คิดเงินสัปดาห์เหล่านั้น{q.total === 0 ? " (รอบนี้คิด ฿0 — ถ้าผู้ปกครองต้องการเรียนช่วงนี้ ให้เลือกคอร์สของช่วงพิเศษ)" : ""}
            </p>
          )}
          {/* owner 2026-12-17: on a phone each row stacks — label · amount on one line, the "see all days" link under it (the 4-column table wrapped every cell) */}
          <table className="w-full text-sm max-sm:block max-sm:[&_tbody]:block max-sm:[&_tr]:flex max-sm:[&_tr]:flex-wrap max-sm:[&_tr]:items-baseline max-sm:[&_tr]:gap-x-3 max-sm:[&_tr]:gap-y-1 max-sm:[&_tr]:px-3 max-sm:[&_tr]:py-3 max-sm:[&_td]:p-0">
            <tbody>
              {q.periods.map((p) => (
                <tr key={p.month} className="border-b last:border-0 max-sm:cursor-pointer max-sm:active:bg-muted/40" onClick={() => { if (phone && p.sessions.length) setDaysOf(p.month) }}>
                  <td className="px-3 py-1.5 max-sm:min-w-0 max-sm:flex-1">{course.unit === "month" ? fmtMonth(p.month + "-01") : `${packageLabel(course)} × ${periods}`}</td>
                  <td className="px-3 py-1.5 text-xs text-muted-foreground max-sm:shrink-0 max-sm:text-sm">
                    {/* phone: just "48 คาบ ›" — the whole row opens the full day list in a bottom sheet */}
                    <span className="hidden items-center gap-0.5 max-sm:flex">{p.sessions.length === 0 ? "—" : <>{p.sessions.length} คาบ</>}</span>
                    {p.sessions.length === 0 ? <span className="max-sm:hidden">—</span> : (
                      <HoverCard>
                        <HoverCardTrigger render={<Button variant="link" size="inline" type="button" className="cursor-default underline decoration-dotted underline-offset-4 max-sm:hidden" />}>
                          {course.unit === "month" ? `${fmtDate(p.sessions[0])} → ${fmtDate(p.sessions[p.sessions.length - 1])} · ${p.sessions.length} คาบ` : `ดูวันเรียนทั้ง ${p.sessions.length} คาบ`}
                        </HoverCardTrigger>
                        <HoverCardContent align="start" className="max-h-72 w-52 overflow-y-auto">
                          <ol className="space-y-0.5 text-xs tabular-nums">
                            {p.sessions.map((d, i) => <li key={`${d}-${i}`} className="flex gap-2"><span className="w-5 text-right text-muted-foreground">{i + 1}</span>{fmtDate(d, { weekday: true })}</li>)}
                          </ol>
                        </HoverCardContent>
                      </HoverCard>
                    )}
                  </td>
                  {course.unit === "month" && <td className="hidden px-3 py-1.5 text-right text-xs text-muted-foreground @md:table-cell">{`${p.weeks?.length ?? 0} สัปดาห์ → ${Math.round(p.factor * 100)}%`}</td>}
                  <td className="px-3 py-1.5 text-right font-medium tabular-nums max-sm:whitespace-nowrap">{fmtMoney(p.amount)}{/* phone: the arrow is the LAST thing on the row */}<ChevronRightIcon className="ml-1 hidden size-4 align-middle text-muted-foreground max-sm:inline" /></td>
                </tr>
              ))}
              {quote!.promotion > 0 && (
                <tr className="text-success"><td className="px-3 py-1.5 max-sm:min-w-0 max-sm:flex-1" colSpan={3}>โปรโมชัน · {quote!.promotionName}</td><td className="px-3 py-1.5 text-right tabular-nums max-sm:whitespace-nowrap">−{fmtMoney(quote!.promotion)}</td></tr>
              )}
              {quote!.bonusMinutes > 0 && (
                <tr className="text-success"><td className="px-3 py-1.5" colSpan={4}>โปรโมชัน · {quote!.bonusName} — แถมเวลาเรียนเพิ่ม {quote!.bonusMinutes / 60} ชม. (ราคาเท่าเดิม)</td></tr>
              )}
            </tbody>
          </table>
          <div className="border-t">
            <Button variant="ghost" size="inline" type="button" onClick={() => setAdv(true)}
              className="flex min-h-10 w-full items-center gap-2 rounded-none px-3 text-left text-xs text-muted-foreground hover:bg-muted/40">
              <CalendarIcon className="size-4 shrink-0" />
              <span className="font-medium text-foreground">เลือกคาบเรียนเอง (ขั้นสูง)</span>
              <span className="ml-auto">{draft.pickSlots?.length ? `เลือกเอง ${q.sessions.length} คาบ` : "ระบบเลือกให้"}</span>
              <ChevronRightIcon className="size-4 shrink-0" />
            </Button>
          </div>
          {/* phone: every class day of the tapped period, columns aligned (# · weekday · date) */}
          <BottomSheet open={daysOf !== null} onOpenChange={(o) => { if (!o) setDaysOf(null) }}>
            <BottomSheetContent className="max-h-[85svh]">
              {(() => {
                const per = q.periods.find((x) => x.month === daysOf)
                return (
                  <>
                    <BottomSheetHeader title="วันเรียนทั้งหมด" description={per ? `${per.sessions.length} คาบ · ${course.unit === "month" ? fmtMonth(per.month + "-01") : `${packageLabel(course)} × ${periods}`}` : undefined} />
                    <BottomSheetBody>
                      <ol className="-mx-4 divide-y border-t">
                        {(per?.sessions ?? []).map((d, i) => {
                          return (
                            <li key={`${d}-${i}`} className="grid h-12 grid-cols-[2rem_5.5rem_1fr] items-center px-4 text-base tabular-nums">
                              <span className="text-sm text-muted-foreground">{i + 1}</span>
                              <span className="text-muted-foreground">{weekdayLong(weekdayOf(d))}</span>
                              <span>{fmtDate(d)}</span>
                            </li>
                          )
                        })}
                      </ol>
                    </BottomSheetBody>
                  </>
                )
              })()}
            </BottomSheetContent>
          </BottomSheet>
          {ctx && quote && (
            <SessionPickDialog open={adv} onClose={() => setAdv(false)} course={course} klasses={classes.filter((k) => draft.classIds.includes(k.id))} candidates={[...fits.map((c) => c.klass), ...classes.filter((k) => draft.classIds.includes(k.id))]} line={quote.line}
              auto={{ ...q, slots: q.autoSlots ?? q.slots }} ctx={ctx} onSave={(pickSlots) => onChange({ pickSlots })} />
          )}
        </div>
      )}
      {/* owner 2026-12-17: removing a course is a button at the bottom of its own block (not an ✕ in the header) */}
      <Button variant="ghost" type="button" className="w-full justify-center text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={onRemove}><Trash2Icon /> ลบคอร์สนี้ออกจากใบ</Button>
    </div>
  )
}

/** Where the bus goes: the family's map pin + directions from the parent form (owner 2026-09-30: bus is decided on the invoice). */
function FamilyPin({ family, branchLoc, radiusKm }: { family?: Family; branchLoc?: { lat: number; lng: number }; radiusKm?: number | null }) {
  if (!family) return <p className="self-end text-xs text-muted-foreground">เลือกนักเรียนก่อน เพื่อดูหมุดบ้าน</p>
  const loc = family.location
  return (
    <div className={cn("rounded-lg p-2 text-xs", loc ? "bg-muted/60" : "border border-warning/40 bg-warning-soft/60 text-warning-ink")}>
      {loc ? (
        <>
          <div className="flex items-center gap-1 font-medium"><MapPinIcon className="size-3.5 text-danger" /> ปักหมุดบ้านแล้ว
            <a href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`} target="_blank" rel="noreferrer" className="ml-auto text-primary underline">เปิดแผนที่</a>
          </div>
          {family.addressNote && <p className="mt-0.5 text-muted-foreground">ทาง: {family.addressNote}</p>}
          {family.address && <p className="text-muted-foreground">{family.address}</p>}
          {/* owner 2026-10-16: show the map itself, not just a link */}
          {branchLoc && <BusMap branch={branchLoc} home={loc} radiusKm={radiusKm} className="mt-2 h-56 overflow-hidden rounded-lg" />}
        </>
      ) : (
        <p className="flex items-start gap-1"><AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" /> ครอบครัวยังไม่ได้ปักหมุดบ้าน{family.address ? ` (มีที่อยู่: ${family.address})` : ""} — ขอให้ผู้ปกครองปักหมุดในฟอร์ม ก่อนจัดรถ</p>
      )}
    </div>
  )
}

/** Distance → bus fee band (owner 2026-10-16): suggests the type, flags "outside the bus area". */
function BusDistance({ km, zone, feeId, onUse }: { km: number | null; zone: ReturnType<typeof busZone> | null; feeId: string; onUse: (id: string) => void }) {
  if (km === null || !zone) return <p className="self-end text-xs text-muted-foreground">ยังวัดระยะไม่ได้ — ต้องมีหมุดบ้าน + หมุดสาขา (Settings › สาขา › ค่าธรรมเนียม)</p>
  const dist = `ห่างสาขา ${km.toFixed(1)} กม.`
  if (zone.outside) return <p className="flex items-start gap-1.5 self-end rounded-lg bg-danger-soft/60 p-2 text-xs text-danger-ink"><AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" />{`${dist} — นอกพื้นที่รับส่ง (ไกลสุด ${zone.maxKm} กม.)`}</p>
  if (!zone.fee) return <p className="self-end text-xs text-muted-foreground">{`${dist} (เส้นตรง) — ยังไม่ได้ตั้งระยะของประเภทค่ารถ`}</p>
  const other = zone.fee.id !== feeId
  return (
    <p className={cn("flex flex-wrap items-center gap-1.5 self-end rounded-lg p-2 text-xs", other ? "bg-warning-soft/60 text-warning-ink" : "bg-success-soft/60 text-success-ink")}>
      <MapPinIcon className="size-3.5 shrink-0" />
      <span>{`${dist} (เส้นตรง) → ${nm(zone.fee.name)} (ไม่เกิน ${zone.fee.maxKm} กม.)`}</span>
      {other && <Button size="xs" variant="outline" className="ml-auto" onClick={() => onUse(zone.fee!.id)}>ใช้ประเภทนี้</Button>}
    </p>
  )
}

/** One ride's bus run next to its tick: the run time + seats taken, red when full, grey when there's no run. */
function RoundChip({ check, on }: { check: RoundCheck; on: boolean }) {
  if (!check.round) return <span className={cn("rounded-full px-1.5 py-0.5 text-2xs", on ? "bg-danger-soft font-medium text-danger-ink" : "bg-muted text-muted-foreground")}>ไม่มีรอบ</span>
  const r = check.round
  const label = check.full ? `${r.time} เต็ม ${check.taken}/${r.seats}` : `${r.time} · ${check.taken}/${r.seats}`
  return <span title={nm(r.name)} className={cn("rounded-full px-1.5 py-0.5 text-2xs whitespace-nowrap tabular-nums", check.full ? (on ? "bg-danger-soft font-medium text-danger-ink" : "bg-danger-soft/50 text-danger") : "bg-success-soft/60 text-success-ink")}>{label}</span>
}
