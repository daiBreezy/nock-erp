"use client"

import { fmtDate } from "@/domain/dates"
import { BookOpenIcon } from "@/components/icons"
import type { CatalogRequestMeta, ChatMessage } from "@/domain/types"
import { useStore } from "@/store/store"

/**
 * A parent tapped "สนใจ" / "ขอนัดทดลองเรียน" in the course catalog (owner 2026-10-22). owner 2026-11-20: just a quiet one-line note in the chat — no buttons
 * (a parent can send many, and a button each meant one form per tap). Everything they tapped is collected in the Lead panel, where the admin ticks
 * as many courses as they like and sends ONE form.
 */
export function CatalogRequestCard({ message }: { message: ChatMessage }) {
  const meta = message.meta as CatalogRequestMeta
  const classes = useStore((s) => s.classes)
  const closed = !!meta.classId && !classes.some((c) => c.id === meta.classId)
  const courses = useStore((s) => s.courses)
  // owner 2026-12-08: a package request = the package + every day / time the parent ticked
  if (meta.classIds) {
    const pkg = courses.find((c) => c.id === meta.courseId)?.name ?? meta.className
    return (
      <div className="flex justify-start">
        <div className="flex max-w-lg items-start gap-2 rounded-card-sm border bg-card py-2 pr-4 pl-2 text-sm shadow-sm">
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-muted"><BookOpenIcon className="size-3.5" /></span>
          <span className="min-w-0">
            <span className="block"><span className="text-muted-foreground">ส่งจาก Catalog · </span><span className="font-medium">{pkg}</span></span>
            {meta.classIds.length ? meta.classIds.map((id, i) => <span key={id} className="block text-xs text-muted-foreground">{meta.whens?.[i]} · {meta.classNames?.[i]}{classes.some((c) => c.id === id) ? "" : " · คลาสนี้ปิดไปแล้ว"}</span>) : <span className="block text-xs text-muted-foreground">ยังไม่ระบุวันเวลา — แอดมินหาเวลาที่สะดวกให้</span>}
            {meta.startDate && <span className="block text-xs text-muted-foreground">อยากเริ่มเรียน · {fmtDate(meta.startDate)}</span>}
          </span>
        </div>
      </div>
    )
  }
  return (
    <div className="flex justify-start">
      <div className="flex max-w-lg items-center gap-2 rounded-full border bg-card py-1.5 pr-4 pl-2 text-sm shadow-sm">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted"><BookOpenIcon className="size-3.5" /></span>
        <span className="min-w-0 truncate"><span className="text-muted-foreground">{meta.action === "trial" ? "ขอนัดทดลองเรียน" : "สนใจจาก Catalog"} · </span><span className="font-medium">{meta.className}</span></span>
        <span className="shrink-0 text-xs text-muted-foreground">{meta.when}{closed ? " · คลาสนี้ปิดไปแล้ว" : ""}</span>
      </div>
    </div>
  )
}
