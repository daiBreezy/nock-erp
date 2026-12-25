"use client"

// /kit (owner 2026-12-24): one menu on the left, one thing at a time on the right. Everything listed comes from
// data/design-system.ts; every value from globals.css / sizes.ts; every example is the real component.
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ArrowRightIcon, BotIcon, CheckIcon, CodeIcon, EllipsisIcon, LoaderCircleIcon, MonitorIcon, MoonIcon, PaletteIcon, PencilIcon, SearchIcon, SmartphoneIcon, SunIcon, TabletIcon, XCircleIcon, XIcon, LocateFixedIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Pill } from "@/components/app/badges"
import { Page, Segmented, type SegmentOption } from "@/components/app/page-layout"
import { useSidebar } from "@/components/ui/sidebar"
import { RadiusTable } from "@/components/app/radius-table"
import { TAP_AREA_PX } from "@/components/app/sizes"
import { PARTS } from "./demos"
import { ButtonSpacingTest } from "./button-spacing-test"
import { FieldSpacingTest } from "./field-spacing-test"
import { CornerResizeTest } from "./corner-resize-test"
import { COMPONENTS, ICON_RULES, ICON_SIZES, PRINCIPLES, RADIUS_INFO, SHADOW_INFO, SPACING_INFO, type ComponentInfo } from "@/data/design-system"
import { sameChoice, swapCss, type ClassSwap } from "@/design/class-swap"
import { asRem, expandEdits, pxOf, type CssTokens, type Mode, type TokenEdit, overCss, splitOver } from "@/design/css-tokens"
import { startInspector } from "@/design/inspect"
import { dirtyIds, drop, idsOf, NONE, only, same, take, type Changes } from "@/design/pending"
import { isChanged, samePart, type Part, type Props, type VariantTry } from "@/design/variant"
import { fmtDate } from "@/domain/dates"
import { report } from "@/lib/feedback"
import { useQueryState } from "@/lib/hooks"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { Canvas, type CanvasHandle } from "./canvas"
import { ColourPage, EnginePanel, useInkEditor } from "./colour-page"
import { ConfirmChange } from "./confirm-change"
import { VersionHistory } from "./version-history"
import { RadiusTest } from "./radius-test"
import { plainRadius } from "@/design/squircle"
import { Frame, type Device } from "./frame"
import { IconGallery, type IconSet } from "./icon-gallery"
import { usePanelWidth } from "@/components/ui/sheet"
import { InspectorPanel, PANEL_W, type Picked } from "./inspector"
import { BASICS, KitMenu } from "./kit-menu"
import { put, TypeEditor, type SizeEdit } from "./size-editor"

const PENDING_KEY = "kit-pending"
const SAVED_KEY = "kit-saved", SAVED = "บันทึกแล้ว ทั้งแอปเปลี่ยนตาม"
const ARTIFACT_URL = "https://claude.ai/artifact/9khkNAcrfizXmDx9EcCktD"
/** these open a popup inside the frame, so it needs room; the rest are as tall as their content */
const OPENS = new Set(["DropdownMenu", "NativeSelect", "DateRangePicker", "Toast", "Noti", "InfoTip", "PackageBadge", "GradeChips", "FormShell", "DetailPanel", "MathGate", "DataTable", "ListPage", "FilterBar"])
const MODES: SegmentOption<Mode>[] = [{ value: "light", label: "สว่าง", icon: SunIcon }, { value: "dark", label: "มืด", icon: MoonIcon }]
const DEVICES: SegmentOption<Device>[] = [{ value: "mobile", label: "Mobile", icon: SmartphoneIcon }, { value: "tablet", label: "Tablet", icon: TabletIcon }, { value: "desktop", label: "Desktop", icon: MonitorIcon }]

type CopyState = { at: string; fresh: boolean } | null

export function KitApp({ tokens, usage, reach, copy, icons, canSave }: { icons: IconSet; tokens: CssTokens; usage: Record<string, number>; /** files each colour / text size is used in */ reach: Record<string, number>; copy: CopyState; canSave: boolean }) {
  const [at, setQuery] = useQueryState<string>("s", "start")
  const { open: menuOpen } = useSidebar() // the app's own switch, so ⌘B works here too
  const [device, setDevice] = useQueryState<Device>("view", "desktop")
  const [picked, setPicked] = useState<Picked | null>(null) // the thing clicked in the demo
  const stage = useRef<HTMLDivElement>(null)
  const column = useRef<HTMLDivElement>(null)
  const [dragged, setPanelW] = usePanelWidth("kit-inspector")
  const panelW = dragged ?? PANEL_W
  const wide = useRef(panelW)
  useEffect(() => { wide.current = panelW }, [panelW])
  // the page moves left, at the same size, to keep what was clicked out from under the panel — also while the panel is dragged wider
  const [spot, setSpot] = useState<Spot | null>(null)
  const slide = spot ? slideFor(spot, panelW) : 0
  const pick = useCallback((p: Picked | null) => {
    const box = (stage.current ?? column.current)?.getBoundingClientRect()
    setSpot((was) => {
      const base = was ? slideFor(was, wide.current) : 0
      return p && box ? { base, left: p.x.left + base, right: p.x.right + base, from: box.left, to: box.right } : null
    })
    setPicked(p)
  }, [])
  useEffect(() => { window.dispatchEvent(new Event("scroll")) }, [slide]) // the outline round it is placed on the window: have it follow
  const setAt = (id: string) => { pick(null); setQuery(id); window.scrollTo({ top: 0 }) } // a new topic starts at its top; the menu stays where it is
  // the switch turns the whole page, not only the example (owner 2026-12-24); it starts as the app is, and the app gets its own mode back on leaving
  const [mode, setMode] = useState<Mode>(() => (typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light"))
  useEffect(() => {
    const root = document.documentElement.classList, before = root.contains("dark")
    return () => { root.toggle("dark", before) }
  }, [])
  useEffect(() => { document.documentElement.classList.toggle("dark", mode === "dark") }, [mode])
  useEffect(() => {
    const t = setTimeout(() => {
      const was = sessionStorage.getItem(SAVED_KEY)
      if (!was) return
      sessionStorage.removeItem(SAVED_KEY)
      setMode(was as Mode)
      report({ ok: true, value: null }, SAVED)
    })
    return () => clearTimeout(t)
  }, [])
  const [edits, setEdits] = useState<TokenEdit[]>([])
  const [saving, setSaving] = useState(false)
  const [asking, setAsking] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const router = useRouter()
  // what the example shows: the names that move along, and in dark the light colours dark has no value of its own for
  const live = useMemo(() => {
    const all = expandEdits(tokens, edits)
    return [...all, ...all.filter((e) => e.mode === "light" && !(e.name in tokens.dark) && !all.some((d) => d.mode === "dark" && d.name === e.name)).map((e) => ({ ...e, mode: "dark" as const }))]
  }, [tokens, edits])
  // another colour for one part of a component: tried out here, written into the component's file on save
  const [swaps, setSwaps] = useState<ClassSwap[]>([])
  const css = useMemo(() => swapCss(swaps) + "\n" + overCss(edits, (t) => edits.find((e) => e.name === t)?.value ?? tokens.light[t]), [swaps, edits, tokens])
  const add = (s: ClassSwap) => setSwaps((all) => [...all.filter((x) => !(x.file === s.file && x.literal === s.literal && x.prop === s.prop && x.from === s.from && sameChoice(x))), ...(s.to === s.from ? [] : [s])])
  // another variant for one part: shown on the example, and written into the shared component that draws it on save
  const [tries, setTries] = useState<VariantTry[]>([])
  const [round, setRound] = useState(0) // a saved variant: the example starts again from the new code, not from what was tried on it
  const tryVariant = (part: Part, to: Props) => {
    const old = tries.find((t) => samePart(t, part)), next: VariantTry = { ...part, to, found: old?.found }
    setTries((all) => [...all.filter((t) => !samePart(t, part)), ...(isChanged(next) ? [next] : [])])
    if (old || !isChanged(next)) return
    const tell = (found: VariantTry["found"]) => setTries((all) => all.map((t) => (samePart(t, part) ? { ...t, found } : t)))
    fetch("/api/design-variants", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ find: part }) }).then((r) => r.json()).then((r) => tell(r.found ?? null)).catch(() => tell(null))
  }
  const editor = useInkEditor(tokens, edits, setEdits, mode)
  const sizeEd = { tokens, edits, setEdits, readOnly: !canSave }
  const comp = COMPONENTS.find((c) => c.id === at)
  const basic = BASICS.find((b) => b.id === at) ?? BASICS[0]
  const head = comp ? { name: comp.id, text: comp.what } : basic.id === "colour" && !canSave ? { ...HEADS.colour, text: "ดูได้อย่างเดียว แก้ได้บนเครื่องที่รันโปรเจกต์นี้" } : HEADS[basic.id]
  // each page saves its own changes into one list; only the list is written into the code (design/pending.ts)
  const here = comp?.id ?? basic.id
  const work = useMemo<Changes>(() => ({ edits, swaps, tries }), [edits, swaps, tries])
  const [saved, setSaved] = useState<Changes>(NONE)
  // which page each was last changed on: noted as the change happens
  const [trail, setTrail] = useState<{ work: Changes; pageOf: Record<string, string> }>({ work: NONE, pageOf: {} })
  if (trail.work !== work) setTrail({ work, pageOf: { ...trail.pageOf, ...Object.fromEntries(idsOf(work, tokens).filter((id) => !same(trail.work, work, id)).map((id) => [id, here])) } })
  const pageOf = trail.pageOf
  const dirty = dirtyIds(work, saved, tokens), dirtyHere = new Set(dirty.filter((id) => pageOf[id] === here))
  const listed = new Set([...idsOf(saved, tokens), ...dirty])
  const unsaved = only(work, new Set(dirty.filter((id) => !idsOf(saved, tokens).includes(id))))
  const put2 = (c: Changes) => { setEdits(c.edits); setSwaps(c.swaps); setTries(c.tries) }
  const remove = (id: string) => { const one = new Set([id]); put2(drop(work, one)); setSaved(drop(saved, one)); pick(null); setRound((r) => r + 1) }
  // kept in the browser, so a reload does not lose them
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const was = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "null") as { work: Changes; saved: Changes; pageOf: Record<string, string> } | null
        // a setting that no longer exists in the code cannot be kept
        const known = (c: Changes): Changes => ({ ...c, edits: c.edits.filter((e) => e.name.startsWith("look-") || e.name.startsWith("ctl-") || splitOver(e.name).token in tokens.light || e.name in tokens.dark) })
        if (was) { was.work = known(was.work); was.saved = known(was.saved) }
        if (was) { setTrail({ work: was.work, pageOf: was.pageOf }); setEdits(was.work.edits); setSwaps(was.work.swaps); setTries(was.work.tries); setSaved(was.saved) }
      } catch { localStorage.removeItem(PENDING_KEY) }
      setLoaded(true)
    })
    return () => clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- read once
  const keep = useCallback((w: Changes, s: Changes, p: Record<string, string>) => localStorage.setItem(PENDING_KEY, JSON.stringify({ work: { ...w, tries: w.tries.filter((t) => t.found !== undefined) }, saved: s, pageOf: p })), [])
  // While Confirm Change is writing, the note on disk already says what stays. The screen still holds the old list until the refresh
  // is done, and writing the files re-runs this — which would put the applied changes back (owner 2026-12-24: "why are they still there").
  const writing = useRef(false)
  useEffect(() => {
    if (!loaded) return
    if (writing.current) { if (saved !== NONE) return; writing.current = false }
    keep(work, saved, pageOf)
  }, [loaded, keep, work, saved, pageOf])

  const save = async () => {
    setSaving(true)
    // one Confirm Change = one version (server/design-git.ts): every file it writes is committed under the same id
    const version = Date.now().toString(36), notes: string[] = []
    const send = async (url: string, body: object) => {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, version }) }).catch(() => null)
      const got = (await res?.json().catch(() => null)) as { error?: string; git?: { note?: string } } | null
      if (res?.ok) { if (got?.git?.note && !notes.includes(got.git.note)) notes.push(got.git.note); return null }
      return got?.error ?? "บันทึกไม่สำเร็จ"
    }
    const written = new Set(idsOf(saved, tokens)), sent = only(saved, written)
    // what stays after this: kept now, because writing a component's file can reload the page before we get to say so
    const rest = drop(work, new Set([...written].filter((id) => same(work, saved, id))))
    keep(rest, NONE, pageOf)
    writing.current = true
    let error = sent.edits.length ? await send("/api/design-tokens", { edits: sent.edits }) : null
    if (!error && (sent.swaps.length || sent.tries.length)) {
      // changing a component's file makes the dev server reload this page: leave a note, so it comes back in the same mode and says it is saved
      sessionStorage.setItem(SAVED_KEY, mode)
      if (sent.swaps.length) error = await send("/api/design-classes", { swaps: sent.swaps })
      if (!error && sent.tries.length) error = await send("/api/design-variants", { changes: sent.tries.map((t) => ({ ...t.found!, kind: t.kind, props: Object.fromEntries(Object.entries(t.to).filter(([k, v]) => v !== t.props[k])) })) })
      if (!error) await new Promise((r) => setTimeout(r, 2500))
      sessionStorage.removeItem(SAVED_KEY)
    }
    setSaving(false)
    setAsking(false)
    if (error) { writing.current = false; keep(work, saved, pageOf) }
    if (!report(error ? { ok: false, error } : { ok: true, value: null, warnings: notes }, SAVED)) return
    startRefresh(() => { router.refresh(); put2(rest); setSaved(NONE); if (sent.tries.length) { pick(null); setRound((r) => r + 1) } })
  }

  const board = useRef<CanvasHandle>(null)
  // an example, and the corners page (owner 2026-12-25), are boards: dotted paper you move and zoom yourself
  const onBoard = !!comp || basic.id === "shape"
  const title = (
    <div className="space-y-1">
      <div className="flex items-baseline gap-3"><h1 className="text-xl font-semibold">{head.name}</h1>{comp && <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{`ใช้อยู่ ${usage[comp.id] ?? 0} ไฟล์`}</span>}</div>
      <p className="text-sm text-muted-foreground">{head.text}</p>
    </div>
  )

  return (
    <Page className="max-w-none">
      {/* empty space around the example closes the side panel; the example itself tells its own empty space apart (design/inspect.ts) */}
      <div onClick={(e) => { const t = e.target as Element; if (picked && e.currentTarget.contains(t) && !t.closest("aside,[data-kit-try],[data-kit-tool],button,a,input,label,[role=separator]")) picked.clear() }}
        className={cn("-mt-4 -mb-4 grid gap-4 transition-[grid-template-columns] duration-200 ease-linear motion-reduce:transition-none", menuOpen ? "grid-cols-[13rem_minmax(0,1fr)]" : "grid-cols-[calc(2rem+1px)_minmax(0,1fr)]", onBoard ? "h-dvh grid-rows-[minmax(0,1fr)]" : "min-h-dvh")}>
        {/* the column is as tall as the page, so its fill and divider are too; the menu inside sticks */}
        <div className="group -ml-4 border-r bg-sidebar" data-state={menuOpen ? "expanded" : "collapsed"} data-collapsible={menuOpen ? "" : "icon"}><KitMenu at={comp?.id ?? basic.id} onPick={setAt} /></div>
        <div ref={column} className="relative flex min-h-0 min-w-0 flex-col">
          {/* owner 2026-12-24: no bar over the page any more — each page's own header carries the switches (icons, in its middle) and stays put while the rest scrolls. Only the header makes room for the side panel; the example keeps its size */}
          {/* owner 2026-12-24: no bar at all — the page's name is part of its body; the switches and the save buttons float over it */}
          <div data-kit-tool="" className="pointer-events-none sticky top-0 z-30 h-0" style={{ marginRight: picked ? panelW - 16 : undefined }}>
            <div className="absolute inset-x-0 top-4 flex items-start">
              <div className="pointer-events-auto flex items-center gap-2 rounded-full border bg-popover p-1 shadow-sm">
                <Segmented value={mode} onChange={setMode} options={MODES} iconOnly label="โหมดของหน้านี้" />
                {/* only an example has a screen; on the other pages it waits, in its place */}
                <div inert={!comp} className={cn("flex", !comp && "opacity-40")}><Segmented value={device} onChange={(d) => { picked?.clear(); setDevice(d) }} options={DEVICES} iconOnly label="ขนาดจอของตัวอย่าง" /></div>
                {/* zoom is by pinch or ⌘ + wheel; this brings the board back */}
                <Button variant="ghost" size="icon-s" aria-label="กลับเป็น 100%" title="กลับเป็น 100%" disabled={!onBoard} onClick={() => board.current?.home()}><LocateFixedIcon /></Button>
                {/* every Confirm Change is a version: list them, go back to any one (owner 2026-12-25) */}
                {canSave && <VersionHistory />}
              </div>
              {(listed.size > 0 || dirtyHere.size > 0) && <div className="pointer-events-auto absolute top-0 right-0 flex items-center gap-2 rounded-full border bg-popover p-1 shadow-sm">
                {listed.size > 0 && <Button variant="ghost" onClick={() => setAsking(true)}>{tx("รายการที่แก้ ({0})", [listed.size])}</Button>}
                {dirtyHere.size > 0 && <>
                  <Button variant="outline" onClick={() => { put2(take(saved, work, dirtyHere)); pick(null); setRound((r) => r + 1) }} disabled={saving}>คืนค่าเดิม</Button>
                  <Button onClick={() => setSaved(take(work, saved, dirtyHere))} disabled={saving || refreshing}>{tx("Save หน้านี้ ({0})", [dirtyHere.size])}</Button>
                </>}
              </div>}
            </div>
          </div>
          {/* the side panel lies over the page: nothing here may change width when it opens. An example is a board you move and zoom yourself;
              on the other pages what it would cover slides left instead, at the same size */}
          {onBoard ? (
            <Canvas ref={board} key={`${comp?.id ?? basic.id}-${round}`} shift={picked ? slide : 0} fit={comp?.id === "Button" ? "width" : !comp && basic.id === "shape" ? "all" : undefined}>{title}{comp
              ? <ComponentPage c={comp} device={device} tries={tries} dark={mode === "dark"} edits={live} css={css} onPick={pick} />
              // the corner test stands outside Inspectable: its handles are pulled, not inspected
              : (
                // left: what the app really has · right: the tests (owner 2026-12-25)
                <div className="flex items-start gap-10">
                  <div className="w-[1080px] shrink-0"><Inspectable dark={mode === "dark"} edits={live} css={swapCss(swaps, "[data-kit-try]")} onPick={pick}><ShapePage tokens={tokens} /></Inspectable></div>
                  <div className="w-[1080px] shrink-0 space-y-6"><RadiusTest /><CornerResizeTest /></div>
                </div>
              )}</Canvas>
          ) : (
          <div ref={stage} className="-mx-4 flex-1 overflow-x-clip">
        <div className="relative min-w-0 space-y-6 px-4 pt-20 pb-24" style={{ left: picked ? -slide : 0 }}>
          {title}
          {basic.id === "colour" ? (
              <>
                <EnginePanel tokens={tokens} edits={edits} setEdits={setEdits} readOnly={!canSave} />
                <ColourPage tokens={tokens} edits={edits} setEdits={setEdits} readOnly={!canSave} />
              </>
            ) : basic.id === "type" ? <TypeEditor ed={sizeEd} />
            : basic.id === "size" ? <Inspectable dark={mode === "dark"} edits={live} css={swapCss(swaps, "[data-kit-try]")} onPick={pick}><SizePage tokens={tokens} /></Inspectable>
            : basic.id === "icon" ? <Inspectable dark={mode === "dark"} edits={live} css={swapCss(swaps, "[data-kit-try]")} onPick={pick}><IconPage ed={sizeEd} tokens={tokens} icons={icons} /></Inspectable>
            : <StartPage onPick={setAt} copy={copy} />}
        </div>
          </div>
          )}
          <InspectorPanel picked={picked} width={panelW} onWidth={setPanelW} edit={canSave ? { editor, tried: (t) => edits.some((e) => e.name === t), setSize: (t, v) => put(sizeEd, t, asRem(v)), resetSize: (t) => setEdits((all) => all.filter((e) => e.name !== t)), own: (n) => (edits.find((e) => e.name === n)?.value ?? tokens.over?.[n]) || null, setOwn: (n, v) => put(sizeEd, n, v), link: (n) => setEdits((all) => [...all.filter((e) => e.name !== n), ...(tokens.over?.[n] ? [{ name: n, mode: "light" as const, value: "" }] : [])]), swapper: { swaps, add, page: at }, sizeOf: (t) => { const at = (name: string) => edits.find((e) => e.name === name && e.mode === "light")?.value ?? (name.includes("@") ? tokens.over?.[name] : tokens.light[name]); return pxOf({ light: { [t]: at(t) || at(splitOver(t).token) || "" } }, t) } } : null} variants={comp ? { tries, change: tryVariant } : null} />
        </div>
      </div>
      <ConfirmChange open={asking} onClose={() => setAsking(false)} onConfirm={save} onSaveAll={() => setSaved(take(work, saved, new Set(dirty)))}
        isSaved={(id) => !dirty.includes(id)} onSaveOne={(id) => setSaved(take(work, saved, new Set([id])))} onGo={(id) => { if (pageOf[id]) { setAsking(false); pick(null); setAt(pageOf[id]) } }} saving={saving} saved={only(saved, new Set(idsOf(saved, tokens)))} unsaved={unsaved} tokens={tokens} usage={usage} reach={reach} onRemove={remove}
        pageName={(id) => HEADS[pageOf[id]]?.name ?? pageOf[id] ?? ""} />
    </Page>
  )
}

/** where the clicked thing sits with the page unmoved, the page's own edges, and how far it had moved already */
interface Spot { base: number; left: number; right: number; from: number; to: number }
function slideFor(s: Spot, panel: number) {
  const edge = s.to - panel
  // enough of it shows already (a long line of text): stay. If not: far enough to be clear of the panel, never so far that its own left edge leaves the page
  if (edge - (s.left - s.base) >= Math.min(s.right - s.left, 160)) return s.base
  return Math.max(s.base, Math.min(s.right + 16 - edge, s.left - s.from - 16))
}

/** a /kit page whose own content can be clicked to see what it is made of */
function Inspectable({ dark, edits, css, onPick, children }: { dark: boolean; edits: TokenEdit[]; css: string; onPick: (p: Picked | null) => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const live = useRef<ReturnType<typeof startInspector> | null>(null)
  useEffect(() => {
    if (!box.current) return
    const it = live.current = startInspector(box.current, (info) => onPick(info && { info, x: info.x, layer: it.layer, clear: it.clear }))
    return it.stop
  }, [onPick])
  useEffect(() => { const t = setTimeout(() => live.current?.refresh(), 250); return () => clearTimeout(t) }, [dark, edits, css]) // after the colours have faded over
  // the colours being tried out show here as they do in a frame
  const tried = Object.fromEntries(edits.filter((e) => e.mode === (dark ? "dark" : "light")).map((e) => [`--${e.name}`, e.value]))
  return <div ref={box} data-kit-try="" style={tried} className="space-y-6 text-foreground [&_*]:scroll-mt-24">{css && <style>{css}</style>}{children}</div>
}

/** what stands at the top of each page */
const HEADS: Record<string, { name: string; text: string }> = {
  start: { name: "เริ่มที่นี่", text: "Design System มีตัวจริงที่เดียว อีกสองที่อ่านจากตัวจริงนั้น" },
  colour: { name: "สี", text: "เลือกสีตั้งต้น ที่เหลือคำนวณให้ทั้งสองโหมด แอปเปลี่ยนเมื่อ Save แล้ว Confirm Change" },
  type: { name: "ตัวอักษร", text: "Noto Sans ทุกภาษา ปรับแล้วตัวหนังสือขนาดนั้นเปลี่ยนทั้งแอป" },
  size: { name: "ขนาดและระยะ", text: `พื้นที่แตะอย่างน้อย ${TAP_AREA_PX}px แม้ตัวปุ่มจะเล็กกว่า` },
  shape: { name: "มุมโค้งและเงา", text: "ปุ่ม ป้าย และชิปเป็นแคปซูลเสมอ การ์ดและ Popup ใช้มุมโค้งด้านล่างนี้" },
  icon: { name: "ไอคอน", text: "ไอคอนที่กดได้ไม่อยู่ลอยๆ ต้องอยู่กลาง Ghost Area เสมอ" },
}

function ComponentPage({ c, dark, edits, css, device, tries, onPick }: { device: Device; tries: VariantTry[]; c: ComponentInfo; dark: boolean; edits: TokenEdit[]; css: string; onPick: (p: Picked | null) => void }) {
  const [testSize, setTestSize] = useState<"xs" | "s" | "m">("s") // one size for both test boxes on the Button page
  const preview = (
    <>
      {device === "mobile" && PARTS[c.id] ? (
        // the phone look without one very tall phone: a phone per group, side by side (owner 2026-12-24)
        <div className="flex flex-wrap items-start gap-10">
          {Array.from({ length: PARTS[c.id] }, (_, i) => (
            <div key={`${c.id}-${i}`} className="w-[343px]"><Frame id={c.id} part={i} device={device} dark={dark} edits={edits} css={css} tries={tries} height={80} onPick={onPick} /></div>
          ))}
        </div>
      ) : (
        <Frame id={c.id} device={device} dark={dark} edits={edits} css={css} tries={tries} height={OPENS.has(c.id) ? (device === "desktop" ? 400 : 640) : 80} onPick={onPick} />
      )}
      <p className="text-xs text-muted-foreground">คลิกอะไรก็ได้ในตัวอย่าง เพื่อดูขนาด ระยะ มุมโค้ง สี และตัวอักษร</p>
      <div className="grid gap-6 grid-cols-2">
        <Rules title="ใช้แบบนี้" items={c.use} icon={<CheckIcon className="mt-0.5 size-4 shrink-0 text-success" />} />
        <Rules title="อย่าใช้แบบนี้" items={c.avoid} icon={<XIcon className="mt-0.5 size-4 shrink-0 text-danger" />} />
      </div>
      <p className="text-xs text-muted-foreground">ไฟล์จริง <code className="font-mono">src/{c.file}</code></p>
    </>
  )
  if (c.id !== "Button") return preview
  // left: the real button · right, at the top: the test (owner 2026-12-25)
  return (
    <div className="flex items-start gap-10">
      <div className="w-[1080px] shrink-0 space-y-6">{preview}</div>
      <div className="w-[1080px] shrink-0 space-y-6"><ButtonSpacingTest size={testSize} onSize={setTestSize} /><FieldSpacingTest size={testSize} onSize={setTestSize} /></div>
    </div>
  )
}
const Rules = ({ title, items, icon }: { title: string; items: string[]; icon: ReactNode }) => (
  <section className="space-y-2">
    <h3 className="text-sm font-semibold">{title}</h3>
    <ul className="space-y-1.5 text-sm">{items.map((t) => <li key={t} className="flex gap-2">{icon}<span>{t}</span></li>)}</ul>
  </section>
)

function StartPage({ onPick, copy }: { onPick: (id: string) => void; copy: CopyState }) {
  const parts = [
    { icon: CodeIcon, name: "โค้ด", role: "ตัวจริง", text: "สีและ component ที่ทุกหน้าของ ERP เรียกใช้" },
    { icon: PaletteIcon, name: "หน้านี้ (/kit)", role: "ที่ดูและแก้", text: "อ่านจากโค้ดโดยตรง แก้สี ตัวหนังสือ และปุ่มแล้วเขียนกลับลงโค้ด" },
    { icon: BotIcon, name: "Artifact ใน Claude", role: "สำเนา", text: "สร้างจากโค้ด ให้ Claude ใช้ออกแบบงานใหม่ แก้ที่นั่นไม่มีผลกับแอป" },
  ]
  const how = [
    { want: "เปลี่ยนสี", go: "แก้ในหน้าสี กด Save แล้ว Confirm Change", to: "colour" },
    { want: "เปลี่ยนขนาดตัวหนังสือ", go: "แก้ในหน้าตัวอักษร กด Save แล้ว Confirm Change", to: "type" },
    { want: "เปลี่ยนขนาด มุมโค้ง หรือน้ำหนักของปุ่ม", go: "กดปุ่มในตัวอย่างของหน้า Button แก้ในแผงขวา แล้ว Save", to: "Button" },
    { want: "เปลี่ยนหน้าตาตัวอื่น เช่น ตาราง การ์ด", go: "เปิดดูตัวนั้นที่นี่ แล้วบอก Claude ว่าอยากให้เป็นแบบไหน", to: "DataTable" },
    { want: "ให้ Artifact ตรงกับโค้ด", go: "บอก Claude ว่า “อัปเดต Artifact Design System”" },
  ]
  return (
    <>
      <ol className="grid gap-6 grid-cols-3">
        {parts.map((p, i) => (
          <li key={p.name} className="relative space-y-1">
            <div className="flex items-center gap-2"><p.icon className="size-5 text-primary" />{i < 2 && <ArrowRightIcon className="ml-auto size-4 text-muted-foreground" />}</div>
            <p className="font-semibold">{p.name}</p>
            <p className="text-sm text-primary">{p.role}</p>
            <p className="text-sm text-muted-foreground">{p.text}</p>
            {i === 2 && copy && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-sm">
                <Pill tone={copy.fresh ? "green" : "amber"}>{copy.fresh ? "ตรงกับโค้ด" : "เก่ากว่าโค้ด"}</Pill>
                <a href={ARTIFACT_URL} target="_blank" rel="noreferrer" className="text-primary hover:underline">เปิด Artifact</a>
                <span className="text-xs text-muted-foreground">{`อัปเดต ${fmtDate(copy.at)}`}</span>
              </div>
            )}
          </li>
        ))}
      </ol>
      <section className="space-y-1">
        <h3 className="text-base font-semibold">อยากแก้อะไร ไปที่ไหน</h3>
        <ul className="divide-y">
          {how.map((h) => (
            <li key={h.want} className="grid min-h-12 items-center gap-x-4 py-2 text-sm grid-cols-[16rem_minmax(0,1fr)_5rem]">
              <span className="font-medium">{h.want}</span><span className="text-muted-foreground">{h.go}</span>
              <span className="text-right">{h.to && <Button variant="link" size="inline" onClick={() => onPick(h.to)}>เปิดดู</Button>}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-1">
        <h3 className="text-base font-semibold">กฎ 5 ข้อ</h3>
        <ul className="divide-y">
          {PRINCIPLES.map((p) => <li key={p.title} className="grid gap-x-4 py-2.5 text-sm grid-cols-[16rem_minmax(0,1fr)]"><span className="font-medium">{p.title}</span><span className="text-muted-foreground">{p.body}</span></li>)}
        </ul>
      </section>
    </>
  )
}

function SizePage({ tokens }: { tokens: CssTokens }) {
  const rows = [
    { name: "ปุ่ม xs", px: pxOf(tokens, "button-h-xs"), use: "ในตารางและแถบแน่น" }, { name: "ปุ่ม s", px: pxOf(tokens, "button-h-s"), use: "ปุ่มมาตรฐาน" },
    { name: "ปุ่ม m", px: pxOf(tokens, "button-h-m"), use: "ปุ่มเด่นบนมือถือ" }, { name: "ช่องกรอก", px: pxOf(tokens, "input-h"), use: "ช่องเลือก ค้นหา ชิป ตัวเลื่อนช่วงเวลา" },
    { name: "แถวเมนู xs", px: pxOf(tokens, "row-h-xs"), use: "เมนูและรายการเลือกบนคอม" }, { name: "แถวเมนู s", px: pxOf(tokens, "row-h-s"), use: "แถวมาตรฐาน" }, { name: "แถวเมนู m", px: pxOf(tokens, "row-h-m"), use: "แถวโปร่ง" },
  ]
  return (
    <>
      <Bars title="ความสูง" rows={rows} />
      <Bars title="ระยะห่าง" rows={SPACING_INFO.map((s) => ({ name: s.name, px: s.px, use: s.use }))} />
    </>
  )
}
const Bars = ({ title, rows }: { title: string; rows: { name: string; px: number; use: string }[] }) => (
  <section>
    <h3 className="text-base font-semibold">{title}</h3>
    <ul className="divide-y">
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-[6rem_4rem_3rem_minmax(0,1fr)] items-center gap-3 py-2 text-sm">
          <span className="font-medium">{r.name}</span>
          <span className="block rounded-sm bg-primary/20" style={{ width: r.px, height: r.px }} />
          <span className="text-right tabular-nums">{r.px}px</span>
          <span className="text-muted-foreground">{r.use}</span>
        </li>
      ))}
    </ul>
  </section>
)

function ShapePage({ tokens }: { tokens: CssTokens }) {
  const box = "h-16 w-full bg-card ring-1 ring-foreground/10"
  return (
    <>
      <section className="grid gap-4 grid-cols-6">
        {RADIUS_INFO.map((r) => <figure key={r.name} className="space-y-2"><div className={cn(box, r.cls)} /><Caption name={r.name} value={radiusPx(tokens, r.name)} use={r.use} /></figure>)}
      </section>
      <section className="grid gap-4 grid-cols-6">
        {SHADOW_INFO.map((r) => <figure key={r.name} className="space-y-3"><div className={cn("h-16 w-full rounded-card-sm bg-card", r.cls)} /><Caption name={r.name} use={r.use} /></figure>)}
      </section>
      <RadiusTable />
    </>
  )
}
const ICON_BUTTONS = [{ name: "ค้นหา", Icon: SearchIcon }, { name: "แก้ไข", Icon: PencilIcon }, { name: "เพิ่มเติม", Icon: EllipsisIcon }]
const ICON_COLS = "grid-cols-[3.5rem_7rem_10rem_minmax(0,1fr)_12rem]"
/** which size for which job, each shown at its real size where it belongs */
function IconSizes({ icons }: { icons: IconSet }) {
  const shown: Record<number, ReactNode> = {
    12: <Pill tone="amber"><PencilIcon className="size-3" />ต้องเขียน</Pill>,
    16: <span className="flex items-center gap-2 text-sm"><PencilIcon className="size-4 text-muted-foreground" />แก้ไข</span>,
    20: <Button variant="outline"><PencilIcon />แก้ไข</Button>,
    24: <LoaderCircleIcon className="size-6 animate-spin text-muted-foreground" />,
    40: <XCircleIcon className="size-10 text-muted-foreground" />,
  }
  const off = icons.groups.filter((g) => g.px && !ICON_SIZES.some((s) => s.px === g.px)).map((g) => g.px)
  return (
    <section className="space-y-2">
      <h3 className="text-base font-semibold">ขนาดที่ควรใช้</h3>
      <div className={cn("grid items-center gap-x-4 border-b pb-2 text-xs text-muted-foreground", ICON_COLS)}><span>ขนาด</span><span>ชื่อ</span><span>ตัวอย่างขนาดจริง</span><span>ใช้กับ</span><span>ถ้ากดได้</span></div>
      <ul className="divide-y">
        {ICON_SIZES.map((s) => (
          <li key={s.px} className={cn("grid min-h-14 items-center gap-x-4 py-2 text-sm", ICON_COLS)}>
            <span className="font-semibold tabular-nums">{s.px}px</span><span>{s.name}</span><div>{shown[s.px]}</div><span className="text-muted-foreground">{s.use}</span><span className="text-muted-foreground">{s.press ?? "ไม่ใช้เป็นปุ่ม"}</span>
          </li>
        ))}
      </ul>
      {off.length > 0 && <p className="text-xs text-muted-foreground">{tx("ในแอปยังมีขนาดนอกเกณฑ์นี้: {0}", [off.map((n) => `${n}px`).join(" · ")])}</p>}
    </section>
  )
}

/** an icon you can press = three boxes around one centre. The drawing is the real buttons under it, 3x: it follows the one you point at (owner 2026-12-24) */
function IconPage({ ed, tokens, icons }: { ed: SizeEdit; tokens: CssTokens; icons: IconSet }) {
  const icon = pxOf(tokens, "button-icon-glyph-s"), area = pxOf(tokens, "button-icon-area-icon-s"), body = pxOf(tokens, "button-icon-h-s")
  const [on, setOn] = useState(1), [hover, setHover] = useState(false)
  const Big = ICON_BUTTONS[on].Icon
  const at3 = (px: number) => ({ width: px * 3, height: px * 3 })
  const layers = [
    { name: "ไอคอน", px: icon, use: "สิ่งที่เห็นตลอด", swatch: "bg-muted-foreground" },
    { name: "Icon Area", px: area, use: "กล่องรอบไอคอน มองไม่เห็น", swatch: "border border-foreground/40" },
    { name: "Ghost Area", px: body, use: "ตัวปุ่มทรงกลม โปร่งใสตอนปกติ ขึ้นพื้นเทาตอนชี้", swatch: "bg-muted ring-1 ring-foreground/20" },
    { name: "Tap area", px: TAP_AREA_PX, use: "พื้นที่กดจริง มองไม่เห็น", swatch: "border border-dashed border-primary" },
  ]
  return (
    <>
      <section className="flex flex-wrap items-center gap-8">
        <div className="flex shrink-0 flex-col items-center gap-2 text-center text-xs text-muted-foreground">
          <div aria-hidden className="grid place-items-center border border-dashed border-primary" style={at3(TAP_AREA_PX)}>
            <div className={cn("grid place-items-center rounded-full ring-1 ring-foreground/20 transition-colors", hover && "bg-muted")} style={at3(body)}><div className="grid place-items-center border border-foreground/40" style={at3(area)}><Big style={at3(icon)} /></div></div>
          </div>
          <p>ขยาย 3 เท่า</p>
          <div className="flex gap-2 pt-2 text-foreground" onPointerLeave={() => setHover(false)}>
            {ICON_BUTTONS.map(({ name, Icon }, i) => <Button key={name} variant="ghost" size="icon-s" aria-label={name} onPointerEnter={() => { setOn(i); setHover(true) }} onFocus={() => setOn(i)}><Icon /></Button>)}
          </div>
          <p>ปุ่มจริง ลองชี้ดู</p>
        </div>
        <ul className="min-w-0 flex-1 basis-72 divide-y">
          {layers.map((l) => (
            <li key={l.name} className="grid grid-cols-[1rem_6rem_3rem_minmax(0,1fr)] items-center gap-3 py-2.5 text-sm">
              <span className={cn("size-4 rounded-sm", l.swatch)} /><span className="font-medium">{l.name}</span>
              <span className="text-right tabular-nums">{l.px}px</span><span className="text-muted-foreground">{l.use}</span>
            </li>
          ))}
        </ul>
      </section>
      <IconSizes icons={icons} />
      <div className="grid gap-6 grid-cols-2">
        <Rules title="ใช้แบบนี้" items={ICON_RULES.use} icon={<CheckIcon className="mt-0.5 size-4 shrink-0 text-success" />} />
        <Rules title="อย่าใช้แบบนี้" items={ICON_RULES.avoid} icon={<XIcon className="mt-0.5 size-4 shrink-0 text-danger" />} />
      </div>
      <IconGallery set={icons} ed={ed} />
    </>
  )
}
const Caption = ({ name, value, use }: { name: string; value?: string; use: string }) => (
  <figcaption className="text-sm"><span className="flex justify-between gap-2 font-medium"><span>{name}</span><span className="tabular-nums">{value}</span></span><span className="text-muted-foreground">{use}</span></figcaption>
)
/** "calc(var(--radius) * 1.8)" / "1.75rem" → px */
function radiusPx(t: CssTokens, name: string) {
  const v = plainRadius(t.theme[name] ?? ""), base = parseFloat(t.light.radius) * 16
  const px = v.includes("var(--radius)") ? base * Number(/\* ([\d.]+)/.exec(v)?.[1] ?? 1) : parseFloat(v) * 16
  return `${Math.round(px)}px`
}
