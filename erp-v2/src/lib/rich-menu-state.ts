import { studentStatus } from "@/domain/rules/attendance"
import { leadSets } from "@/domain/rules/customer-state"
import { familyDriverPhones, phoneDigits, richMenuFor, type RichMenuKey } from "@/domain/rules/rich-menu"
import { lineAccountsOf } from "@/domain/rules/people"
import type { Entitlement, Family, Lead, Invoice, Staff, Student, StudentLeave } from "@/domain/types"

export interface RichMenuPerson {
  key: RichMenuKey
  /** the family (guardians) or the driver (staff) this menu is for */
  familyId?: string
  staffId?: string
  branchIds: string[]
  lineUserIds: string[]
}

/** Who sees which Rich Menu — every family, plus every driver who is not already inside a family. */
export function richMenuPeople(s: { families: Family[]; students: Student[]; leads: Lead[]; invoices: Invoice[]; entitlements: Entitlement[]; leaves: StudentLeave[]; staff: Staff[] }, today: string): RichMenuPerson[] {
  const sets = leadSets({ students: s.students, leads: s.leads, invoices: s.invoices, entitlements: s.entitlements })
  const drivers = s.staff.filter((x) => x.roles.includes("driver") && x.active)
  const driverPhones = new Set(drivers.map((d) => phoneDigits(d.phone)).filter((d) => d.length >= 8))
  const out: RichMenuPerson[] = []
  const driversInFamily = new Set<string>()
  for (const f of s.families) {
    const kids = s.students.filter((x) => x.familyId === f.id && !x.archived)
    const studying = kids.some((k) => ["active", "renewal"].includes(studentStatus(k, s.entitlements, s.leaves, today)))
    const isDriver = familyDriverPhones(f, driverPhones)
    if (isDriver) for (const d of drivers) if (f.parents.some((p) => [p.phone, ...(p.altPhones ?? [])].some((x) => phoneDigits(x) === phoneDigits(d.phone)))) driversInFamily.add(d.id)
    out.push({ key: richMenuFor({ isDriver, isLead: sets.familyIds.has(f.id), childStudying: studying }), familyId: f.id, branchIds: [...new Set(kids.map((k) => k.branchId))], lineUserIds: lineAccountsOf(f) })
  }
  // a driver with no child here has no family file — their own LINE account lives on the staff record
  for (const d of drivers) if (!driversInFamily.has(d.id)) out.push({ key: "driverNoKids", staffId: d.id, branchIds: d.branchIds ?? [], lineUserIds: d.lineUserId ? [d.lineUserId] : [] })
  return out
}
