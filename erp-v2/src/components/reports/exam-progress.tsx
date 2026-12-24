"use client"

import { useMemo } from "react"
import { ArrowDownIcon, ArrowUpIcon } from "@/components/icons"
import { Panel, Empty } from "@/components/reports/charts"
import { tx } from "@/lib/i18n"
import * as Exam from "@/domain/rules/exams"
import type { ExamResult, ID } from "@/domain/types"
import { cn } from "@/lib/utils"
import { useStore } from "@/store/store"

/** fewer students than this = the number is not trustworthy, so no bar */
const MIN_N = 3
const ROW = "grid grid-cols-[3.5rem_minmax(0,1fr)_3rem_2rem] items-center gap-2"
const ROW3 = "grid grid-cols-[5.5rem_minmax(0,1fr)_3rem_2rem] items-center gap-2"
const sign = (n: number) => `${n > 0 ? "+" : ""}${n}`

/**
 * Reports › Students › School exam progress (owner 2026-11-23, Shibasan): do the students who study with us do better at
 * school? Every student's newest school exam is compared with the previous one — overall, per subject, and the branch's
 * average % exam by exam.
 */
export function ExamProgress({ students }: { students: { id: ID; branchId: ID }[] }) {
  const all = useStore((s) => s.examResults)
  const branches = useStore((s) => s.branches)
  const data = useMemo(() => {
    const ids = new Set(students.map((x) => x.id))
    const results = all.filter((r) => ids.has(r.studentId) && Object.keys(r.scores).length > 0)
    const studentIds = [...ids].filter((id) => results.some((r) => r.studentId === id))
    const progress = Exam.examProgress(results, studentIds)
    // subjects in the order the branches ask for them
    const subjects = [...new Set(branches.flatMap((b) => Exam.examSubjectsOf(b)))].filter((sub) => results.some((r) => r.scores[sub]))
    const bySubject = subjects.map((sub) => {
      const latest = studentIds.map((id) => Exam.examsOf(results, id).reverse().find((r) => r.scores[sub])).filter((r): r is ExamResult => !!r)
      const avg = latest.length ? Math.round((latest.reduce((a, r) => a + Exam.pct(r.scores[sub]), 0) / latest.length) * 10) / 10 : null
      const changes = studentIds.map((id) => Exam.examChange(results, id, sub)).filter((x): x is number => x !== null)
      const change = changes.length ? Math.round((changes.reduce((a, x) => a + x, 0) / changes.length) * 10) / 10 : null
      return { sub, avg, change, n: latest.length, compared: changes.length }
    })
    // the branch's average % at each exam (every student who sat it, equal weight)
    const terms = Exam.sortExams([...new Map(results.map((r) => [`${r.year}-${r.term}`, r])).values()]).slice(-6).map((t) => {
      const rs = results.filter((r) => r.year === t.year && r.term === t.term)
      const avgs = rs.map((r) => Exam.examAverage(r)).filter((x): x is number => x !== null)
      return { key: `${t.year}-${t.term}`, label: `${Exam.termLabel(t.term)} ${String(t.year + 543).slice(2)}`, avg: avgs.length ? Math.round((avgs.reduce((a, x) => a + x, 0) / avgs.length) * 10) / 10 : 0, n: avgs.length }
    })
    return { progress, bySubject, terms, withResults: studentIds.length }
  }, [all, students, branches])
  const p = data.progress
  const scale = Math.max(1, ...data.bySubject.filter((r) => r.change !== null && r.compared >= MIN_N).map((r) => Math.abs(r.change!)))
  return (
    <Panel title={tx("พัฒนาการผลสอบโรงเรียน")} sub={tx("{0} คนมีผลสอบ", [data.withResults])}
      hint={tx("เทียบการสอบครั้งล่าสุดของนักเรียนแต่ละคนกับครั้งก่อนหน้า (เฉพาะวิชาที่มีทั้งสองครั้ง) · เป็นจุด % ไม่ใช่คะแนนดิบ เพราะแต่ละโรงเรียนตั้งคะแนนเต็มไม่เท่ากัน")}>
      {data.withResults === 0 ? <Empty>{tx("ยังไม่มีผลสอบโรงเรียน — กรอกได้ที่เมนู ผลสอบโรงเรียน")}</Empty> : (
        <div className="grid gap-y-5 lg:grid-cols-3 lg:gap-y-0">
          <div className="space-y-3 lg:pr-6">
            <p className="text-xs font-medium text-muted-foreground">{tx("นักเรียนผลสอบดีขึ้นไหม")}</p>
            {p.compared === 0 ? <p className="text-sm text-muted-foreground">{tx("ยังเทียบไม่ได้ — ต้องมีผลสอบอย่างน้อย 2 ครั้ง")}</p> : (
              <>
                <p className={cn("text-5xl font-semibold tabular-nums", (p.avg ?? 0) > 0 ? "text-success" : (p.avg ?? 0) < 0 ? "text-danger" : "")}>{p.avg === null ? "—" : sign(p.avg)}<span className="ml-1.5 text-sm font-normal text-muted-foreground">{tx("จุด % เฉลี่ย")}</span></p>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`▲ ${p.up} · = ${p.same} · ▼ ${p.down}`}>
                  <span className="bg-success" style={{ width: `${(p.up / p.compared) * 100}%` }} />
                  <span className="bg-muted-foreground/30" style={{ width: `${(p.same / p.compared) * 100}%` }} />
                  <span className="bg-danger" style={{ width: `${(p.down / p.compared) * 100}%` }} />
                </div>
                <p className="flex flex-wrap gap-x-3 text-xs tabular-nums"><span className="inline-flex items-center gap-0.5 text-success"><ArrowUpIcon className="size-3" />{tx("ดีขึ้น")} {p.up}</span><span className="text-muted-foreground">{tx("เท่าเดิม")} {p.same}</span><span className="inline-flex items-center gap-0.5 text-danger"><ArrowDownIcon className="size-3" />{tx("ลดลง")} {p.down}</span></p>
                <p className="text-xs text-muted-foreground">{tx("นักเรียนดีขึ้น {0} จาก {1} คน", [p.up, p.compared])}</p>
              </>
            )}
          </div>
          <div className="space-y-1.5 border-t pt-5 lg:border-l lg:border-t-0 lg:px-6 lg:pt-0">
            <p className="text-xs font-medium text-muted-foreground">{tx("รายวิชา — เปลี่ยนจากครั้งก่อนเท่าไร")}</p>
            <div className={`${ROW} text-2xs text-muted-foreground`}><span /><span>{tx("เปลี่ยน (จุด %)")}</span><span className="text-right">{tx("ล่าสุด")}</span><span className="text-right">{tx("คน")}</span></div>
            <ul className="space-y-1.5">
              {data.bySubject.map((r) => {
                const ok = r.change !== null && r.compared >= MIN_N
                return (
                  <li key={r.sub} className={cn(ROW, "text-sm", !ok && "text-muted-foreground")}>
                    <span className="truncate">{tx(r.sub)}</span>
                    <span className="flex items-center gap-2">
                      <span className="relative h-2 min-w-0 flex-1 rounded-full bg-muted">
                        <span className="absolute inset-y-0 left-1/2 w-px bg-foreground/20" />
                        {ok && <span className={cn("absolute inset-y-0 rounded-full", r.change! >= 0 ? "bg-success" : "bg-danger")} style={r.change! >= 0 ? { left: "50%", width: `${(Math.abs(r.change!) / scale) * 50}%` } : { right: "50%", width: `${(Math.abs(r.change!) / scale) * 50}%` }} />}
                      </span>
                      <span className={cn("w-10 text-right text-xs tabular-nums", ok && r.change! > 0 && "text-success", ok && r.change! < 0 && "text-danger")}>{r.change === null ? "—" : sign(r.change)}</span>
                    </span>
                    <span className="text-right tabular-nums">{r.avg === null ? "—" : `${r.avg}%`}</span>
                    <span className="text-right text-xs tabular-nums">{r.compared}</span>
                  </li>
                )
              })}
            </ul>
            {data.bySubject.some((r) => r.compared < MIN_N) && <p className="text-2xs text-muted-foreground">{tx("คนน้อยกว่า {0} คน = ยังไม่แสดงแถบ (ตัวเลขยังไม่น่าเชื่อถือ)", [MIN_N])}</p>}
          </div>
          <div className="space-y-1.5 border-t pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <p className="text-xs font-medium text-muted-foreground">{tx("เฉลี่ยแต่ละครั้งที่สอบ")}</p>
            <div className={`${ROW3} text-2xs text-muted-foreground`}><span>{tx("ครั้งที่สอบ")}</span><span>{tx("คะแนนเฉลี่ย")}</span><span className="text-right">%</span><span className="text-right">{tx("คน")}</span></div>
            <ul className="space-y-1.5">
              {data.terms.map((r) => (
                <li key={r.key} className={cn(ROW3, "text-sm", r.n < MIN_N && "text-muted-foreground")}>
                  <span className="truncate">{r.label}</span>
                  <span className="h-2 min-w-0 overflow-hidden rounded-full bg-muted"><span className={cn("block h-full rounded-full", r.n < MIN_N ? "bg-primary/30" : "bg-primary/70")} style={{ width: `${r.avg}%` }} /></span>
                  <span className="text-right tabular-nums">{r.avg}%</span>
                  <span className="text-right text-xs tabular-nums">{r.n}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Panel>
  )
}
