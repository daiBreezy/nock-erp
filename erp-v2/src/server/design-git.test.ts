import { describe, expect, it } from "vitest"
import { DESIGN_FILE, parseVersions } from "./design-git"

const rec = (sha: string, at: string, subject: string, trailers: string) => `${sha}\x1f${at}\x1f${subject}\x1f${trailers}\x1e\n`

describe("Design System versions (one per Confirm Change)", () => {
  it("groups the commits of one Confirm Change and numbers the oldest 1", () => {
    const log = rec("c3", "2026-12-25T10:00:00+07:00", "design(erp-v2): กลับไปเวอร์ชัน 1 จาก /kit", "Design-Kit: ccc\nDesign-Kit-Restore: 1")
      + rec("b2", "2026-12-25T09:00:01+07:00", "design(erp-v2): Confirm Change จาก /kit — button", "Design-Kit: bbb")
      + rec("b1", "2026-12-25T09:00:00+07:00", "design(erp-v2): Confirm Change จาก /kit — button-h-s", "Design-Kit: bbb")
      + rec("a1", "2026-12-24T09:00:00+07:00", "design(erp-v2): Confirm Change จาก /kit — primary", "Design-Kit: aaa")
    const v = parseVersions(log)
    expect(v.map((x) => [x.n, x.id, x.shas])).toEqual([[3, "ccc", ["c3"]], [2, "bbb", ["b2", "b1"]], [1, "aaa", ["a1"]]])
    expect(v[0].restoreOf).toBe(1)
  })
  it("ignores commits without the trailer", () => {
    expect(parseVersions(rec("x", "2026-12-25T09:00:00+07:00", "feat: other", ""))).toEqual([])
  })
  it("only commits the files /kit writes", () => {
    expect(["app/globals.css", "components/ui/button.tsx", "components/app/list-row.tsx"].every((f) => DESIGN_FILE.test(f))).toBe(true)
    expect(["app/page.tsx", "../package.json", "components/ui/../../x.tsx", "store/store.ts"].some((f) => DESIGN_FILE.test(f))).toBe(false)
  })
})

describe("going back to a version, token by token", () => {
  it("puts back only the tokens /kit changed after it", async () => {
    const { changedTokens, restoreEdits } = await import("./design-git")
    const t = (light: Record<string, string>, over: Record<string, string> = {}) => ({ light, dark: {}, theme: {}, over })
    const v1 = t({ "button-h-s": "2.5rem", "button-h-m": "3.5rem" })
    const v2 = t({ "button-h-s": "3rem", "button-h-m": "3.5rem" }, { "row-h-xs@switch": "2.5rem" })
    const now = t({ "button-h-s": "3rem", "button-h-m": "4rem" }, { "row-h-xs@switch": "2.5rem" }) // button-h-m: other work since
    const edits = restoreEdits(changedTokens(v1, v2), v1, now)
    expect(edits).toEqual([{ name: "button-h-s", mode: "light", value: "2.5rem" }, { name: "row-h-xs@switch", mode: "light", value: "" }])
  })
})
