import { SparklesIcon } from "@/components/icons"
import { cn } from "@/lib/utils"

/**
 * AI colour (owner 2026-10-07; the Theme's Info since 2026-12-24): anything written by AI is light blue, so it reads as "AI's view", not system data.
 * One place for the classes — Dashboard brief, Reports › สรุป, Generate Summary.
 */
export const AI_TONE = {
  /** a card / section written by AI — owner 2026-10-12: the animated aurora gradient + 40% white wash (globals.css .ai-aurora),
   *  the same look as the Dashboard brief */
  surface: "ai-aurora",
  /** an inner box inside it (notes, suggestions) */
  soft: "bg-info-soft/60",
  /** icons and labels */
  text: "text-info-ink",
  /** numbered steps, primary marks */
  solid: "bg-info-strong text-white",
  /** an outline button that triggers AI */
  button: "border-info-line text-info-ink hover:bg-info-soft",
} as const

/** the sparkle tile next to an AI heading */
export function AiIcon({ className }: { className?: string }) {
  return <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl bg-info-soft text-info-ink", className)}><SparklesIcon className="size-4" /></span>
}

/** small "AI" tag for content mixed into other cards */
export function AiChip({ className }: { className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full bg-info-soft px-2 py-0.5 text-2xs font-semibold text-info-ink", className)}><SparklesIcon className="size-3" />AI</span>
}
