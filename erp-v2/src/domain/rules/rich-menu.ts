// LINE Rich Menu by who is looking (owner 2026-12-14: the four menus already on the OA — "NA 1 · ผู้สนใจ", "NA 2 · ผู้ปกครอง",
// "NA 3-1 · คนขับ (มีลูกเรียน)", "NA 3-2 · คนขับ (ไม่มีลูกเรียน)"). One pure rule decides which menu a person sees; the Settings table and
// the per-person switch on LINE both read it. No UI here.

export type RichMenuKey = "lead" | "parent" | "driverKids" | "driverNoKids"
export type RichMenuButton = "catalog" | "enroll" | "trial" | "admin" | "study" | "leave" | "bus"

/** the buttons of each menu, in design order (first = the big tile). `lineName` = the menu's name prefix on the LINE OA. */
export const RICH_MENU: Record<RichMenuKey, { name: string; lineName: string; who: string; buttons: { id: RichMenuButton; label: string }[] }> = {
  lead: { name: "Rich Menu 1", lineName: "NA 1", who: "ผู้สนใจ — ยังไม่จ่าย", buttons: [{ id: "catalog", label: "คอร์สเรียน" }, { id: "enroll", label: "สมัครเรียน" }, { id: "trial", label: "นัดสอบ / ทดลองเรียน" }, { id: "admin", label: "คุยกับแอดมิน" }] },
  parent: { name: "Rich Menu 2", lineName: "NA 2", who: "ผู้ปกครอง — จ่ายแล้ว", buttons: [{ id: "study", label: "ข้อมูลการเรียน" }, { id: "leave", label: "แจ้งลา" }, { id: "admin", label: "คุยกับแอดมิน" }] },
  driverKids: { name: "Rich Menu 3-1", lineName: "NA 3-1", who: "คนขับ — มีลูกเรียนที่นี่", buttons: [{ id: "bus", label: "รอบรถวันนี้" }, { id: "study", label: "ข้อมูลการเรียน" }, { id: "admin", label: "คุยกับแอดมิน" }] },
  driverNoKids: { name: "Rich Menu 3-2", lineName: "NA 3-2", who: "คนขับ — ไม่มีลูกเรียนที่นี่", buttons: [{ id: "bus", label: "รอบรถวันนี้" }, { id: "admin", label: "คุยกับแอดมิน" }] },
}
export const RICH_MENU_ORDER: RichMenuKey[] = ["lead", "parent", "driverKids", "driverNoKids"]

/** which menu a person gets.
 *  - a driver (staff with the driver role): 3-1 when they also have a child studying here, else 3-2
 *  - anyone else: a Lead gets menu 1, a paying family gets menu 2 */
export function richMenuFor(p: { isDriver: boolean; isLead: boolean; childStudying: boolean }): RichMenuKey {
  if (p.isDriver) return p.childStudying ? "driverKids" : "driverNoKids"
  return p.isLead ? "lead" : "parent"
}

export const phoneDigits = (p?: string) => (p ?? "").replace(/\D/g, "")

/** a family is "a driver's family" when one of its guardians' phone numbers is a driver's phone number */
export function familyDriverPhones(family: { parents: { phone: string; altPhones?: string[] }[] }, driverPhones: Set<string>): boolean {
  return family.parents.some((p) => [p.phone, ...(p.altPhones ?? [])].some((x) => { const d = phoneDigits(x); return d.length >= 8 && driverPhones.has(d) }))
}
