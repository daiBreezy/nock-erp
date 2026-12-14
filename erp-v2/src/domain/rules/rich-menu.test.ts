import { describe, expect, it } from "vitest"
import { familyDriverPhones, phoneDigits, RICH_MENU, RICH_MENU_ORDER, richMenuFor } from "./rich-menu"

describe("richMenuFor", () => {
  it("a Lead gets menu 1", () => {
    expect(richMenuFor({ isDriver: false, isLead: true, childStudying: false })).toBe("lead")
  })
  it("a paying family gets menu 2 (bus or not — rides are asked inside the app)", () => {
    expect(richMenuFor({ isDriver: false, isLead: false, childStudying: true })).toBe("parent")
    expect(richMenuFor({ isDriver: false, isLead: false, childStudying: false })).toBe("parent")
  })
  it("a driver with a child studying here → 3-1", () => {
    expect(richMenuFor({ isDriver: true, isLead: false, childStudying: true })).toBe("driverKids")
  })
  it("a driver with no child here → 3-2, even when their family is only a Lead", () => {
    expect(richMenuFor({ isDriver: true, isLead: false, childStudying: false })).toBe("driverNoKids")
    expect(richMenuFor({ isDriver: true, isLead: true, childStudying: false })).toBe("driverNoKids")
  })
  it("every menu ends with the admin chat button", () => {
    for (const k of RICH_MENU_ORDER) expect(RICH_MENU[k].buttons.at(-1)?.id).toBe("admin")
  })
})

describe("familyDriverPhones", () => {
  const drivers = new Set([phoneDigits("081-234-5678")])
  it("matches a guardian phone to a driver phone, ignoring dashes and spaces", () => {
    expect(familyDriverPhones({ parents: [{ phone: "0812345678" }] }, drivers)).toBe(true)
    expect(familyDriverPhones({ parents: [{ phone: "080 000 0000", altPhones: ["081 234 5678"] }] }, drivers)).toBe(true)
  })
  it("no match, or a too-short number, is not a driver's family", () => {
    expect(familyDriverPhones({ parents: [{ phone: "0899999999" }] }, drivers)).toBe(false)
    expect(familyDriverPhones({ parents: [{ phone: "123" }] }, new Set(["123"]))).toBe(false)
  })
})
