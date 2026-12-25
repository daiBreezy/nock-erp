"use client"

import type { ComponentType, ReactNode } from "react"
import { CheckIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

/**
 * A toggle for filters and options = `Button variant="toggle"` in the button's own sizes (MD3; owner 2026-12-24, the separate chip look is gone).
 * Meaning is said by an icon and words, not by colour (owner 2026-12-25, MD3):
 *  - check : a ✓ in front when on (multi-select)
 *  - icon  : another icon in front when on (+ about to add, ✕ about to cancel)
 *  - error : the "on" colour is the error one — a bad answer, or something being cancelled. There is no green.
 */
const ERROR = "aria-pressed:bg-danger-soft aria-pressed:text-danger-ink aria-pressed:hover:bg-danger-soft"
export function Chip({ on = false, onClick, children, icon, error, check, disabled, size = "s", className }: {
  on?: boolean; onClick: () => void; children: ReactNode
  icon?: ComponentType<{ className?: string }>; error?: boolean; check?: boolean
  disabled?: boolean; size?: "xs" | "s"; className?: string
}) {
  const Icon = icon ?? (check ? CheckIcon : null)
  return (
    <Button variant="toggle" size={size} type="button" aria-pressed={on} disabled={disabled} onClick={onClick}
      className={cn(size === "s" && "min-w-12", error && ERROR, className)}>
      {on && Icon && <Icon />}{children}
    </Button>
  )
}
