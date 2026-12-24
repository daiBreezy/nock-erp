"use client"

import { staffAt } from "@/domain/rules/permissions"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { ArchiveIcon, ArchiveRestoreIcon, CalendarDaysIcon, CheckCircle2Icon, PencilIcon, UserMinusIcon } from "@/components/icons"
import { NativeSelect } from "@/components/app/native-select"
import { StudentSheet } from "@/components/app/student-sheet"
import { Field } from "@/components/app/student-form"
import { gradeTone } from "@/components/app/subject-color"
import { TeacherPicker } from "@/components/app/teacher-picker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ClassDialog, IssueLine } from "@/components/app/class-dialog"
import {EntityPanel, FormShell, PanelBody, PanelFooter, PanelForm, PanelMore, PanelHeader } from "@/components/app/form-shell"
import { Textarea } from "@/components/ui/textarea"
import { endTime, fmtDate, TH_DAYS_FULL, toDateStr } from "@/domain/dates"
import * as Seats from "@/domain/rules/seats"
import { can } from "@/domain/rules/permissions"
import { applyClassEdit, classCapacity, sessionState, studentClashes, subjectsOf, validateClass, type Issue } from "@/domain/rules/scheduling"
import type { ID, Weekday } from "@/domain/types"
import { report } from "@/lib/feedback"
import { useBranch, useLookup, useNow } from "@/lib/hooks"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"
import { nm, sj } from "@/lib/i18n"

/**
 * Class panel (owner 2026-10-09): View → แก้ไข → back, in one panel; "new" = the create-class form, closed when done
 * (it can create several classes at once). Header · Body · Bottom, actions in the bottom bar.
 * Used by the class list and the session dialog's "แก้คลาส".
 */
export function ClassSheet({ id, onClose, startEditing }: { id: ID | "new" | null; onClose: () => void; startEditing?: boolean }) {
  const [editing, setEditing] = useState(!!startEditing)
  return (
    <EntityPanel open={id !== null} onClose={onClose} wide={id === "new"}>
      {id === "new" ? (
        <PanelForm><ClassDialog prefill={{}} onClose={onClose} /></PanelForm>
      ) : id && (editing ? <ClassEdit id={id} onDone={() => setEditing(false)} /> : <ClassView id={id} onEdit={() => setEditing(true)} onClose={onClose} />)}
    </EntityPanel>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-1.5 text-sm">
      <span className="w-24 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  )
}

function ClassView({ id, onEdit, onClose }: { id: ID; onEdit: () => void; onClose: () => void }) {
  const k = useStore((s) => s.classes.find((c) => c.id === id)!)
  const sessions = useStore((s) => s.sessions)
  const me = useStore((s) => s.me())
  const deactivate = useStore((s) => s.deactivateClass)
  const restore = useStore((s) => s.restoreClass)
  const remove = useStore((s) => s.removeStudentFromClass)
  const branch = useBranch()
  const now = useNow()
  const L = useLookup()
  const course = useStore((s) => s.courses).find((x) => x.id === k.courseId)
  const [closing, setClosing] = useState(false)
  const [reason, setReason] = useState("")
  const [removing, setRemoving] = useState<ID | null>(null)
  const [studentOpen, setStudentOpen] = useState<ID | null>(null)
  const future = sessions.filter((s) => s.classId === k.id && !s.cancelled && sessionState(s, now) === "upcoming")
  const past = sessions.filter((s) => s.classId === k.id && s.date < toDateStr(now)).length
  const manage = can(me, "class.manage")
  return (
    <>
      <PanelHeader title={nm(k.name)}
        description={<>
          {/* owner Row 16 (2026-10-28): show the linked course name so the class is easy to place */}
          {course && <span className="block font-medium">{nm(course.name)}</span>}
          {sj(k.subject)} · {k.grades.join(", ")} · {k.type === "single" ? "เดี่ยว" : "กลุ่ม"}{!k.active && " · ปิดแล้ว"}
        </>} />
      <PanelBody>
        <div className="flex divide-x rounded-2xl bg-muted/50 py-2 text-center">
          <div className="flex-1"><p className="text-2xs text-muted-foreground">เรียนไปแล้ว</p><p className="text-lg font-semibold tabular-nums">{past} คาบ</p></div>
          <div className="flex-1"><p className="text-2xs text-muted-foreground">เหลือ</p><p className="text-lg font-semibold tabular-nums">{future.length} คาบ</p></div>
          <div className="flex-1"><p className="text-2xs text-muted-foreground">นักเรียน</p><p className="text-lg font-semibold tabular-nums">{k.studentIds.length}/{classCapacity(k)}</p></div>
        </div>
        <section className="divide-y rounded-2xl border px-3">
          <Row label="วัน · เวลา">{TH_DAYS_FULL[k.weekday]} {k.start}–{endTime(k.start, k.minutes)} <span className="text-xs text-muted-foreground">({k.minutes} นาที)</span></Row>
          <Row label="ห้อง">{L.room(k.roomId)}</Row>
          <Row label="ครู">{[k.teacherId, ...k.coTeacherIds].filter(Boolean).map((t, i) => <span key={t}>{i > 0 && ", "}{i === 0 && "★ "}{L.teacher(t).label}</span>)}{!k.teacherId && <span className="text-danger">ยังไม่มีครู</span>}</Row>
          <Row label="สาขา">{nm(branch.name)}</Row>
        </section>
        <section>
          <h3 className="mb-2 text-sm font-semibold">นักเรียน ({k.studentIds.length}/{classCapacity(k)})</h3>
          <ul className="divide-y rounded-2xl border">
            {k.studentIds.map((sid) => {
              const st = L.student(sid)
              return (
                <li key={sid} className="flex items-center gap-2 p-2">
                  <Button variant="row" size="inline" onClick={() => setStudentOpen(sid)} className="min-w-0 flex-1 truncate text-left text-sm hover:underline">
                    {nm(st?.nickname)} <span className={cn("rounded px-1 text-2xs font-semibold", gradeTone(st?.grade ?? ""))}>{st?.grade}</span>
                  </Button>
                  {k.active && manage && (removing === sid ? (
                    <span className="flex items-center gap-1 text-xs">
                      ออกจากคลาส + คาบที่ยังไม่เริ่ม?
                      <Button size="xs" variant="destructive" onClick={() => report(remove(k.id, sid), (v) => `เอาออกแล้ว · ${v.removedFrom} คาบ (ประวัติเดิมยังอยู่)`) && setRemoving(null)}>ยืนยัน</Button>
                      <Button size="xs" variant="ghost" onClick={() => setRemoving(null)}>ไม่</Button>
                    </span>
                  ) : (
                    <Button size="icon-s" variant="ghost" aria-label="เอาออกจากคลาส" onClick={() => setRemoving(sid)}><UserMinusIcon /></Button>
                  ))}
                </li>
              )
            })}
            {k.studentIds.length === 0 && <li className="p-4 text-center text-sm text-muted-foreground">ยังไม่มีนักเรียน — เพิ่มจากปฏิทิน (เปิดคาบ → เพิ่มนักเรียน) หรือเมื่อชำระเงินแล้วระบบเพิ่มให้อัตโนมัติ</li>}
          </ul>
        </section>
        {closing && (
          <section className="space-y-2 rounded-2xl border border-danger/30 p-3">
            {/* NEGATIVE-ACTIONS.md: archive, never hard-delete — upcoming sessions are soft-cancelled, history stays */}
            <p className="text-sm">เก็บคลาสเข้าคลังจะ <b>ยกเลิก {future.length} คาบที่ยังไม่เริ่ม</b> และคลาสนี้จะไม่ถูกเสนอให้ย้ายเรียนชดเชยอีก · ประวัติที่เรียนไปแล้วยังอยู่ · เอากลับมาได้</p>
            <Textarea rows={2} placeholder="เหตุผล (จำเป็น)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button size="s" variant="ghost" onClick={() => setClosing(false)}>ไม่เก็บ</Button>
              <Button size="s" variant="destructive" disabled={!reason.trim()} onClick={() => report(deactivate(k.id, reason), (v) => `เก็บคลาสเข้าคลังแล้ว · ยกเลิก ${v.cancelled} คาบ`) && onClose()}>ยืนยันเก็บเข้าคลัง</Button>
            </div>
          </section>
        )}
      </PanelBody>
      {manage && (
        <PanelFooter>
          {/* owner 2026-10-12: negative actions behind ⋯ · NEGATIVE-ACTIONS.md §5: archived class can be restored */}
          {k.active
            ? <PanelMore items={[{ label: "เก็บเข้าคลัง", icon: ArchiveIcon, destructive: true, onClick: () => setClosing(true) }]} />
            : <Button variant="outline" onClick={() => report(restore(k.id), "เอาคลาสกลับจากคลังแล้ว")}><ArchiveRestoreIcon /> เอากลับจากคลัง</Button>}
          <Button variant="outline" className="ml-auto" onClick={onEdit}><PencilIcon /> แก้ไข</Button>
        </PanelFooter>
      )}
      <StudentSheet studentId={studentOpen} onClose={() => setStudentOpen(null)} />
    </>
  )
}

/**
 * Edit mode (owner 2026-12-21): the class's details as they were set when it was created (read-only, so you know what you
 * are changing) + name · day · time · length · room · teachers. Every change is checked LIVE with the same rules as
 * "create class" — teacher / room clash, closed day, teacher not teaching the subject — plus what it does to the
 * students (double-booked, hour packs, standing part-time seats). Only sessions that haven't started change.
 */
function ClassEdit({ id, onDone }: { id: ID; onDone: () => void }) {
  const k = useStore((s) => s.classes.find((c) => c.id === id)!)
  const staff = useStore((s) => s.staff)
  const sessions = useStore((s) => s.sessions)
  const holidays = useStore((s) => s.holidays)
  const attendance = useStore((s) => s.attendance)
  const course = useStore((s) => s.courses).find((x) => x.id === k.courseId)
  const update = useStore((s) => s.updateClass)
  const branch = useBranch()
  const now = useNow(60_000)
  const L = useLookup()
  const router = useRouter()
  const [name, setName] = useState(k.name)
  const [weekday, setWeekday] = useState<Weekday>(k.weekday)
  const [start, setStart] = useState(k.start)
  const [minutes, setMinutes] = useState(k.minutes)
  const [roomId, setRoomId] = useState(k.roomId ?? "")
  const [sel, setSel] = useState({ ids: [k.teacherId, ...k.coTeacherIds].filter(Boolean) as string[], primaryId: k.teacherId ?? "" })
  const teachers = staff.map((t) => staffAt(t, branch.id)).filter((t) => t.active && t.roles.includes("teacher") && t.branchIds.includes(branch.id))
  const patch = { weekday, start, minutes, roomId: roomId || null, teacherId: sel.primaryId || null, coTeacherIds: sel.ids.filter((x) => x !== sel.primaryId) }
  const scheduleDirty = weekday !== k.weekday || start !== k.start || minutes !== k.minutes || patch.roomId !== k.roomId || patch.teacherId !== k.teacherId || patch.coTeacherIds.join() !== k.coTeacherIds.join()
  const dirty = scheduleDirty || name.trim() !== k.name
  // live check — same rules as create-class, ignoring this class's own sessions
  const issues: Issue[] = scheduleDirty ? validateClass({ ...k, ...patch, startDate: toDateStr(now) }, { branch, staff, sessions, holidays, ignoreClassId: k.id, now }) : []
  const dry = scheduleDirty ? applyClassEdit(k, patch, sessions, now, attendance) : null
  const changedIds = dry ? dry.sessions.filter((x, i) => x !== sessions[i]).map((x) => x.id) : []
  const clashes = dry ? studentClashes(dry.sessions, changedIds) : []
  const effects: Issue[] = []
  if (dry && dry.changed > 0 && (weekday !== k.weekday || start !== k.start || minutes !== k.minutes) && k.studentIds.length > 0)
    effects.push({ field: "studentIds", message: `เวลาเรียนเปลี่ยนสำหรับนักเรียน ${k.studentIds.length} คน — อย่าลืมแจ้งผู้ปกครอง`, level: "warn" })
  if (minutes !== k.minutes && k.studentIds.length > 0)
    effects.push({ field: "minutes", message: `ความยาวคาบเปลี่ยน ${k.minutes} → ${minutes} นาที — แพ็กชั่วโมงหักตามนาทีที่เรียนจริง ชั่วโมงที่เหลือของนักเรียนจะเปลี่ยนตาม`, level: "override" })
  const badSeats = Object.entries(k.seats ?? {}).filter(([, seat]) => minutes !== k.minutes && Seats.validateSeat(seat, minutes))
  if (badSeats.length) effects.push({ field: "seats", message: `เวลาเรียนบางส่วนที่ตั้งไว้ของ ${badSeats.map(([sid]) => nm(L.student(sid)?.nickname)).join(", ")} ไม่พอดีกับความยาวใหม่ — ตรวจที่ เวลาเรียนของนักเรียน`, level: "override" })
  for (const c of clashes)
    effects.push({ field: "studentIds", message: `${nm(L.student(c.studentId)?.nickname)} เรียน ${c.withSubject} เวลาเดียวกัน: ${c.dates.slice(0, 3).map((d) => fmtDate(d, { weekday: true })).join(", ")}${c.dates.length > 3 ? ` +${c.dates.length - 3} วัน` : ""}`, level: "override" })
  if (dry && dry.kept > 0) effects.push({ field: "kept", message: `${dry.kept} คาบคงเดิม (เรียนไปแล้ว / มีเช็คชื่อ / แก้แยกไว้) · เปลี่ยน ${dry.changed} คาบ`, level: "warn" })
  const blocked = issues.some((i) => i.level === "block")
  const nextSession = sessions.filter((x) => x.classId === k.id && !x.cancelled && sessionState(x, now) === "upcoming").sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))[0]
  const save = () => report(
    update(k.id, { ...patch, name: name.trim() || k.name }),
    (v) => `บันทึกแล้ว · เปลี่ยน ${v.changed} คาบ${v.kept ? ` · คงเดิม ${v.kept} คาบ` : ""}`,
  ) && onDone()
  const past = sessions.filter((x) => x.classId === k.id && x.date < toDateStr(now)).length
  return (
    <PanelForm>
      <FormShell title={`แก้ไข ${nm(k.name)}`} description="มีผลกับคาบที่ยังไม่เริ่มเท่านั้น — คาบที่เรียนไปแล้ว มีเช็คชื่อ หรือแก้แยกไว้ จะไม่ถูกเปลี่ยน" onClose={onDone}
        footer={<>
          {nextSession && <Button variant="outline" className="mr-auto" onClick={() => router.push(`/calendar?sessionId=${nextSession.id}`)}><CalendarDaysIcon /> ดูในปฏิทิน</Button>}
          <Button variant="ghost" onClick={onDone}>ยกเลิก</Button><Button disabled={!dirty || blocked} onClick={save}>บันทึก</Button>
        </>}>
        {/* what the class is — as set when it was created (these don't change here) */}
        <section className="divide-y rounded-2xl border px-3">
          {course && <Row label="คอร์ส">{nm(course.name)}</Row>}
          <Row label="วิชา">{subjectsOf(k).map((x) => sj(x)).join(", ")}</Row>
          <Row label="ระดับชั้น">{k.layout === "teacher" ? "ทุกระดับ (บล็อกครู)" : k.grades.join(", ") || "—"}</Row>
          <Row label="ประเภท">{k.kind === "learning" ? "Learning" : k.kind} · {k.type === "single" ? "เดี่ยว" : "กลุ่ม"}{k.layout === "teacher" ? " · บล็อกครู" : ""}</Row>
          <Row label="เริ่มสอน">{fmtDate(k.startDate, { year: true })} <span className="text-xs text-muted-foreground">(เรียนไปแล้ว {past} คาบ)</span></Row>
          <Row label="นักเรียน">{k.studentIds.length}/{classCapacity(k)} คน</Row>
        </section>
        <Field label="ชื่อคลาส"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label="วัน"><NativeSelect value={String(weekday)} onChange={(e) => setWeekday(Number(e.target.value) as Weekday)} options={TH_DAYS_FULL.map((d, i) => ({ value: String(i), label: d, disabled: !branch.hours[i as Weekday] }))} /></Field>
          <Field label="เริ่ม"><Input type="time" step={300} value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="นาที"><Input type="number" min={5} step={5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /></Field>
        </div>
        <Field label="ห้อง"><NativeSelect value={roomId} onChange={(e) => setRoomId(e.target.value)} placeholder="ยังไม่ระบุ" options={branch.rooms.map((r) => ({ value: r.id, label: nm(r.name) }))} /></Field>
        <Field label="ครู (★ = ครูหลัก)"><TeacherPicker teachers={teachers} subject={k.subject} value={sel} onChange={setSel} /></Field>
        {/* live check — what this change would run into */}
        {scheduleDirty && (
          <section className="space-y-1.5 rounded-2xl border p-3 text-sm">
            <p className="text-xs font-semibold text-muted-foreground">ตรวจผลกระทบก่อนบันทึก</p>
            {issues.length + effects.length === 0
              ? <p className="flex items-center gap-2 text-success"><CheckCircle2Icon className="size-4" /> ไม่พบคาบชน ไม่มีผลกระทบที่ต้องระวัง</p>
              : <ul className="space-y-1.5">{[...issues, ...effects].map((x, i) => <IssueLine key={i} issue={x} />)}</ul>}
          </section>
        )}
      </FormShell>
    </PanelForm>
  )
}
