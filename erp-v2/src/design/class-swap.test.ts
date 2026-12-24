import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { buttonVariants } from "@/components/ui/button"
import { EDITABLE_COLOURS } from "@/data/design-system"
import { applySwaps, classFor, findLiteral, swapCss, swapFor, type InkSource, alphaOf, isAbout, sameChoice, withAlpha } from "./class-swap"

const text = readFileSync(join(process.cwd(), "src/components/ui/button.tsx"), "utf8")
const files = [{ file: "components/ui/button.tsx", text }]
const TOKENS = new Set(EDITABLE_COLOURS.map((c) => c.name))
const ghost = (target: string | null, prop: InkSource["prop"]): InkSource => ({ classes: buttonVariants({ variant: "ghost" }), target, prop, variant: "ghost", comps: ["Button"] })

describe("choosing another colour for a part", () => {
  it("finds the variant that asks for the colour and changes only that", () => {
    const src = ghost("hover:bg-muted", "bg"), found = findLiteral(files, src)!
    expect(found.literal).toContain("hover:bg-muted")
    const swap = swapFor(found, src, "info-soft")
    const next = applySwaps(text, [swap], TOKENS)
    expect(next).toContain(`"${found.literal.replace("hover:bg-muted", "hover:bg-info-soft")}"`)
    expect(next.length - text.length).toBe("info-soft".length - "muted".length)
  })
  it("adds a class when the colour is only inherited, and takes both changes of one string", () => {
    const icon = ghost(null, "text"), hover = ghost("hover:bg-muted", "bg")
    const a = swapFor(findLiteral(files, icon)!, icon, "primary"), b = swapFor(findLiteral(files, hover)!, hover, "info-soft")
    expect(a.literal).toBe(b.literal)
    expect(applySwaps(text, [a, b], TOKENS)).toMatch(/hover:bg-info-soft [^"]* text-primary"/)
  })
  it("keeps the see-through amount and the mode", () => {
    expect(classFor({ target: "dark:hover:bg-muted/50", prop: "bg" }, "info")).toBe("dark:hover:bg-info/50")
    expect(classFor({ target: "hover:bg-[color-mix(in_oklch,var(--a),var(--b)_5%)]", prop: "bg" }, "info")).toBe("hover:bg-info")
  })
  it("refuses when two places fit or the value is not a colour of the app", () => {
    expect(findLiteral([{ file: "a", text: '"p-2 text-info" "m-2 text-info"' }], { classes: "p-2 m-2 text-info", target: "text-info", prop: "text", variant: null, comps: [] })).toBeNull()
    expect(() => applySwaps('"text-info"', [{ literal: "text-info", from: "text-info", to: 'text-x"; evil' }], TOKENS)).toThrow()
  })
  it("shows it before saving without beating hover", () => {
    const src = ghost("hover:bg-muted", "bg")
    expect(swapCss([swapFor(findLiteral(files, src)!, src, "info")], "[data-kit-try]")).toMatch(/^@layer utilities\{:where\(\[data-kit-try\]\) \[data-variant="ghost"\][^{]*:hover\{background-color:var\(--info\)\}\}$/)
  })
  it("gives another corner, text or icon size, and keeps the spaces of a string that is joined to another", () => {
    const button = (target: string, prop: InkSource["prop"]): InkSource => ({ classes: buttonVariants({ size: "xs" }), target, prop, variant: null, comps: ["Button"] })
    const corner = button("rounded-(--button-radius)", "radius"), words = button("text-sm", "type"), icon = button("[&_svg:not([class*='size-'])]:size-(--button-icon)", "icon")
    const swaps = [swapFor(findLiteral(files, corner)!, corner, "xl"), swapFor(findLiteral(files, icon)!, icon, "4")]
    expect(swaps.map((s) => s.to)).toEqual(["rounded-xl", "[&_svg:not([class*='size-'])]:size-4"])
    expect(swapCss(swaps)).toContain("svg:not([class*='size-']){width:1rem;height:1rem}")
    expect(applySwaps(text, swaps, TOKENS)).toContain("rounded-xl")
    const spaced = applySwaps('A + " gap-1 text-sm " + B', [{ literal: " gap-1 text-sm ", from: "text-sm", to: "text-xs" }], TOKENS)
    expect(spaced).toBe('A + " gap-1 text-xs " + B')
    expect(findLiteral(files, words)?.literal).toContain("text-sm")
    expect(() => applySwaps('"text-sm"', [{ literal: "text-sm", from: "text-sm", to: "text-[99px]" }], TOKENS)).toThrow()
  })
})

describe("how see-through a chosen colour is", () => {
  const src = { classes: "bg-primary-soft hover:bg-primary/15", target: "hover:bg-primary/15", prop: "bg" as const, variant: null, comps: [] }
  const picked = swapFor({ file: "x.tsx", literal: src.classes }, src, "secondary")
  it("keeps the amount of the class it stands for", () => expect(picked.to).toBe("hover:bg-secondary/15"))
  it("can be another amount, and is still the choice for that class", () => {
    const half = withAlpha(picked, 50)
    expect([half.to, withAlpha(half, 100).to, alphaOf(half.to)]).toEqual(["hover:bg-secondary/50", "hover:bg-secondary", 50])
    expect([isAbout(half, src), sameChoice(half), isAbout(withAlpha(picked, 100), src)]).toEqual([true, true, true])
  })
})
