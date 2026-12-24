import { describe, expect, it } from "vitest"
import { applyVariants, choicesFor, retag, type Part } from "./variant"
import { findTag } from "./variant-find"

const part = (p: Partial<Part>): Part => ({ kind: "Button", was: "group/button h-(--button-h-s) ml-auto shrink-0", label: "Columns", props: { size: "s", variant: "ghost" }, ...p })
const code = `const A = () => <><Button variant="ghost" aria-label="Columns" className="ml-auto shrink-0" onClick={() => go("x")}>c</Button><Button variant="ghost">Close</Button></>`

describe("choosing another variant on /kit", () => {
  it("changes a prop, or adds it when the tag relied on the default", () => {
    expect(retag('<Button variant="ghost">', "Button", { size: "xs", variant: "tonal" })).toBe('<Button size="xs" variant="tonal">')
    expect(() => retag("<Button>", "Button", { size: 'xs" onClick="' })).toThrow()
  })
  it("finds the one tag, and leaves what the example writes itself alone", () => {
    const found = findTag([{ file: "a.tsx", text: code }], "", part({}))
    expect(found?.tag).toContain('aria-label="Columns"')
    expect(applyVariants(code, [{ kind: "Button", tag: found!.tag, props: { size: "xs" } }])).toContain('<Button size="xs" variant="ghost" aria-label="Columns"')
    expect(findTag([{ file: "a.tsx", text: code }], code, part({}))).toBeNull()
    expect(findTag([{ file: "a.tsx", text: code }], "", part({ label: "Other", was: "" }))).toBeNull()
  })
  it("an icon button stays an icon button", () => {
    expect(choicesFor(part({ props: { size: "icon-s", variant: "ghost" } }))[0].options).toEqual(["icon-xs", "icon-s", "icon-m"])
    expect(choicesFor(part({ props: { size: "inline", variant: "ghost" } })).map((c) => c.prop)).toEqual(["variant"])
  })
})
