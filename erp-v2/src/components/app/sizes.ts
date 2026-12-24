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
