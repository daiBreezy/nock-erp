"use client"

import { useBranchScope } from "@/components/app/branch-scope"
import { ListPage } from "@/components/app/page-layout"
import { useLogRows, useLogView } from "@/components/logs/log-view"
import { crossBranch } from "@/domain/rules/permissions"
import { useStore } from "@/store/store"

/** Logs & Timeline (owner 2026-12-03): who did what, when — across the branches in view. The view itself is shared (components/logs/log-view.tsx) with the panels and the Dashboard. */
export default function LogsPage() {
  const scope = useBranchScope()
  const me = useStore((s) => s.me())
  const rows = useLogRows({ branchIds: scope.ids, system: crossBranch(me) })
  const v = useLogView(rows, { id: "logs", branchCode: scope.many ? scope.code : undefined, defaultRange: "month" })
  return (
    <ListPage branch={scope.select} title="Logs & Timeline" description="ใคร ทำอะไร เมื่อไหร่ — รวมทุกสาขาที่เลือก" search={v.search} filters={v.filters}>
      {v.body}
    </ListPage>
  )
}
