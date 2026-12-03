import { courseThumb } from "@/data/photos"
import type { Course } from "@/domain/types"
import { cn } from "@/lib/utils"

/** owner 2026-12-03 — a course's thumbnail (the uploaded one, else the generated abstract picture): every course has one, wherever it is listed */
export function CourseThumb({ course, className }: { course: Pick<Course, "id" | "subjects" | "thumb">; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a data URL, nothing for next/image to optimise
  return <img src={courseThumb(course)} alt="" aria-hidden className={cn("size-10 shrink-0 rounded-xl object-cover ring-1 ring-foreground/5", className)} />
}
