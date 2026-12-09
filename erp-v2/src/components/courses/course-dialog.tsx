"use client"

import { tx, nm } from "@/lib/i18n"
import { useState } from "react"
import { AlertTriangleIcon, CheckIcon, ChevronDownIcon, LayersIcon, MapPinIcon, StarIcon, TagIcon, UserIcon, UsersIcon } from "lucide-react"
import { NativeSelect } from "@/components/app/native-select"
import { Field } from "@/components/app/student-form"
import { gradeTone } from "@/components/app/subject-color"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FormShell } from "@/components/app/form-shell"
import { InfoTip } from "@/components/app/info-tip"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { fmtDate, fmtMoney } from "@/domain/dates"
import { chartPrice, defaultCourseName, needsPriceReason } from "@/domain/rules/course"
import { brandPriceUnits, durationLabel, durationsOf, GRADE_GROUPS, PACKAGE_LABEL, priceRange, sortGrades } from "@/domain/rules/settings"
import type { Branch, Course, PriceUnit } from "@/domain/types"
import { uid } from "@/data/seed"
import { report } from "@/lib/feedback"
import { romanizeName } from "@/domain/rules/romanize"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

const UNITS: PriceUnit[] = ["month", "week", "hour", "session"]

export function emptyCourse(branch: Branch): Course {
  return {
    id: uid("co"), branchId: branch.id, name: "", kind: "single", format: "group", subjects: branch.subjects.slice(0, 1), grades: [],
    unit: "month", duration: 1, price: 0, courseFee: 0, active: true,
  }
}

/** Create / Edit Course — same fields as staging (teachers are set per Class, not here). */
export function CourseDialog({ branch, initial, onClose, onSaved }: { branch: Branch; initial: Course; onClose: () => void; onSaved?: (c: Course) => void }) {
  const save = useStore((s) => s.saveCourse)
  const isNew = !useStore((s) => s.courses.some((c) => c.id === initial.id))
  const [c, setC] = useState<Course>(initial)
  const [priceTouched, setPriceTouched] = useState(!isNew)
  const [dated, setDated] = useState(!!(initial.from || initial.to))
  const [showPlans, setShowPlans] = useState(false)

  const chart = chartPrice(branch, c)
  // until the price is edited by hand it follows the chart, like staging's "auto-filled from the branch chart"
  const set = (patch: Partial<Course>) => {
    const next = { ...c, ...patch }
    const cp = chartPrice(branch, next).price
    setC(!priceTouched && cp !== null ? { ...next, price: cp } : next)
  }
  const durations = durationsOf(branch, c.unit)
  const reasonNeeded = c.grades.length > 0 && needsPriceReason(branch, c)
  const allGrades = sortGrades(branch.grades)

  const toggleSubject = (s: string) =>
    set({ subjects: c.kind === "single" ? [s] : c.subjects.includes(s) ? c.subjects.filter((x) => x !== s) : [...c.subjects, s] })

  const submit = () => {
    const out = dated ? c : { ...c, from: undefined, to: undefined }
    const r = save(out)
    if (report(r, isNew ? "สร้างคอร์สแล้ว" : "บันทึกคอร์สแล้ว")) { if (onSaved) onSaved(r.value); else onClose() }
  }

  return (
    <FormShell className="sm:max-w-2xl" onClose={onClose} title={isNew ? "สร้างคอร์ส" : "แก้ไขคอร์ส"}
      description="ครูผู้สอนตั้งที่ Create Class — คอร์สกำหนดวิชา ระดับชั้น แพ็กเกจ และราคา"
      footer={<>
        <label className="mr-auto flex items-center gap-2 text-sm"><Switch checked={c.active} onCheckedChange={(v) => setC({ ...c, active: v })} /> {c.active ? "เปิดขาย (Active)" : "ปิดขาย (Inactive)"}</label>
        <Button variant="ghost" onClick={onClose}>ยกเลิก</Button>
        <Button onClick={submit}>{isNew ? "สร้างคอร์ส" : "บันทึก"}</Button>
      </>}>

        {/* branch card + package plans (staging) */}
        <div className="rounded-2xl bg-muted/40 p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <MapPinIcon className="size-4 text-primary" />
            <span className="font-medium">สาขา{nm(branch.name)}</span>
            <InfoTip text="คอร์ส คลาส และคาบเรียนจะอยู่ในสาขานี้" />
            <Button variant="outline" size="inline" type="button" onClick={() => setShowPlans(!showPlans)} className="ml-auto flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs">
              <TagIcon className="size-3.5 text-primary" />
              <b>{UNITS.reduce((n, u) => n + durationsOf(branch, u).length, 0)}</b> แพ็กเกจ
              <ChevronDownIcon className={cn("size-3.5 transition-transform", showPlans && "rotate-180")} />
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1 text-xs">
            <span className="text-muted-foreground">วิชา</span>
            {branch.subjects.map((s) => <span key={s} className="rounded-full bg-background px-2 py-0.5">{s}</span>)}
            <span className="ml-2 text-muted-foreground">ระดับชั้น</span>
            {allGrades.map((g) => <span key={g} className={cn("rounded-full px-2 py-0.5", gradeTone(g))}>{g}</span>)}
          </div>
          {showPlans && (
            <div className="mt-2 grid gap-1 rounded-xl bg-background p-2 sm:grid-cols-2">
              {UNITS.flatMap((u) => durationsOf(branch, u).map((d) => {
                const r = priceRange(branch, u, d)
                return (
                  <div key={`${u}${d}`} className="flex items-center justify-between rounded-lg px-2 py-1 text-xs">
                    <span>{u === "month" ? "รายเดือน" : durationLabel(u, d)} <span className="text-muted-foreground">· {r?.count ?? 0} ราคา</span></span>
                    <span className="tabular-nums">{r ? (r.min === r.max ? fmtMoney(r.min) : `${fmtMoney(r.min)}–${fmtMoney(r.max)}`) : "—"}</span>
                  </div>
                )
              }))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
        <div className="inline-flex w-fit rounded-full bg-muted p-1">
          {([["single", "Single", StarIcon], ["bundle", "Bundle", LayersIcon]] as const).map(([k, label, Icon]) => (
            <Button variant="ghost" size="inline" key={k} type="button" onClick={() => set({ kind: k, subjects: k === "single" ? c.subjects.slice(0, 1) : c.subjects })}
              className={cn("flex items-center gap-1.5 rounded-full px-4 py-1 text-sm", c.kind === k ? "bg-foreground font-medium text-background" : "text-muted-foreground")}>
              <Icon className="size-3.5" /> {label}
            </Button>
          ))}
        </div>
        {/* owner 2026-09-30: the branch decides which course types it offers — เรียนเดี่ยว (Private) or กลุ่ม */}
        <div className="inline-flex w-fit rounded-full bg-muted p-1" title="รูปแบบการเรียน — ใบแจ้งหนี้จะเลือกได้เฉพาะคลาสแบบเดียวกัน">
          {([["group", "กลุ่ม", UsersIcon], ["single", "เดี่ยว", UserIcon]] as const).map(([k, label, Icon]) => (
            <Button variant="ghost" size="inline" key={k} type="button" onClick={() => set({ format: k })}
              className={cn("flex items-center gap-1.5 rounded-full px-4 py-1 text-sm", c.format === k ? "bg-foreground font-medium text-background" : "text-muted-foreground")}>
              <Icon className="size-3.5" /> {label}
            </Button>
          ))}
        </div>
        </div>

        <div className="space-y-4">
          <Field label="ชื่อคอร์ส" hint="เว้นว่าง = ตั้งจากวิชา + ระดับชั้น">
            <Input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} placeholder={defaultCourseName(c.subjects, c.grades) || "เช่น คณิต ป.5"} />
          </Field>

          <Field label="ชื่อภาษาอังกฤษ" hint="เว้นว่าง = สะกดจากชื่อไทยให้อัตโนมัติ">
            <Input value={c.nameEn ?? ""} onChange={(e) => setC({ ...c, nameEn: e.target.value })} placeholder={romanizeName(c.name || defaultCourseName(c.subjects, c.grades)) || "e.g. Math P.5 Monthly"} />
          </Field>

          <Field label={c.kind === "single" ? "วิชา * (เลือก 1)" : "วิชา * (เลือกอย่างน้อย 2)"}>
            <div className="flex flex-wrap gap-2">
              {branch.subjects.map((s) => {
                const on = c.subjects.includes(s)
                return (
                  <Button variant="ghost" size="inline" key={s} type="button" onClick={() => toggleSubject(s)}
                    className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm", on ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted")}>
                    {on && <CheckIcon className="size-3.5" />}{s}
                  </Button>
                )
              })}
            </div>
          </Field>

          <Field label="ระดับชั้น *">
            <div className="space-y-2">
              {GRADE_GROUPS.map((g) => ({ ...g, grades: g.grades.filter((x) => allGrades.includes(x)) })).filter((g) => g.grades.length).map((g) => (
                <div key={g.name}>
                  <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                    {nm(g.name)}
                    {(() => {
                      const all = g.grades.every((x) => c.grades.includes(x))
                      return <Button variant="ghost" size="xs" type="button" className={cn("-my-1", all ? "text-muted-foreground" : "text-primary")} onClick={() => set({ grades: all ? c.grades.filter((x) => !g.grades.includes(x)) : sortGrades([...new Set([...c.grades, ...g.grades])]) })}>{all ? tx("ล้างทั้งหมด") : tx("เลือกทั้งหมด")}</Button>
                    })()}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {g.grades.map((gr) => {
                      const on = c.grades.includes(gr)
                      return (
                        <Button variant="ghost" size="inline" key={gr} type="button" onClick={() => set({ grades: sortGrades(on ? c.grades.filter((x) => x !== gr) : [...c.grades, gr]) })}
                          className={cn("rounded-full border px-3 py-1 text-sm", on ? cn("border-transparent", gradeTone(gr)) : "hover:bg-muted")}>
                          {gr}
                        </Button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="แพ็กเกจ (Duration type) *" hint={c.unit === "hour" ? "ซื้อเป็นชั่วโมง หักตามความยาวคาบจริง (24 ชม. ที่คาบ 2 ชม. = 12 คาบ, คาบ 90 นาที = 16 คาบ)"
              : c.unit === "session" ? "ซื้อเป็นจำนวนคาบ หัก 1 คาบต่อคาบที่เรียน ไม่ว่าคาบนั้นยาวกี่ชั่วโมง · ลา/ชดเชยตามกติกาเดียวกับ Hourly · หมดอายุตามวันเริ่ม–จบของคอร์ส (ถ้ากำหนดไว้)"
              : c.unit === "week" ? "ซื้อเป็นสัปดาห์ นับจากวันเริ่ม เรียนกี่คาบก็ได้ในช่วงนั้น"
                : "รายเดือนตามปฏิทิน (วันที่ 1 – สิ้นเดือน) เรียนกี่คาบก็ได้ · เดือนแรก pro-rate 100/60/30%"}>
              <NativeSelect value={c.unit} onChange={(e) => { const unit = e.target.value as PriceUnit; set({ unit, duration: unit === "month" ? 1 : durationsOf(branch, unit)[0] ?? 0 }) }}
                options={brandPriceUnits(branch.brand).concat(c.unit && !brandPriceUnits(branch.brand).includes(c.unit) ? [c.unit] : []).map((u) => ({ value: u, label: PACKAGE_LABEL[u] }))} />
            </Field>
            {c.unit !== "month" && (
              <Field label="ระยะเวลา *">
                <NativeSelect value={String(c.duration)} onChange={(e) => set({ duration: Number(e.target.value) })}
                  options={durations.map((d) => ({ value: String(d), label: durationLabel(c.unit, d) }))} placeholder={durations.length ? undefined : "ยังไม่มีระยะเวลาใน Settings → Packages"} />
              </Field>
            )}
          </div>

          <Field label={`ราคา * ${c.unit === "month" ? "/ เดือน" : `/ ${durationLabel(c.unit, c.duration)}`}`} hint="ดึงจากตารางราคาของสาขาตามระดับชั้นที่เลือก · แก้เป็นราคาพิเศษได้ (ต้องใส่เหตุผล)">
            {c.grades.length === 0 ? <p className="text-sm text-muted-foreground">เลือกระดับชั้นก่อน เพื่อดึงราคาจากตารางของสาขา</p> : (
              <div className="space-y-2">
                {chart.mixed && (
                  <div className="rounded-lg bg-warning-soft/60 p-2 text-xs text-warning-ink">
                    <p className="flex items-center gap-1 font-medium"><AlertTriangleIcon className="size-3.5" /> ระดับชั้นที่เลือกมีราคาในตารางไม่เท่ากัน — ควรแยกเป็นคนละคอร์ส</p>
                    <p className="mt-1">{chart.perGrade.map((g) => `${g.grade}: ${g.price === null ? "ไม่มีราคาในตาราง" : fmtMoney(g.price)}`).join(" · ")}</p>
                    <p>ถ้ายังรวมคอร์ส ให้ใส่ราคาเดียวที่จะเก็บด้านล่าง</p>
                  </div>
                )}
                {!chart.mixed && chart.price === null && <p className="text-xs text-warning">ยังไม่มีราคาในตารางของสาขาสำหรับแพ็กเกจนี้ — ใส่ราคาเอง</p>}
                <div className="flex items-center gap-2">
                  <Input className="w-40 text-right tabular-nums" type="number" min={0} step={50} value={c.price || ""} onChange={(e) => { setPriceTouched(true); setC({ ...c, price: Number(e.target.value) }) }} />
                  {chart.price !== null && (
                    c.price === chart.price
                      ? null
                      : <Button variant="link" size="inline" type="button" className="text-xs text-primary underline" onClick={() => { setPriceTouched(false); setC({ ...c, price: chart.price! }) }}>ใช้ราคาตาราง {fmtMoney(chart.price)}</Button>
                  )}
                </div>
                {reasonNeeded && (
                  <Field label="เหตุผลที่เปลี่ยนราคา *">
                    <Input value={c.priceReason ?? ""} onChange={(e) => setC({ ...c, priceReason: e.target.value })} placeholder="เช่น ราคาโปรเปิดคอร์ส / รวมหลายระดับชั้นราคาเดียว" />
                  </Field>
                )}
              </div>
            )}
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Course fee" hint="ค่าอุปกรณ์ — เก็บเพิ่มทุกครั้งที่ซื้อ · ไม่บังคับ">
              <Input className="w-40 text-right tabular-nums" type="number" min={0} step={50} value={c.courseFee || ""} placeholder="0" onChange={(e) => setC({ ...c, courseFee: Number(e.target.value) })} />
            </Field>
            {/* owner 2026-10-13: most students the COURSE takes at once (all its classes together) — empty = no limit */}
            <Field label="Max Student" hint="จำนวนนักเรียนสูงสุดของคอร์สนี้ (รวมทุกคลาส) · นับคนที่แพ็กเกจยังไม่หมด · เต็มแล้วเลือกคอร์สนี้ในใบแจ้งหนี้ให้นักเรียนใหม่ไม่ได้ (ต่ออายุได้) · ว่าง = ไม่จำกัด">
              <div className="flex items-center gap-2">
                <Input className="w-24 text-right tabular-nums" type="number" min={1} step={1} value={c.maxStudents ?? ""} placeholder="ไม่จำกัด"
                  onChange={(e) => { const n = Math.floor(Number(e.target.value)); setC({ ...c, maxStudents: e.target.value && n > 0 ? n : undefined }) }} />
                <span className="text-sm text-muted-foreground">คน / คอร์ส</span>
              </div>
            </Field>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={dated} onCheckedChange={(v) => setDated(!!v)} /> กำหนดวันเริ่ม → วันจบ <InfoTip text="ไม่ติ๊ก = คอร์สไม่มีกำหนด เปิดขายตลอด" /></label>
            {dated && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="เริ่ม"><Input type="date" value={c.from ?? ""} onChange={(e) => setC({ ...c, from: e.target.value || undefined })} /></Field>
                <Field label="จบ"><Input type="date" value={c.to ?? ""} onChange={(e) => setC({ ...c, to: e.target.value || undefined })} /></Field>
              </div>
            )}
          </div>

          {/* owner 2026-10-13: a course made for a special period prints that period's Memo on its invoice + receipt */}
          {branch.specialPeriods.length > 0 && (
            <Field label="คอร์สของช่วงเวลาพิเศษ" hint="ไม่บังคับ · ใบแจ้งหนี้ + ใบเสร็จของคอร์สนี้จะใช้ Memo ของช่วงนั้น (ตั้งที่ Settings › เวลาเปิด-ปิด › ช่วงเวลาพิเศษ)">
              <NativeSelect value={c.periodId ?? ""} onChange={(e) => setC({ ...c, periodId: e.target.value || undefined })} placeholder="ไม่ใช่ — คอร์สปกติ"
                options={branch.specialPeriods.map((p) => ({ value: p.id, label: `${nm(p.name)} · ${fmtDate(p.from)} – ${fmtDate(p.to, { year: true })}` }))} />
            </Field>
          )}
        </div>

    </FormShell>
  )
}
