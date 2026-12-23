import type { ComponentType, ElementType, HTMLAttributes, ReactNode } from "react"
import { CheckIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { FIELD_H, ROW_H, ROW_H_PHONE, SIZE_PX } from "./sizes"

/**
 * List row ladder — ONE place for how tall a menu / list row is (owner 2026-12-23).
 *   s  48 — the standard Menu list row (DEFAULT — owner 2026-12-23: menu rows and fields are both 48)
 *   m  56 — roomier one line (Material 3)
 *   l  72 — two lines / a picture
 *   xl 88 — three lines
 * The ROW owns the height and the tap area; controls inside it (a pin, a grip, a ✓) are Button Icon (`icon-s` 40px)
 * and carry no extra tap area, so neighbouring rows never overlap. Never write `h-12` / `min-h-14` on a row again — pick a size.
 *
 * Class strings are written out in full so Tailwind can see them (no string building).
 */
export const LIST_ROW_SIZE = SIZE_PX.row
export type ListRowSize = keyof typeof LIST_ROW_SIZE

const ALL = ROW_H
const PHONE = ROW_H_PHONE

// a Button carries `border border-transparent`, so the hairline is set per side: no left/right/top, a visible bottom, none after the last row
const BASE = "flex w-full shrink-0 items-center gap-3 border-x-0 border-t-0 border-b border-b-border text-base last:border-b-0"
const PHONE_BASE = "max-sm:flex max-sm:w-full max-sm:shrink-0 max-sm:items-center max-sm:gap-3 max-sm:rounded-none max-sm:border-b max-sm:border-b-border max-sm:px-0 max-sm:py-0 max-sm:text-base max-sm:last:border-b-0"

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
 *   [ icon / picture · 28px slot ]  label ……………  hint  badge  trailing
 * One place decides the padding (px-0 → icon at the sheet's 16px edge), the 28px icon slot (every label in a list starts at the
 * same x), the gap, the hairline and the height. Used by menu-sheet rows, dropdown-menu rows, "Need Attention", the columns menu.
 *   - `listItemClass(size)`  the class of the row (a Button / label / li) — for a row whose children are free-form (dropdown-menu)
 *   - `<ListItemContent/>`    the inside: slot · label · hint · badge · trailing
 * No invisible tap area: the row itself is the tap area, so neighbours never overlap.
 * ------------------------------------------------------------------------------------------------------------- */
export function listItemClass(size: ListRowSize = "s") {
  // `[&>svg:first-child]:mx-1.5` = a bare leading icon (16px) sits in the same 28px slot a <ListItemContent icon> gets
  return cn(listRowClass(size), "justify-start gap-3.5 rounded-none px-0 text-left font-normal hover:bg-transparent [&>svg:first-child]:mx-1.5 [&>svg:first-child]:shrink-0")
}

export function ListItemContent({ icon: Icon, iconClass, thumb, lead, label, hint, badge, on, trailing, destructive }: {
  /** a colour for the icon (default: muted) */ iconClass?: string
  icon?: ComponentType<{ className?: string }>
  /** a picture (a person) in the slot — wins over `icon` */ thumb?: ReactNode
  /** keep the slot even when this row has no icon (a list mixing rows with and without) */ lead?: boolean
  label: ReactNode
  /** small quiet text at the right ("หน้าที่เปิดอยู่") */ hint?: ReactNode
  /** a count pill at the right */ badge?: ReactNode
  /** a ✓ at the right when chosen (the slot is kept so the text never shifts) — omit for rows that are not a pick */ on?: boolean
  trailing?: ReactNode
  destructive?: boolean
}) {
  return (
    <>
      {(thumb || Icon || lead) && <span className="grid size-7 shrink-0 place-items-center">{thumb ?? (Icon && <Icon className={cn("size-4", iconClass ?? (destructive ? "text-destructive" : "text-muted-foreground"))} />)}</span>}
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      {hint && <span className="ml-auto shrink-0 text-2xs text-muted-foreground">{hint}</span>}
      {badge}
      {on !== undefined && <CheckIcon className={cn("size-5 shrink-0", !on && "invisible")} />}
      {trailing}
    </>
  )
}
