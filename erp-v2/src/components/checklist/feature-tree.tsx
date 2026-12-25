"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowUpRightIcon, ChevronRightIcon, CirclePauseIcon, ClockIcon, MinusIcon } from "@/components/icons"
import { ShowChip } from "@/components/app/page-layout"
import { Button, buttonVariants } from "@/components/ui/button"
import { FEATURE_GROUPS, FEATURE_LISTS, featureCount, flagsBelow, hasFlag, holdOf, pendingOf, type FeatureNode } from "@/data/features"
import { trFeature } from "@/data/features-en"
import { tx, useUiLang } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type Mode = "default" | "all" | "none"

/** Pending (clock) / Hold (pause) as an icon — with a count when it stands for several (a List row, or a folded row) */
function Status({ kind, n }: { kind: "pending" | "hold"; n?: number }) {
  const Icon = kind === "pending" ? ClockIcon : CirclePauseIcon
  const name = kind === "pending" ? "Pending" : "Hold"
  return (
    <span title={n ? `${name} ${n}` : name} aria-label={n ? `${name} ${n}` : name}
      className={cn("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums", kind === "pending" ? "bg-warning-soft text-warning-ink" : "bg-info-soft text-info-ink")}>
      <Icon className="size-3.5" />{n ? n : null}
    </span>
  )
}

/** a node's own status, and — on a row that is folded — how many sit inside it */
function Flags({ own, below }: { own?: FeatureNode; below?: { pending: number; hold: number } }) {
  return (
    <>
      {own?.pending && <Status kind="pending" />}
      {own?.hold && <Status kind="hold" />}
      {!!below?.pending && <Status kind="pending" n={below.pending} />}
      {!!below?.hold && <Status kind="hold" n={below.hold} />}
    </>
  )
}

/** `via` = the page of the nearest parent that has one — a Pending / Hold row with no page of its own links there */
function NodeView({ n, depth, mode, only, via }: { n: FeatureNode; depth: number; mode: Mode; only: boolean; via?: string }) {
  const lang = useUiLang((s) => s.lang)
  if (only && !hasFlag(n)) return null
  const body = !!(n.how || n.c?.length)
  const href = n.href ?? (n.pending || n.hold ? via : undefined)
  // same columns as a List row: name | status (right) | link (right) — so every level lines up
  const ROW = "flex flex-wrap items-center gap-2 lg:grid lg:grid-cols-[1rem_minmax(0,1fr)_6rem_1rem] lg:gap-3"
  const head = (
    <>
      <span className={cn("min-w-0 text-sm", depth === 0 && "font-medium")}>{trFeature(n.t, lang)}</span>
      <span className="flex flex-wrap items-center gap-1.5 lg:justify-end"><Flags own={n} below={flagsBelow(n)} /></span>
      <span className="ml-auto flex justify-end lg:ml-0">{href && <Link href={href} onClick={(e) => e.stopPropagation()} aria-label={tx("ไปหน้านี้")} className={cn(buttonVariants({ variant: "ghost", size: "icon-xs" }), "-m-1 text-muted-foreground hover:text-primary")}><ArrowUpRightIcon /></Link>}</span>
    </>
  )
  if (!body) {
    return <li className={cn(ROW, "py-1 pl-6")}><MinusIcon className="size-3 shrink-0 text-muted-foreground/60" />{head}</li>
  }
  const open = mode === "all" || (mode === "default" && depth === 0) || (only && hasFlag(n))
  return (
    <li>
      <details className="group" open={open}>
        <summary className={cn(ROW, "cursor-pointer list-none rounded-lg py-1 hover:bg-muted/50")}>
          <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
          {head}
        </summary>
        <div className="ml-2 border-l pl-4">
          {n.how && <p className="py-1 text-xs leading-relaxed text-muted-foreground">{trFeature(n.how, lang)}</p>}
          {n.c && <ul>{n.c.map((c) => <NodeView key={c.t} n={c} depth={depth + 1} mode={mode} only={only} via={n.href ?? via} />)}</ul>}
        </div>
      </details>
    </li>
  )
}

/**
 * Feature tree (owner 2026-11-24): every List of the ERP, its features as a tree you can expand, how each one works, and which
 * parts are Pending. The content is src/data/features.ts. A list that is not written yet is greyed out.
 */
export function FeatureTree() {
  const lang = useUiLang((s) => s.lang)
  const [mode, setMode] = useState<Mode>("none")
  const [ver, setVer] = useState(0)
  // owner 2026-12-08: opens on "only Pending / Hold" — the tree is mostly for seeing what is still open
  const [only, setOnly] = useState(true)
  const pick = (m: Mode) => { setMode(m); setVer((v) => v + 1) }
  const written = FEATURE_LISTS.filter((l) => l.tree)
  const drafts = FEATURE_LISTS.filter((l) => l.draft).length
  const pending = FEATURE_LISTS.reduce((a, l) => a + pendingOf(l), 0)
  const hold = FEATURE_LISTS.reduce((a, l) => a + holdOf(l), 0)
  /** the contents (left) and the cards (right) follow the same filter: only Lists that still have Pending / Hold when it is on */
  const listsOf = (g: string) => FEATURE_LISTS.filter((l) => l.group === g && (!only || pendingOf(l) + holdOf(l) > 0))
  return (
    <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <nav aria-label={tx("สารบัญ")} className="lg:sticky lg:top-4 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto">
        {FEATURE_GROUPS.filter((g) => listsOf(g).length).map((g) => (
          <div key={g} className="mt-2 border-t pt-2 first:mt-0 first:border-t-0 first:pt-0">
            <p className="px-3 py-1 text-2xs font-semibold tracking-wide text-muted-foreground uppercase">{tx(g)}</p>
            <ul>
              {listsOf(g).map((l) => (
                <li key={l.id}>
                  <a href={`#f-${l.id}`} className={cn("flex items-center gap-2 rounded-xl px-3 py-1 text-sm hover:bg-muted", !l.tree && "text-muted-foreground/70")}>
                    <span className="min-w-0 flex-1 truncate">{trFeature(l.label, lang)}</span>
                    {pendingOf(l) > 0 && <Status kind="pending" n={pendingOf(l)} />}
                    {holdOf(l) > 0 && <Status kind="hold" n={holdOf(l)} />}
                    {pendingOf(l) + holdOf(l) === 0 && l.tree && <span className="text-xs text-muted-foreground">✓</span>}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-muted-foreground">{FEATURE_LISTS.length} List · {tx("เขียนละเอียด")} {written.length - drafts} · {tx("ตรวจกับโค้ดแล้ว")} {drafts} · Pending {pending} · Hold {hold}</p>
          <span className="ml-auto flex flex-wrap items-center gap-2">
            <ShowChip label={`${tx("เฉพาะ")} Pending ${pending} / Hold ${hold}`} on={only} onChange={setOnly} />
            <Button variant="outline" size="s" onClick={() => pick("all")}>{tx("กางทั้งหมด")}</Button>
            <Button variant="outline" size="s" onClick={() => pick("none")}>{tx("พับทั้งหมด")}</Button>
          </span>
        </div>
        <div key={ver} className="space-y-3">
          {FEATURE_GROUPS.filter((g) => listsOf(g).length).map((g) => (
            <section key={g} className="space-y-2">
              <h2 className="pt-2 text-sm font-semibold text-muted-foreground">{tx(g)}</h2>
              {listsOf(g).map((l) => {
                if (!l.tree) {
                  return (
                    <div key={l.id} id={`f-${l.id}`} className="flex items-center gap-2 rounded-card-sm bg-card/60 px-4 py-3 text-sm text-muted-foreground ring-1 ring-foreground/5">
                      <span className="flex-1">{trFeature(l.label, lang)}</span><span className="text-xs">{tx("ยังไม่ได้เขียน")}</span>
                    </div>
                  )
                }
                return (
                  <details key={l.id} id={`f-${l.id}`} open={mode !== "none"} className="group scroll-mt-4 rounded-card-sm bg-card px-4 py-3 shadow-sm ring-1 ring-foreground/5">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 lg:grid lg:grid-cols-[1rem_minmax(0,1fr)_6rem_1rem] lg:gap-3">
                      <ChevronRightIcon className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
                      <span className="flex min-w-0 items-baseline gap-2">
                        <span className="truncate text-base font-semibold">{trFeature(l.label, lang)}</span>
                        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{featureCount(l)} {tx("ข้อ")}</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                      {pendingOf(l) > 0 && <Status kind="pending" n={pendingOf(l)} />}
                      {holdOf(l) > 0 && <Status kind="hold" n={holdOf(l)} />}
                      </span>
                      <span className="ml-auto flex justify-end lg:ml-0">
                      {l.href && <Link href={l.href} onClick={(e) => e.stopPropagation()} className={cn(buttonVariants({ variant: "ghost", size: "icon-xs" }), "-m-1 text-primary hover:text-primary")} title={l.href} aria-label={l.href}><ArrowUpRightIcon /></Link>}</span>
                    </summary>
                    {l.purpose && <p className="mt-1 pl-6 text-xs text-muted-foreground">{trFeature(l.purpose, lang)}</p>}
                    <ul className="mt-2">{l.tree.map((n) => <NodeView key={n.t} n={n} depth={0} mode={mode} only={only} via={l.href} />)}</ul>
                  </details>
                )
              })}
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
