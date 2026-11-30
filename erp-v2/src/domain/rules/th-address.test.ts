import { describe, expect, it } from "vitest"
import { BANGKOK, CHONBURI, composeArea, groupProvince, isBangkok, matchName, normalizeProvince, orderProvinces, zipCandidates, type GeoRow } from "./th-address"

const all = ["ระยอง", "กระบี่", CHONBURI, "เชียงใหม่", BANGKOK, "กาญจนบุรี", "สงขลา"]
const rows: GeoRow[] = [
  { province: BANGKOK, district: "บางนา", subdistrict: "บางนาเหนือ", zipcode: "10260" },
  { province: BANGKOK, district: "บางนา", subdistrict: "บางนาใต้", zipcode: "10260" },
  { province: BANGKOK, district: "คลองเตย", subdistrict: "คลองตัน", zipcode: "10110" },
  { province: BANGKOK, district: "คลองเตย", subdistrict: "พระโขนง", zipcode: "10110" },
  { province: BANGKOK, district: "จตุจักร", subdistrict: "จตุจักร", zipcode: "10900" },
  { province: BANGKOK, district: "จตุจักร", subdistrict: "ลาดยาว", zipcode: "10900" },
  { province: BANGKOK, district: "ดอนเมือง", subdistrict: "สีกัน", zipcode: "10210" },
  { province: BANGKOK, district: "ดอนเมือง", subdistrict: "ดอนเมือง", zipcode: "10210" },
  { province: "สมุทรปราการ", district: "เมือง", subdistrict: "ปากน้ำ", zipcode: "10270" },
  { province: BANGKOK, district: "ราชเทวี", subdistrict: "ถนนพญาไท", zipcode: "10400" },
  { province: BANGKOK, district: "ราชเทวี", subdistrict: "ทุ่งพญาไท", zipcode: "10400" },
  { province: BANGKOK, district: "พญาไท", subdistrict: "สามเสนใน", zipcode: "10400" },
  { province: BANGKOK, district: "คลองสาน", subdistrict: "บางลำภูล่าง", zipcode: "10600" },
  { province: BANGKOK, district: "คลองสาน", subdistrict: "คลองต้นไทร", zipcode: "10600" },
  { province: BANGKOK, district: "ธนบุรี", subdistrict: "วัดกัลยาณ์", zipcode: "10600" },
  { province: BANGKOK, district: "ธนบุรี", subdistrict: "หิรัญรูจี", zipcode: "10600" },
  { province: BANGKOK, district: "หนองแขม", subdistrict: "หนองแขม", zipcode: "10160" },
  { province: BANGKOK, district: "หนองแขม", subdistrict: "หนองค้างพลู", zipcode: "10160" },
  { province: BANGKOK, district: "พระนคร", subdistrict: "พระบรมมหาราชวัง", zipcode: "10200" },
  { province: BANGKOK, district: "พระนคร", subdistrict: "วังบูรพาภิรมย์", zipcode: "10200" },
  { province: BANGKOK, district: "หลายรหัส", subdistrict: "ก", zipcode: "10001" },
  { province: BANGKOK, district: "หลายรหัส", subdistrict: "ข", zipcode: "10002" },
]

describe("address dropdowns (2026-11-30)", () => {
  it("Bangkok branch: Bangkok first, then Chonburi, then the rest A–Z", () => {
    expect(orderProvinces(all, "BKK")).toEqual([BANGKOK, CHONBURI, "กระบี่", "กาญจนบุรี", "เชียงใหม่", "ระยอง", "สงขลา"])
  })
  it("Chonburi branch: Chonburi first, then Bangkok", () => {
    expect(orderProvinces(all, "CBR").slice(0, 3)).toEqual([CHONBURI, BANGKOK, "กระบี่"])
  })
  it("another province's branch comes first, then Bangkok, Chonburi", () => {
    expect(orderProvinces(all, "ระยอง").slice(0, 4)).toEqual(["ระยอง", BANGKOK, CHONBURI, "กระบี่"])
  })
  it("no branch known: Bangkok first", () => {
    expect(orderProvinces(all)[0]).toBe(BANGKOK)
  })
  it("older spellings of a province are the same province", () => {
    expect(normalizeProvince("กรุงเทพฯ")).toBe(BANGKOK)
    expect(normalizeProvince("จังหวัดชลบุรี")).toBe(CHONBURI)
    expect(normalizeProvince(" Bangkok ")).toBe(BANGKOK)
    expect(isBangkok("กทม.")).toBe(true)
    expect(isBangkok("ชลบุรี")).toBe(false)
  })
  it("groups one province into districts (A–Z) with their sub-districts", () => {
    const g = groupProvince(rows, BANGKOK)
    expect(g.map((d) => d.name).slice(0, 3)).toEqual(["คลองเตย", "คลองสาน", "จตุจักร"])
    expect(g.find((d) => d.name === "บางนา")!.subs).toEqual([{ name: "บางนาใต้", zip: "10260" }, { name: "บางนาเหนือ", zip: "10260" }]) // Thai order ignores the leading vowel: ใต้ (ต) before เหนือ (ห)
    expect(groupProvince(rows, "สมุทรปราการ")).toHaveLength(1)
  })
  it("post code: a sub-district gives its own; a district gives all of its codes (several = a dropdown)", () => {
    const g = groupProvince(rows, BANGKOK)
    expect(zipCandidates(g, "บางนา", "บางนาเหนือ")).toEqual(["10260"])
    expect(zipCandidates(g, "บางนา")).toEqual(["10260"])
    expect(zipCandidates(g, "หลายรหัส")).toEqual(["10001", "10002"])
    expect(zipCandidates(g, "หลายรหัส", "ข")).toEqual(["10002"])
    expect(zipCandidates(g, "ไม่มี")).toEqual([])
  })
  it("the one-line area is in the words of the place", () => {
    expect(composeArea(BANGKOK, "บางนา", "บางนาเหนือ")).toBe("แขวงบางนาเหนือ เขตบางนา")
    expect(composeArea(CHONBURI, "ศรีราชา", "บางพระ")).toBe("ตำบลบางพระ อำเภอศรีราชา")
    expect(composeArea(BANGKOK, "บางนา")).toBe("เขตบางนา")
    expect(composeArea(BANGKOK)).toBe("")
  })
  it("a name from a map or an older record finds its place in the list", () => {
    const list = ["บางนา", "คลองเตย", "ศรีราชา"]
    expect(matchName(list, "เขตบางนา")).toBe("บางนา")
    expect(matchName(list, "อ.ศรีราชา")).toBe("ศรีราชา")
    expect(matchName(list, "คลองเตย")).toBe("คลองเตย")
    expect(matchName(list, "ที่อื่น")).toBeUndefined()
    expect(matchName(list, "")).toBeUndefined()
  })
})
