"use client"

import { useEffect, useMemo, useState } from "react"
import { flushSync } from "react-dom"
import { ArrowLeftIcon, BookmarkIcon, CheckIcon, LoaderCircleIcon, SendIcon, XCircleIcon, XIcon } from "lucide-react"
import { NativeSelect } from "@/components/app/native-select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toDateStr } from "@/domain/dates"
import { DAY_FULL, endTime, filterCatalog, gradesLabel, groupCatalog, type CatalogGroup } from "@/domain/rules/catalog"
import type { CatalogCourse, CatalogToken, EnrollClassOffer, ID, PriceUnit } from "@/domain/types"
import { tx, useUiLang } from "@/lib/i18n"
import { subjectColor } from "@/components/app/subject-color"
import { cn } from "@/lib/utils"
import { Empty } from "@/components/app/empty"

/**
 * The course catalog a parent opens from LINE (owner 2026-10-22) — the admin sends it, or it sits on the Rich Menu.
 * Filter by grade / subject → one card per subject + grade, with its packages (the real courses: monthly, 24 / 48 / 72 / 96 hours …).
 * owner 2026-12-08: the parent picks a package, then the days / times she likes (several), then "ส่งให้แอดมิน" — one card in the admin's chat.
 * She can send again with another package; what was already sent is shown. No prices here. 🔖 keeps the card in her own shelf (also done by sending).
 */
/** what the app header shows while a course is open: its name, format, and the "already sent" button */
export interface DetailInfo { title: string; sub: string; sent: number; sentLabel: string; sentOpen: boolean; toggleSent: () => void }

export function CatalogApp({ token, preview, embedded, onDetail }: { token: string; preview?: CatalogToken
  /** inside the parent app: called with a back function while a course is open (null when the list shows) — the PARENT APP's header then carries the back arrow, like the course summary (owner 2026-11-09) */
  onDetail?: (back: (() => void) | null, info?: DetailInfo) => void
  /** inside the parent app: no title, no language switch (those live in อื่นๆ), nothing sticky — the parent app's own header is above */
  embedded?: boolean }) {
  const lang = useUiLang((s) => s.lang)
  const setLang = useUiLang((s) => s.setLang)
  const [t, setT] = useState<CatalogToken | null>(preview ?? null)
  const [failed, setFailed] = useState(false)
  const [me, setMe] = useState<{ userId: string; displayName: string } | null>(null)
  const [grade, setGrade] = useState("")
  const [subject, setSubject] = useState("")
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState("")
  // owner 2026-11-06: tap a cover card to open the course; ♥ keeps favourites on this phone
  const [openId, setOpenId] = useState<ID | null>(null)
  const [sent, setSent] = useState<Record<ID, Sent[]>>(() => { try { return JSON.parse(localStorage.getItem("nockerp-catalog-sent") ?? "{}") } catch { return {} } })
  const [sentOpen, setSentOpen] = useState<ID | null>(null) // the "already sent" list of this course is unfolded
  // owner 2026-12-09: opening a course grows its thumbnail up into the detail's cover (and folds back on return) — a shared-element transition (View Transitions API;
  // without it, or with reduced motion, the page simply switches). Only ONE element carries the name at a time: the tapped card, then the detail cover, then the card again.
  const [backId, setBackId] = useState<ID | null>(null) // the card the detail folds back into (named only while the transition runs)
  const morph = (change: () => void, done?: () => void) => {
    const d = document as Document & { startViewTransition?: (cb: () => void) => { finished: Promise<unknown> } }
    if (!d.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { change(); done?.(); return }
    const vt = d.startViewTransition(() => flushSync(change))
    vt.finished.finally(() => done?.())
  }
  const openCourse = (id: ID, from?: HTMLElement | null) => {
    const el = from?.querySelector<HTMLElement>("[data-cover]")
    if (el) el.style.viewTransitionName = "cat-cover"
    morph(() => { setNote(""); setOpenId(id) }, () => { if (el) el.style.viewTransitionName = "" })
  }
  const closeCourse = () => morph(() => { setBackId(openId); setOpenId(null) }, () => setBackId(null))
  useEffect(() => {
    const g = t && openId ? groupCatalog(t.courses).find((x) => x.id === openId) : undefined
    const label = g && t ? `${g.subjects.map((x) => (lang !== "th" && t.subjectNames?.[x]?.[lang]) || tx(x)).join(" + ")} ${gradesLabel(g.grades)}` : undefined
    // owner 2026-12-09: header = "คอร์สเรียน" with what to do under it; the course name + format sit on the cover
    onDetail?.(openId ? closeCourse : null, g && label && openId ? { title: tx("คอร์สเรียน"), sub: tx("เลือกแพ็กเกจและเวลาเรียน"), sent: sent[openId]?.length ?? 0, sentLabel: tx("ส่งแล้ว"), sentOpen: sentOpen === openId, toggleSent: () => setSentOpen((cur) => cur === openId ? null : openId) } : undefined) // the page's own name + its sent button go to the app header
    return () => onDetail?.(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, t, lang, sent, sentOpen])
  // this component only renders in the browser (dynamic, ssr: false) so localStorage is safe to read up front
  const [favs, setFavs] = useState<ID[]>(() => { try { return JSON.parse(localStorage.getItem("nockerp-catalog-fav") ?? "[]") } catch { return [] } })
  const [onlyFav, setOnlyFav] = useState(false)
  // what this phone already sent, per card: the package + the days / times (kept on the phone, like 🔖)
  type Sent = { courseId: ID; classIds: ID[]; at: string }
  const [pkgId, setPkgId] = useState<ID | null>(null)
  const [picked, setPicked] = useState<ID[]>([])
  const [startDate, setStartDate] = useState("") // owner 2026-12-09: the day the parent would like to start — optional
  useEffect(() => { setPkgId(null); setPicked([]); setStartDate("") }, [openId]) // eslint-disable-line react-hooks/set-state-in-effect
  const toggleFav = (id: ID) => setFavs((cur) => { const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]; try { localStorage.setItem("nockerp-catalog-fav", JSON.stringify(next)) } catch { /* ignore */ } return next })

  useEffect(() => {
    if (preview) return
    let dead = false
    ;(async () => {
      const r = await fetch(`/api/catalog?token=${encodeURIComponent(token)}`).then((x) => x.json()).catch(() => ({ ok: false }))
      if (dead) return
      if (!r.ok) { setFailed(true); return }
      setT(r.token)
      // inside LINE: who is looking (the buttons reach the admin's chat with this)
      try {
        const liff = (await import("@line/liff")).default
        const liffId = process.env.NEXT_PUBLIC_LIFF_ID
        if (liffId) {
          await liff.init({ liffId })
          if (liff.isInClient() && liff.isLoggedIn()) { const p = await liff.getProfile(); if (!dead) setMe({ userId: p.userId, displayName: p.displayName }) }
        }
      } catch { /* outside LINE — browsing still works */ }
    })()
    return () => { dead = true }
  }, [token, preview])

  const groups = useMemo(() => (t ? groupCatalog(filterCatalog(t.courses, { grade, subject })).filter((g) => !onlyFav || favs.includes(g.id)) : []), [t, grade, subject, onlyFav, favs])
  if (failed) return <Center><XCircleIcon className="size-10 text-muted-foreground" /><p className="font-medium">{tx("ลิงก์นี้ไม่ถูกต้อง")}</p></Center>
  if (!t) return <Center><LoaderCircleIcon className="size-6 animate-spin text-muted-foreground" /></Center>
  const subjectName = (s: string) => (lang !== "th" && t.subjectNames?.[s]?.[lang]) || tx(s)
  const when = (k: EnrollClassOffer) => tx("ทุก {0} {1}–{2}", [tx(DAY_FULL[k.weekday]), k.start, endTime(k.start, k.minutes)])
  const classOf = (id: ID) => t.classes.find((k) => k.id === id)
  const title = (g: CatalogGroup) => `${g.subjects.map(subjectName).join(" + ")} ${gradesLabel(g.grades)}`
  const meta = (g: CatalogGroup) => g.format === "single" ? tx("เรียนเดี่ยว") : tx("เรียนกลุ่ม")
  // a package's label: "1 เดือน" · "24 ชม." · "4 สัปดาห์" · "12 คาบ"
  const pkgLabel = (c: Pick<CatalogCourse, "unit" | "duration">) => c.unit === "month" ? tx("{0} เดือน", [c.duration]) : tx(c.unit === "hour" ? "{0} ชม." : c.unit === "session" ? "{0} คาบ" : "{0} สัปดาห์", [c.duration])
  const UNIT_TITLE: Record<PriceUnit, string> = { month: "รายเดือน", hour: "รายชั่วโมง", week: "รายสัปดาห์", session: "รายคาบ" }
  const packagesLine = (g: CatalogGroup) => tx("{0} แพ็กเกจ", [g.packages.length]) + " · " + [...new Set(g.packages.map((c) => tx(UNIT_TITLE[c.unit])))].join(" / ")

  const keepSent = (next: Record<ID, Sent[]>) => { setSent(next); try { localStorage.setItem("nockerp-catalog-sent", JSON.stringify(next)) } catch { /* ignore */ } }
  const send = async (g: CatalogGroup) => {
    if (!pkgId) { setNote(tx("เลือกแพ็กเกจก่อนนะคะ")); return }
    const hasClasses = g.classIds.some((id) => classOf(id))
    if (hasClasses && !picked.length) { setNote(tx("เลือกวัน + เวลาอย่างน้อย 1 ช่องนะคะ")); return }
    setNote("")
    if (!preview) {
      if (!me) { setNote(tx("เปิดลิงก์นี้ใน LINE เพื่อส่งถึงแอดมินค่ะ")); return }
      setBusy(true)
      const r = await fetch("/api/catalog/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, action: "request", courseId: pkgId, classIds: picked, ...(startDate ? { startDate } : {}), lineUserId: me.userId, displayName: me.displayName }) }).then((x) => x.json()).catch(() => ({ ok: false }))
      setBusy(false)
      if (!r.ok) { setNote(r.error && r.error !== "line" ? r.error : tx("ส่งไม่สำเร็จ ลองอีกครั้งค่ะ")); return }
    }
    keepSent({ ...sent, [g.id]: [...(sent[g.id] ?? []), { courseId: pkgId, classIds: picked, at: new Date().toISOString() }] })
    if (!favs.includes(g.id)) toggleFav(g.id) // the system keeps the card in her shelf by itself
    setPicked([])
    setStartDate("")
    setNote(tx("ส่งให้แอดมินแล้ว — แอดมินจะติดต่อกลับในแชท"))
  }

  const open = openId ? groupCatalog(t.courses).find((g) => g.id === openId) : undefined
  // the cover: the course picture, else the subject's colour with its name big (owner 2026-11-06: "Card Course ให้แสดงเป็นรูป")
  const cover = (g: Pick<CatalogGroup, "image" | "subjects">, className?: string) => {
    const sc = subjectColor(g.subjects[0] ?? "")
    // eslint-disable-next-line @next/next/no-img-element -- catalog pictures are data / remote URLs
    return g.image ? <img src={g.image} alt={g.subjects.join(" + ")} loading="lazy" decoding="async" className={cn("w-full object-cover", className)} /> : (
      <div className={cn("grid w-full place-items-center px-3 text-center", sc.chip, className)}>
        <span className="line-clamp-2 text-xl font-bold break-words">{g.subjects.map(subjectName).join(" + ")}</span>
      </div>
    )
  }
  const fav = (id: ID, className?: string) => (
    <Button variant="ghost" size="inline" type="button" aria-pressed={favs.includes(id)} aria-label={tx("บันทึกไว้")} onClick={(e) => { e.stopPropagation(); toggleFav(id) }}
      className={cn("grid size-8 place-items-center rounded-full bg-background/90 shadow-sm", className)}>
      <BookmarkIcon className={cn("size-4", favs.includes(id) ? "fill-primary text-primary" : "text-muted-foreground")} />
    </Button>
  )

  return (
    <main className={cn("mx-auto max-w-md bg-background", embedded ? "flex min-h-full flex-1 flex-col pb-0" : "min-h-dvh pb-10")}>
      {open ? (() => {
        const classes = open.classIds.map(classOf).filter((k): k is EnrollClassOffer => !!k).filter((k) => !grade || k.grades.includes(grade))
        const history = sent[open.id] ?? []
        const sentCourses = new Set(history.map((h) => h.courseId))
        const sentSlots = new Set(history.filter((h) => h.courseId === pkgId).flatMap((h) => h.classIds))
        const units = [...new Set(open.packages.map((c) => c.unit))]
        const chosen = open.packages.find((c) => c.id === pkgId)
        return (
          <div className={cn("space-y-4 px-4 pt-4", embedded && "flex flex-1 flex-col")}>
            {!(embedded && onDetail) && <Button variant="link" size="inline" type="button" onClick={closeCourse} className="flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeftIcon className="size-4" />{tx("กลับ")}</Button>}
            <div className="relative overflow-hidden rounded-2xl" style={{ viewTransitionName: "cat-cover" }}>
              {cover(open, "aspect-[16/9]")}
              {embedded && onDetail && (
                <>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 space-y-0.5 px-4 pb-3 text-white">
                    <p className="truncate text-lg font-semibold">{title(open)}</p>
                    <p className="truncate text-xs text-white/80">{meta(open)}</p>
                  </div>
                </>
              )}
              {/* owner 2026-12-09: "already sent" lives on the cover, not in the header — every page's header stays the same size */}
              {embedded && onDetail && history.length > 0 && (
                <Button type="button" variant="ghost" size="inline" aria-expanded={sentOpen === open.id} onClick={() => setSentOpen(sentOpen === open.id ? null : open.id)}
                  className="absolute top-2 left-2 flex h-8 items-center gap-1.5 rounded-full bg-background/90 px-3 text-xs font-medium text-success shadow-sm"><SendIcon className="size-3.5" />{tx("ส่งแล้ว")} {history.length}</Button>
              )}
              {fav(open.id, "absolute top-2 right-2")}
            </div>
            {!(embedded && onDetail) && (
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className="text-lg font-semibold leading-snug break-words">{title(open)}</h2>
                  <p className="text-xs text-muted-foreground">{meta(open)}</p>
                </div>
                {history.length > 0 && (
                  <Button type="button" variant="outline" size="sm" aria-expanded={sentOpen === open.id} onClick={() => setSentOpen(sentOpen === open.id ? null : open.id)} className="h-9 shrink-0 gap-1.5 rounded-full px-3 text-xs text-success">
                    <SendIcon className="size-3.5" />{tx("ส่งแล้ว")} {history.length}
                  </Button>
                )}
              </div>
            )}

            {history.length > 0 && sentOpen === open.id && (
              <section className="space-y-1.5 rounded-2xl bg-muted/50 p-3">
                <h3 className="text-sm font-semibold">{tx("ส่งไปแล้ว")}</h3>
                <ul className="space-y-3">
                  {history.map((h, i) => {
                    const c = open.packages.find((x) => x.id === h.courseId)
                    return (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium">{c ? pkgLabel(c) : ""}</p>
                          {h.classIds.length ? h.classIds.map((id) => { const k = classOf(id); return k ? <p key={id} className="text-xs text-muted-foreground">{when(k)}</p> : null }) : <p className="text-xs text-muted-foreground">{tx("ยังไม่ระบุวันเวลา")}</p>}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            <section className="space-y-2">
              <h3 className="text-sm font-semibold">{tx("1. เลือกแพ็กเกจ")}</h3>
              {units.map((u) => (
                <div key={u} className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">{tx(UNIT_TITLE[u])}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {open.packages.filter((c) => c.unit === u).map((c) => {
                      const on = pkgId === c.id
                      return (
                        <Button key={c.id} type="button" variant="outline" size="sm" aria-pressed={on} onClick={() => { setPkgId(on ? null : c.id); setNote("") }}
                          className={cn("h-9 rounded-full px-4", on && "border-primary bg-primary/10 text-primary")}>
                          {sentCourses.has(c.id) && <CheckIcon className="text-success" />}{pkgLabel(c)}
                        </Button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </section>

            <section className="space-y-2">
              <div className="flex items-baseline gap-2">
                <h3 className="text-sm font-semibold">{tx("2. เลือกวัน + เวลาที่สนใจ")}</h3>
                <span className="text-xs text-muted-foreground">{tx("เลือกได้หลายช่อง")}</span>
              </div>
              {classes.length ? (
                <div className="divide-y overflow-hidden rounded-2xl border bg-card">
                  {classes.map((k) => {
                    const on = picked.includes(k.id), full = k.seatsLeft <= 0, done = sentSlots.has(k.id)
                    return (
                      <Button key={k.id} type="button" variant="row" size="inline" aria-pressed={on} onClick={() => { setPicked((cur) => cur.includes(k.id) ? cur.filter((x) => x !== k.id) : [...cur, k.id]); setNote("") }}
                        className={cn("flex w-full items-center gap-3 px-3 py-3 text-left text-sm", on && "bg-primary/5")}>
                        <span className={cn("grid size-5 shrink-0 place-items-center rounded-md border", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")}>{on && <CheckIcon className="size-3.5" />}</span>
                        <span className="min-w-0 flex-1"><span className="block font-medium">{tx("ทุก {0}", [tx(DAY_FULL[k.weekday])])}</span><span className="block text-xs text-muted-foreground">{k.start}–{endTime(k.start, k.minutes)}</span></span>
                        <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1.5">
                            {full && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{tx("เต็ม")}</span>}
                            {k.teacher && <span>{tx("ครู")}{lang === "th" ? "" : " "}{k.teacher.replace(/^ครู/, "")}</span>}
                          </span>
                          {done && <span className="flex items-center gap-0.5 text-xs text-success"><CheckIcon className="size-3" />{tx("ส่งแล้ว")}</span>}
                        </span>
                      </Button>
                    )
                  })}
                </div>
              ) : <p className="rounded-2xl border bg-card px-3 py-3 text-xs text-muted-foreground">{tx("ยังไม่มีรอบเรียน — ส่งให้แอดมินได้เลย แอดมินจะหาเวลาที่สะดวกให้")}</p>}
            </section>

            <section className="space-y-2">
              <div className="flex items-baseline gap-2">
                <h3 className="text-sm font-semibold">{tx("3. วันเริ่มเรียน")}</h3>
                <span className="text-xs text-muted-foreground">{tx("ไม่บังคับ")}</span>
              </div>
              <div className="flex items-center gap-2">
                <Input type="date" min={toDateStr(new Date())} value={startDate} onChange={(e) => setStartDate(e.target.value)} className="min-w-0 flex-1" aria-label={tx("วันเริ่มเรียน")} />
                {startDate && <Button type="button" variant="ghost" size="icon-lg" aria-label={tx("ล้างวันที่")} onClick={() => setStartDate("")} className="shrink-0 rounded-full text-muted-foreground"><XIcon className="size-4" /></Button>}
              </div>
            </section>

            {note && <p className="rounded-2xl bg-warning-soft/60 px-3 py-2 text-sm text-warning-ink">{note}</p>}
            <div className="sticky bottom-0 -mx-4 mt-auto flex gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur">
              <Button type="button" className="h-10 flex-1" disabled={busy} onClick={() => send(open)}>
                {busy ? <LoaderCircleIcon className="animate-spin" /> : <SendIcon />}
                {chosen && picked.length ? tx("ส่งให้แอดมิน · {0} ช่วงเวลา", [picked.length]) : tx("ส่งให้แอดมิน")}
              </Button>
            </div>
          </div>
        )
      })() : (
        <>
          <header className={cn("space-y-3 bg-background px-4 pb-3", embedded ? "pt-4" : "sticky top-0 z-10 border-b pt-4 backdrop-blur")}>
            {!embedded && (
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">{t.branchName}</p>
                  <h1 className="text-lg font-semibold">{tx("คอร์สเรียนและตารางเรียน")}</h1>
                </div>
                <NativeSelect className="w-32 shrink-0" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)} options={[{ value: "th", label: "ไทย" }, { value: "en", label: "English" }, { value: "ja", label: "日本語" }]} />
              </div>
            )}
            <div className="flex gap-2">
              <NativeSelect className="min-w-0 flex-1" value={grade} onChange={(e) => setGrade(e.target.value)} placeholder={tx("ทุกระดับชั้น")} options={t.grades.map((g) => ({ value: g, label: g }))} />
              <NativeSelect className="min-w-0 flex-1" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tx("ทุกวิชา")} options={t.subjects.map((s) => ({ value: s, label: subjectName(s) }))} />
              <Button variant="ghost" size="icon" type="button" aria-pressed={onlyFav} aria-label={tx("บันทึกไว้")} onClick={() => setOnlyFav(!onlyFav)} className={cn("shrink-0 rounded-full border", onlyFav ? "border-primary bg-primary/10" : "")}>
                <BookmarkIcon className={cn("size-4", onlyFav ? "fill-primary text-primary" : "text-muted-foreground")} />
              </Button>
            </div>
          </header>

          <div className="space-y-3 px-4 pt-1">
            <p className="text-xs text-muted-foreground">{tx("{0} คอร์ส", [groups.length])}</p>
            <div className="grid grid-cols-2 gap-3">
              {groups.map((g) => (
                <div key={g.id} role="button" tabIndex={0} onClick={(e) => openCourse(g.id, e.currentTarget)} onKeyDown={(e) => { if (e.key === "Enter") openCourse(g.id, e.currentTarget) }}
                  className="relative cursor-pointer overflow-hidden rounded-2xl bg-card text-left shadow-sm ring-1 ring-foreground/5">
                  <div data-cover className="overflow-hidden" style={g.id === backId ? { viewTransitionName: "cat-cover" } : undefined}>{cover(g, "aspect-[4/3]")}</div>
                  {fav(g.id, "absolute top-2 right-2")}
                  <div className="space-y-0.5 p-2.5">
                    <p className="line-clamp-2 text-sm leading-snug font-semibold break-words">{title(g)}</p>
                    <p className="truncate text-xs text-muted-foreground">{meta(g)}</p>
                    <p className="truncate text-xs text-muted-foreground">{packagesLine(g)}</p>
                    {(sent[g.id]?.length ?? 0) > 0 && <p className="flex items-center gap-0.5 text-xs text-success"><CheckIcon className="size-3" />{tx("ส่งไปแล้ว")}</p>}
                  </div>
                </div>
              ))}
            </div>
            {!groups.length && <Empty>{tx("ยังไม่มีคอร์สสำหรับตัวเลือกนี้ — ลองเปลี่ยนระดับชั้น / วิชา")}</Empty>}
          </div>
        </>
      )}
    </main>
  )
}

function Center({ children }: { children: React.ReactNode }) {
  return <main className="grid min-h-dvh place-items-center gap-2 p-6 text-center">{children}</main>
}
