"use client"

// Parent app v1 (owner 2026-10-09): the ERP keeps what each LINE-linked family may see published on the server, so the
// parent's phone (outside this browser's data) can read it. Prototype stand-in for Dev's database.
import { lineAccountsOf } from "@/domain/rules/people"
import { useEffect } from "react"
import { parentView, type ParentView } from "@/domain/rules/parent-view"
import type { Family } from "@/domain/types"
import { useStore } from "@/store/store"
import { reasonsForStudent } from "@/domain/rules/loss"
import { richMenuPeople } from "@/lib/rich-menu-state"
import { toDateStr } from "@/domain/dates"

export function buildParentView(family: Family): ParentView {
  const s = useStore.getState()
  return parentView(family, {
    students: s.students, branches: s.branches, sessions: s.sessions, classes: s.classes, staff: s.staff, attendance: s.attendance,
    summaries: s.summaries, entitlements: s.entitlements, courses: s.courses, invoices: s.invoices, busAddOns: s.busAddOns, now: s.now(), courseSummaries: s.courseSummaries,
    exitReasons: reasonsForStudent(s.system.lossReasons).map(({ id, label, en, ja }) => ({ id, label, en, ja })),
  })
}

let last = ""
async function publish() {
  const views = useStore.getState().families.filter((f) => lineAccountsOf(f).length > 0).map(buildParentView)
  // compare without the timestamp — only real changes are sent
  const key = JSON.stringify(views.map((v) => ({ ...v, generatedAt: "" })))
  if (key === last) return
  last = key
  await fetch("/api/parent-app/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ views }) }).catch(() => { last = "" })
}

/** Republish a few seconds after the data a parent sees changes (schedule, attendance, summaries, invoices …). */
export function usePublishParentViews() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const kick = () => { clearTimeout(timer); timer = setTimeout(() => void publish(), 4000) }
    kick()
    const unsub = useStore.subscribe((s, prev) => {
      if (s.sessions !== prev.sessions || s.attendance !== prev.attendance || s.summaries !== prev.summaries || s.families !== prev.families ||
        s.students !== prev.students || s.invoices !== prev.invoices || s.busAddOns !== prev.busAddOns || s.entitlements !== prev.entitlements || s.branches !== prev.branches || s.courseSummaries !== prev.courseSummaries) kick()
    })
    return () => { clearTimeout(timer); unsub() }
  }, [])
}

// LINE Rich Menu per person (owner 2026-12-14): a LINE-linked person sees the menu that fits them (Lead · parent · driver).
let lastMenus = ""
async function syncRichMenus() {
  const s = useStore.getState()
  const assign = richMenuPeople(s, toDateStr(s.now())).flatMap((p) => p.lineUserIds.map((lineUserId) => ({ lineUserId, menu: p.key })))
  const key = JSON.stringify(assign)
  if (key === lastMenus) return
  lastMenus = key
  await fetch("/api/line/richmenu/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assign }) }).catch(() => { lastMenus = "" })
}

/** Switch each person's Rich Menu a few seconds after their status changes (paid, stopped, a driver's child starts …). */
export function useSyncRichMenus() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const kick = () => { clearTimeout(timer); timer = setTimeout(() => void syncRichMenus(), 6000) }
    kick()
    const unsub = useStore.subscribe((s, prev) => {
      if (s.families !== prev.families || s.students !== prev.students || s.leads !== prev.leads || s.invoices !== prev.invoices || s.entitlements !== prev.entitlements || s.leaves !== prev.leaves || s.staff !== prev.staff) kick()
    })
    return () => { clearTimeout(timer); unsub() }
  }, [])
}
