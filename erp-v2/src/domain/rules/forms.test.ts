import { describe, expect, it } from "vitest"
import { formEnabled } from "./forms"

describe("formEnabled", () => {
  it("unset = all on; a list = only those", () => {
    expect(formEnabled({}, "test")).toBe(true)
    expect(formEnabled({ enabledForms: ["trial"] }, "test")).toBe(false)
    expect(formEnabled({ enabledForms: ["trial"] }, "trial")).toBe(true)
    expect(formEnabled({ enabledForms: [] }, "exit")).toBe(false)
  })
})
