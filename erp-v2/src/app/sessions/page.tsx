"use client"

import { personThumb } from "@/components/app/photo-cell"
import { usePeriod } from "@/components/app/period-control"
import { BranchCode, useBranchScope } from "@/components/app/branch-scope"
import { staffAt } from "@/domain/rules/permissions"
import { useState } from "react"
import { CalendarClockIcon, CalendarDaysIcon, CircleCheckIcon, PlayIcon } from "@/components/icons"
import { ListPage, SearchBox } from "@/components/app/page-layout"
import { matchesQuery } from "@/domain/rules/people"
import { Kpi } from "@/components/app/kpi"
import { FilterMenu } from "@/components/app/filter-menu"
import { SessionSheet } from "@/components/app/session-sheet"
import { WORK_ORDER } from "@/components/app/work-state"
import { WORK_LABEL, findConflicts, workState, type WorkState } from "@/domain/rules/scheduling"
import { SessionListTable } from "@/components/calendar/session-list-table"
import { useBranch, useLookup, useNow, useQueryState } from "@/lib/hooks"
import { useStore } from "@/store/store"
import { removedWithClass } from "@/domain/rules/scheduling"
import { nm } from "@/lib/i18n"


/** Session list for daily operations: what needs attendance / summaries right now. */
export default function SessionsPage() {
  const now = useNow()
  const branch = useBranch()
  // owner 2026-10-09: Director / Area Manager can list several branches at once
  const scope = useBranchScope()
  const me = useStore((s) => s.me())
  const sessions = useStore((s) => s.sessions)
  const attendance = useStore((s) => s.attendance)
  const summaries = useStore((s) => s.summaries)
  const classes = useStore((s) => s.classes)
  const staff = useStore((s) => s.staff)
  const L = useLookup()
  // owner 2026-10-09: the shared date control — default this week (same on Sessions / Attendance / Summaries)
  const period = usePeriod("week", { modes: ["day", "week"] })
  // everyone sees every session by default; teachers get a one-tap "only mine" filter
  const [teacher, setTeacher] = useState("")
  const [workParam, setWorkParam] = useQueryState<WorkState | "all">("work", "all")
  const work = workParam === "all" ? null : workParam
  const setWork = (w: WorkState | null) => setWorkParam(w ?? "all")
  const [openId, setOpenId] = useState<string | null>(null)
  const [q, setQ] = useState("")
  const [subject, setSubject] = useState("")
  const students = useStore((s) => s.students)

  const { from, to } = period
  // owner 2026-10-13: search by class, subject, teacher or student
  const hit = (s: (typeof sessions)[number]) => !q || matchesQuery(q, [classes.find((k) => k.id === s.classId)?.name, s.subject, ...[s.teacherId, ...s.coTeacherIds].map((t) => L.teacher(t).label), ...s.studentIds.flatMap((id) => { const x = students.find((st) => st.id === id); return [x?.nickname, x?.name] })])
  const list = sessions
    .filter((s) => scope.ids.includes(s.branchId) && s.date >= from && s.date <= to && !removedWithClass(s, classes))
    .filter((s) => !teacher || s.teacherId === teacher || s.coTeacherIds.includes(teacher))
    .filter(hit)
    .filter((s) => !subject || s.subject === subject || (s.subjects ?? []).includes(subject))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  const withState = list.map((s) => ({ s, w: workState(s, now, attendance, summaries) }))
  const counts: Partial<Record<WorkState, number>> = {}
  withState.forEach(({ w }) => (counts[w.state] = (counts[w.state] ?? 0) + 1))
  const shown = withState.filter(({ w }) => !work || w.state === work)
  const conflictIds = new Set(findConflicts(shown.map(({ s }) => s).filter((x) => x.branchId === branch.id), branch, staff).flatMap((c) => c.sessionIds))

  const pick = (w: WorkState) => setWork(work === w ? null : w)

  return (
    <ListPage branch={scope.select} title="คาบเรียน" description="ทุกคนมีสถานะ “มา” โดยปริยาย — กดคาบเพื่อดู ตั้งลา/ย้าย หรือเขียนสรุป"
      kpis={<>
        <Kpi icon={CalendarDaysIcon} label="คาบในช่วงนี้" value={withState.filter(({ w }) => w.state !== "cancelled").length} onClick={() => setWork(null)} />
        <Kpi icon={PlayIcon} label="กำลังเรียน" value={counts.live ?? 0} tone="emerald" onClick={() => pick("live")} active={work === "live"} />
        <Kpi icon={CalendarClockIcon} label="รอเริ่ม" value={counts.scheduled ?? 0} onClick={() => pick("scheduled")} active={work === "scheduled"} />
        <Kpi icon={CircleCheckIcon} label="จบแล้ว" value={counts.done ?? 0} tone="emerald" onClick={() => pick("done")} active={work === "done"} />
      </>}
      period={period.control}
      search={<SearchBox value={q} onChange={setQ} placeholder="ค้นหาคลาส / ครู / นักเรียน" />}
      filters={<>
        <FilterMenu fields={[
          { id: "subject", label: "วิชา", value: subject, onChange: setSubject, placeholder: "ทุกวิชา", options: branch.subjects.map((x) => ({ value: x, label: x })) },
          { id: "teacher", label: "ครู", value: teacher, onChange: setTeacher, placeholder: "ครูทุกคน", options: [
            ...(me.roles.includes("teacher") ? [{ value: me.id, thumb: personThumb(me), label: "เฉพาะคาบของฉัน" }] : []),
            ...staff.map((t) => staffAt(t, branch.id)).filter((t) => t.roles.includes("teacher") && t.branchIds.includes(branch.id) && t.id !== me.id).map((t) => ({ value: t.id, thumb: personThumb(t), label: nm(t.nickname) })),
          ] },
          // every state, incl. the ones without a card (รอเริ่ม / กำลังเรียน / ยกเลิก)
          { id: "work", label: "สถานะ", value: work ?? "", onChange: (v) => setWork((v || null) as WorkState | null), placeholder: `ทุกสถานะ (${withState.length})`, options: WORK_ORDER.map((w) => ({ value: w, label: `${WORK_LABEL[w]} (${counts[w] ?? 0})` })) },
        ]} />
      </>}>

      {/* owner 2026-12-21: the same table as Calendar › List */}
      <SessionListTable sessions={shown.map(({ s }) => s)} conflictIds={conflictIds} now={now} classes={classes} onOpen={setOpenId} mineId={me.id} id="sessions-list" />
      <SessionSheet sessionId={openId} onClose={() => setOpenId(null)} />
    </ListPage>
  )
}
