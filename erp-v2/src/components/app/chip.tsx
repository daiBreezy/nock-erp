"use client"

import type { ReactNode } from "react"
import { CheckIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

/**
 * A toggle for filters and options = `Button variant="toggle"` in the button's own sizes (MD3; owner 2026-12-24, the separate chip look is gone).
 *  - tone  : the "on" colour when it is not the theme's (red = bad answer, green = good answer)
 *  - state : parent app's booking states (add / cancel / booked) — painted whether or not it is on
 *  - check : a ✓ in front when on (multi-select)
 */
const TONE = {
  red: "aria-pressed:border-danger aria-pressed:bg-danger-soft/40 aria-pressed:text-danger",
  green: "aria-pressed:border-success aria-pressed:bg-success-soft/40 aria-pressed:text-success",
} as const
const STATE = {
  add: "border-success/50 bg-success-soft font-medium text-success-ink",
  cancel: "border-danger/40 bg-danger-soft/50 text-danger line-through",
  booked: "border-info/40 bg-info-soft text-info-ink",
} as const
export function Chip({ on = false, onClick, children, tone, state, check, disabled, size = "s", className }: {
  on?: boolean; onClick: () => void; children: ReactNode
  tone?: keyof typeof TONE; state?: keyof typeof STATE; check?: boolean
  disabled?: boolean; size?: "xs" | "s"; className?: string
}) {
  return (
    <Button variant="toggle" size={size} type="button" aria-pressed={on} disabled={disabled} onClick={onClick}
      className={cn(size === "s" && "min-w-12", tone && TONE[tone], state && STATE[state], className)}>
      {check && on && <CheckIcon />}{children}
    </Button>
  )
}
