"use client"

import Link from "next/link"
import { BanknoteIcon, CheckIcon, ChevronRightIcon, GraduationCapIcon, LightbulbIcon, SchoolIcon, SunIcon, UserSearchIcon, type LucideIcon } from "@/components/icons"
import { PILE_ORDER, type Pile, type PileKey } from "@/domain/rules/desk"
import { focusHref } from "@/domain/rules/today"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const ICON: Record<PileKey, LucideIcon> = { classroom: SchoolIcon, finance: BanknoteIcon, customer: GraduationCapIcon, lead: UserSearchIcon, impact: SunIcon }

/** the piles in their fixed places (piles with nothing at all in them are left out) */
export const orderPiles = (piles: Pile[]) => PILE_ORDER.map((k) => piles.find((p) => p.key === k)!).filter((p) => p && (p.total > 0 || p.done.length > 0))

/** one pile on the desk: its name + how much is in it, then its rows in story order. `children` = rows the page draws itself (impact). */
export function PileCard({ pile, children, className, hero, cell, leading, footer }: { pile: Pile; children?: React.ReactNode; className?: string
  /** owner 2026-12-01: an INFORMATION row (not work — e.g. today's classes 4/12) that always sits on the LAST line of the cell, aligned to its bottom, apart from the work rows by a hairline */
  footer?: React.ReactNode
  /** a row of INFORMATION shown first (e.g. "today's classes 4/12") — it is not work, so it is not counted in the pile's number */
  leading?: React.ReactNode
  /** owner 2026-12-01 (bento): the pile is one CELL of a shared grid — no card of its own (no ring / shadow / radius); the hairlines between cells come from the grid */
  cell?: boolean
  /** owner 2026-12-01 (dashboard draft): the work is the HERO of the page — a bigger number and a stronger shadow (no coloured edge — owner 2026-12-01) */
  hero?: boolean }) {
  const Icon = ICON[pile.key]
  // nothing left in the whole pile: a slim faded card (not on a phone — there only what is still open is shown)
  if (pile.total === 0 && pile.hints.length === 0) {
    return (
      <section id={`pile-${pile.key}`} className={cn("hidden scroll-mt-4 items-start gap-3 p-3 text-muted-foreground sm:flex", cell ? "bg-background" : "rounded-card-sm bg-card/60 ring-1 ring-foreground/5", className)}>
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-muted"><Icon className="size-4" /></span>
        <span className="flex h-8 items-center text-sm">{tx(pile.title)}</span>
        <span className="ml-auto flex h-8 items-center gap-1 text-xs"><CheckIcon className="size-3.5" /> {tx("เคลียร์แล้ว")}</span>
      </section>
    )
  }
  return (
    <section id={`pile-${pile.key}`} className={cn("flex scroll-mt-4 flex-col bg-card", cell ? "bg-background px-4 py-4 sm:p-5" : cn("rounded-card ring-1 ring-foreground/5", hero ? "p-4 shadow-lg" : "p-3 shadow-sm"), className)}>
      {/* owner 2026-11-27: compact so the whole desk fits one screen — the pile carries its own number, rows are ONE line each (detail on hover) */}
      {/* owner 2026-12-01 (hero desk): the NUMBER on top, the icon and name under it — the same order as the trend cards below (flex-col-reverse: the name stays first in the markup) */}
      <div className={cn("mb-1 flex gap-2", hero ? "items-center justify-between pb-2 sm:flex-col-reverse sm:items-start sm:justify-start sm:pb-4" : "items-center border-b pb-2")}>
        {/* owner 2026-12-01 (hero desk): the icon is a plain line icon in front of the name — the same as a KPI card — not a tile */}
        {!hero && <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="size-4" /></span>}
        <h2 title={cell && pile.done.length > 0 ? `${tx("เรียบร้อยแล้ว {0}", [pile.done.length])}: ${pile.done.map((x) => x.title).join(" · ")}` : undefined} className={cn("flex min-w-0 flex-1 items-center gap-1.5", hero ? "text-base font-semibold text-foreground" : "text-sm text-muted-foreground")}>{hero && <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />}<span className="truncate">{tx(pile.title)}</span></h2>
        <span className={cn("leading-none tabular-nums text-foreground", hero ? "text-2xl font-semibold sm:text-4xl sm:font-light" : "text-2xl font-semibold")}>{pile.total}</span>
      </div>
      <ul className="flex flex-1 flex-col space-y-0">
        {leading}
        {/* owner 2026-12-01: on the hero desk what is URGENT comes first, the rows are bigger and in full colour, and an urgent row is washed in a faint red */}
        {(hero ? [...pile.stages].sort((a, b) => Number(b.red) - Number(a.red)) : pile.stages).map((st) => (
          <li key={st.key}>
            <Link href={focusHref(st.href, st.key)} title={st.detail || undefined} className={cn("flex items-center gap-2 rounded-lg px-1.5 hover:bg-muted/60", hero ? "py-2 sm:py-1.5 max-sm:h-12 max-sm:rounded-[0.5rem] max-sm:py-0" : "py-1", hero && st.red && "bg-danger-soft/50 hover:bg-danger-soft/70")}>
              <span className={cn("size-1.5 shrink-0 rounded-full", st.red ? "bg-danger" : "bg-muted-foreground/40")} />
              <span className={cn("min-w-0 flex-1 truncate", hero ? "text-sm sm:text-base" : "text-sm")}>{st.title}{st.urgent > 0 && <span className="text-muted-foreground"> · {tx("ด่วน {0}", [st.urgent])}</span>}{st.sub && <span className="text-muted-foreground"> · {st.sub}</span>}</span>
              <span className={cn("shrink-0 font-medium tabular-nums", hero ? "text-sm sm:text-base" : "text-sm", st.red ? "text-danger-ink" : "text-foreground", hero && st.red && "font-semibold")}>{st.count}</span>
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
        {children}
        {/* owner 2026-11-27: suggestions — apart from the work, lighter, no number in the pile's total, not on a phone */}
        {pile.hints.map((h, i) => (
          <li key={h.key} className={cn("hidden sm:block", i === 0 && pile.stages.length > 0 && "mt-1 border-t pt-1")}>
            <Link href={focusHref(h.href, h.key)} title={h.detail || undefined} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-muted-foreground hover:bg-muted/60">
              <LightbulbIcon className="size-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate text-sm">{h.title}</span>
              <span className="shrink-0 text-sm tabular-nums">{h.count}</span>
            </Link>
          </li>
        ))}
        {footer && <li className="mt-auto border-t pt-1.5">{footer}</li>}
        {/* finished rows folded into ONE faded line at the bottom (names on hover); not on a phone */}
        {pile.done.length > 0 && !cell && (
          <li className="mt-auto hidden pt-1 sm:block">
            <span title={pile.done.map((x) => x.title).join(" · ")} className={cn("mt-0.5 flex items-center gap-1.5 px-1.5 pt-1 text-xs text-muted-foreground/70", (pile.stages.length > 0 || pile.hints.length > 0) && "border-t")}>
              <CheckIcon className="size-3.5 shrink-0" /> {tx("เรียบร้อย {0}", [pile.done.length])}
            </span>
          </li>
        )}
      </ul>
    </section>
  )
}
