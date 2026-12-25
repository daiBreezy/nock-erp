"use client"

import { InfoTip } from "@/components/app/info-tip"
import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { CheckIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import type { Branch } from "@/domain/types"
import { report } from "@/lib/feedback"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { tx } from "@/lib/i18n"

export function SettingsCard({ title, hint, action, children, className, bare, hintAsInfo }: { title: string; hint?: string; action?: ReactNode; children?: ReactNode; className?: string; /** the hint lives in an ⓘ beside the title instead of a grey line (owner 2026-11-25) */ hintAsInfo?: boolean; /** no card around it — the content brings its own frame (owner 2026-11-25: the Special Periods list) */ bare?: boolean }) {
  return (
    <section className={cn(!bare && "rounded-card bg-card p-4 shadow-sm ring-1 ring-foreground/5", className)}>
      <div className={cn("flex items-start gap-2", children && "mb-3")}>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{title}{hint && hintAsInfo && <InfoTip text={hint} className="-my-1 ml-1" />}</h2>
          {hint && !hintAsInfo && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Each card edits only the branch fields it owns and saves them on top of the latest stored branch
 *  (like staging's per-tab Save) — so saving one card never overwrites what another card just saved. */
export function useBranchDraft<K extends keyof Branch>(branch: Branch, keys: K[]) {
  const saveBranch = useStore((s) => s.saveBranch)
  const pick = (x: Branch) => Object.fromEntries(keys.map((k) => [k, x[k]])) as Pick<Branch, K>
  const [draft, setDraft] = useState<Pick<Branch, K>>(() => pick(branch))
  const b: Branch = { ...branch, ...draft }
  return {
    b,
    setB: (next: Branch) => setDraft(pick(next)),
    dirty: JSON.stringify(pick(branch)) !== JSON.stringify(draft),
    reset: () => setDraft(pick(branch)),
    save: (msg = tx("บันทึกแล้ว")) => report(saveBranch(b), msg),
  }
}

export function SaveRow({ dirty, onSave, onReset, label = tx("บันทึก") }: { dirty: boolean; onSave: () => void; onReset: () => void; label?: string }) {
  return (
    <div className="mt-4 flex items-center justify-end gap-2">
      {dirty ? (
        <>
          <span className="mr-auto text-xs text-warning">{tx("มีการแก้ไขที่ยังไม่บันทึก")}</span>
          <Button variant="ghost" size="s" onClick={onReset}>{tx("ยกเลิก")}</Button>
          <Button size="s" onClick={onSave}>{label}</Button>
        </>
      ) : (
        <span className="flex items-center gap-1 text-xs text-muted-foreground"><CheckIcon className="size-3.5" />  {tx("บันทึกครบแล้ว")}</span>
      )}
    </div>
  )
}

/** Read-only label/value row, like staging's detail views. */
export function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-2xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <div className="text-sm">{children || <span className="text-muted-foreground">—</span>}</div>
    </div>
  )
}

/** A page-sized panel with no card (owner 2026-12-08): header and bottom CTA bar stay put, only the body scrolls; the three share one centred column (max-w-xl) so the form sits in the middle. Its height is what is left of the window under it. */
export function ViewportPanel({ header, footer, children }: { header: ReactNode; footer: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [h, setH] = useState<number>()
  useLayoutEffect(() => {
    const fit = () => { const r = ref.current?.getBoundingClientRect(); if (r) setH(Math.max(360, Math.round(window.innerHeight - r.top - 24))) }
    fit()
    window.addEventListener("resize", fit)
    return () => window.removeEventListener("resize", fit)
  }, [])
  return (
    <div ref={ref} style={h ? { height: h } : undefined} className="flex min-h-0 flex-col">
      <header className="shrink-0 border-b pb-3"><div className="mx-auto w-full max-w-xl">{header}</div></header>
      <div className="min-h-0 flex-1 overflow-y-auto py-4"><div className="mx-auto w-full max-w-xl">{children}</div></div>
      <footer className="shrink-0 border-t pt-3"><div className="mx-auto w-full max-w-xl">{footer}</div></footer>
    </div>
  )
}
