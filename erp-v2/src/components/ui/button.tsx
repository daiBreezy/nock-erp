import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-4xl border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        // Soft-filled primary (owner 2026-11-13) — a step along the way, not the one that reaches outside the team;
        // reads better than `outline` (border only, easy to miss) without being as loud as the solid `default`.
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
        default:
          "h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xs: "h-6 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3 max-sm:h-9 max-sm:gap-1.5 max-sm:px-3.5 max-sm:text-sm max-sm:[&_svg:not([class*='size-'])]:size-4",
        sm: "h-8 gap-1 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        lg: "h-10 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        inline: "h-auto gap-1 p-0 font-normal whitespace-normal",
        icon: "size-9",
        "icon-2xs": "size-5 [&_svg:not([class*='size-'])]:size-3",
        "icon-md": "size-7",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3 max-sm:size-10 max-sm:[&_svg:not([class*='size-'])]:size-4",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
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
