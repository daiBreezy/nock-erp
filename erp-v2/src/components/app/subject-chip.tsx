"use client"

import { subjectColor } from "@/components/app/subject-color"
import { subjectAbbr } from "@/domain/rules/settings"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

/**
 * owner 2026-12-03 — a subject in a list is its SHORT code in every language ("Ma", "En", "Sc", "Jp" — the code set in Settings › System › Subjects), never the
 * full name; the full name (translated) opens on hover. One component so every table reads the same.
 */
export function SubjectChip({ subject, className }: { subject: string; className?: string }) {
  const names = useStore((s) => s.system.subjectNames)
  return <span title={tx(subject)} className={cn("inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", subjectColor(subject).chip, className)}>{subjectAbbr(subject, names)}</span>
}
