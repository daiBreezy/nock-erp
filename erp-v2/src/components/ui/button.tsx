import * as React from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { BUTTON_H, ICON_SQ } from "@/components/app/sizes"

// Size ladder = Material Design 3 buttons (owner 2026-12-23): Xs · S (default) · M. Heights, side space, corner, icon and weight = --button-* in globals.css, changed on /kit.
// Xs and S carry an invisible 48px tap area (::after, outside the 1px border) at EVERY width; M is its own tap area.
// A button that is already positioned (absolute / fixed / sticky) keeps its own position; the rest becomes `relative` so ::after has a parent.
// (L / XL were removed 2026-12-23 — buttons are capsules; squircle is for cards / dialogs only.)
const POS = "[&:not(.absolute,.fixed,.sticky)]:relative"
const AFTER = "after:absolute after:content-['']"
const TAP_S = `${POS} ${AFTER} after:inset-[min(0px,calc((100%-var(--button-icon-tap-s))/2))]` // icon buttons only: whatever the body is, 48 across
// icon-xs sits in tight places (inside a chip, a field, a table head): 40 tall everywhere, 40 wide on a phone only — sideways it would eat its neighbour
const TAP_ICON_XS = `${POS} ${AFTER} after:inset-y-[min(0px,calc((100%-var(--button-icon-tap-xs))/2))] after:-inset-x-px max-sm:after:inset-x-[min(0px,calc((100%-var(--button-icon-tap-xs))/2))]`
// text buttons grow the tap area UP / DOWN only — a sideways overhang would eat the click of the neighbour 8px away
const TAP_S_Y = `${POS} ${AFTER} after:inset-y-[min(0px,calc((100%-3rem)/2))] after:inset-x-0`

// owner 2026-12-24: every button is tap area 48 · body · icon area 24 · icon 16, and each size has its own icon area.
// :where() = a margin put on the icon itself (ml-auto) still wins. Written out in full so Tailwind finds each class.
const ICON_AREA = {
  xs: "[:where(&>svg)]:mx-[calc((1lh-var(--button-icon-xs))/2)] [&_svg:not([class*='size-'])]:size-(--button-icon-xs) ",
  s: "[:where(&>svg)]:mx-[calc((1lh-var(--button-icon-s))/2)] [&_svg:not([class*='size-'])]:size-(--button-icon-s) ",
  m: "[:where(&>svg)]:mx-[calc((1lh-var(--button-icon-m))/2)] [&_svg:not([class*='size-'])]:size-(--button-icon-m) ",
  "icon-xs": "[:where(&>svg)]:m-[calc((var(--button-icon-area-icon-xs)-var(--button-icon-glyph-xs))/2)] ",
  "icon-s": "[:where(&>svg)]:m-[calc((var(--button-icon-area-icon-s)-var(--button-icon-glyph-s))/2)] ",
  "icon-m": "[:where(&>svg)]:m-[calc((var(--button-icon-area-icon-m)-var(--button-icon-glyph-m))/2)] ",
}

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-(--button-radius) border border-transparent bg-clip-padding text-sm font-(weight:--button-weight) whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--button-icon)",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        // Soft-filled primary (owner 2026-11-13) — a step along the way, not the one that reaches outside the team;
        // reads better than `outline` (border only, easy to miss) without being as loud as the solid `default`.
        // Elevated (MD3, owner 2026-12-23): a card-coloured button lifted by a soft shadow — for a button that sits on a busy / tinted surface.
        elevated: "bg-card text-primary shadow-md hover:bg-muted hover:shadow-lg",
        tonal: "bg-secondary text-secondary-foreground hover:bg-primary/15 aria-expanded:bg-primary/15",
        outline:
          "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:bg-transparent dark:hover:bg-input/30 text-muted-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklab,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50 text-muted-foreground",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        // owner 2026-12-24: works like ghost (a soft fill when pointed at, no underline), only its words stay Primary
        link: "text-primary hover:bg-muted aria-expanded:bg-muted dark:hover:bg-muted/50",
        // MD3 toggle button, tonal (owner 2026-12-24, was the "chip" look): Secondary Container when off; on = Secondary and a squarer corner.
        toggle: "btn-toggle bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklab,var(--secondary),var(--foreground)_6%)] aria-checked:rounded-[calc(0.75rem*var(--sq))] aria-checked:bg-secondary-solid aria-checked:text-secondary-solid-foreground aria-pressed:rounded-[calc(0.75rem*var(--sq))] aria-pressed:bg-secondary-solid aria-pressed:text-secondary-solid-foreground",
        // "Add / new" slot — dashed outline, quiet until hovered
        dashed: "rounded-xl border-border border-dashed text-muted-foreground hover:bg-muted/50 hover:text-foreground",
        // Whole-row / card button (lists, option cards) — left aligned, wraps; selected = soft primary tint.
        row: "justify-start rounded-lg text-left text-foreground hover:bg-muted/50 aria-checked:bg-primary-soft aria-pressed:bg-primary-soft",
        // Pick card (owner 2026-12-25, MD3): an outlined card; picked = Secondary Container. Use it through `OptionCard`, which adds the radio / checkbox.
        option: "justify-start rounded-xl border-border text-left text-foreground hover:bg-muted/50 aria-checked:border-transparent aria-checked:bg-secondary aria-checked:text-secondary-foreground aria-checked:hover:bg-secondary",
      },
      size: {
        // text buttons — one height at every width
        xs: ICON_AREA.xs + BUTTON_H.xs + " gap-1 pl-(--button-pl-xs) pr-(--button-pr-xs) text-sm has-data-[icon=inline-end]:pr-(--button-pr-icon-xs) has-data-[icon=inline-start]:pl-(--button-pl-icon-xs) " + TAP_S_Y,
        s: ICON_AREA.s + BUTTON_H.s + " gap-2 pl-(--button-pl-s) pr-(--button-pr-s) text-sm has-data-[icon=inline-end]:pr-(--button-pr-icon-s) has-data-[icon=inline-start]:pl-(--button-pl-icon-s) " + TAP_S_Y,
        m: ICON_AREA.m + BUTTON_H.m + " gap-2 pl-(--button-pl-m) pr-(--button-pr-m) text-base has-data-[icon=inline-end]:pr-(--button-pr-icon-m) has-data-[icon=inline-start]:pl-(--button-pl-icon-m)",
        inline: "h-auto gap-1 p-0 font-normal whitespace-normal",
        // icon buttons — square, same ladder; the icon is 20px in every button (owner 2026-12-24, was 24)
        // tight places only (owner 2026-12-24): inside a chip / field / table head / line of text — body 24, icon 16
        "icon-xs": ICON_AREA["icon-xs"] + ICON_SQ.xs + " rounded-(--button-icon-radius) [&_svg:not([class*='size-'])]:size-(--button-icon-glyph-xs) " + TAP_ICON_XS,
        "icon-s": ICON_AREA["icon-s"] + ICON_SQ.s + " rounded-(--button-icon-radius) [&_svg:not([class*='size-'])]:size-(--button-icon-glyph-s) " + TAP_S,
        "icon-m": ICON_AREA["icon-m"] + ICON_SQ.m + " rounded-(--button-icon-radius) [&_svg:not([class*='size-'])]:size-(--button-icon-glyph-m)",
      },
    },
    // on a tinted chip a grey hover would not show, so the small one darkens whatever is under it
    compoundVariants: [
      { variant: "option", size: "inline", className: "p-3" },
      { variant: "toggle", size: "m", className: "aria-checked:rounded-[calc(1rem*var(--sq))] aria-pressed:rounded-[calc(1rem*var(--sq))]" },
      // the dashed and row looks keep their own corner on an icon button too
      { variant: "dashed", size: ["icon-xs", "icon-s", "icon-m"], className: "rounded-xl" },
      { variant: "row", size: ["icon-xs", "icon-s", "icon-m"], className: "rounded-lg" },
      { variant: "ghost", size: "icon-xs", className: "hover:bg-foreground/10 aria-expanded:bg-foreground/10" },
      // inside a sentence it has no padding: the fill reaches 4px past the words without moving anything
      { variant: "link", size: "inline", className: "rounded-sm hover:shadow-[0_0_0_4px_var(--muted)] dark:hover:shadow-[0_0_0_4px_color-mix(in_oklab,var(--muted)_50%,transparent)]" },
    ],
    defaultVariants: {
      variant: "default",
      size: "s",
    },
  }
)

/** (owner 2026-12-25) "ฝั่งไอคอนแคบกว่า 4": mark the icon beside words so the padding rule finds it — no call site has to say data-icon.
 * A button that sets its own side padding keeps it. */
function markIcons(children: React.ReactNode, className?: string) {
  if (/(^|\s|:)!?p[xlr]?-/.test(className ?? "")) return children
  const kids = React.Children.toArray(children)
  if (kids.length < 2) return children
  const isIcon = (k: React.ReactNode): k is React.ReactElement<Record<string, unknown>> => React.isValidElement<Record<string, unknown>>(k) && !!(k.type as { isIcon?: boolean }).isIcon && !k.props["data-icon"]
  const first = kids[0], last = kids[kids.length - 1]
  if (!isIcon(first) && !isIcon(last)) return children
  return kids.map((k, i) => (isIcon(k) && (i === 0 || i === kids.length - 1) ? React.cloneElement(k, { "data-icon": i === 0 ? "inline-start" : "inline-end" }) : k))
}

function Button({
  children,
  className,
  variant = "default",
  size = "s",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-size={size}
      data-variant={variant}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {markIcons(children, typeof className === "string" ? className : undefined)}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
