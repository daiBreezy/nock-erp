import { describe, expect, it } from "vitest"
import { visitMessage } from "./messages"

const item = { nickname: "ต้น", picks: [{ subject: "คณิต", date: "2026-12-15", start: "13:00", minutes: 60 }] }

describe("visitMessage — Test / Trial decision text (owner 2026-12-15)", () => {
  it("NockAcademy gets Thai, with date, time range and the brand + branch sign-off", () => {
    const t = visitMessage("nockacademy", "booked", "test", [item], { name: "ทองหล่อ" })
    expect(t).toContain("ยืนยันการนัดสอบวัดระดับ")
    expect(t).toContain("เวลา : 13:00–14:00")
    expect(t.split("\n").at(-1)).toMatch(/^— Nockacademy /)
    expect(t).not.toMatch(/[ぁ-んァ-ン]/)
  })
  it("Liclass gets Japanese only", () => {
    const t = visitMessage("liclass", "cancelled", "trial", [item], { name: "ทองหล่อ" })
    expect(t).toContain("キャンセル")
    expect(t.split("\n").at(-1)).toMatch(/^— Liclass /)
    expect(t).not.toMatch(/[฀-๿]/)
  })
  it("several children = one block each in the same message", () => {
    const t = visitMessage("nockacademy", "booked", "trial", [item, { ...item, nickname: "น้อง" }], { name: "ทองหล่อ" })
    expect(t.match(/นักเรียน :/g)).toHaveLength(2)
  })
  it("Liclass (team note): the course name replaces the subject and the bus the parent asked for is listed after the time", () => {
    const t = visitMessage("liclass", "booked", "test", [{ ...item, bus: "both", picks: [{ ...item.picks[0], course: "中3 3科+実英セット" }] }], { name: "ทองหล่อ" })
    const lines = t.split("\n")
    expect(lines).toContain("コース : 中3 3科+実英セット")
    expect(t).not.toContain("科目")
    expect(lines[lines.indexOf("時間 : 13:00–14:00") + 1]).toBe("バス : お迎え・お送り")
  })
  it("Liclass always has the コース and バス lines — no known course shows the subject there, no bus choice shows \"-\"", () => {
    const t = visitMessage("liclass", "booked", "test", [item], { name: "ทองหล่อ" })
    expect(t).toContain("コース : 数学")
    expect(t).toContain("バス : -")
    expect(t).not.toContain("科目")
  })
  it("NockAcademy keeps the subject and never shows the bus line", () => {
    const t = visitMessage("nockacademy", "booked", "test", [{ ...item, bus: "both", picks: [{ ...item.picks[0], course: "คณิต ป.5 24 ชม." }] }], { name: "ทองหล่อ" })
    expect(t).toContain("วิชา : คณิต")
    expect(t).not.toContain("Bus")
  })
})
