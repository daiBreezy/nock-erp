"use client"

import { Fragment } from "react"
import { InfoIcon, TriangleAlertIcon } from "@/components/icons"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { cn } from "@/lib/utils"

/**
 * An ⓘ that shows an explanation on hover (or tap / keyboard focus) — owner 2026-10-13: helper sub-texts in panels
 * and forms live here instead of as grey lines under the fields. One component for the whole app.
 */
export function InfoTip({ text, title, splitTitle, className }: {
  text: React.ReactNode; className?: string
  /** owner 2026-11-20: a tip with a name has two parts — a Header (what it is — same size as the body, only a darker colour) and a Body (what it means), a thin line between */
  title?: React.ReactNode
  /** the text is "Header · body" (the shape the metric tips are already written in): split at the first " · " */
  splitTitle?: boolean
}) {
  if (splitTitle && typeof text === "string" && !title) {
    const i = text.indexOf(" · ")
    if (i > 0) { title = text.slice(0, i); text = text.slice(i + 3) }
  }
  return (
    <HoverCard>
      {/* a span, not a <button>: an ⓘ often sits inside a clickable row / option (a button can't hold a button) */}
      <HoverCardTrigger onClick={(e) => e.stopPropagation()} render={<span role="button" tabIndex={0} aria-label={typeof title === "string" ? title : typeof text === "string" ? text : "ข้อมูลเพิ่มเติม"} className={cn("relative -m-0.5 inline-grid size-6 shrink-0 place-items-center max-sm:before:absolute max-sm:before:-inset-x-2 max-sm:before:-inset-y-3 max-sm:before:content-[''] self-center rounded-full align-middle text-muted-foreground/60 hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none", className)} />}>
        <InfoIcon className="size-4" />
      </HoverCardTrigger>
      <HoverCardContent side="bottom" align="start" center={typeof text !== "string"} className={cn("max-w-72 leading-relaxed has-[[data-tip-wide]]:max-w-[min(22rem,calc(100vw-2rem))]", title && "p-0")}>
        {title ? (
          <>
            <p className="border-b px-3 py-2 text-foreground">{title}</p>
            <div className="px-3 py-2 text-muted-foreground">{typeof text === "string" ? <TipLines text={text} /> : text}</div>
          </>
        ) : typeof text === "string" ? <TipLines text={text} /> : text}
      </HoverCardContent>
    </HoverCard>
  )
}

/**
 * owner 2026-12-01: what blocks a button in a footer ("ก้อง: ยังไม่มีรายการในใบแจ้งหนี้") is a red ⚠ icon with the reasons on hover — never a line of text, which pushed the
 * buttons onto a second row in a narrow panel. It takes the free space (mr-auto) so the buttons stay lined up on the right.
 */
export function IssueTip({ lines, className }: { lines: string[]; className?: string }) {
  if (!lines.length) return null
  return (
    <HoverCard>
      <HoverCardTrigger render={<span role="button" tabIndex={0} aria-label={lines[0]} className={cn("mr-auto inline-grid size-10 shrink-0 cursor-default place-items-center rounded-full text-danger hover:bg-danger-soft focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none", className)} />}>
        <TriangleAlertIcon className="size-5" />
      </HoverCardTrigger>
      <HoverCardContent side="top" align="start" className="max-w-72 space-y-1 leading-relaxed">
        {lines.map((l) => <p key={l}>{l}</p>)}
      </HoverCardContent>
    </HoverCard>
  )
}

/**
 * The shape of an ⓘ that explains a NUMBER (owner 2026-11-26: "แบ่งข้อมูลให้ชัดเจน — ไม่ใช่ประโยคยาวเป็นหางว่าว"):
 *   Title                 ← what is being measured
 *   71%                   ← the headline value (when there is one)
 *   ─────
 *   Test/Trial   14       ← the parts, one per line (label · value)   — or a formula: labels line, then the values line
 *   Enrollment   10
 *   Enrollment ÷ Test/Trial   ← the measure (what it is divided by / compared with), small
 * Short lines, one idea per line — never one run-on sentence. Put it in `<InfoTip text={<TipFacts … />} />`.
 */
export function TipFacts({ title, value, rows, formula, sum, measure, wide }: {
  title: React.ReactNode
  value?: React.ReactNode
  /** the parts: label on the left, value on the right */
  rows?: { label: React.ReactNode; value: React.ReactNode }[]
  /** a sum / ratio written as two short lines: what each part is, then the numbers (e.g. "A + B" / "1,000 + 250") */
  formula?: { labels: React.ReactNode; values: React.ReactNode }
  /** a sum as columns (Shibasan 2026-12-14): each part's name over its number, "+" between them — the total is the title's value */
  sum?: { label: React.ReactNode; value: React.ReactNode; tone?: string }[]
  /** how it is measured, in one short line (e.g. "Test/Trial → Enrollment") */
  measure?: React.ReactNode
  /** a tip with columns or long lines: the card may grow to 22rem (never wider than the screen) instead of 18rem */
  wide?: boolean
}) {
  return (
    <div className="space-y-2 text-foreground" data-tip-wide={wide ? "" : undefined}>
      <div>
        <p className="font-medium">{title}</p>
        {value !== undefined && <p className="text-xl leading-tight font-semibold tabular-nums">{value}</p>}
      </div>
      {(rows?.length || formula || sum?.length) && (
        <div className="space-y-1 border-t pt-2">
          {sum && (
            <div className="flex items-stretch gap-1.5">
              {sum.map((x, i) => (
                <Fragment key={i}>
                  {i > 0 && <span className="flex shrink-0 items-center text-muted-foreground">+</span>}
                  <div className="min-w-0 flex-1 text-center"><p className="h-5 leading-5 text-muted-foreground">{x.label}</p><p className={cn("h-5 font-medium leading-5 tabular-nums", x.tone)}>{x.value}</p></div>
                </Fragment>
              ))}
            </div>
          )}
          {formula && <><p className="text-muted-foreground">{formula.labels}</p><p className="font-medium tabular-nums">{formula.values}</p></>}
          {rows?.map((r, i) => <p key={i} className="flex items-baseline justify-between gap-4"><span className="text-muted-foreground">{r.label}</span><span className="font-medium tabular-nums">{r.value}</span></p>)}
        </div>
      )}
      {measure && <p className="border-t pt-2 text-xs text-muted-foreground">{measure}</p>}
    </div>
  )
}

/**
 * owner 2026-11-26: a plain-text tip is never one run-on line. Clauses written with " · " / " — " / ";" each get their own line; a
 * clause shaped "label = what it means" becomes a two-part line (label in the dark colour); a "(remark)" goes on its own small line.
 * (A tip that is one short sentence stays as it is. For a tip that explains a NUMBER use `TipFacts` instead.)
 */
function TipLines({ text }: { text: string }) {
  const parts = text.split(/\s[·—]\s|;\s|\s—\s/).map((t) => t.trim()).filter(Boolean)
  if (parts.length < 2) return <>{text}</>
  const lines = parts.flatMap((p) => {
    const m = p.match(/^(.*?)\s*\(([^()]{6,})\)\s*$/)
    return m && m[1] ? [m[1], `(${m[2]})`] : [p]
  })
  return (
    <ul className="space-y-1.5">
      {lines.map((l, i) => {
        if (l.startsWith("(")) return <li key={i} className="-mt-0.5 text-xs text-muted-foreground/80">{l}</li>
        const kv = l.match(/^(.{1,28}?)\s=\s(.+)$/)
        return kv
          ? <li key={i}><span className="font-medium text-foreground">{kv[1]}</span> <span className="text-muted-foreground">= {kv[2]}</span></li>
          : <li key={i}>{l}</li>
      })}
    </ul>
  )
}
