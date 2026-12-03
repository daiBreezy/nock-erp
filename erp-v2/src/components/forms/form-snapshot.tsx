"use client"

import { useEffect } from "react"
import type { Family, ID, Student } from "@/domain/types"
import { useStore } from "@/store/store"
import { pullCustomFormResponses } from "@/lib/forms"
import { tx } from "@/lib/i18n"
import { ClipboardListIcon } from "lucide-react"
import { Box, CapList } from "@/components/app/student-room"
import { FormCard, type FormActions } from "./form-card"
import { useFormItems } from "./use-form-items"

/**
 * owner 2026-11-26 — the overview's snapshot: every form that went out and is NOT done yet (waiting for the parent · to review · to close),
 * as collapsed cards. Gone from here the moment it is done — it stays in "ฟอร์มทั้งหมด". With `studentId` only that child's forms show.
 * Nothing open = nothing drawn (no empty box).
 */
export function FormSnapshot({ family, studentId, actions, className, boxed, onAll, rows, familyOnly }: { familyOnly?: boolean; /** inside a child's box: that child's forms (the exit notice too) as plain rows under a small heading */ rows?: boolean; family: Family; studentId?: ID; actions?: FormActions; className?: string; /** the family overview: a Box like “คาบสัปดาห์นี้” (title · count · up to 3 rows) instead of loose cards */ boxed?: boolean; onAll?: () => void }) {
  useEffect(() => { pullCustomFormResponses() }, [])
  const { items, subs } = useFormItems(family)
  const open = items.filter((x) => x.open && (!familyOnly || x.studentIds.length === 0) && (!studentId || x.studentIds.includes(studentId)) && !(studentId && !rows && x.kind === "exit"))
  if (!open.length) return null
  if (rows) return (
    <div className={`space-y-1 ${className ?? ""}`}>
      <h4 className="text-xs font-medium text-muted-foreground">{tx("ฟอร์มที่ยังไม่จบงาน")} ({open.length})</h4>
      <CapList items={open.map((it) => <li key={it.key}><FormCard plain item={it} family={family} sub={subs.find((x) => x.id === it.subId)} actions={actions} /></li>)} />
    </div>
  )
  if (boxed) return (
    <Box className={className} icon={ClipboardListIcon} title="ฟอร์มที่ยังไม่จบงาน" big={open.length} onAll={onAll}>
      <CapList items={open.map((it) => <li key={it.key}><FormCard plain item={it} family={family} sub={subs.find((x) => x.id === it.subId)} actions={actions} /></li>)} />
    </Box>
  )
  return (
    <section className={`space-y-2 ${className ?? ""}`}>
      <h3 className="text-sm font-semibold">{tx("ฟอร์มที่ยังไม่จบงาน")} <span className="font-normal text-muted-foreground">({open.length})</span></h3>
      {open.map((it) => <FormCard key={it.key} item={it} family={family} sub={subs.find((x) => x.id === it.subId)} actions={actions} />)}
    </section>
  )
}

/** the same snapshot on ONE child's overview — only that child's forms (their exit notice already has its own panel there) */
export function StudentFormSnapshot({ stu }: { stu: Student }) {
  const family = useStore((s) => s.families.find((f) => f.id === stu.familyId))
  if (!family) return null
  return <FormSnapshot family={family} studentId={stu.id} className="mb-4" />
}
