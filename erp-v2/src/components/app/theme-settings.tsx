"use client"

// Design System › ThemeSettings (2026-11-10): what one person may change for themselves — mode, density, size, their
// own main colour and a tinted page. Everything stays inside the Core: status / tag colours never change, the colour
// runs through the same formula as a business's brand colour (contrast-checked), and the tint has locked lightness.
// Saved in this browser (prototype: no backend). Mounted once in the shell via <ThemeChip />.
import { useEffect, useState, useSyncExternalStore } from "react"
import { CheckIcon, ChevronRightIcon, ChevronsUpDownIcon, GlobeIcon, MonitorIcon, MoonIcon, PaletteIcon, RotateCcwIcon, SunIcon } from "lucide-react"
import { MenuSheet, SheetRadioRow } from "./menu-sheet"
import { Segmented } from "./page-layout"
import { UI_LANGS, useUiLang } from "@/lib/i18n"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export interface ThemePrefs {
  mode: "light" | "dark" | "system"
  density: "comfortable" | "compact"
  scale: "md" | "lg"
  /** "" = the business's brand colour */
  primary: string
  tint: boolean
  /** owner 2026-12-15: show the Nock helper bubble for this person (Nock ⋯ › ซ่อน Nock turns it off; back on here) */
  showNock: boolean
}

const DEFAULTS: ThemePrefs = { mode: "system", density: "comfortable", scale: "md", primary: "", tint: false, showNock: true }
const KEY = "nockerp-theme-prefs"
const SWATCHES = ["#047857", "#0369a1", "#6d28d9", "#c2410c", "#334155", "#be123c"]
/** the hue (OKLCH) of each business's brand — used for the tint when the person hasn't picked a colour */
const BRAND_HUE: Record<string, number> = {}  // every business starts on Learno purple; own colours come from prefs.primary

// ---------- tiny store (localStorage + subscribers) ----------
let current: ThemePrefs = DEFAULTS
let loaded = false
const subs = new Set<() => void>()
function read(): ThemePrefs {
  if (!loaded && typeof window !== "undefined") {
    loaded = true
    try { const raw = localStorage.getItem(KEY); if (raw) current = { ...DEFAULTS, ...JSON.parse(raw) } } catch { /* private mode */ }
  }
  return current
}
function write(patch: Partial<ThemePrefs>) {
  current = { ...read(), ...patch }
  try { localStorage.setItem(KEY, JSON.stringify(current)) } catch { /* private mode */ }
  subs.forEach((f) => f())
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export function useThemePrefs(): [ThemePrefs, (p: Partial<ThemePrefs>) => void] {
  const prefs = useSyncExternalStore(subscribe, read, () => DEFAULTS)
  return [prefs, write]
}

// ---------- colour maths (OKLCH ⇄ sRGB) ----------
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "")
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]
}
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const enc = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
function rgbToOklch([r, g, b]: [number, number, number]): [number, number, number] {
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [L, Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360]
}
function oklchToRgb(L: number, C: number, H: number): [number, number, number] {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
  return rgb.map((x) => Math.min(1, Math.max(0, enc(Math.max(0, x))))) as [number, number, number]
}
const luminance = (rgb: [number, number, number]) => { const [r, g, b] = rgb.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (a: [number, number, number], b: [number, number, number]) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

/**
 * One colour → the brand-driven tokens, light and dark (the same formula as Design System › ธีมและแบรนด์).
 * Light: L ≤ 0.55 and lowered until white text reaches 4.5:1. Dark: L 0.72 with dark text on it.
 */
export function tokensFromColour(hex: string, dark: boolean): Record<string, string> {
  const [, C0, H] = rgbToOklch(hexToRgb(hex))
  if (dark) {
    const C = Math.min(C0, 0.16)
    return { "--primary": `oklch(0.72 ${C.toFixed(3)} ${H.toFixed(1)})`, "--primary-foreground": `oklch(0.2 0.02 ${H.toFixed(1)})`, "--ring": "oklch(0.556 0 0)" }
  }
  const C = Math.min(C0, 0.2)
  let L = 0.55
  const white: [number, number, number] = [1, 1, 1]
  while (L > 0.3 && contrast(oklchToRgb(L, C, H), white) < 4.5) L -= 0.01
  return {
    "--primary": `oklch(${L.toFixed(2)} ${C.toFixed(3)} ${H.toFixed(1)})`,
    "--primary-foreground": "oklch(0.985 0 0)",
    "--ring": "oklch(0.708 0 0)",
    "--sidebar": `oklch(0.985 0.003 ${H.toFixed(1)})`,
    "--sidebar-accent": `oklch(0.95 0.02 ${H.toFixed(1)})`,
    "--sidebar-accent-foreground": `oklch(0.3 0.08 ${H.toFixed(1)})`,
  }
}

const USER_VARS = ["--primary", "--primary-foreground", "--ring", "--sidebar", "--sidebar-accent", "--sidebar-accent-foreground", "--page-tint"]

/** pages outside the shell (sign in …) apply the saved theme too */
export function useApplyThemePrefs() {
  const [prefs] = useThemePrefs()
  useApplyPrefs(prefs)
}

/** applies the prefs to <html>; mount once (ThemeChip does) */
function useApplyPrefs(prefs: ThemePrefs) {
  useEffect(() => {
    const root = document.documentElement
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const apply = () => {
      const dark = prefs.mode === "dark" || (prefs.mode === "system" && mq.matches)
      root.classList.toggle("dark", dark)
      root.setAttribute("data-density", prefs.density)
      root.setAttribute("data-scale", prefs.scale)
      for (const v of USER_VARS) root.style.removeProperty(v)
      if (prefs.primary) for (const [k, v] of Object.entries(tokensFromColour(prefs.primary, dark))) root.style.setProperty(k, v)
      if (prefs.tint) {
        const hue = prefs.primary ? rgbToOklch(hexToRgb(prefs.primary))[2] : BRAND_HUE[root.getAttribute("data-brand") ?? ""] ?? 302.5
        root.style.setProperty("--page-tint", dark ? `oklch(0.17 0.015 ${hue.toFixed(1)})` : `oklch(0.98 0.012 ${hue.toFixed(1)})`)
        root.setAttribute("data-tint", "")
      } else root.removeAttribute("data-tint")
    }
    apply()
    // follow the system while on "ตามระบบ", and re-tint when the branch (brand) changes
    mq.addEventListener("change", apply)
    const obs = new MutationObserver(apply)
    obs.observe(root, { attributes: true, attributeFilter: ["data-brand"] })
    return () => { mq.removeEventListener("change", apply); obs.disconnect() }
  }, [prefs])
}

/** the palette chip in the top bar — opens the person's theme settings. `filter` = the phone user sheet: a list row (›) that opens ONE settings sheet made of list rows */
export function ThemeChip({ filter }: { filter?: boolean } = {}) {
  const [prefs, set] = useThemePrefs()
  useApplyPrefs(prefs)
  const modes = [{ value: "light", label: "สว่าง", icon: SunIcon }, { value: "dark", label: "มืด", icon: MoonIcon }, { value: "system", label: "ระบบ", icon: MonitorIcon }] as const
  const densities = [{ value: "comfortable", label: "สบายตา" }, { value: "compact", label: "กระชับ" }] as const
  const scales = [{ value: "md", label: "ปกติ" }, { value: "lg", label: "ใหญ่" }] as const
  return (
    <MenuSheet picker title={filter ? "ตั้งค่า" : "ธีม"} align="start" side="top" className="w-80 gap-4" bodyClassName={filter ? "flex flex-col pb-10" : "flex flex-col gap-4 pb-4"} trigger={(T) => (
      <T render={<Button variant="outline" size="inline" type="button" aria-label="ธีม" className={filter ? "flex h-auto min-h-14 w-full min-w-0 justify-between gap-3 rounded-none border-0 bg-transparent px-0 text-base font-normal hover:bg-transparent dark:bg-transparent" : "flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted"} />}>
        <PaletteIcon className={filter ? "size-5 text-muted-foreground" : "size-3.5 text-muted-foreground"} />{filter ? <span className="min-w-0 flex-1 truncate text-left">ตั้งค่า</span> : "ธีม"}{filter && <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" />}
      </T>
    )}>
      {filter ? (
        <>
          <LangPick />
          <ListPick label="โหมด" value={prefs.mode} onChange={(mode) => set({ mode })} options={[...modes]} />
          <ListPick label="ความแน่น" value={prefs.density} onChange={(density) => set({ density })} options={[...densities]} />
          <ListPick label="ขนาด" value={prefs.scale} onChange={(scale) => set({ scale })} options={[...scales]} />
          <div className="space-y-3 border-b py-4">
            <div className="flex items-center justify-between">
              <span className="text-base">สีหลักของฉัน</span>
              {prefs.primary && (
                <Button variant="link" size="inline" type="button" onClick={() => set({ primary: "" })} className="flex items-center gap-1 text-xs text-primary hover:underline">
                  <RotateCcwIcon className="size-3" />กลับไปใช้สีแบรนด์
                </Button>
              )}
            </div>
            <Swatches prefs={prefs} set={set} />
            <p className="text-xs text-muted-foreground">สีสถานะ (เขียว · เหลือง · แดง) ไม่เปลี่ยนตาม</p>
          </div>
          <NockRow sheet />
        </>
      ) : (
        <>
          <Row label="โหมด"><Segmented label="โหมด" value={prefs.mode} onChange={(mode) => set({ mode })} options={[...modes]} /></Row>
          <Row label="ความแน่น"><Segmented label="ความแน่น" value={prefs.density} onChange={(density) => set({ density })} options={[...densities]} /></Row>
          <Row label="ขนาด"><Segmented label="ขนาด" value={prefs.scale} onChange={(scale) => set({ scale })} options={[...scales]} /></Row>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">สีหลักของฉัน</span>
              {prefs.primary && (
                <Button variant="link" size="inline" type="button" onClick={() => set({ primary: "" })} className="flex items-center gap-1 text-xs text-primary hover:underline">
                  <RotateCcwIcon className="size-3" />กลับไปใช้สีแบรนด์
                </Button>
              )}
            </div>
            <Swatches prefs={prefs} set={set} />
            <p className="text-xs text-muted-foreground">สีสถานะ (เขียว · เหลือง · แดง) ไม่เปลี่ยนตาม</p>
          </div>
          <NockRow />
        </>
      )}
    </MenuSheet>
  )
}

function Swatches({ prefs, set }: { prefs: ThemePrefs; set: (p: Partial<ThemePrefs>) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 max-sm:flex-nowrap max-sm:justify-between max-sm:gap-0">
      <Swatch on={!prefs.primary} onClick={() => set({ primary: "" })} label="สีแบรนด์" style={{ background: "var(--brand)" }} />
      {SWATCHES.map((c) => <Swatch key={c} on={prefs.primary === c} onClick={() => set({ primary: c })} label={c} style={{ background: c }} />)}
      <CustomColour prefs={prefs} set={set} />
    </div>
  )
}

// ---------- our own colour picker (owner 2026-12-23: not the browser's) ----------
type Hsv = { h: number; s: number; v: number }
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
function hexToHsv(hex: string): Hsv {
  const [r, g, b] = hexToRgb(/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#be123c")
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  let h = 0
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max }
}
function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)) }
  return "#" + [f(5), f(3), f(1)].map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")
}

/** drag area: calls `on(x, y)` with 0‥1 coordinates while the pointer is down (mouse, finger, pen) */
function DragPad({ on, className, style, children, label }: { on: (x: number, y: number) => void; className?: string; style?: React.CSSProperties; children: React.ReactNode; label: string }) {
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    on(clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height))
  }
  return (
    <div role="presentation" aria-label={label} data-no-pan style={style} className={cn("relative touch-none select-none", className)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e) }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e) }}>
      {children}
    </div>
  )
}

function ColourPanel({ prefs, set }: { prefs: ThemePrefs; set: (p: Partial<ThemePrefs>) => void }) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(prefs.primary))
  const [draft, setDraft] = useState<string | null>(null)
  const hex = hsvToHex(hsv)
  const apply = (n: Hsv) => { setHsv(n); setDraft(null); set({ primary: hsvToHex(n) }) }
  return (
    <div className="flex flex-col gap-4 pb-6">
      {/* saturation (→) and brightness (↑) */}
      <DragPad label="ความเข้ม · ความสว่าง" on={(x, y) => apply({ ...hsv, s: x, v: 1 - y })} className="h-48 w-full cursor-crosshair overflow-hidden rounded-2xl"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent), hsl(${hsv.h} 100% 50%)` }}>
        <span className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white shadow-md ring-1 ring-black/20"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} />
      </DragPad>
      {/* hue */}
      <DragPad label="โทนสี" on={(x) => apply({ ...hsv, h: x * 360 })} className="h-8 w-full cursor-pointer rounded-full"
        style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}>
        <span className="pointer-events-none absolute top-1/2 size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white shadow-md ring-1 ring-black/20"
          style={{ left: `${(hsv.h / 360) * 100}%`, background: `hsl(${hsv.h} 100% 50%)` }} />
      </DragPad>
      {/* the colour + its code */}
      <div className="flex items-center gap-3">
        <span className="size-11 shrink-0 rounded-full ring-1 ring-foreground/10" style={{ background: hex }} />
        <Input value={draft ?? hex.toUpperCase()} aria-label="รหัสสี" maxLength={7} spellCheck={false} autoCapitalize="characters"
          className="h-11 flex-1 font-mono text-base uppercase tracking-wide"
          onChange={(e) => { const v = e.target.value.startsWith("#") ? e.target.value : "#" + e.target.value; setDraft(v); if (/^#[0-9a-f]{6}$/i.test(v)) { setHsv(hexToHsv(v)); set({ primary: v.toLowerCase() }) } }}
          onBlur={() => setDraft(null)} />
      </div>
    </div>
  )
}

/** the last swatch: opens our own picker (a sheet on a phone, a popover on a wide screen); shows the chosen colour once a custom one is in use */
function CustomColour({ prefs, set }: { prefs: ThemePrefs; set: (p: Partial<ThemePrefs>) => void }) {
  const custom = !!prefs.primary && !SWATCHES.includes(prefs.primary)
  return (
    <MenuSheet picker title="เลือกสีเอง" align="end" side="top" className="w-72" trigger={(T) => (
      <T render={<Button variant="ghost" size="inline" type="button" aria-label="เลือกสีเอง" aria-pressed={custom} style={custom ? { background: prefs.primary } : undefined}
        className={cn("grid size-7 max-sm:size-9 place-items-center rounded-full p-0", custom ? "text-white ring-2 ring-foreground ring-offset-2 ring-offset-popover hover:opacity-90" : "border border-dashed text-muted-foreground")} />}>
        {custom ? <CheckIcon className="size-3.5" /> : <PaletteIcon className="size-3.5" />}
      </T>
    )}>
      <ColourPanel prefs={prefs} set={set} />
    </MenuSheet>
  )
}

/** the interface language as a list row — inside the phone settings sheet (owner 2026-12-23) */
function LangPick() {
  const { lang, setLang } = useUiLang()
  return <ListPick label="ภาษา" value={lang} onChange={setLang} options={UI_LANGS.map((l) => ({ value: l.key, label: l.label, icon: GlobeIcon }))} />
}

/** a list row: the name on the left, the current choice + ⌃⌄ on the right (56px, a line under); tapping opens a sheet of the choices (owner 2026-12-23) */
function ListPick<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: React.ComponentType<{ className?: string }> }[] }) {
  const [open, setOpen] = useState(false)
  const cur = options.find((o) => o.value === value) ?? options[0]
  return (
    <MenuSheet picker title={label} open={open} onOpenChange={setOpen} trigger={(T) => (
      <T render={<Button variant="ghost" type="button" aria-label={label} className="flex h-auto min-h-14 w-full justify-between gap-3 rounded-none border-x-0 border-t-0 border-b border-b-border px-0 text-base font-normal hover:bg-transparent" />}>
        <span>{label}</span>
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">{cur.icon && <cur.icon className="size-3.5" />}{cur.label}<ChevronsUpDownIcon className="size-4" /></span>
      </T>
    )}>
      {options.map((o) => <SheetRadioRow key={o.value} label={o.label} on={o.value === value} onSelect={() => { onChange(o.value); setOpen(false) }} />)}
    </MenuSheet>
  )
}

/** "แสดงผู้ช่วย Nock" switch — in the theme popover on a wide screen, in the phone user sheet (above สาขา) on a phone */
export function NockRow({ sheet }: { sheet?: boolean } = {}) {
  const [prefs, set] = useThemePrefs()
  // in a phone sheet it is a full list row (48px, same text size as the other rows, a gap above) — not the small popover row
  if (sheet) return (
    <div className="flex min-h-14 items-center justify-between gap-3 text-base">
      <span className="min-w-0 flex-1">แสดงผู้ช่วย Nock</span>
      <Switch checked={prefs.showNock} onCheckedChange={(showNock) => set({ showNock })} />
    </div>
  )
  return <Row label="แสดงผู้ช่วย Nock"><Switch checked={prefs.showNock} onCheckedChange={(showNock) => set({ showNock })} /></Row>
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-3"><span className="text-sm font-medium">{label}</span>{children}</div>
}

function Swatch({ on, onClick, label, style }: { on: boolean; onClick: () => void; label: string; style: React.CSSProperties }) {
  return (
    <Button variant="ghost" size="inline" type="button" aria-label={label} aria-pressed={on} onClick={onClick} style={style}
      className={cn("grid size-7 max-sm:size-9 place-items-center rounded-full text-white ring-offset-2 ring-offset-popover", on && "ring-2 ring-foreground")}>
      {on && <CheckIcon className="size-3.5" />}
    </Button>
  )
}
