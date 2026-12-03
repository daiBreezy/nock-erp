"use client"

import { buildActivity, type ActivityEvent, type ActivityScope } from "@/domain/rules/activity"
import { tx } from "@/lib/i18n"
import { useStore } from "@/store/store"

/** the same feed (domain/rules/activity.ts) cut down to ONE student or family — for their panels (owner 2026-11-27) */
export function useActivityFor(scope: ActivityScope, limit = 60): ActivityEvent[] {
  const students = useStore((s) => s.students)
  const invoices = useStore((s) => s.invoices)
  const attendance = useStore((s) => s.attendance)
  const sessions = useStore((s) => s.sessions)
  const leads = useStore((s) => s.leads)
  const parentRequests = useStore((s) => s.parentRequests ?? [])
  const creditNotes = useStore((s) => s.creditNotes)
  const formSends = useStore((s) => s.formSends ?? [])
  return buildActivity({ students, invoices, attendance, sessions, leads, parentRequests, creditNotes, formSends, tr: tx }, scope, limit)
}
