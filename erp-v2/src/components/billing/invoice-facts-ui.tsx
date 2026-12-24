"use client"

// owner 2026-11-30: the small icons + the two-line cells of the Billing list. Text (or the amount) on top, icons below; hover = the detail; clicking an icon
// filters the list by it. Everything comes from `invoiceFacts` (domain/rules/invoice-facts.ts).
import type { LucideIcon } from "@/components/icons"
import { BusIcon, ClipboardCheckIcon, CreditCardIcon, HandCoinsIcon, PercentIcon, StarIcon, Undo2Icon } from "@/components/icons"
import { CreditTag } from "@/components/app/credit-tag"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { fmtMoney } from "@/domain/dates"
import { FACET_LABEL, type Facet, type InvoiceFacts } from "@/domain/rules/invoice-facts"
import { cn } from "@/lib/utils"

export const FACET_ICON: Record<Facet, LucideIcon> = {
  period: StarIcon, bus: BusIcon, exam: ClipboardCheckIcon, cc: CreditCardIcon, cs: CreditCardIcon, discount: PercentIcon, concession: HandCoinsIcon, credit: Undo2Icon,
}

/** the facet's icon, outlined, light grey like every icon here (no frame, no colour) */
export function FacetGlyph({ facet, className }: { facet: Facet; className?: string }) {
  // CC / CS keep their own tag colours (rose / violet — tags.ts), the same chip as in Students / Calendar / panels
  if (facet === "cc" || facet === "cs") return <CreditTag kind={facet} className={cn("size-4", className)} />
  const Icon = FACET_ICON[facet]
  return <Icon aria-hidden className={cn("size-3.5 shrink-0 text-muted-foreground/60", className)} />
}

/** one facet in the list: just the icon (no frame); a soft ring behind it when the list is filtered by it */
function FacetDot({ facet, picked, onPick }: { facet: Facet; picked: boolean; onPick: (f: Facet) => void }) {
  return (
    <Button type="button" variant="row" size="inline" aria-label={FACET_LABEL[facet]} aria-pressed={picked}
      onClick={(e) => { e.stopPropagation(); onPick(facet) }}
      className={cn("grid shrink-0 place-items-center rounded-full p-0 transition-colors", facet === "cc" || facet === "cs" ? "size-4" : "size-3.5", picked && "bg-primary-soft")}>
      <FacetGlyph facet={facet} />
    </Button>
  )
}

const REDUCTION_FACET = { promo: "discount", family: "discount", concession: "concession", credit: "credit" } as const

const Row = ({ label, value, muted, facet }: { label: React.ReactNode; value?: React.ReactNode; muted?: boolean; facet?: Facet }) => (
  <p className={cn("flex items-center justify-between gap-6", muted && "text-muted-foreground")}>
    <span className="flex items-center gap-1.5">{facet && <FacetGlyph facet={facet} className="size-3.5" />}{label}</span>{value !== undefined && <span className="tabular-nums">{value}</span>}
  </p>
)

/** "รายการ" cell: the title (up to two lines) on the left; the icons of what else was bought (special period · bus · exam) flush right, side by side, taking room only when there are any */
export function ItemCell({ title, facts, picked, onPick }: { title: string; facts: InvoiceFacts; picked: Facet[]; onPick: (f: Facet) => void }) {
  const shown = facts.facets.filter((f) => f === "period" || f === "bus" || f === "exam" || f === "cc" || f === "cs")
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="min-w-0 flex-1 line-clamp-2 whitespace-normal leading-snug" title={title}>{title}</span>
      {/* owner 2026-11-30: no reserved space — a row with no icon gives the whole width to the text; icons stay flush right, side by side */}
      {shown.length > 0 && (
        <HoverCard>
          <HoverCardTrigger render={<span className="flex shrink-0 items-center justify-end gap-0.5" />}>
            {shown.map((f) => <FacetDot key={f} facet={f} picked={picked.includes(f)} onPick={onPick} />)}
          </HoverCardTrigger>
          <HoverCardContent side="top" className="w-auto min-w-52 max-w-80 space-y-1 text-xs">
            <p className="mb-1 font-medium">ในใบนี้มี</p>
            {facts.items.map((i, n) => <Row key={n} facet={i.kind === "book" ? undefined : i.kind} label={i.kind === "book" ? i.label : <>{FACET_LABEL[i.kind]}{i.label && i.label !== FACET_LABEL[i.kind] ? ` · ${i.label}` : ""}</>} value={i.amount !== undefined ? fmtMoney(i.amount) : undefined} />)}
          </HoverCardContent>
        </HoverCard>
      )}
    </span>
  )
}

/** "ยอด" cell: what the parent pays on top; when something lowered it, the full price struck through (light grey) with the icons of what lowered it */
export function AmountCell({ facts }: { facts: InvoiceFacts }) {
  const hasCreditLine = facts.facets.includes("credit") && !facts.reductions.some((r) => r.kind === "credit")
  if (!facts.reduced && !hasCreditLine) return <span>{fmtMoney(facts.net)}</span>
  return (
    <HoverCard>
      <HoverCardTrigger render={<span className="flex flex-col items-end justify-center gap-1 leading-tight" />}>
        <span>{fmtMoney(facts.net)}</span>
        {facts.reduced && <span className="text-xs font-normal text-muted-foreground/60 line-through">{fmtMoney(facts.gross)}</span>}
      </HoverCardTrigger>
      <HoverCardContent side="left" className="w-auto min-w-60 max-w-80 space-y-1 text-xs">
        <Row label="ยอดเต็ม" value={fmtMoney(facts.gross)} />
        {facts.reductions.map((r, n) => <Row key={n} facet={REDUCTION_FACET[r.kind]} label={`− ${r.label}`} value={`−${fmtMoney(r.amount)}`} muted />)}
        {hasCreditLine && <Row facet="credit" label="คอร์สเครดิต — จ่ายไว้แล้ว ใบนี้ไม่เก็บซ้ำ" muted />}
        {facts.rounding !== 0 && <Row label="ปัดเศษ" value={`${facts.rounding > 0 ? "+" : "−"}${fmtMoney(Math.abs(facts.rounding))}`} muted />}
        <p className="mt-1 flex items-baseline justify-between gap-6 border-t pt-1 font-medium"><span>ยอดเรียกเก็บ</span><span className="tabular-nums">{fmtMoney(facts.net)}</span></p>
      </HoverCardContent>
    </HoverCard>
  )
}
