"use client"

import { PersonAvatar, personThumb } from "@/components/app/photo-cell"
import { useState } from "react"
import { CalendarClockIcon, GraduationCapIcon, PhoneCallIcon, PlaneIcon, StickyNoteIcon, UserCheckIcon, UserRoundPlusIcon, TimerIcon, ChevronRightIcon, CopyIcon, NavigationIcon, MapPinIcon, MegaphoneIcon, ReceiptIcon, ShieldCheckIcon, StarIcon, StoreIcon, UsersIcon, WalletIcon } from "@/components/icons"
import { Pill } from "@/components/app/badges"
import { StudentFacts } from "@/components/app/student-facts"
import { StudentStatusPill } from "@/components/app/student-status-pill"
import { NativeSelect } from "@/components/app/native-select"
import { gradeTone } from "@/components/app/subject-color"
import { useInvoicesOf, useOwed } from "@/components/billing/invoice-rows"
import { SessionSheet } from "@/components/app/session-sheet"
import { LeadHistory } from "@/components/app/lead-history"
import { familySnapshot, mergeSameCourse } from "@/domain/rules/family-overview"
import { StudentBilling, StudentClassTab, StudentNotes } from "@/components/app/student-sheet"
import { Box, CoursesBox, NextClassBox, NotesBox, SoftStat, type Tone } from "@/components/app/student-room"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { report } from "@/lib/feedback"
import { daysBetween, fmtDate, fmtMoney, toDateStr } from "@/domain/dates"
import { activeLeave, studentState } from "@/domain/rules/attendance"
import { leadToCustomer, PDPA_LABEL, familyDisplay } from "@/domain/rules/people"
import { LEAD_SOURCE_LABEL } from "@/domain/rules/crm"
import type { Family, ID, Student } from "@/domain/types"
import { useEntitlements, useNow } from "@/lib/hooks"
import { tx, nm } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { CreditTag } from "@/components/app/credit-tag"
import { creditDue, creditsOwed } from "@/domain/rules/credit"
import { creditTotal } from "@/domain/rules/session-credit"
import { invoiceNextStep } from "@/domain/rules/billing"
import { can } from "@/domain/rules/permissions"
import { SpanTip } from "@/components/app/span-tip"

/** owner 2026-11-20: a DROPDOWN (not a segmented control) — "everyone" + one entry per child; only when the family has more than one child */
function KidFilter({ kids, value, onChange }: { kids: Student[]; value: ID | "all"; onChange: (v: ID | "all") => void }) {
  if (kids.length < 2) return null
  return <NativeSelect className="w-36 shrink-0" value={value} onChange={(e) => onChange(e.target.value as ID | "all")} options={[{ value: "all", label: tx("ทุกคน") }, ...kids.map((k) => ({ value: k.id, thumb: personThumb(k), label: nm(k.nickname) }))]} />
}

/** Billing tab = the student's own Billing tab for the picked child (or every child at once) — the child dropdown sits in the table's own toolbar, before the columns icon */
export function FamilyBillingTab({ kids }: { kids: Student[] }) {
  const [kid, setKid] = useState<ID | "all">("all")
  const owed = useOwed(useInvoicesOf(new Set(kids.map((k) => k.id))))
  const shown = kid === "all" ? kids : kids.filter((k) => k.id === kid)
  return shown.length > 0 ? (
    <StudentBilling key={kid} kids={shown}
      toolbar={<><Pill tone={owed > 0 ? "amber" : "gray"}>{owed > 0 ? `${tx("ค้างชำระ")} ${fmtMoney(owed)}` : tx("ไม่มียอดค้าง")}</Pill><KidFilter kids={kids} value={kid} onChange={setKid} /></>} />
  ) : null
}

/** Class tab = the student's own Class tab for the picked child — the child dropdown sits after the "คาบเรียน / ประวัติคอร์ส" tabs; "all" = ONE table (a student column) and one course history */
export function FamilyClassTab({ kids }: { kids: Student[] }) {
  const [kid, setKid] = useState<ID | "all">("all")
  const shown = kid === "all" ? kids : kids.filter((k) => k.id === kid)
  return shown.length > 0 ? <StudentClassTab key={kid} kids={shown} filter={<KidFilter kids={kids} value={kid} onChange={setKid} />} /> : null
}

/** Note tab = the student's own Note tab (the chat-style list + the type bar) for the picked child, or for every child — the dropdown sits on top, each note is tagged with the child */
export function FamilyNotesTab({ kids }: { kids: Student[] }) {
  const [kid, setKid] = useState<ID | "all">("all")
  const shown = kid === "all" ? kids : kids.filter((k) => k.id === kid)
  return shown.length > 0 ? <StudentNotes key={kid} kids={shown} filter={<KidFilter kids={kids} value={kid} onChange={setKid} />} /> : null
}

/** label / value facts — a quiet block: small, light text, a small light icon, "-" when empty; 2 columns when the panel is wide, 1 when narrow (container query on the panel's own width) */
export type InfoRow = {
  icon: React.ElementType; label: string; value: React.ReactNode
  /** owner 2026-12-08: shown on hover at the row's end — copy this text, or open a map link in a new tab */
  action?: { kind: "copy"; text: string; /** clicking the text still copies, but no icon on this row (one button elsewhere copies the set) */ noIcon?: boolean } | { kind: "map"; url: string; /** clicking the text copies this */ text?: string }
}
/** `lg` = a page you skim (text-sm, 16px icons) instead of a side panel · `one` = always one column */
const copyOf = (r: InfoRow) => (r.action?.kind === "copy" ? r.action.text : r.action?.kind === "map" ? r.action.text : undefined)
export function InfoGrid({ rows, className, lg, one }: { rows: InfoRow[]; className?: string; lg?: boolean; one?: boolean }) {
  const hoverIcon = "opacity-0 transition-opacity group-hover/fact:opacity-100 focus-visible:opacity-100"
  return (
    <div className={cn("@container", className)}>
      <dl className={cn("grid grid-cols-1 gap-x-6", lg ? "gap-y-2.5 text-sm" : "gap-y-1.5 text-xs", !one && "@lg:grid-cols-2")}>
        {rows.map((r, i) => (
          <div key={`${r.label}-${i}`} title={r.label} className="group/fact flex min-w-0 items-center gap-2">
            <r.icon className={cn("shrink-0 text-muted-foreground/60", lg ? "size-4" : "size-3.5")} />
            <dt className="sr-only">{r.label}</dt>
            {/* owner 2026-12-08: the text itself copies; the icon sits right after it (a map row's icon opens the map) */}
            <dd role={copyOf(r) ? "button" : undefined} tabIndex={copyOf(r) ? 0 : undefined} title={copyOf(r) ? tx("คลิกเพื่อคัดลอก") : undefined}
              onClick={copyOf(r) ? () => copyText(copyOf(r)!, "คัดลอกแล้ว") : undefined}
              onKeyDown={copyOf(r) ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); copyText(copyOf(r)!, "คัดลอกแล้ว") } } : undefined}
              className={cn("min-w-0 truncate", !r.action && "flex-1", copyOf(r) && "cursor-copy rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40", lg ? "text-foreground" : "text-foreground/75")}>{r.value}</dd>
            {/* fixed slot, always rendered, so the row never shifts when the icon appears */}
            {r.action && !(r.action.kind === "copy" && r.action.noIcon) && (
              <span className="grid size-6 shrink-0 place-items-center">
                {r.action.kind === "copy"
                  ? <Button type="button" size="icon-s" variant="ghost" className={hoverIcon} aria-label={`${tx("คัดลอก")} ${r.label}`} title={tx("คัดลอก")} onClick={() => copyText((r.action as { text: string }).text, "คัดลอกแล้ว")}><CopyIcon /></Button>
                  : <Button type="button" size="icon-s" variant="ghost" className={hoverIcon} aria-label={tx("เปิดแผนที่")} title={tx("เปิดใน Google Maps")} nativeButton={false} render={<a href={r.action.url} target="_blank" rel="noreferrer" />}><NavigationIcon /></Button>}
              </span>
            )}
          </div>
        ))}
      </dl>
    </div>
  )
}
/** an empty fact is just "-" (the row's tooltip still says what it is) */
export const NotSet = ({ what }: { what?: string }) => <span className="text-muted-foreground/70" title={what ? tx(what) : undefined}>-</span>

const copyText = (text: string, done: string) => { navigator.clipboard?.writeText(text).catch(() => undefined); report({ ok: true, value: undefined }, done) }

/** the first number only; hover = every number, each with a copy button (owner 2026-11-20) */
export function PhoneValue({ numbers }: { numbers: (string | undefined)[] }) {
  const list = numbers.filter((x): x is string => !!x)
  if (!list.length) return <NotSet what="เบอร์โทร" />
  return (
    <HoverCard>
      <HoverCardTrigger render={<span className="cursor-default tabular-nums" />}>{list[0]}{list.length > 1 && <span className="ml-1 text-muted-foreground">+{list.length - 1}</span>}</HoverCardTrigger>
      <HoverCardContent align="start" className="space-y-1">
        {list.map((n, i) => (
          <div key={n} className="flex items-center gap-3">
            {/* owner 2026-11-20: the first number is the main one — a star marks it, the others keep an empty slot so the numbers line up */}
            <span className="grid size-3.5 shrink-0 place-items-center" title={i === 0 ? tx("เบอร์หลัก") : undefined}>{i === 0 && <StarIcon className="size-3.5 fill-muted-foreground/40 text-muted-foreground/60" aria-label={tx("เบอร์หลัก")} />}</span>
            <span className="tabular-nums">{n}</span>
            <Button size="icon-s" variant="ghost" aria-label={`${tx("คัดลอก")} ${n}`} title={tx("คัดลอก")} onClick={() => copyText(n, "คัดลอกเบอร์แล้ว")}><CopyIcon /></Button>
          </div>
        ))}
      </HoverCardContent>
    </HoverCard>
  )
}

/** ONE line: the place's name (the "AA Vallage" note) leads, else the address; hover = the full address + the pin, with copy and "open in Google Maps" */
export function AddressValue({ note, address, location }: { note?: string; address: string; location?: { lat: number; lng: number } }) {
  const place = note?.trim()
  const main = place || address
  if (!main) return <NotSet what="ที่อยู่" />
  const full = [place, address].filter(Boolean).join(" · ")
  const maps = location ? `https://www.google.com/maps?q=${location.lat},${location.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || place || "")}`
  return (
    <HoverCard>
      <HoverCardTrigger render={<span className="block cursor-default truncate" />}>{main}</HoverCardTrigger>
      <HoverCardContent align="start" className="max-w-80 space-y-2">
        <div className="space-y-0.5">
          {place && <p className="font-medium text-foreground">{place}</p>}
          {address && <p>{address}</p>}
          {location && <p className="tabular-nums text-muted-foreground">{location.lat.toFixed(5)}, {location.lng.toFixed(5)}</p>}
        </div>
        <div className="flex gap-1.5">
          <Button size="xs" variant="outline" type="button" onClick={() => copyText(location ? `${full} (${location.lat}, ${location.lng})` : full, "คัดลอกที่อยู่แล้ว")}><CopyIcon /> {tx("คัดลอก")}</Button>
          <Button size="xs" variant="outline" nativeButton={false} render={<a href={maps} target="_blank" rel="noreferrer" />}><MapPinIcon /> {tx("เปิดใน Google Maps")}</Button>
        </div>
      </HoverCardContent>
    </HoverCard>
  )
}

/** Overview › each child as a small profile (owner 2026-11-20): name · grade · status on top (tap = that child's panel), then birthday · school · bus as facts */
export function FamilyKidsList({ kids, onOpen, plain }: { kids: Student[]; onOpen: (id: ID) => void; /** no lines between the children (the family panel's info tab divides by heading instead) */ plain?: boolean }) {
  const ents = useEntitlements()
  const leaves = useStore((s) => s.leaves)
  const renewalDays = useStore((s) => s.system.settings.renewalDaysBefore)
  const today = toDateStr(useNow())
  if (!kids.length) return <p className="py-4 text-center text-xs text-muted-foreground">{tx("ยังไม่มีลูกในครอบครัวนี้")}</p>
  return (
    <div className={plain ? "space-y-1" : "divide-y"}>
      {kids.map((k) => {
        const state = studentState(k, ents.filter((e) => e.studentId === k.id), leaves.filter((l) => l.studentId === k.id), today, renewalDays)
        return (
          <section key={k.id} className="py-3">
            <Button variant="row" size="inline" type="button" onClick={() => onOpen(k.id)} className="flex w-full items-center gap-3 rounded-xl px-1 py-1 text-left text-sm hover:bg-muted/50">
              <PersonAvatar person={k} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5"><span className="font-medium">{nm(k.nickname)}</span><span className={cn("rounded px-1 text-2xs", gradeTone(k.grade))}>{k.grade}</span></span>
                <span className="block truncate text-xs text-muted-foreground">{nm(k.name)}</span>
              </span>
              <StudentStatusPill studentId={k.id} status={state.status} />
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
            </Button>
            <StudentFacts student={k} className="mt-2 pl-1" />
          </section>
        )
      })}
    </div>
  )
}

/**
 * Overview › the family as a PROFILE (owner 2026-11-20): who they are, where they live, how to reach them, how they found us, PDPA, tax, what is owed.
 * Every line is always there — an empty one says "not filled in", so you see at a glance what the family file is missing.
 */
export function FamilyProfile({ family, kids, onGoBilling }: { family: Family; kids: Student[]; onGoBilling: () => void }) {
  const families = useStore((s) => s.families)
  const leads = useStore((s) => s.leads)
  const invoices = useStore((s) => s.invoices)
  const ents = useEntitlements()
  const lc = leadToCustomer(family, kids, leads, invoices, ents)
  // owner 2026-11-20: where / when the family first joined us — the family has no field of its own, so it is its earliest child's record
  const branches = useStore((s) => s.branches)
  const first = [...kids].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
  const firstBranch = first ? branches.find((b) => b.id === first.createdBranchId)?.name : undefined
  const today = toDateStr(useNow())
  const owed = useOwed(useInvoicesOf(new Set(kids.map((k) => k.id))))
  const addr = [family.address, family.province, family.postcode].filter(Boolean).join(" ")
  const referrer = family.referredByFamilyId ? families.find((f) => f.id === family.referredByFamilyId)?.name : undefined
  const sources = [...(family.sources ?? []).map((x) => LEAD_SOURCE_LABEL[x] ?? x), ...(family.sourceLabels ?? [])]
  const rows: InfoRow[] = [
    { icon: MapPinIcon, label: tx("ที่อยู่"), value: <AddressValue note={family.addressNote} address={addr} location={family.location} /> },
    { icon: StoreIcon, label: tx("สร้างที่สาขา"), value: first ? <>{tx("สร้างที่สาขา{0}", [firstBranch ?? "—"])}<span className="text-muted-foreground"> · {fmtDate(first.createdAt.slice(0, 10), { year: true })}</span></> : <NotSet what="สร้างที่สาขา" /> },
    { icon: UserRoundPlusIcon, label: tx("เป็น Lead วันแรก"), value: lc.leadSince ? <>{tx("เป็น Lead")} {fmtDate(lc.leadSince, { year: true })}</> : <NotSet what="เป็น Lead วันแรก" /> },
    { icon: TimerIcon, label: tx("จาก Lead เป็นลูกค้า"), value: lc.days !== null && lc.customerSince ? <>{tx("เป็นลูกค้า")} {fmtDate(lc.customerSince, { year: true })}<span className="text-muted-foreground"> · <SpanTip days={lc.days} phrase="ใช้เวลา {0}" /></span></> : lc.leadSince ? <span className="text-muted-foreground">{tx("ยังไม่เป็นลูกค้า · เป็น Lead มา {0} วัน", [Math.max(0, daysBetween(lc.leadSince, today))])}</span> : <NotSet what="จาก Lead เป็นลูกค้า" /> },
    { icon: MegaphoneIcon, label: tx("รู้จักเราจาก"), value: sources.length ? sources.join(", ") : <NotSet what="รู้จักเราจาก" /> },
    { icon: UsersIcon, label: tx("ผู้แนะนำ"), value: family.referralText || referrer ? <>{tx("แนะนำโดย")} {family.referralText}{referrer && <span className="text-muted-foreground"> → {referrer}</span>}</> : <NotSet what="ผู้แนะนำ" /> },
    { icon: ShieldCheckIcon, label: "PDPA", value: family.pdpa ? `PDPA · ${PDPA_LABEL[family.pdpa]}` : <NotSet what="PDPA" /> },
    { icon: ReceiptIcon, label: tx("ใบกำกับภาษี"), value: family.taxInfo?.customerName ? <>{tx("ใบกำกับภาษี")} · {family.taxInfo.customerName}{family.taxInfo.taxId && <span className="text-muted-foreground"> · {family.taxInfo.taxId}</span>}</> : <NotSet what="ข้อมูลใบกำกับภาษี" /> },
    { icon: WalletIcon, label: tx("ค้างชำระ"), value: owed > 0 ? <Button variant="link" size="inline" type="button" className="h-auto p-0 text-sm" onClick={onGoBilling}>{tx("ค้างชำระ")} {fmtMoney(owed)} · {tx("ดูใบแจ้งหนี้")}</Button> : <span className="text-muted-foreground">{tx("ไม่มียอดค้าง")}</span> },
  ]
  return (
    // owner 2026-11-20: plain information, no card and no line of its own — the panel divides by heading
    <InfoGrid rows={rows} />
  )
}

/**
 * Overview = the family at a glance (owner 2026-11-20). Two levels, each with its own numbers:
 *  · the FAMILY on top: owed · all the money received
 *  · each CHILD under their own name: next session · what is left, then their courses as plain text
 * Tap a child → that child's panel.
 */
import { FormSnapshot } from "@/components/forms/form-snapshot"
import type { FormActions } from "@/components/forms/form-card"

export function FamilyOverview({ family, kids, onOpen, onGoBilling, onGoto, formActions }: { family: Family; kids: Student[]; onOpen: (id: ID) => void; onGoBilling?: () => void; /** the room's boxes open their tab */ onGoto?: (t: "courses" | "notes" | "forms") => void; formActions?: FormActions }) {
  const families = useStore((s) => s.families)
  const ents = useEntitlements()
  const leaves = useStore((s) => s.leaves)
  const sessions = useStore((s) => s.sessions)
  const attendance = useStore((s) => s.attendance)
  const classes = useStore((s) => s.classes)
  const courseList = useStore((s) => s.courses)
  const allInvoices = useStore((s) => s.invoices)
  const renewalDays = useStore((s) => s.system.settings.renewalDaysBefore)
  const now = useNow(60_000)
  const today = toDateStr(now)
  const invs = useInvoicesOf(new Set(kids.map((k) => k.id)))
  const owed = useOwed(invs)
  const received = invs.reduce((a, i) => a + i.payments.filter((p) => p.confirmedBy).reduce((m, p) => m + p.amount, 0), 0)
  const paidCount = invs.filter((i) => i.status === "paid").length
  const referrer = family.referredByFamilyId ? families.find((f) => f.id === family.referredByFamilyId) : undefined
  const referred = families.filter((f) => f.referredByFamilyId === family.id && !f.archived)
  const [openSession, setOpenSession] = useState<ID | null>(null)
  const sessionCredits = useStore((s) => s.sessionCredits)
  const me = useStore((s) => s.me())
  const snapOf = (k: Student) => familySnapshot({ kids: [k], ents, invoices: allInvoices, leaves, sessions, attendance, classes, today, now, renewalDays })
  const all = familySnapshot({ kids, ents, invoices: allInvoices, leaves, sessions, attendance, classes, today, now, renewalDays })
  const creditCount = all.creditCount
  // same three headline numbers as the student's room, over every child (owner 2026-12-03: the family panel follows the student panel's design)
  const rate = all.attendance.rate
  const soonest = mergeSameCourse(ents.filter((e) => kids.some((k) => k.id === e.studentId) && e.to >= today)).sort((x, y) => x.to.localeCompare(y.to))[0]
  const endIn = soonest ? Math.max(0, daysBetween(today, soonest.to)) : null
  const endTone: Tone = endIn === null ? "gray" : endIn <= 3 ? "red" : endIn <= 7 ? "amber" : "sky"
  if (!kids.length) return <p className="py-4 text-center text-xs text-muted-foreground">{tx("ยังไม่มีลูกในครอบครัวนี้")}</p>
  return (
    <div className="@container space-y-6">
      <div className="grid grid-cols-2 gap-2.5 @lg:grid-cols-4">
        <SoftStat icon={WalletIcon} label={tx("ยอดรวมทั้งหมด")} tone={owed > 0 ? "amber" : "green"} value={fmtMoney(received)} onClick={owed > 0 ? onGoBilling : undefined}
          sub={owed > 0 || creditCount > 0 ? (
            <span className="inline-flex items-center gap-1.5">
              {owed > 0 && <span className="text-warning-ink">{tx("ค้าง")} {fmtMoney(owed)}</span>}
              {creditCount > 0 && <span className="inline-flex items-center gap-0.5 text-muted-foreground"><CreditTag kind="cc" />×{creditCount}</span>}
            </span>
          ) : tx("ชำระครบแล้ว {0} ใบ", [paidCount])} />
        <SoftStat icon={UserCheckIcon} label={tx("เข้าเรียน")} tone="green" value={rate === null ? "-" : `${Math.round(rate * 100)}%`} sub={rate === null ? null : `${tx("ลา")} ${all.attendance.leave} ${tx("คาบ")}`} />
        {soonest ? <SoftStat icon={CalendarClockIcon} label={tx("คอร์สหมดใน")} tone={endTone} strong={endTone === "red"} value={endIn === 0 ? tx("วันนี้") : `${endIn} ${tx("วัน")}`}
          sub={courseList.find((c) => c.id === soonest.courseId)?.name ?? tx("คอร์ส")} onClick={() => onGoto?.("courses")} /> : <SoftStat icon={GraduationCapIcon} label={tx("คาบที่เหลือ")} tone="sky" value={`${all.sessionsLeft} ${tx("คาบ")}`} />}
        <SoftStat icon={UsersIcon} label="Referral" tone="gray" muted value={referred.length > 0 ? `${referred.length} ${tx("ครอบครัว")}` : "-"}
          sub={referrer ? `${tx("แนะนำโดย")} ${familyDisplay(referrer.name)}` : referred.length > 0 ? referred.slice(0, 2).map((f) => familyDisplay(f.name)).join(", ") : tx("ยังไม่มีผู้แนะนำ")} />
      </div>
      {/* owner 2026-12-03: ONE box per child (a few facts + that child's open forms as a list); one child = the full row, several = a box each, side by side */}
      <div className="-mb-6">
        <div className={cn("grid", kids.length > 1 && "@lg:grid-cols-2 @lg:[&>*:nth-child(odd)]:pr-6 @lg:[&>*:nth-child(even)]:border-l @lg:[&>*:nth-child(even)]:pl-6")}>
          {kids.map((k) => {
            const mine = ents.filter((e) => e.studentId === k.id)
            const state = studentState(k, mine, leaves.filter((l) => l.studentId === k.id), today, renewalDays)
            const snap = snapOf(k)
            const kidEnd = mergeSameCourse(mine.filter((e) => e.to >= today)).sort((x, y) => x.to.localeCompare(y.to))[0]
            const endIn = kidEnd ? Math.max(0, daysBetween(today, kidEnd.to)) : null
            const owedCc = creditsOwed(k.id, ents, allInvoices)
            const worst = owedCc.map((e) => creditDue(e, allInvoices, today)).sort((x, y) => (x.days ?? 9e9) - (y.days ?? 9e9))[0]
            return (
              <Box key={k.id} icon={GraduationCapIcon} title={nm(k.nickname)} onAll={() => onOpen(k.id)}
                // owner 2026-12-03: the child's header and the box title are ONE bar — avatar · name · grade · status · arrow (the whole bar opens the child)
                head={<>
                  <PersonAvatar person={k} />
                  <span className="flex min-w-0 flex-1 items-center gap-1.5"><span className="truncate font-medium">{nm(k.name)}</span><span className={cn("rounded px-1 text-2xs", gradeTone(k.grade))}>{k.grade}</span></span>
                  {/* the CC / exit signs are not repeated here — "เรียนก่อนจ่าย" and the exit form are listed below */}
                  <StudentStatusPill adaptive studentId={k.id} status={state.status} />
                </>}>
                {/* three numbers: the number on top, its label under it, left → right, divided by thin lines (profile facts live in the Info tab) */}
                <dl className={cn("grid divide-x", endIn !== null ? "grid-cols-3" : "grid-cols-2")}>
                  {[
                    { label: tx("คาบที่เหลือ"), value: `${snap.sessionsLeft}`, cls: "" },
                    { label: tx("เข้าเรียน"), value: snap.attendance.rate === null ? "-" : `${Math.round(snap.attendance.rate * 100)}%`, cls: "" },
                    ...(endIn !== null ? [{ label: tx("คอร์สหมดใน (วัน)"), value: endIn === 0 ? tx("วันนี้") : `${endIn}`, cls: endIn <= 3 ? "text-danger-ink" : endIn <= 7 ? "text-warning-ink" : "" }] : []),
                  ].map((r) => (
                    <div key={r.label} className="min-w-0 px-3 first:pl-0 last:pr-0">
                      <dd className={cn("text-2xl leading-tight font-light tabular-nums", r.cls)}>{r.value}</dd>
                      <dt className="truncate text-xs text-muted-foreground">{r.label}</dt>
                    </div>
                  ))}
                </dl>
                {/* what else to know about this child — a row only when it is true */}
                {(() => {
                  const Row = ({ icon, label, note, value, bad, warn }: { icon: React.ReactNode; label: string; note?: string; value?: string; bad?: boolean; warn?: boolean }) => (
                    <li className="flex min-h-10 items-center gap-2.5 py-1">
                      {icon}
                      <span className="min-w-0 flex-1 truncate">{label}{note && <span className={cn("ml-1.5 text-xs", bad ? "text-danger-ink" : "text-muted-foreground")}>{note}</span>}</span>
                      {value && <span className={cn("shrink-0 font-semibold tabular-nums", bad && "text-danger-ink", warn && "text-warning-ink")}>{value}</span>}
                    </li>
                  )
                  const dot = (Ic: React.ElementType) => <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><Ic className="size-3" /></span>
                  const canBill = can(me, "billing.view")
                  const pending = canBill ? allInvoices.filter((i) => i.studentId === k.id && !!invoiceNextStep(i)).length : 0
                  const csOpen = sessionCredits.filter((c) => c.studentId === k.id && c.status === "open")
                  const csSum = creditTotal(csOpen)
                  const late = worst?.days != null && worst.days < 0
                  const leave = activeLeave(k.id, today, leaves)
                  const rows = [
                    canBill && owedCc.length > 0 && <Row key="cc" icon={<CreditTag className="shrink-0" />} label={tx("เรียนก่อนจ่าย")} bad={late} warn={!late} value={fmtMoney(owedCc.reduce((m, e) => m + (e.credit?.amount ?? 0), 0))}
                      note={worst?.days == null ? tx("ยังไม่มีกำหนด") : late ? tx("เลย {0} วัน", [-worst.days]) : tx("อีก {0} วัน", [worst.days])} />,
                    canBill && csOpen.length > 0 && <Row key="cs" icon={<CreditTag kind="cs" className="shrink-0" />} label="Credit Session" note={`${csSum.sessions} ${tx("คาบ")}`} value={fmtMoney(csSum.money)} warn />,
                    pending > 0 && <Row key="inv" icon={dot(ReceiptIcon)} label={tx("ใบแจ้งหนี้รอดำเนินการ")} value={tx("{0} ใบ", [pending])} warn />,
                    state.status === "renewal" && (() => {
                      const ups = k.renewalFollowUps ?? []
                      const last = ups[ups.length - 1]
                      const n = last?.nextTryOn ? daysBetween(today, last.nextTryOn) : null
                      const cd = n === null ? null : n < 0 ? { t: tx("เลย {0} วัน", [-n]), c: "text-danger-ink" } : n === 0 ? { t: tx("วันนี้"), c: "text-warning-ink" } : { t: tx("อีก {0} วัน", [n]), c: n <= 1 ? "text-warning-ink" : "text-muted-foreground" }
                      return (
                        <li key="renew">
                          <Button variant="row" size="inline" type="button" onClick={() => onOpen(k.id)} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg py-1 text-left text-sm hover:bg-muted/50">
                            {dot(PhoneCallIcon)}
                            <span className="min-w-0 flex-1 truncate">{tx("ติดตามต่ออายุ")}<span className="ml-1.5 text-xs text-muted-foreground">{ups.length ? tx("ครั้งที่ {0}", [ups.length]) : tx("ยังไม่ได้ติดตาม")}</span></span>
                            {cd && <span className={cn("shrink-0 text-xs font-medium", cd.c)}>{tx("นัด")} · {cd.t}</span>}
                            <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                          </Button>
                        </li>
                      )
                    })(),
                    leave && <Row key="leave" icon={dot(PlaneIcon)} label={tx("ลาพักยาว")} note={`${fmtDate(leave.from)} – ${fmtDate(leave.to)}`} />,
                    k.note && <li key="note" className="flex min-h-10 items-center gap-2.5 py-1"><span className="grid size-5 shrink-0 place-items-center rounded-full bg-warning-soft text-warning-ink"><StickyNoteIcon className="size-3" /></span><span className="min-w-0 flex-1 truncate">{k.note}</span></li>,
                  ].filter(Boolean)
                  return rows.length > 0 ? <ul className="divide-y text-sm">{rows}</ul> : null
                })()}
                <FormSnapshot rows family={family} studentId={k.id} actions={formActions} />
              </Box>
            )
          })}
        </div>
        {/* forms that belong to no child in particular (e.g. an enroll invoice not picked yet) */}
        <FormSnapshot boxed familyOnly family={family} actions={formActions} onAll={() => onGoto?.("forms")} />
        <div className="grid @lg:grid-cols-2 @lg:[&>*:nth-child(odd)]:pr-6 @lg:[&>*:nth-child(even)]:border-l @lg:[&>*:nth-child(even)]:pl-6">
          <NextClassBox kids={kids} today={today} onOpen={setOpenSession} onAll={() => onGoto?.("courses")} />
          <CoursesBox kids={kids} ents={ents} today={today} onAll={() => onGoto?.("courses")} />
          <NotesBox kids={kids} onAll={() => onGoto?.("notes")} />
        </div>
      </div>
      <LeadHistory family={family} />
      <SessionSheet sessionId={openSession} onClose={() => setOpenSession(null)} />
    </div>
  )
}
