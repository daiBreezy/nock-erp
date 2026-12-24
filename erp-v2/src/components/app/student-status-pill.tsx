"use client"

import { ArchiveIcon, CircleCheckIcon, PauseIcon, RefreshCwIcon, UserRoundPlusIcon } from "@/components/icons"
import { Pill } from "@/components/app/badges"
import { STATUS_PILL } from "@/components/app/student-status"
import type { StudentStatus } from "@/domain/rules/attendance"
import { useLeadSets } from "@/lib/hooks"
import { tx } from "@/lib/i18n"

const ICON = { active: CircleCheckIcon, renewal: RefreshCwIcon, inactive: PauseIcon, archived: ArchiveIcon } as const

/**
 * owner 2026-11-25: a student who has not paid yet is a LEAD — one record, two states — and the pill says so instead of "Inactive".
 * Everyone else keeps the usual status (Active / Renewal / Inactive …).
 */
export function StudentStatusPill({ studentId, status, adaptive }: { studentId: string; status: StudentStatus; /** owner 2026-12-03: when the box (`@container/box`) is narrow the word shrinks to an icon (the word stays as its tooltip) */ adaptive?: boolean }) {
  const sets = useLeadSets()
  const lead = sets.studentIds.has(studentId)
  const tone = lead ? "blue" : STATUS_PILL[status].tone
  const label = lead ? tx("Lead") : STATUS_PILL[status].label
  if (!adaptive) return <Pill tone={tone}>{label}</Pill>
  const Icon = lead ? UserRoundPlusIcon : ICON[status]
  return (
    <>
      <Pill tone={tone} className="@max-[20rem]/box:hidden">{label}</Pill>
      <Pill tone={tone} title={label} className="hidden size-6 justify-center px-0 @max-[20rem]/box:inline-flex"><Icon className="size-3.5" /></Pill>
    </>
  )
}
