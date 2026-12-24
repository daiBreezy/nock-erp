import { MarsIcon, VenusIcon } from "@/components/icons"
import { cn } from "@/lib/utils"
import type { SessionState } from "@/domain/rules/scheduling"
import { STATE_LABEL } from "@/domain/rules/scheduling"
import { tx } from "@/lib/i18n"
import { ROLE_LABEL } from "@/domain/rules/permissions"
import { HUE, TAG_HUE } from "./tags"

// One colour language for statuses across the whole app (UX rule #4) — the hues live in ./tags (owner 2026-10-21).
export const TONE = {
  gray: HUE.gray.chip,
  blue: HUE.sky.chip,
  green: HUE.emerald.chip,
  amber: HUE.amber.chip,
  red: HUE.red.chip,
  special: "bg-special-soft text-special-ink",
} as const
export type Tone = keyof typeof TONE

/**
 * owner 2026-12-01 — THE colour language of every status (one word = one colour, in every list, panel and card). Ask "who has to do something next?":
 *   idle    gray    not started · finished · closed          (ร่าง · Inactive · ปิดใช้งาน)
 *   waiting blue    on its way — waiting for SOMEONE ELSE    (รอชำระ · ส่งแล้ว รอผู้ปกครอง · กำลังทำ)
 *   todo    amber   OUR team has to act next                 (รออนุมัติ · รอตรวจ · ต้องเขียน)
 *   done    green   succeeded / in use                       (ชำระครบ · อนุมัติแล้ว · Active)
 *   bad     red     failed · cancelled · gone                (ยกเลิก · ส่ง LINE ไม่สำเร็จ · Archived)
 *   money   special money received, waiting to be confirmed
 * A new status picks its colour here — never a fresh hue.
 */
export const STATUS = { idle: "gray", waiting: "blue", todo: "amber", done: "green", bad: "red", money: "special" } as const satisfies Record<string, Tone>

export const pillClass = (tone: Tone) => cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONE[tone], tone === "green" && "bg-transparent px-0 text-success-ink")
export function Pill({ tone = "gray", children, className, title }: { tone?: Tone; children: React.ReactNode; className?: string; title?: string }) {
  // owner 2026-11-12 (80% grey rule): "all good" = green TEXT, no fill — only states that need attention keep a filled pill
  return <span data-slot="pill" data-tone={tone} title={title} className={cn(pillClass(tone), className)}>{children}</span>
}

const TONE_OF_HUE: Partial<Record<keyof typeof HUE, Tone>> = { gray: "gray", sky: "blue", emerald: "green", amber: "amber", red: "red", violet: "special" }
const STATE_TONE = Object.fromEntries(Object.entries(TAG_HUE.sessionState).map(([k, h]) => [k, TONE_OF_HUE[h] ?? "gray"])) as Record<SessionState, Tone>

export function SessionStateBadge({ state }: { state: SessionState }) {
  return (
    <Pill tone={STATE_TONE[state]}>
      {state === "live" && <span className="size-1.5 animate-pulse rounded-full bg-success" />}
      {tx(STATE_LABEL[state])}
    </Pill>
  )
}

/** owner 2026-10-12: student gender as a small icon next to the name (names carry no ด.ช. / ด.ญ.) */
export function GenderIcon({ gender, className }: { gender?: "male" | "female"; className?: string }) {
  // owner 2026-12-08: "not said" shows no icon — its purple face already says it
  if (!gender) return null
  const Icon = gender === "male" ? MarsIcon : VenusIcon
  return <Icon role="img" aria-label={gender === "male" ? "ชาย" : "หญิง"} className={cn("size-3.5 shrink-0", gender === "male" ? "text-info" : "text-pink", className)}><title>{gender === "male" ? "ชาย" : "หญิง"}</title></Icon>
}

/** owner 2026-10-12: one colour per role, so a person with several roles reads at a glance (hues in ./tags; the
 *  Super Admin chip is the one filled one) */
export const ROLE_TONE = {
  ...Object.fromEntries(Object.entries(TAG_HUE.role).map(([k, h]) => [k, HUE[h].chip])),
  super_admin: "bg-foreground text-background",
} as Record<keyof typeof TAG_HUE.role, string>

/** a role as its coloured chip — the same colours as the staff page (owner 2026-10-13: "Roles เรามี Chip") */
export function RoleChip({ role, className }: { role: keyof typeof ROLE_TONE; className?: string }) {
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", ROLE_TONE[role], className)}>{ROLE_LABEL[role]}</span>
}
