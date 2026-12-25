/**
 * THE size ladder — every height in the app comes from this file (owner 2026-12-23).
 * Three families, each with its own numbers (px), all on a phone (< sm); from sm up buttons / rows keep their desktop heights.
 *
 *   BUTTON  --button-h-xs / -s / -m in globals.css, changed on /kit › Button (tap area 48 on xs / s; L/XL removed 2026-12-23)
 *   ROW     --row-h-xs / -s / -m in globals.css, changed on /kit › ListRow         menu list rows (list-row.tsx: listItemClass / listRowClass)
 *   FIELD   the same height as button s               select / stepper / search / chip / dropdown trigger (+ 48 tap area, like a button)
 *
 * Tailwind needs whole class names, so the classes are written out below; the numbers live in globals.css only.
 */

/** button height / square side */
export const BUTTON_H = { xs: "h-(--button-h-xs)", s: "h-(--button-h-s)", m: "h-(--button-h-m)" } as const
/** icon button side — its own numbers, so changing one never moves the buttons with words (owner 2026-12-24) */
export const ICON_SQ = { xs: "size-(--button-icon-h-xs)", s: "size-(--button-icon-h-s)", m: "size-(--button-icon-h-m)" } as const
/** the invisible tap area around an xs / s button */
export const TAP_AREA_PX = 48
/** the small icon button for tight places (inside a chip / field / table head): body 24, icon 16 */
export const ICON_XS_PX = { body: 24, icon: 16 } as const

/** list row height — all widths / phone only (a popover row stays compact on desktop) */
export const ROW_H = { xs: "h-(--row-h-xs)", s: "h-(--row-h-s)", m: "h-(--row-h-m)", media: "h-(--row-h-media)", "media-xs": "h-(--row-h-media-xs)", "media-m": "h-(--row-h-media-m)" } as const
export const ROW_H_PHONE = { xs: "max-sm:h-(--row-h-xs)", s: "max-sm:h-(--row-h-s)", m: "max-sm:h-(--row-h-m)", media: "max-sm:h-(--row-h-media)", "media-xs": "max-sm:h-(--row-h-media-xs)", "media-m": "max-sm:h-(--row-h-media-m)" } as const

/** field height — one height at every width (owner 2026-12-23: "Body 40 · Tap area 48", the same logic as a button). Inputs have s only; a select also comes in xs and m (owner 2026-12-24) */
export const FIELD_H = BUTTON_H
/**
 * The invisible 48px tap area of a 40px control that has a 1px border (chip, select trigger, stepper arrows): extends up / down only,
 * so it never eats the neighbours' clicks. Add to the element itself.
 */
export const TAP_Y = "relative after:absolute after:content-[''] after:inset-y-[min(0px,calc((100%-3rem)/2))] after:inset-x-0"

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

/** (owner 2026-12-25) a field or a picker takes Button's numbers, size for size: height (BUTTON_H) · side padding · gap and text · icon drawing */
export type FieldSize = "xs" | "s" | "m"
export const FIELD_PAD = { xs: "pl-(--button-pl-xs) pr-(--button-pr-xs)", s: "pl-(--button-pl-s) pr-(--button-pr-s)", m: "pl-(--button-pl-m) pr-(--button-pr-m)" } as const
/** the same with an icon in front: that side is 4 narrower */
export const FIELD_PAD_ICON = { xs: "pl-(--button-pl-icon-xs) pr-(--button-pr-xs)", s: "pl-(--button-pl-icon-s) pr-(--button-pr-s)", m: "pl-(--button-pl-icon-m) pr-(--button-pr-m)" } as const
export const FIELD_TEXT = { xs: "gap-1 text-sm", s: "gap-2 text-sm", m: "gap-2 text-base" } as const
export const FIELD_GLYPH = { xs: "size-4", s: "size-4", m: "size-4.5" } as const
/** the ✕ at the end of a search box stands as far from the edge as the icon in front */
export const FIELD_PR_ICON = { xs: "pr-(--button-pr-icon-xs)", s: "pr-(--button-pr-icon-s)", m: "pr-(--button-pr-icon-m)" } as const
/** a stepper's two arrows: icon side out, the gap to the words in */
export const STEP_PREV = { xs: "pl-(--button-pl-icon-xs) pr-1", s: "pl-(--button-pl-icon-s) pr-2", m: "pl-(--button-pl-icon-m) pr-2" } as const
export const STEP_NEXT = { xs: "pl-1 pr-(--button-pr-icon-xs)", s: "pl-2 pr-(--button-pr-icon-s)", m: "pl-2 pr-(--button-pr-icon-m)" } as const
