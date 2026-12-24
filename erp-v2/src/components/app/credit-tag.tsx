import { CreditCardIcon } from "@/components/icons"
import { TONE, type Tone } from "@/components/app/badges"
import { tagChip } from "@/components/app/tags"
import { cn } from "@/lib/utils"

/**
 * Credit icon (owner 2026-12-02): the ICON ALONE, no text — the colour says which kind.
 * CC = Credit Course (rose): studies before paying, the parent owes us · CS = Credit Session (violet): sessions the school owes the student.
 * One tag, one colour app-wide (tags.ts `studentCredit` / `sessionCredit`). Pass `label` only where a word is wanted next to it (a panel header).
 */
export function CreditTag({ className, label, kind = "cc", days, tone, hint, plain }: { className?: string; label?: string; kind?: "cc" | "cs"; /** data tables only: the days sit INSIDE the same chip (owner 2026-12-02) — elsewhere icon only, the days go in `hint` (hover) */ days?: string; tone?: Tone; hint?: string; /** no background — just the coloured icon (the merged INV column, owner 2026-12-02) */ plain?: boolean }) {
  const base = kind === "cc" ? "Credit Course (CC) — เรียนก่อนจ่าย" : "Credit Session (CS) — คาบที่โรงเรียนติดผู้ปกครอง"
  const name = hint ? `${base} · ${hint}` : base
  label = label ?? days
  const chip = kind === "cc" ? tagChip("studentCredit", "credit") : tagChip("sessionCredit", "credit")
  if (plain) {
    // same colour family as the chip (rose = CC · violet = CS), without the background; red when overdue
    const ink = tone === "red" ? "text-danger" : chip.split(" ").filter((c) => !c.includes("bg-")).join(" ")
    return (
      <span title={name} aria-label={name} role="img" className={cn("inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold whitespace-nowrap", ink, className)}>
        <CreditCardIcon className="size-4" />{label && <span className="tabular-nums">{label}</span>}
      </span>
    )
  }
  return (
    <span title={name} aria-label={name} role="img" className={cn("inline-flex shrink-0 items-center justify-center gap-1 rounded-full text-xs font-semibold whitespace-nowrap", label ? "px-2 py-0.5" : "size-5", tone ? TONE[tone] : chip, className)}>
      <CreditCardIcon className="size-3" />{label}
    </span>
  )
}
