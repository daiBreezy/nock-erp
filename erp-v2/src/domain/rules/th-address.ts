/**
 * owner 2026-11-30 — the address block is dropdowns: province → district (เขต / อำเภอ) → sub-district (แขวง / ตำบล) → post code.
 * The data is the 77 provinces / 928 districts / 7,436 sub-districts of Thailand (MIT, `@riz007/thai-address-data`, served by
 * /api/geo/th so the parent's page never carries it). Everything here is pure: ordering, post-code lookup, matching names.
 */
export interface GeoSub { name: string; zip: string }
export interface GeoDistrict { name: string; subs: GeoSub[] }
export interface GeoRow { province: string; district: string; subdistrict: string; zipcode: string }

export const BANGKOK = "กรุงเทพมหานคร"
export const CHONBURI = "ชลบุรี"
/** the branch's province code (Branch.province) → its Thai name; more codes later */
export const PROVINCE_OF_CODE: Record<string, string> = { BKK: BANGKOK, CBR: CHONBURI }
/** the other way round (owner 2026-12-08): the branch's province code comes from the province chosen in its location, never typed. Undefined = no code in the system yet */
export const provinceCodeOf = (name: string | undefined | null): string | undefined => Object.entries(PROVINCE_OF_CODE).find(([, n]) => n === normalizeProvince(name))?.[0]

/** "จังหวัดชลบุรี" / "กรุงเทพฯ" / "Bangkok" / "กทม." → the name used in the data */
export function normalizeProvince(name: string | undefined | null): string {
  const s = (name ?? "").trim().replace(/^(จังหวัด|จ\.)\s*/, "")
  if (!s) return ""
  if (/^(กรุงเทพ|กทม|bangkok)/i.test(s)) return BANGKOK
  if (/^(chon\s?buri)/i.test(s)) return CHONBURI
  return s
}

/**
 * Province list order: the branch's own province first, then Bangkok, then Chonburi, then the rest A–Z (Thai alphabet).
 * Bangkok branch → กรุงเทพ · ชลบุรี · … · Chonburi branch → ชลบุรี · กรุงเทพ · … · any other branch → its province · กรุงเทพ · ชลบุรี · …
 */
export function orderProvinces(all: string[], branchProvince?: string): string[] {
  const own = normalizeProvince(PROVINCE_OF_CODE[branchProvince ?? ""] ?? branchProvince)
  const top = [...new Set([own || BANGKOK, BANGKOK, CHONBURI])].filter((p) => all.includes(p))
  const rest = all.filter((p) => !top.includes(p)).sort((a, b) => a.localeCompare(b, "th"))
  return [...top, ...rest]
}

/** the rows of one province → its districts (A–Z) with their sub-districts (A–Z) and post code */
export function groupProvince(rows: GeoRow[], province: string): GeoDistrict[] {
  const by = new Map<string, GeoSub[]>()
  for (const r of rows) {
    if (r.province !== province) continue
    by.set(r.district, [...(by.get(r.district) ?? []), { name: r.subdistrict, zip: r.zipcode }])
  }
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b, "th")).map(([name, subs]) => ({ name, subs: subs.sort((a, b) => a.name.localeCompare(b.name, "th")) }))
}

/** Bangkok calls them เขต / แขวง, every other province อำเภอ / ตำบล */
export const isBangkok = (province: string) => normalizeProvince(province) === BANGKOK

/** the post codes that fit what is picked so far: a sub-district gives its own (one), a district gives all of its (often several) */
export function zipCandidates(districts: GeoDistrict[], district: string, sub?: string): string[] {
  const d = districts.find((x) => x.name === district)
  if (!d) return []
  const subs = sub ? d.subs.filter((s) => s.name === sub) : d.subs
  return [...new Set(subs.map((s) => s.zip))].sort()
}

/** the one-line area that invoices / the driver sheet read, in the words of the place: "แขวงบางนาเหนือ เขตบางนา" / "ตำบลบางพระ อำเภอศรีราชา" */
export function composeArea(province: string, district?: string, sub?: string): string {
  const bkk = isBangkok(province)
  return [sub ? `${bkk ? "แขวง" : "ตำบล"}${sub}` : "", district ? `${bkk ? "เขต" : "อำเภอ"}${district}` : ""].filter(Boolean).join(" ")
}

const PREFIX = /^(เขต|อำเภอ|อ\.|แขวง|ตำบล|ต\.|เทศบาล(นคร|เมือง|ตำบล)?|อบต\.?)\s*/

/** a place name from a map / an older record ("เขตบางนา", "อ.ศรีราชา") → the name in the list, if it is there */
export function matchName(list: string[], raw: string | undefined | null): string | undefined {
  const s = (raw ?? "").trim().replace(PREFIX, "").trim()
  if (!s) return undefined
  return list.find((x) => x === s) ?? list.find((x) => x.startsWith(s) || s.startsWith(x))
}
