"use client"

import type { ComponentProps, ReactNode } from "react"
import { CheckIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

/** The radio dot / checkbox square of a choice — the one mark, also for dense list rows that are not a whole OptionCard. Decoration only: the row carries the state. */
export function ChoiceMark({ type = "radio", on, className }: { type?: "radio" | "checkbox"; on: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-4.5 shrink-0 place-items-center border-2 border-muted-foreground", type === "radio" ? "rounded-full" : "rounded-[0.25rem]", on && "border-primary", on && type === "checkbox" && "bg-primary text-primary-foreground", className)}>
      {on && (type === "radio" ? <span className="size-2 rounded-full bg-primary" /> : <CheckIcon className="size-3.5" />)}
    </span>
  )
}

/**
 * A choice with more to say than a chip holds (owner 2026-12-25, Material Design 3): an outlined card with the radio or checkbox in front.
 * Which to use: 2–5 short words = `Segmented` · filters / short tags = `Button variant="toggle"` (chip) · a line or more each = this.
 *  - radio    : one of the list
 *  - checkbox : any number of them
 */
export function OptionCard({ type = "radio", on, children, trailing, className, ...rest }: Omit<ComponentProps<typeof Button>, "variant" | "size" | "type" | "children"> & {
  type?: "radio" | "checkbox"; on: boolean; children: ReactNode; /** at the right end: a price, a time */ trailing?: ReactNode; className?: string
}) {
  return (
    <Button variant="option" size="inline" type="button" data-card-shape role={type} aria-checked={on} className={cn("flex w-full items-start gap-3 text-sm", className)} {...rest}>
      <ChoiceMark type={type} on={on} className="mt-0.5" />
      <span className="min-w-0 flex-1">{children}</span>
      {trailing}
    </Button>
  )
}
