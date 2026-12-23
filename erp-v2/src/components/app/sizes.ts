/**
 * THE size ladder — every height in the app comes from this file (owner 2026-12-23).
 * Three families, each with its own numbers (px), all on a phone (< sm); from sm up buttons / rows keep their desktop heights.
 *
 *   BUTTON  xs 32 · s 40 · m 56                (tap area 48 on xs / s; L/XL removed 2026-12-23)
 *   ROW     s 48 · m 56         menu list rows (list-row.tsx: listItemClass / listRowClass)
 *   FIELD   s 40 (one size)                    select / stepper / search / chip / dropdown trigger (+ 48 tap area, like a button)
 *
 * Tailwind needs whole class names, so the classes are written out below and `sizes.test.ts` checks every one against the px.
 * To change a size: edit the px AND its class here — nothing else in the app holds a height for these families.
 */
export const SIZE_PX = {
  button: { xs: 32, s: 40, m: 56 }, // one height at every width; xs / s also carry a 48px tap area (button.tsx)
  row: { s: 48, m: 56 },
  field: { s: 40 }, // one size: body 40 + a 48 tap area (same logic as a button) — there is no 56 field
} as const

/** button height / square side (Tailwind v4: 1 unit = 4px) */
export const BUTTON_H = { xs: "h-8", s: "h-10", m: "h-14" } as const
export const BUTTON_SQ = { xs: "size-8", s: "size-10", m: "size-14" } as const
/** the invisible tap area around an xs / s button */
export const TAP_AREA_PX = 48

/** list row height — all widths / phone only (a popover row stays compact on desktop) */
export const ROW_H = { s: "h-12", m: "h-14" } as const
export const ROW_H_PHONE = { s: "max-sm:h-12", m: "max-sm:h-14" } as const

/** field height — one height at every width (owner 2026-12-23: "Body 40 · Tap area 48", the same logic as a button) */
export const FIELD_H = { s: "h-10" } as const
/**
 * The invisible 48px tap area of a 40px control that has a 1px border (chip, select trigger, stepper arrows): extends up / down only,
 * so it never eats the neighbours' clicks. Add to the element itself.
 */
export const TAP_Y = "relative after:absolute after:content-[''] after:-inset-y-1.25 after:inset-x-0"

/**
 * Corner radius from size — Apple's rule (owner 2026-12-23): radius = short side × 22.37%, kept inside 12–28px.
 Cards (rounded-card / rounded-card-sm in globals.css) are the users; the numbers there are written out for Tailwind.
 */
export const RADIUS_RATIO = 0.2237
export const RADIUS_MIN = 12
export const RADIUS_MAX = 28
export function radiusFor(shortSide: number) {
  return Math.min(RADIUS_MAX, Math.max(RADIUS_MIN, Math.round(shortSide * RADIUS_RATIO)))
}
