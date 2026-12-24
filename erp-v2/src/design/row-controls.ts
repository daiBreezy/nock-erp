// The size of a control standing in a list row (owner 2026-12-24): linked = the size its page asks for; unlinked = the size chosen
// here for every row of that kind and row size. Written as CSS for the slot, so no page has to pass a size.
export const CONTROL_SIZES = {
  switch: ["xs", "s"],
  checkbox: ["xs", "s"],
  radio: ["xs", "s"],
  button: ["xs", "s", "m"],
} as const
export type RowControl = keyof typeof CONTROL_SIZES
export const CONTROL_NAME: Record<RowControl, string> = { switch: "Switch", checkbox: "Checkbox", radio: "Radio", button: "Button Icon" }
export const CONTROL_PX: Record<RowControl, Record<string, string>> = {
  switch: { xs: "36 × 20", s: "52 × 32" },
  checkbox: { xs: "16", s: "20" },
  radio: { xs: "16", s: "20" },
  button: { xs: "24", s: "40", m: "56" },
}

/** min and max too: the check mark's size is `!important` in a layer, which no other width can beat */
const box = (v: string) => `width:${v};height:${v};min-width:${v};min-height:${v};max-width:${v};max-height:${v}`
const tap = (w: string, h = w) => `width:${w};height:${h}`
/** [selector inside the row, declarations] */
function parts(control: RowControl, size: string): [string, string][] {
  const small = size === "xs"
  if (control === "switch") return [
    ["[data-slot=switch]", small ? "width:2.25rem;height:1.25rem" : "width:3.25rem;height:2rem"],
    ["[data-slot=switch]::after", tap(`max(var(--switch-tap-${size}), calc(100% + 4px))`, `var(--switch-tap-${size})`)],
    ["[data-slot=switch-thumb]", `${box(small ? "1rem" : "1.5rem")};translate:${small ? "0" : "0.125rem"} 0`],
    ["[data-slot=switch][data-checked] [data-slot=switch-thumb]", `translate:${small ? "1rem" : "1.375rem"} 0`],
  ]
  if (control === "checkbox") return [
    ["[data-slot=checkbox]", `${box(small ? "1rem" : "1.25rem")};border-radius:${small ? "5px" : "6px"}`],
    ["[data-slot=checkbox]::after", tap(`var(--check-tap-${size})`)],
    ["[data-slot=checkbox] svg", box(small ? "0.875rem" : "1.125rem")],
  ]
  if (control === "radio") return [
    ["[data-slot=radio-group-item]", box(small ? "1rem" : "1.25rem")],
    ["[data-slot=radio-group-item]::after", tap(`var(--check-tap-${size})`)],
    ["[data-slot=radio-group-indicator] > span", box(small ? "0.5rem" : "0.625rem")],
  ]
  return [
    ["[data-slot=button][data-size^=icon]", box(`var(--button-icon-h-${size})`)],
    ["[data-slot=button][data-size^=icon] svg", `${box(`var(--button-icon-glyph-${size})`)};margin:calc((var(--button-icon-area-icon-${size}) - var(--button-icon-glyph-${size})) / 2)`],
  ]
}
const revert = (decls: string) => decls.split(";").map((d) => `${d.split(":")[0]}:revert-layer`).join(";")
/** the rules for one row selector; `back` = a saved choice linked again, shown before it is saved */
export const controlRules = (row: string, control: RowControl, size: string, back = false) =>
  parts(control, size).map(([sel, decls]) => `${row} ${sel} { ${back ? revert(decls) : decls}; }`).join("\n")
