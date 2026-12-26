// Demo data must be possible in real life (Dai, 2026-12-25): a teacher is never in two places, a room holds one class,
// a student attends one class at a time, and a teacher only teaches their own subjects.
import { fromMinutes, toMinutes } from "@/domain/dates"
import type { Attendance, Klass, LessonSummary, Session, Staff } from "@/domain/types"

// classes the old sample data gave to the wrong person: ครูแพร does not teach คณิต, and co-taught อังกฤษ during their own วิทย์ class
const WRONG_TEACHER: Record<string, string> = { cl_math5_mon: "u_prae", cl_math5_sun: "u_prae", cl_combo6: "u_prae" }
const RIGHT_TEACHER = "u_dai"
const WRONG_HELPER: Record<string, string> = { cl_eng: "u_prae" }

function fixClasses<S extends { classes: Klass[]; sessions: Session[] }>(s: S): S {
  const fix = <T extends { teacherId: string | null; coTeacherIds: string[] }>(x: T, classId: string | null): T => {
    if (!classId) return x
    const teacherId = x.teacherId === WRONG_TEACHER[classId] ? RIGHT_TEACHER : x.teacherId
    return { ...x, teacherId, coTeacherIds: x.coTeacherIds.filter((t) => t !== teacherId && t !== WRONG_HELPER[classId]) }
  }
  return { ...s, classes: s.classes.map((k) => fix(k, k.id)), sessions: s.sessions.map((x) => fix(x, x.classId)) }
}

/** the class sessions stay where the timetable puts them; one-off demo sessions are re-placed around them (or dropped when nothing fits) */
export function withRealisticDemo<S extends { classes: Klass[]; sessions: Session[]; staff: Staff[]; attendance: Attendance[]; summaries: LessonSummary[] }>(input: S): S {
  const s = fixClasses(input)
  const byId = new Map(s.staff.map((t) => [t.id, t]))
  const subjects = (x: Session) => (x.subjects?.length ? x.subjects : [x.subject])
  const teaches = (id: string, x: Session) => subjects(x).every((sub) => byId.get(id)?.subjects.includes(sub))
  const rooms = new Map<string, Set<string>>()
  for (const x of s.sessions) if (x.roomId) (rooms.get(x.branchId) ?? rooms.set(x.branchId, new Set()).get(x.branchId)!).add(x.roomId)

  const placed = new Map<string, Session[]>() // date → sessions already accepted
  const onDay = (x: Session) => placed.get(x.date) ?? placed.set(x.date, []).get(x.date)!
  const meets = (a: Session, b: Session) => toMinutes(a.start) < toMinutes(b.start) + b.minutes && toMinutes(b.start) < toMinutes(a.start) + a.minutes
  const staffOf = (x: Session) => [x.teacherId, ...x.coTeacherIds].filter((t): t is string => !!t)
  const teacherBusy = (x: Session, id: string) => onDay(x).some((o) => meets(x, o) && staffOf(o).includes(id))
  const roomBusy = (x: Session) => !!x.roomId && onDay(x).some((o) => o.branchId === x.branchId && o.roomId === x.roomId && meets(x, o))
  const kidBusy = (x: Session, id: string) => onDay(x).some((o) => meets(x, o) && o.studentIds.includes(id))

  const result = new Map<string, Session | null>()
  for (const x of s.sessions) if (x.classId && !x.cancelled) onDay(x).push(x)

  const loose = s.sessions.filter((x) => !x.classId && !x.cancelled).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
  for (const x of loose) {
    const teachers = [x.teacherId, ...s.staff.filter((t) => t.active && !t.partTime && t.roles.includes("teacher") && t.branchIds.includes(x.branchId)).map((t) => t.id)]
      .filter((id, i, all): id is string => !!id && all.indexOf(id) === i && teaches(id, x))
    const roomIds = x.roomId ? [x.roomId, ...[...(rooms.get(x.branchId) ?? [])].filter((r) => r !== x.roomId)] : [null]
    // its own time first, then the nearest half hour between 09:00 and 20:00
    const from = toMinutes(x.start)
    const starts = [from, ...Array.from({ length: 22 }, (_, i) => 9 * 60 + i * 30).filter((m) => m !== from && m + x.minutes <= 20 * 60).sort((a, b) => Math.abs(a - from) - Math.abs(b - from))]
    let found: Session | null = null
    search: for (const m of starts) {
      const at = m === from ? x : { ...x, start: fromMinutes(m) }
      if (at.studentIds.some((id) => kidBusy(at, id))) continue
      for (const teacherId of teachers) {
        if (teacherBusy(at, teacherId)) continue
        for (const roomId of roomIds) {
          const y = { ...at, teacherId, roomId }
          if (roomBusy(y)) continue
          const coTeacherIds = x.coTeacherIds.filter((t) => t !== teacherId && !teacherBusy(y, t))
          const same = m === from && teacherId === x.teacherId && roomId === x.roomId && coTeacherIds.length === x.coTeacherIds.length
          found = same ? x : { ...y, coTeacherIds }
          break search
        }
      }
    }
    if (found) onDay(found).push(found)
    result.set(x.id, found)
  }

  const sessions = s.sessions.flatMap((x) => { const y = result.get(x.id); return y === undefined ? [x] : y ? [y] : [] })
  const gone = new Set([...result].filter(([, y]) => !y).map(([id]) => id))
  const now = new Map(sessions.map((x) => [x.id, x]))
  const before = new Map(input.sessions.map((x) => [x.id, x]))
  const newTeacher = (sessionId: string, who: string) => (who === before.get(sessionId)?.teacherId ? now.get(sessionId)?.teacherId ?? who : who)
  return {
    ...s,
    sessions,
    attendance: s.attendance.filter((a) => !gone.has(a.sessionId)).map((a) => ({ ...a, markedBy: newTeacher(a.sessionId, a.markedBy) })),
    summaries: s.summaries.filter((m) => !gone.has(m.sessionId)).map((m) => ({ ...m, authorId: newTeacher(m.sessionId, m.authorId) })),
  }
}
