import { describe, expect, it } from "vitest"
import { formEnabled, sourceUsage, usedCount, STANDARD_SOURCES } from "./forms"

describe("formEnabled", () => {
  it("unset = all on; a list = only those", () => {
    expect(formEnabled({}, "test")).toBe(true)
    expect(formEnabled({ enabledForms: ["trial"] }, "test")).toBe(false)
    expect(formEnabled({ enabledForms: ["trial"] }, "trial")).toBe(true)
    expect(formEnabled({ enabledForms: [] }, "exit")).toBe(false)
  })
})

describe("sourceUsage", () => {
  const fams = [
    { id: "f1", sources: ["facebook" as const], sourceLabels: ["ป้ายหน้าโรงเรียน"] },
    { id: "f2", sources: undefined, sourceLabels: ["facebook ", "ป้ายหน้าโรงเรียน"] },
    { id: "f3", sources: ["line" as const], sourceLabels: undefined },
  ]
  const stu = [{ familyId: "f1", branchId: "b1" }, { familyId: "f2", branchId: "b1" }, { familyId: "f3", branchId: "b2" }]
  it("counts families of the branch only, ignoring case, once per family", () => {
    const u = sourceUsage(fams, stu, "b1")
    expect(usedCount(u, "Facebook")).toBe(2)
    expect(usedCount(u, "ป้ายหน้าโรงเรียน")).toBe(2)
    expect(usedCount(u, "LINE OA")).toBe(0)
  })
  it("has the 7 standard channels", () => { expect(STANDARD_SOURCES).toHaveLength(7) })
})
