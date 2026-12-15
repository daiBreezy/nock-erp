import { describe, expect, it } from "vitest"
import type { Course, Klass } from "../types"
import { buildCatalog, catalogInterests, classWhen, classesOfCourse, filterCatalog, gradesLabel, groupCatalog, packageRequestText, priceLabel, requestText } from "./catalog"

const course = (id: string, o: Partial<Course> = {}) =>
  ({ id, branchId: "b", name: id, kind: "learning", format: "group", subjects: ["Math"], grades: ["P4"], unit: "month", duration: 1, price: 4000, courseFee: 0, active: true, ...o }) as Course
const klass = (id: string, o: Partial<Klass> = {}) =>
  ({ id, branchId: "b", name: id, subject: "Math", grades: ["P4"], kind: "learning", type: "group", courseId: null, teacherId: null, coTeacherIds: [], roomId: null, weekday: 6, start: "10:00", minutes: 90, startDate: "2026-10-01", active: true, studentIds: [], ...o }) as Klass

describe("course catalog (owner 2026-10-22)", () => {
  it("a course shows its linked classes; without links it borrows same subject / format / grade classes", () => {
    const ks = [klass("linked", { courseId: "c1" }), klass("same"), klass("other-grade", { grades: ["M1"] }), klass("single", { type: "single" }), klass("two", { subjects: ["Math", "Sci"] })]
    expect(classesOfCourse(course("c1"), ks)).toEqual(["linked"])
    expect(classesOfCourse(course("c2"), ks)).toEqual(["same"])
  })

  it("only active, on-sale learning courses of the branch; price includes the course fee", () => {
    const cs = [course("ok", { courseFee: 350 }), course("off", { active: false }), course("ended", { to: "2026-01-01" }), course("other", { branchId: "x" }), course("camp", { periodId: "p" } as Partial<Course>)]
    const r = buildCatalog(cs, [klass("k")], "b", "2026-10-22", () => "")
    expect(r.courses.map((c) => c.id)).toEqual(["ok"])
    expect(r.courses[0]).toMatchObject({ price: 4350, classIds: ["k"] })
    expect(r.classes[0].seatsLeft).toBeGreaterThan(0)
  })

  it("filters by grade and subject; labels", () => {
    const cs = buildCatalog([course("m"), course("s", { subjects: ["Sci"], grades: ["M1"] })], [], "b", "2026-10-22", () => "").courses
    expect(filterCatalog(cs, { grade: "M1" }).map((c) => c.id)).toEqual(["s"])
    expect(filterCatalog(cs, { subject: "Math" }).map((c) => c.id)).toEqual(["m"])
    expect(filterCatalog(cs, {})).toHaveLength(2)
    expect(priceLabel({ price: 4350, unit: "month", duration: 1 })).toBe("เริ่มต้น 4,350 บาท / เดือน")
    expect(priceLabel({ price: 6000, unit: "hour", duration: 10 })).toBe("เริ่มต้น 6,000 บาท / 10 ชม.")
    expect(classWhen({ weekday: 6, start: "10:00", minutes: 90 })).toBe("ทุก ส. 10:00–11:30")
    expect(requestText("trial", { name: "Math P4", weekday: 6, start: "10:00", minutes: 90 })).toBe("📅 ขอนัดทดลองเรียน: Math P4 · ทุก ส. 10:00–11:30")
  })
})

describe("Inbox calendar preview (owner 2026-10-22)", () => {
  it("ticked times → one Thai line per day, in order", async () => {
    const { freeTimesReply } = await import("./forms")
    const text = freeTimesReply("คณิต", [{ date: "2026-10-24", start: "13:00", end: "14:00" }, { date: "2026-10-24", start: "10:00", end: "11:00" }, { date: "2026-10-26", start: "16:00", end: "17:00" }])
    expect(text.split("\n")).toEqual(["ช่วงเวลาที่ว่างสำหรับวิชาคณิตค่ะ", "• ส. 24 ต.ค. 10:00–11:00, 13:00–14:00", "• จ. 26 ต.ค. 16:00–17:00", "สะดวกช่วงไหนแจ้งได้เลยนะคะ 😊"])
  })
})

describe("package request (owner 2026-12-08)", () => {
  const cat = (id: string, o: object) => ({ id, name: id, subjects: ["Math"], grades: ["P4"], format: "group" as const, unit: "month" as const, duration: 1, price: 1, classIds: [] as string[], ...o })
  it("one card per subject + grade + type; its packages monthly first, then hours by size", () => {
    const g = groupCatalog([cat("h48", { unit: "hour", duration: 48, classIds: ["k1"] }), cat("m", { classIds: ["k1", "k2"] }), cat("h24", { unit: "hour", duration: 24 }), cat("sci", { subjects: ["Sci"] }), cat("single", { format: "single" })])
    expect(g).toHaveLength(3)
    expect(g[0].packages.map((c) => c.id)).toEqual(["m", "h24", "h48"])
    expect(g[0].classIds).toEqual(["k1", "k2"])
  })
  it("grades on one short line", () => {
    expect(gradesLabel(["P4"])).toBe("P4")
    expect(gradesLabel(["P4", "P5", "P6", "M1"])).toBe("P4–M1")
  })
  it("the chat text lists the package and every day / time", () => {
    expect(packageRequestText({ name: "Math 48h" }, [{ name: "Math P4", weekday: 1, start: "16:30", minutes: 60 }, { name: "Math P4", weekday: 4, start: "17:30", minutes: 60 }])).toBe("📚 ส่งให้แอดมิน: Math 48h\n• ทุก จ. 16:30–17:30 · Math P4\n• ทุก พฤ. 17:30–18:30 · Math P4")
  })
  it("a request with several times shows as one line per time in the Lead panel, under the package", () => {
    const meta = { formKind: "catalog_request", subjects: ["Math"], grades: ["P4"], courseId: "c48", classId: "k1", classIds: ["k1", "k2"], classNames: ["A", "B"], whens: ["ทุก จ.", "ทุก พฤ."], className: "A", when: "x" }
    const r = catalogInterests([{ id: "m1", at: "2026-12-08T10:00:00Z", meta }], { classes: [], courses: [{ id: "c48", name: "Math 48h", grades: ["P4"] }] })
    expect(r.map((x) => [x.classId, x.course, x.when])).toEqual([["k1", "Math 48h", "ทุก จ."], ["k2", "Math 48h", "ทุก พฤ."]].sort((a, b) => 0))
  })
  it("every line has its OWN id — two times from one message never share a React key (the “Issues” badge)", () => {
    const meta = { formKind: "catalog_request", subjects: ["Math"], grades: ["P4"], courseId: "c48", classId: "k1", classIds: ["k1", "k2"], classNames: ["A", "B"], whens: ["ทุก จ.", "ทุก พฤ."], className: "A", when: "x" }
    const r = catalogInterests([{ id: "m1", at: "2026-12-08T10:00:00Z", meta }], { classes: [], courses: [{ id: "c48", name: "Math 48h", grades: ["P4"] }] })
    expect(new Set(r.map((x) => x.id)).size).toBe(r.length)
  })
})
