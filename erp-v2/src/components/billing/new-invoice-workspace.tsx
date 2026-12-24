"use client"

import { useRef, useState } from "react"
import { CheckIcon, LayersIcon, PlusIcon, XIcon } from "@/components/icons"
import { Segmented, Tabs } from "@/components/app/page-layout"
import { InfoTip, IssueTip } from "@/components/app/info-tip"
import { Button } from "@/components/ui/button"
import type { ID, Invoice } from "@/domain/types"
import { EyeIcon } from "@/components/icons"
import { report } from "@/lib/feedback"
import { tx, nm } from "@/lib/i18n"
import { useStore } from "@/store/store"
import { InvoiceEditor, type EditorApi, type EditorStatus } from "./invoice-editor"

interface Tab { key: string; /** edit mode: the existing invoice this tab edits */ invoice?: Invoice; /** the child, once known (a tab added for a sibling knows it at once) */ studentId?: ID }

/**
 * owner 2026-11-30: "new invoice" for a child whose family has more children — the editor asks "make Jojo's at the same time?" and, if yes, Jojo gets a TAB
 * (each tab is the normal editor with its own course / promotion / bus). A switch says how they go out: ONE SET (one total, one link, one slip — the button
 * creates every tab) or SEPARATE invoices (each tab creates its own). Either can be joined / split later while NO invoice has a Run no. (the store rule).
 * With one child nothing changes: this is just the editor.
 */
export function NewInvoiceWorkspace({ defaultStudentId, renewEntitlementId, defaultCourseIds, editing, onClose, onDone }: {
  /** edit the whole set: one tab per existing invoice (none has a Run no.) — one Save for all */ editing?: Invoice[]
  defaultStudentId?: ID; renewEntitlementId?: ID; defaultCourseIds?: ID[]; onClose: () => void
  /** the invoices that were created (first = the one the panel opens) — a set when `linked` */
  onDone: (ids: ID[], linked: boolean) => void
}) {
  const students = useStore((s) => s.students)
  const link = useStore((s) => s.linkInvoices)
  const unlink = useStore((s) => s.unlinkInvoice)
  const [tabs, setTabs] = useState<Tab[]>(editing ? editing.map((invoice, i) => ({ key: `t${i}`, studentId: invoice.studentId, invoice })) : [{ key: "t0", studentId: defaultStudentId }])
  const [active, setActive] = useState("t0")
  const [mode, setMode] = useState<"set" | "split">("set")
  const [dismissed, setDismissed] = useState(false)
  // owner 2026-11-30: the preview shows the child being edited, or every invoice of the set stacked
  const [previewAll, setPreviewAll] = useState(false)
  const [status, setStatus] = useState<Record<string, EditorStatus>>({})
  const apis = useRef<Record<string, EditorApi>>({})
  const seq = useRef(editing?.length ?? 1)
  const callApi = (key: string) => apis.current[key]
  const created = useRef<ID[]>([])

  const nameOf = (t: Tab) => { const id = status[t.key]?.studentId ?? t.studentId; return students.find((x) => x.id === id)?.nickname ?? "—" }
  const firstId = status[tabs[0].key]?.studentId ?? tabs[0].studentId
  const first = students.find((x) => x.id === firstId)
  // the other children of the family (not already in a tab, not gone)
  const brothers = !editing && first?.familyId ? students.filter((x) => x.familyId === first.familyId && x.branchId === first.branchId && !x.archived && x.exit?.status !== "closed" && !tabs.some((t) => (status[t.key]?.studentId ?? t.studentId) === x.id)) : []
  const many = tabs.length > 1

  const setStatusFor = (key: string) => (st: EditorStatus) => setStatus((cur) => (JSON.stringify(cur[key]) === JSON.stringify(st) ? cur : { ...cur, [key]: st }))
  const addTab = (sid: ID) => { const key = `t${seq.current++}`; setTabs((ts) => [...ts, { key, studentId: sid }]); setActive(key) }
  const removeTab = (key: string) => { setTabs((ts) => ts.filter((t) => t.key !== key)); setActive(tabs[0].key) }

  // ---- split mode (and one child): a tab creates its own invoice, then it is done; the others stay
  const savedOne = (key: string, v: Invoice) => {
    created.current = [...created.current, v.id]
    const left = tabs.filter((t) => t.key !== key)
    if (!left.length) { onDone(created.current, false); return }
    setTabs(left); setActive(left[0].key)
    report({ ok: true, value: undefined }, tx("สร้างใบของ {0} แล้ว — ทำของ {1} ต่อ", [nm(students.find((x) => x.id === v.studentId)?.nickname ?? ""), nameOf(left[0])]))
  }

  // ---- set mode: ONE button for every tab — all must be ready; the invoices are made in turn, then joined into one set
  const everyError = tabs.flatMap((t) => (status[t.key]?.errors ?? []).map((e) => `${nameOf(t)}: ${e}`))
  const allHaveStudent = tabs.every((t) => !!(status[t.key]?.studentId ?? t.studentId))
  const saveAll = (create: boolean) => {
    if (editing) {
      for (const t of tabs) {
        const r = callApi(t.key)?.save(false)
        if (!r || !r.ok) { if (r) report(r, ""); return }
      }
      // "separate invoices" chosen: take every invoice out of the set (the store allows it only while none has a Run no.)
      if (mode === "split") {
        for (const x of editing) { const u = unlink(x.id); if (!u.ok && useStore.getState().invoices.find((i) => i.id === x.id)?.bundleId) { report(u, ""); return } }
        report({ ok: true, value: undefined }, tx("บันทึกแล้ว — แยกเป็นใบๆ"))
        onDone(editing.map((x) => x.id), false)
        return
      }
      report({ ok: true, value: undefined }, tx("บันทึกทั้งชุดแล้ว"))
      onDone(editing.map((x) => x.id), true)
      return
    }
    const made: Invoice[] = []
    for (const t of tabs) {
      const r = callApi(t.key)?.save(create)
      if (!r || !r.ok) {
        if (r) report(r, "")
        if (made.length) {
          // the ones already made exist as separate invoices — they leave the workspace, the rest stays to be fixed
          created.current = [...created.current, ...made.map((m) => m.id)]
          setTabs((ts) => ts.filter((x) => !made.some((m) => m.studentId === (x.studentId ?? status[x.key]?.studentId))))
          setMode("split")
          report({ ok: true, value: undefined }, tx("สร้างของ {0} แล้ว — {1} ไม่สำเร็จ แก้แล้วกดสร้างต่อ (ตอนนี้เป็นใบแยก รวมเป็นชุดทีหลังได้)", [made.map((m) => students.find((x) => x.id === m.studentId)?.nickname).join(", "), nameOf(t)]))
        }
        return
      }
      made.push(r.value)
    }
    const ids = [...created.current, ...made.map((m) => m.id)]
    const linked = ids.length > 1 && report(link(ids), create ? tx("สร้างใบแจ้งหนี้ชุด {0} ใบแล้ว", [ids.length]) : tx("บันทึกร่างชุด {0} ใบแล้ว", [ids.length]))
    onDone(ids, linked)
  }

  const top = (
    <div className="space-y-2.5 empty:hidden">
      {!many && brothers.length > 0 && !dismissed && (
        <div className="space-y-1.5 rounded-xl border border-info/40 bg-info-soft/40 p-3 text-sm">
          <p className="font-medium">{tx("ครอบครัวนี้มีลูกอีก {0} คน — สร้างใบแจ้งหนี้พร้อมกันไหม?", [brothers.length])}</p>
          <div className="flex flex-wrap items-center gap-2">
            {brothers.map((b) => <Button key={b.id} size="s" variant="outline" type="button" onClick={() => addTab(b.id)}><PlusIcon /> {nm(b.nickname)} · {b.grade}</Button>)}
            <Button size="s" variant="ghost" type="button" onClick={() => setDismissed(true)}>{tx("ไม่ต้อง")}</Button>
          </div>
        </div>
      )}
      {many && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs className="min-w-0 flex-1" value={active} onChange={setActive}
              options={tabs.map((t) => ({ value: t.key, label: <>{nameOf(t)}{(status[t.key]?.errors.length ?? 1) === 0 && <CheckIcon className="size-3.5 text-success" />}</> as unknown as string }))} />
            {!editing && brothers.map((b) => <Button key={b.id} size="xs" variant="outline" type="button" onClick={() => addTab(b.id)}><PlusIcon /> {nm(b.nickname)}</Button>)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<"set" | "split"> value={mode} onChange={setMode} label={tx("รวมหรือแยกใบ")} options={[{ value: "set", label: tx("รวมเป็นชุด") }, { value: "split", label: tx("แยกเป็นใบๆ") }]} />
            <InfoTip title={tx("รวมเป็นชุด / แยกเป็นใบๆ")} text={tx("ชุด: ยอดรวม · ลิงก์เดียวไปหาผู้ปกครอง · สลิปรวม · โปรโมชันครอบครัวคิดจากทั้งชุด — ปุ่มสร้างจะสร้างทุกแท็บพร้อมกัน แยก: ใบของใครของมัน สร้างทีละแท็บ สลับ รวม/แยก ได้ตลอดตราบที่ยังไม่มีใบไหนออกเลข Run no. (หลังมีเลขแล้ว รวมหรือแยกไม่ได้)")} />
            {!editing && active !== tabs[0].key && <Button size="xs" variant="ghost" type="button" className="ml-auto text-muted-foreground" onClick={() => removeTab(active)}><XIcon /> {tx("เอา {0} ออก", [nameOf(tabs.find((t) => t.key === active)!)])}</Button>}
          </div>
        </div>
      )}
    </div>
  )

  const previewBar = many ? (
    <div className="mb-2">
      <Segmented<"one" | "all"> value={previewAll ? "all" : "one"} onChange={(v) => setPreviewAll(v === "all")} label={tx("ตัวอย่างที่แสดง")}
        options={[{ value: "one", label: tx("เฉพาะ {0}", [nameOf(tabs.find((t) => t.key === active) ?? tabs[0])]) }, { value: "all", label: tx("ทั้ง {0} ใบ", [tabs.length]) }]} />
    </div>
  ) : undefined
  const drafts = Object.fromEntries(tabs.map((t) => [t.key, status[t.key]?.draft])) as Record<string, Invoice | undefined>

  const setFooter = editing ? (
    <div className="flex w-full min-w-0 items-center gap-2">
      <Button variant="ghost" onClick={onClose}>{tx("ยกเลิก")}</Button>
      <IssueTip lines={everyError} />
      <Button variant="tonal" size="icon-s" className={everyError.length > 0 ? undefined : "ml-auto"} aria-label={tx("ดูตัวอย่าง")} title={tx("ดูตัวอย่าง")} onClick={() => callApi(active)?.preview()}><EyeIcon /></Button>
      <Button disabled={tabs.some((t) => (status[t.key]?.draftErrors.length ?? 1) > 0)} onClick={() => saveAll(false)}><CheckIcon /> {mode === "split" ? tx("บันทึก — แยกเป็นใบๆ") : tx("บันทึกทั้งชุด")}</Button>
    </div>
  ) : many && mode === "set" ? (
    <div className="flex w-full min-w-0 items-center gap-2">
      <Button variant="ghost" onClick={onClose}>{tx("ยกเลิก")}</Button>
      <IssueTip lines={everyError} />
      <Button variant="tonal" size="icon-s" className={everyError.length > 0 ? undefined : "ml-auto"} aria-label={tx("ดูตัวอย่าง")} title={tx("ดูตัวอย่าง")} onClick={() => callApi(active)?.preview()}><EyeIcon /></Button>
      <Button variant="outline" disabled={!allHaveStudent || tabs.some((t) => (status[t.key]?.draftErrors.length ?? 1) > 0)} onClick={() => saveAll(false)}>{tx("บันทึกร่างชุด")}</Button>
      <Button className="min-w-0 shrink" disabled={!allHaveStudent || everyError.length > 0} onClick={() => saveAll(true)}><LayersIcon /> <span className="truncate">{tx("สร้างใบแจ้งหนี้ชุด ({0} ใบ)", [tabs.length])}</span></Button>
    </div>
  ) : undefined

  return (
    <>
      {tabs.map((t, i) => (
        <div key={t.key} className={active === t.key ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
          <InvoiceEditor invoice={t.invoice} defaultStudentId={t.studentId} renewEntitlementId={i === 0 ? renewEntitlementId : undefined} defaultCourseIds={i === 0 ? defaultCourseIds : undefined}
            onClose={onClose} onSaved={(v) => savedOne(t.key, v)}
            workspace={{ tabKey: t.key, order: tabs.map((o) => o.key), drafts, previewAll, previewBar, registerApi: (a) => { apis.current[t.key] = a }, onStatus: setStatusFor(t.key), top, footer: setFooter, others: tabs.filter((o) => o.key !== t.key).map((o) => ({ studentId: o.studentId ?? status[o.key]?.studentId ?? "", hours: status[o.key]?.hours ?? 0 })) }} />
        </div>
      ))}
    </>
  )
}
