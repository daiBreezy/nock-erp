import type { ComponentProps, ComponentType, ElementType, HTMLAttributes, ReactNode } from "react"
import { CheckIcon } from "@/components/icons"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { FIELD_H, ROW_H, ROW_H_PHONE } from "./sizes"

/**
 * List row ladder — ONE place for how tall a menu / list row is (owner 2026-12-23).
 *   xs 32 — a popup on a computer: menus and the lists of a select (owner 2026-12-24); a pill of its own instead of hairlines, 16px icon
 *   s  48 — the standard Menu list row (DEFAULT — owner 2026-12-23: menu rows and fields are both 48)
 *   m  56 — roomier one line (Material 3)
 *   media 56 — a row with a picture or a person in it (owner 2026-12-24): its own height, spaces and picture size (40)
 * The numbers are --row-h-* / --row-pl-* / --row-pr-* / --row-lead-* / --row-trail-* / --row-icon in globals.css: press a row on /kit › ListRow and every menu follows.
 * The ROW owns the height and the tap area; controls inside it (a pin, a grip, a ✓) are Button Icon (`icon-s` 40px)
 * and carry no extra tap area, so neighbouring rows never overlap. Never write `h-12` / `min-h-14` on a row again — pick a size.
 *
 * Class strings are written out in full so Tailwind can see them (no string building).
 */
export type ListRowSize = keyof typeof ROW_H

const ALL = ROW_H
const PHONE = ROW_H_PHONE

// the hairline under a row is drawn as a line of its own, none after the last one: a border would bend with the corners of a capsule row
// (owner 2026-12-24: "a straight line")
const BASE = "flex w-full shrink-0 items-center gap-3 border-0 text-base relative before:pointer-events-none before:absolute before:inset-x-0 before:bottom-0 before:h-px before:bg-border last:before:hidden"
const PHONE_BASE = "max-sm:flex max-sm:w-full max-sm:shrink-0 max-sm:items-center max-sm:gap-3 max-sm:rounded-none max-sm:border-0 max-sm:px-0 max-sm:py-0 max-sm:text-base max-sm:relative max-sm:before:pointer-events-none max-sm:before:absolute max-sm:before:inset-x-0 max-sm:before:bottom-0 max-sm:before:h-px max-sm:before:bg-border max-sm:last:before:hidden"

/** the class string of a list row. `phoneOnly` = the rows are compact on desktop (a popover) and take the ladder only on a phone. */
export function listRowClass(size: ListRowSize = "s", opts: { phoneOnly?: boolean } = {}) {
  return opts.phoneOnly ? cn(PHONE_BASE, PHONE[size]) : cn(BASE, ALL[size])
}

/** a plain (non-button) list row — `li` / `div` / `label` */
export function ListRow({ as, size = "s", phoneOnly, className, ...rest }: HTMLAttributes<HTMLElement> & { as?: ElementType; size?: ListRowSize; phoneOnly?: boolean }) {
  const Tag = as ?? "div"
  return <Tag className={cn(listRowClass(size, { phoneOnly }), className)} {...rest} />
}

/**
 * Field height — a select / dropdown / stepper / input sits on the SAME ladder as a list row (owner 2026-12-23: "Filter dropdown = Menu list size").
 * One height at every width: 40 (+ 48 tap area, TAP_Y in sizes.ts). No 56 field.
 */
export function fieldHeightClass(size: "s" = "s") {
  return FIELD_H[size]
}

/* ---------------------------------------------------------------------------------------------------------------
 * ListItem — THE row of every phone menu (owner 2026-12-23: one item, not three look-alikes).
 *   [ icon / picture · icon box ]  label ……………  hint  badge  trailing
 * One place decides the padding (px-0 → icon at the sheet's 16px edge), the icon box (every label in a list starts at the
 * same x), the gap, the hairline and the height. Used by menu-sheet rows, dropdown-menu rows, "Need Attention", the columns menu.
 *   - `listItemClass(size)`  the class of the row (a Button / label / li) — for a row whose children are free-form (dropdown-menu)
 *   - `<ListItemContent/>`    the inside: slot · label · hint · badge · trailing
 * No invisible tap area: the row itself is the tap area, so neighbours never overlap.
 * ------------------------------------------------------------------------------------------------------------- */
/** a switch at the end of a row has its own room after it, so changing it moves no other row (owner 2026-12-24) */
// last or second to last: Base UI puts the switch's hidden input after it
const SWITCH_END = "[&>[data-slot=switch]:nth-last-child(-n+2)]:mr-(--row-switch-pr)"
// a bare leading icon gets the same box as in a <RowSlot>: as wide as the text line is high
const LEAD = "[&>svg:first-child]:ml-[calc((max(1lh,var(--icon-area))-var(--row-icon))/2)] [&>svg:first-child]:shrink-0"
/** each space of a row on its own (owner 2026-12-24): left edge, right edge, front icon → words (lead), words → what is at the end (trail). The flex gap is `trail`; the front icon's margin makes up the difference */
const SPACE: Record<ListRowSize, string> = {
  xs: "gap-(--row-trail-xs) pr-(--row-pr-xs) pl-(--row-pl-xs) [&>[data-row-slot]:first-child]:mr-[calc(var(--row-lead-xs)-var(--row-trail-xs))] [&>svg:first-child]:mr-[calc((max(1lh,var(--icon-area))-var(--row-icon))/2+var(--row-lead-xs)-var(--row-trail-xs))]",
  s: "gap-(--row-trail-s) pr-(--row-pr-s) pl-(--row-pl-s) [&>[data-row-slot]:first-child]:mr-[calc(var(--row-lead-s)-var(--row-trail-s))] [&>svg:first-child]:mr-[calc((max(1lh,var(--icon-area))-var(--row-icon))/2+var(--row-lead-s)-var(--row-trail-s))]",
  m: "gap-(--row-trail-m) pr-(--row-pr-m) pl-(--row-pl-m) [&>[data-row-slot]:first-child]:mr-[calc(var(--row-lead-m)-var(--row-trail-m))] [&>svg:first-child]:mr-[calc((max(1lh,var(--icon-area))-var(--row-icon))/2+var(--row-lead-m)-var(--row-trail-m))]",
  media: "gap-(--row-trail-media) pr-(--row-pr-media) pl-(--row-pl-media) [&>[data-row-slot]:first-child]:mr-[calc(var(--row-lead-media)-var(--row-trail-media))] [&>svg:first-child]:mr-[calc((max(1lh,var(--icon-area))-var(--row-icon))/2+var(--row-lead-media)-var(--row-trail-media))] [&_[data-row-media]]:size-(--row-picture) [&_[data-row-media]>*]:size-full!",
  // a row with a picture also comes in xs and m (owner 2026-12-24): `media` is its s
  "media-xs": "gap-(--row-trail-media-xs) pr-(--row-pr-media-xs) pl-(--row-pl-media-xs) [&>[data-row-slot]:first-child]:mr-[calc(var(--row-lead-media-xs)-var(--row-trail-media-xs))] [&>svg:first-child]:mr-[calc((max(1lh,var(--icon-area))-var(--row-icon))/2+var(--row-lead-media-xs)-var(--row-trail-media-xs))] [&_[data-row-media]]:size-(--row-picture-xs) [&_[data-row-media]>*]:size-full!",
  "media-m": "gap-(--row-trail-media-m) pr-(--row-pr-media-m) pl-(--row-pl-media-m) [&>[data-row-slot]:first-child]:mr-[calc(var(--row-lead-media-m)-var(--row-trail-media-m))] [&>svg:first-child]:mr-[calc((max(1lh,var(--icon-area))-var(--row-icon))/2+var(--row-lead-media-m)-var(--row-trail-media-m))] [&_[data-row-media]]:size-(--row-picture-m) [&_[data-row-media]>*]:size-full!",
}
/** The `nav` row = the side menu's (owner 2026-12-24: one more kind of List row). A capsule with no hairline; 40 on a computer, the s row (48) on a phone.
 *  Pointer on it = a faint grey; the page that is open (data-active) = Secondary Container, so the two never look alike.
 *  The sidebar adds what only it does (folding to icons, tooltip, closing the phone drawer). */
export const NAV_ROW = "h-(--row-h-nav) max-lg:h-(--row-h-s) justify-start gap-(--row-lead-nav) rounded-full px-(--row-px-nav) max-lg:px-3 text-left text-sm font-normal text-sidebar-foreground [&_svg:not([class*='size-'])]:size-(--row-icon) [&>svg:first-child]:mx-[calc((var(--row-area-nav)-var(--row-icon))/2)] group-data-[collapsible=icon]:[&>svg:first-child]:mx-0 hover:bg-foreground/[0.06] hover:text-sidebar-foreground active:bg-foreground/10 data-active:bg-secondary data-active:font-medium data-active:text-secondary-foreground data-active:hover:bg-secondary data-active:hover:text-secondary-foreground"
/** the side menu row in its three sizes (owner 2026-12-24): s is `NAV_ROW`, the one the menu uses; xs / m keep their height at every width */
export const navRowClass = (size: "s" | "m") => cn(NAV_ROW, size === "m" && "h-(--row-h-nav-m) max-lg:h-(--row-h-nav-m)")

/** the xs row: a menu popup's. min-height, so a two-line row can grow */
const POPUP_ROW = "relative flex w-full min-h-(--row-h-xs) shrink-0 cursor-default items-center justify-start rounded-full border-0 py-1 text-left text-sm font-normal text-foreground outline-hidden select-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--row-icon) [&_svg:not([class*=text-])]:text-muted-foreground"
/** (owner 2026-12-25) a menu popup's corner: 22, and never more than 22.37% of its short side, so a short menu is not all corner. Put on every POPUP_BOX. */
export function popupRadius(el: HTMLElement | null) {
  if (!el) return
  const ro = new ResizeObserver(() => el.style.setProperty("--popup-short", `${Math.min(el.offsetWidth, el.offsetHeight)}px`))
  ro.observe(el)
  return () => ro.disconnect()
}
/** the box such rows sit in, and its heading */
export const POPUP_BOX = "rounded-[calc(min(1.375rem,var(--popup-short,100vmax)*0.2237)*var(--sq,1))] bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/5 dark:ring-foreground/10"
export const POPUP_LABEL = "pr-(--row-pr-xs) pl-(--row-pl-xs) pt-2 pb-1 text-xs text-muted-foreground"

/** the picked row of a list (owner 2026-12-24): tinted, and the pointer's grey does not wash it out. The pointer alone is a faint grey
 *  (as in the side menu), so the two never look alike. */
export const ROW_ON = "bg-accent font-medium text-accent-foreground hover:bg-accent hover:text-accent-foreground"

/** xs rows whose ✓ is laid over the right end: room for it, by the same numbers */
export const TICK_ROOM = "pr-[calc(var(--row-pr-xs)+max(1lh,var(--icon-area))+var(--row-trail-xs))]"

/** a row with a picture (`media`) is a rounded box, the others are pills (owner 2026-12-24) */
export function listItemClass(size: ListRowSize = "s") {
  if (size === "xs") return cn("list-row list-row-xs", POPUP_ROW, SPACE.xs, LEAD, SWITCH_END)
  return cn("list-row", `list-row-${size}`, listRowClass(size), "justify-start text-left font-normal hover:bg-transparent", size.startsWith("media") ? "rounded-xl" : "rounded-full", SPACE[size], LEAD, SWITCH_END)
}

/** the place an icon stands in, at either end of a row (owner 2026-12-24: both ends the same, and as big as the text line is high — text 20 = box 20, text 24 = box 24).
 * It follows the text by itself (1lh). `wide` = 28px, for a list with pictures in it */
export const RowSlot = ({ wide, media, className, children }: { wide?: boolean; /** holds a picture: a `media` row gives it the picture size */ media?: boolean; className?: string; children?: ReactNode }) => <span data-row-slot="" data-row-media={media ? "" : undefined} className={cn("grid shrink-0 place-items-center", wide ? "size-7" : "size-[max(1lh,var(--icon-area))]", className)}>{children}</span>

export function ListItemContent({ icon: Icon, iconClass, thumb, lead, wide, label, hint, badge, on, trailing, destructive }: {
  /** a colour for the icon (default: muted) */ iconClass?: string
  icon?: ComponentType<{ className?: string }>
  /** a picture (a person) in the slot — wins over `icon` */ thumb?: ReactNode
  /** keep the slot even when this row has no icon (a list mixing rows with and without) */ lead?: boolean
  /** other rows of this list have a picture: an icon here gets the same 28px, so the words line up */ wide?: boolean
  label: ReactNode
  /** small quiet text at the right ("หน้าที่เปิดอยู่") */ hint?: ReactNode
  /** a count pill at the right */ badge?: ReactNode
  /** a ✓ at the right when chosen (the slot is kept so the text never shifts) — omit for rows that are not a pick */ on?: boolean
  trailing?: ReactNode
  destructive?: boolean
}) {
  return (
    <>
      {(thumb || Icon || lead) && <RowSlot wide={wide || !!thumb} media={!!thumb}>{thumb ?? (Icon && <Icon className={cn("size-(--row-icon)", iconClass ?? (destructive ? "text-destructive" : "text-muted-foreground"))} />)}</RowSlot>}
      <span data-row-text className="min-w-0 flex-1 truncate text-left">{label}</span>
      {hint && <span data-row-hint className="ml-auto shrink-0 text-2xs text-muted-foreground">{hint}</span>}
      {badge}
      {on !== undefined && <RowSlot><CheckIcon className={cn("size-(--row-icon)", !on && "invisible")} /></RowSlot>}
      {trailing}
    </>
  )
}

/**
 * A row to pick from inside a popup (owner 2026-12-24: every pick list IS List row, so it is changed in one place): xs, with the same ✓ a select has.
 * Two lines are fine, the row grows. `active` = where the arrow keys are. Leave `on` out for a row that is an action, not a pick.
 */
export function PopupRow({ label, sub, hint, badge, icon, thumb, on, active, className, ...rest }: Omit<ComponentProps<typeof Button>, "variant" | "size" | "children"> & {
  label: ReactNode; /** a quiet second line */ sub?: ReactNode; hint?: ReactNode; badge?: ReactNode; icon?: ComponentType<{ className?: string }>; thumb?: ReactNode; on?: boolean; active?: boolean; className?: string
}) {
  return (
    <Button variant="ghost" size="inline" type="button" className={cn(listItemClass("xs"), "hover:bg-foreground/6", active && "bg-foreground/6", on && ROW_ON, className)} {...rest}>
      <ListItemContent icon={icon} thumb={thumb} hint={hint} badge={badge} label={sub ? <><span className="block truncate">{label}</span><span className="block truncate text-xs font-normal text-muted-foreground">{sub}</span></> : label}
        trailing={on !== undefined && <RowSlot><CheckIcon className={cn("text-primary", !on && "invisible")} /></RowSlot>} />
    </Button>
  )
}
