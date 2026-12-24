import { subjectColorKey } from "@/components/app/subject-color"
import thumbs from "@/data/thumbs.json"
import type { Course, Staff, Student } from "@/domain/types"

/**
 * owner 2026-12-03 — pictures that never go missing (they are files in /public, committed with the project — nothing lives in localStorage):
 *  · every STAFF has a front-facing portrait, men / women apart (randomuser.me portraits, `public/avatars/staff/<id>.jpg`)
 *  · a STUDENT without an uploaded photo shows a "dylan" cartoon, a teacher without one a "micah" cartoon (made from the id — lib/avatar.ts)
 *  · every COURSE has a thumbnail picture from the pool in public/thumbs (`withCourseThumbs`, never repeating inside a branch while the pool lasts); `courseThumb` falls back to a generated abstract one
 */
/** the demo van drivers are staff too (id `stf_drv_<branch>_<nickname>`) — their files have plain ASCII names */
const DRIVER_FILE: Record<string, string> = { "น้าสมชาย": "drv_somchai", "น้าชัย": "drv_chai", "น้าเอื้อง": "drv_aueang", "น้าเบ้ง": "drv_beng" }
const driverKey = (id: string) => DRIVER_FILE[id.replace(/^stf_drv_[a-z_]+?_(?=น้า)/, "")]
export const staffPhotoPath = (id: string) => `/avatars/staff/${driverKey(id) ?? id}.jpg`

const hash = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }

/** staff ids that have a portrait file (all the demo staff); other staff fall back to the initial on a circle */
const STAFF_WITH_PHOTO = new Set(["u_nock", "u_sa", "u_am", "u_ploy", "u_ton", "u_dai", "u_jo", "u_mint", "u_prae", "u_beam", "u_fon", "u_kaew", "u_dev", "u_old", "u_t_br_prd", "u_t_br_skv", "u_t_br_slm", "u_t_br_src", "u_t_br_bna", "u_t_br_cbr", "u_t_br_pty", "u_t_br_sth"])

/** fill the demo pictures into a staff / student list — a photo someone set themselves is never touched */
export const withStaffPhotos = <T extends Pick<Staff, "id" | "photo">>(list: T[]): T[] => list.map((x) => (x.photo || !(STAFF_WITH_PHOTO.has(x.id) || driverKey(x.id)) ? x : { ...x, photo: staffPhotoPath(x.id) }))
/** the first demo cartoons (adventurer files) are gone — a student without an uploaded photo now gets the dylan cartoon (lib/avatar.ts); a saved path to a removed file is cleared */
export const withKidPhotos = <T extends Pick<Student, "photo">>(list: T[]): T[] => list.map((x) => (x.photo?.startsWith("/avatars/kids/") ? { ...x, photo: undefined } : x))

/** a generated picture is an image of its own, so it cannot follow the Theme: fixed colours, one per subject colour */
const PICTURE_HEX: Record<string, string> = { rose: "#f43f5e", orange: "#f97316", amber: "#f59e0b", lime: "#84cc16", emerald: "#10b981", teal: "#14b8a6", sky: "#0ea5e9", indigo: "#6366f1", violet: "#8b5cf6", pink: "#ec4899", slate: "#64748b" }
const pictureHex = (subject: string) => PICTURE_HEX[subjectColorKey(subject)]
const shade = (hex: string, t: number) => { // mix with white (t > 0) or black (t < 0)
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(t >= 0 ? v + (255 - v) * t : v * (1 + t)))
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`
}

/**
 * an abstract minimal picture for a course: a soft gradient of the subject's colour (a Bundle blends its first two) with three plain shapes.
 * Deterministic — the same course always gets the same picture; a `thumb` set on the course (an upload) wins.
 */
/** the pool of real thumbnail pictures (30 abstract pictures the owner picked — new-erp/Thumb — cropped square by hand-run script; list in thumbs.json) */
export const THUMB_POOL = (thumbs as { file: string }[]).map((t) => `/thumbs/${t.file}`)

/** the picture a NEW course of a branch should get: one of the pool that the fewest of that branch's courses use (so no repeats until the pool runs out) */
export function assignThumb(courseId: string, usedInBranch: (string | undefined)[]): string | undefined {
  if (!THUMB_POOL.length) return undefined
  const count = new Map<string, number>(THUMB_POOL.map((t) => [t, 0]))
  for (const u of usedInBranch) if (u && count.has(u)) count.set(u, count.get(u)! + 1)
  const min = Math.min(...count.values())
  const free = THUMB_POOL.filter((t) => count.get(t) === min)
  return free[hash(courseId) % free.length]
}
/** give every course that has no picture one — in list order, per branch, never repeating while the pool lasts */
export function withCourseThumbs<T extends Pick<Course, "id" | "branchId" | "thumb">>(courses: T[]): T[] {
  // a picture of the pool (or an upload) is kept; a /thumbs/ file that left the pool is given a new one
  const ok = (t?: string) => !!t && (!t.startsWith("/thumbs/") || THUMB_POOL.includes(t))
  const used = new Map<string, (string | undefined)[]>()
  for (const c of courses) if (ok(c.thumb)) used.set(c.branchId, [...(used.get(c.branchId) ?? []), c.thumb])
  return courses.map((c) => {
    if (ok(c.thumb)) return c
    const t = assignThumb(c.id, used.get(c.branchId) ?? [])
    if (!t) return c
    used.set(c.branchId, [...(used.get(c.branchId) ?? []), t])
    return { ...c, thumb: t }
  })
}

export function courseThumb(c: Pick<Course, "id" | "subjects" | "thumb">): string {
  if (c.thumb) return c.thumb
  const h = hash(c.id), a = pictureHex(c.subjects[0] ?? ""), b = c.subjects[1] ? pictureHex(c.subjects[1]) : shade(a, -0.25)
  const r = (n: number, m: number) => ((h >> n) % m)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(a, 0.55)}"/><stop offset="1" stop-color="${shade(b, 0.25)}"/></linearGradient></defs>`
    + `<rect width="160" height="160" fill="url(#g)"/>`
    + `<circle cx="${40 + r(1, 80)}" cy="${40 + r(5, 50)}" r="${34 + r(9, 24)}" fill="#fff" fill-opacity=".35"/>`
    + `<circle cx="${100 + r(3, 50)}" cy="${100 + r(7, 40)}" r="${22 + r(11, 22)}" fill="${shade(a, -0.1)}" fill-opacity=".45"/>`
    + `<path d="M0 ${110 + r(13, 30)} Q ${60 + r(15, 40)} ${70 + r(17, 30)} 160 ${120 + r(19, 25)} V160 H0Z" fill="#fff" fill-opacity=".5"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}
