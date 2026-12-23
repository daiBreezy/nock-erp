"use client"

import type { ReactNode } from "react"
import { CheckIcon } from "lucide-react"
import { TAP_Y } from "./sizes"
import { Button } from "@/components/ui/button"
import { cn } from "cn"

/**
 * THE chip (owner 2026-12-23: "รวมกัน") — one selectable pill for filters / options / toggles. Replaces six local `Chip`s
 * (filters, renewal, lead follow-up, student exit, branch catalogue, parent app) and the hand-built ShowChip.
 * Look = `Button variant="chip"`: capsule, border, pink when on (aria-pressed). Heights: `s` 36 (phone 40) · `xs` 28.
 *  - tone  : the "on" colour when it is not the brand pink (red = bad answer, green = good answer)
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
const SIZE = {
  s: `h-10 min-w-12 px-3 text-sm ${TAP_Y}`, // body 40 + 48 tap area (same as a button)
  xs: "h-7 px-2.5 text-xs",
} as const

export function Chip({ on = false, onClick, children, tone, state, check, disabled, size = "s", className }: {
  on?: boolean; onClick: () => void; children: ReactNode
  tone?: keyof typeof TONE; state?: keyof typeof STATE; check?: boolean
  disabled?: boolean; size?: keyof typeof SIZE; className?: string
}) {
  return (
    <Button variant="chip" size="inline" type="button" aria-pressed={on} disabled={disabled} onClick={onClick}
      className={cn("inline-flex items-center justify-center gap-1.5 whitespace-nowrap", SIZE[size], tone && TONE[tone], state && STATE[state], className)}>
      {check && on && <CheckIcon className="size-3.5" />}{children}
    </Button>
  )
}
