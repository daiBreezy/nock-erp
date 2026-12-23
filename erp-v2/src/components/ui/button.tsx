import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { BUTTON_H, BUTTON_SQ } from "@/components/app/sizes"

// Size ladder = Material Design 3 buttons (owner 2026-12-23): Xs 32 · S 40 (default) · M 56. Font 14 on Xs and S.
// Xs and S carry an invisible 48px tap area (::after, outside the 1px border) at EVERY width; M is its own tap area.
// A button that is already positioned (absolute / fixed / sticky) keeps its own position; the rest becomes `relative` so ::after has a parent.
// (L / XL were removed 2026-12-23 — buttons are capsules; squircle is for cards / dialogs only.)
const POS = "[&:not(.absolute,.fixed,.sticky)]:relative"
const AFTER = "after:absolute after:content-['']"
const TAP_S = `${POS} ${AFTER} after:-inset-1.25` // 38 (inside the 1px border) + 10 = 48
// text buttons grow the tap area UP / DOWN only — a sideways overhang would eat the click of the neighbour 8px away
const TAP_S_Y = `${POS} ${AFTER} after:-inset-y-1.25 after:inset-x-0`
const TAP_XS_Y = `${POS} ${AFTER} after:-inset-y-2.25 after:inset-x-0`

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        // Soft-filled primary (owner 2026-11-13) — a step along the way, not the one that reaches outside the team;
        // reads better than `outline` (border only, easy to miss) without being as loud as the solid `default`.
        // Elevated (MD3, owner 2026-12-23): a card-coloured button lifted by a soft shadow — for a button that sits on a busy / tinted surface.
        elevated: "bg-card text-primary shadow-md hover:bg-muted hover:shadow-lg",
        tonal: "bg-primary/10 text-primary hover:bg-primary/15 aria-expanded:bg-primary/15",
        outline:
          "border-border bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:bg-transparent dark:hover:bg-input/30",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "rounded-sm text-primary underline-offset-4 hover:underline",
        // Selectable pill (filters, options, toggles) — selected state comes from aria-pressed / aria-checked, one look app-wide.
        chip: "rounded-full border-border bg-card text-muted-foreground hover:bg-muted aria-checked:border-primary aria-checked:bg-primary/10 aria-checked:font-medium aria-checked:text-primary aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium aria-pressed:text-primary",
        // "Add / new" slot — dashed outline, quiet until hovered
        dashed: "rounded-xl border-border border-dashed text-muted-foreground hover:bg-muted/50 hover:text-foreground",
        // Whole-row / card button (lists, option cards) — left aligned, wraps; selected = soft primary tint.
        row: "justify-start rounded-lg text-left text-foreground hover:bg-muted/50 aria-checked:bg-primary/10 aria-pressed:bg-primary/10",
      },
      size: {
        // text buttons — one height at every width
        xs: BUTTON_H.xs + " gap-1.5 px-3 text-sm has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 " + TAP_XS_Y,
        s: BUTTON_H.s + " gap-1.5 px-4 text-sm has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3 " + TAP_S_Y,
        m: BUTTON_H.m + " gap-2 px-6 text-base",
        inline: "h-auto gap-1 p-0 font-normal whitespace-normal",
        // icon buttons — square, same ladder
        "icon-s": BUTTON_SQ.s + " [&_svg:not([class*='size-'])]:size-6 " + TAP_S,
        "icon-m": "rounded-full " + BUTTON_SQ.m + " [&_svg:not([class*='size-'])]:size-6",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "s",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "s",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
