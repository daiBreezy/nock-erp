import { describe, expect, it } from "vitest"
import { classInk, fromState, spaceName, splitAlpha, typeName } from "./inspect"

const STEP = (step: string) => ({ sm: 14, xs: 12 })[step] ?? 0

describe("/kit inspector", () => {
  it("reads the colour a class list asks for", () => {
    const outline = "border border-border bg-background hover:bg-muted text-sm hover:text-foreground dark:bg-transparent dark:hover:bg-input/30"
    expect(classInk(outline, "bg", "")).toEqual({ name: "background", alpha: 1 })
    expect(classInk(outline, "bg", "hover:")).toEqual({ name: "muted", alpha: 1 })
    expect(classInk(outline, "bg", "hover:", true)).toEqual({ name: "input", alpha: 0.3 })
    expect(classInk(outline, "text", "")).toBeNull()
    expect(classInk("bg-input/50 bg-clip-border", "bg", "")).toEqual({ name: "input", alpha: 0.5 }) // where the fill stops is not a colour
    expect(classInk("bg-primary/10 bg-clip-padding text-2xs text-center", "bg", "")).toEqual({ name: "primary", alpha: 0.1 })
    expect(classInk("bg-sky-100", "bg", "")?.name).toBe("sky-100")
    expect(classInk("hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]", "bg", "hover:")?.raw).toBe("color-mix(in oklch,var(--secondary),var(--foreground) 5%)")
  })
  it("knows a colour that comes from being selected", () => {
    const chip = (pressed: string) => ({ getAttribute: (n: string) => (n === "class" ? "text-muted-foreground aria-pressed:text-primary" : n === "aria-pressed" ? pressed : null) })
    expect([fromState(chip("true"), "text"), fromState(chip("false"), "text"), fromState(chip("true"), "bg")]).toEqual([true, false, false])
  })
  it("splits the alpha off a computed colour", () => {
    expect(splitAlpha("rgba(0, 0, 0, 0)").alpha).toBe(0)
    expect(splitAlpha("oklab(0.5 0.1 -0.1 / 0.1)")).toEqual({ solid: "oklab(0.5 0.1 -0.1)", alpha: 0.1 })
    expect(splitAlpha("lab(11.84 0 0)")).toEqual({ solid: "lab(11.84 0 0)", alpha: 1 })
  })
  it("names sizes that are on the scale", () => {
    expect([spaceName(12), spaceName(6), spaceName(0), spaceName(5)]).toEqual(["space-3", "space-1.5", null, null])
    expect([typeName(14, 500, STEP), typeName(13, 400, STEP)]).toEqual(["label", null])
  })
})
