import { describe, expect, it } from "vitest"
import { buttonVariants } from "@/components/ui/button"
import { changesIn, heldRule } from "./state-show"

describe("states held still", () => {
  it("swaps the state for the attribute, not the class name or the media query", () => {
    expect(heldRule(".hover\\:bg-x { &:hover { @media (hover:hover) { color: red } } }")).toBe(".hover\\:bg-x { &[data-show~=\"hover\"] { @media (hover:hover) { color: red } } }")
    expect(heldRule(".dark\\:hover\\:x:hover { color: red }")).toBe(".dark\\:hover\\:x[data-show~=\"hover\"] { color: red }")
    expect(heldRule(".focus-visible\\:x:focus-visible{}")).toBe(".focus-visible\\:x[data-show~=\"focus-visible\"]{}")
    expect(heldRule(".x:focus { color: red }")).toBe(".x[data-show~=\"focus\"] { color: red }")
    expect(heldRule(".x:focus-within { color: red }")).toBeNull()
  })
  it("says what a state changes, from the button's own classes", () => {
    const tonal = buttonVariants({ variant: "tonal" })
    expect(changesIn("a hover:bg-primary/80 dark:hover:bg-muted/50", "hover", false)).toEqual([{ what: "bg", name: "Primary", amount: 80 }])
    expect(changesIn("a hover:bg-primary/80 dark:hover:bg-muted/50", "hover", true)[0].amount).toBe(50)
    expect(changesIn(tonal, "active", false)).toEqual([{ what: "down" }])
    expect(changesIn(tonal, "disabled", false)).toEqual([{ what: "fade", amount: 50 }])
    expect(changesIn(tonal, "focus-visible", false).map((c) => c.what)).toContain("ring")
  })
})
