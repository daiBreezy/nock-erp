"use client"

// Theme tuner (owner 2026-10-13: "อยากแก้สีและความโปร่งของ BG Card เอง"). Prototype-only: sliders and colour pickers
// that override the CSS tokens in globals.css live, saved in this browser. "คัดลอก CSS" gives the values to put into
// globals.css for good. Opened from โหมดสาธิต; mounted once in the shell so a saved theme applies on every page.
import { useEffect, useState } from "react"
import { CheckIcon, CopyIcon, PaletteIcon, RotateCcwIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import { nm } from "@/lib/i18n"

export interface ThemeSettings {
  pageBg: string
  /** second colour → the page background becomes a gradient (empty = solid) */
  pageBg2: string
  cardColor: string
  /** 0–100 — how solid the card is */
  cardOpacity: number
  /** px of frosted-glass blur behind cards */
  cardBlur: number
  /** 0–100 — the line around cards */
  cardRing: number
  /** empty = the brand default */
  primary: string
  /** 0–100 — the white wash over the AI cards' moving blue */
  aiWash: number
}

const DEFAULTS: ThemeSettings = { pageBg: "#ffffff", pageBg2: "", cardColor: "#ffffff", cardOpacity: 100, cardBlur: 0, cardRing: 5, primary: "", aiWash: 80 }
// owner 2026-11-10: 12 one-tap brand colours — click one and the whole system re-themes (every component uses the
// `primary` token). Semantic colours (green = up, red = urgent, subject colours) stay fixed. "" = the brand default.
const BRAND_SWATCHES = ["#E11D48", "#DC2626", "#EA580C", "#D97706", "#CA8A04", "#16A34A", "#0D9488", "#0891B2", "#2563EB", "#4F46E5", "#7C3AED", "#DB2777"]
/** one-click starting points (owner 2026-10-13: white-on-white showed no change, so start from something visible) */
const PRESETS: { name: string; swatch: string; t: Partial<ThemeSettings> }[] = [
  { name: "ปกติ", swatch: "linear-gradient(135deg,#fff,#f4f4f5)", t: {} },
  { name: "กระจกฝ้า", swatch: "linear-gradient(135deg,#fde2e4,#dbeafe)", t: { pageBg: "#fde2e4", pageBg2: "#dbeafe", cardOpacity: 62, cardBlur: 16, cardRing: 12 } },
  { name: "ฟ้าทะเล", swatch: "linear-gradient(135deg,#e0f2fe,#cffafe)", t: { pageBg: "#e0f2fe", pageBg2: "#ecfeff", cardOpacity: 80, cardBlur: 10, cardRing: 8, aiWash: 60 } },
  { name: "อบอุ่น", swatch: "linear-gradient(135deg,#fff7ed,#fef3c7)", t: { pageBg: "#fff7ed", pageBg2: "#fef3c7", cardColor: "#fffdf8", cardOpacity: 90, cardBlur: 6, cardRing: 10 } },
  { name: "มินต์", swatch: "linear-gradient(135deg,#ecfdf5,#d1fae5)", t: { pageBg: "#f0fdf4", pageBg2: "#ccfbf1", cardOpacity: 75, cardBlur: 12, cardRing: 10, primary: "#0f766e" } },
  { name: "เทาเรียบ", swatch: "linear-gradient(135deg,#f4f4f5,#e4e4e7)", t: { pageBg: "#f4f4f5", cardOpacity: 100, cardRing: 0 } },
]

const KEY = "nockerp-theme"
const EVENT = "nockerp:theme-tuner"

export const openThemeTuner = () => window.dispatchEvent(new Event(EVENT))

/** the CSS variables these settings produce — what the page uses, and what "คัดลอก CSS" hands out */
export function themeVars(t: ThemeSettings): Record<string, string> {
  return {
    "--background": t.pageBg,
    "--page-gradient": t.pageBg2 ? `linear-gradient(135deg, ${t.pageBg} 0%, ${t.pageBg2} 100%)` : "none",
    "--card": t.cardOpacity >= 100 ? t.cardColor : `color-mix(in oklab, ${t.cardColor} ${t.cardOpacity}%, transparent)`,
    "--card-backdrop": t.cardBlur > 0 ? `blur(${t.cardBlur}px) saturate(1.3)` : "none",
    "--card-ring": `${t.cardRing}%`,
    "--ai-wash": String(t.aiWash / 100),
    // owner 2026-10-16: the menu bar sits close to the page colour (a shade deeper, the gradient showing through);
    // tab tracks / hovers (muted) go the same way, and the selected menu / list item takes the theme's main colour
    "--sidebar": `color-mix(in oklab, color-mix(in oklab, ${t.pageBg}, black 3%) 72%, transparent)`,
    "--sidebar-border": `color-mix(in oklab, ${t.pageBg}, black 8%)`,
    "--muted": `color-mix(in oklab, ${t.pageBg}, black 5%)`,
    "--accent": `color-mix(in oklab, var(--primary) 10%, ${t.pageBg})`,
    "--sidebar-accent": `color-mix(in oklab, var(--primary) 15%, ${t.pageBg})`,
    "--sidebar-accent-foreground": "color-mix(in oklab, var(--primary) 75%, black)",
    "--popover": t.cardOpacity >= 100 ? t.cardColor : `color-mix(in oklab, ${t.cardColor} ${Math.max(t.cardOpacity, 88)}%, transparent)`,
    "--panel-backdrop": t.cardBlur > 0 || t.cardOpacity < 100 ? `blur(${Math.max(t.cardBlur, 16)}px) saturate(1.3)` : "none",
    ...(t.primary ? { "--primary": t.primary, "--ring": `color-mix(in oklab, ${t.primary} 60%, white)` } : {}),
  }
}

function load(): ThemeSettings | null {
  try { const raw = localStorage.getItem(KEY); return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : null } catch { return null }
}

function apply(t: ThemeSettings | null) {
  const root = document.documentElement
  // Design System (2026-11-10): nothing tuned and nothing applied before → leave <html> alone, so the person's own
  // colour from ThemeSettings (theme-settings.tsx) isn't wiped on load
  if (!t && !root.hasAttribute("data-theme-tuned")) return
  for (const k of Object.keys(themeVars({ ...DEFAULTS, primary: "#000" }))) root.style.removeProperty(k)
  if (t) for (const [k, v] of Object.entries(themeVars(t))) root.style.setProperty(k, v)
  // the ring override only switches on once something was tuned
  if (t) root.setAttribute("data-theme-tuned", "")
  else root.removeAttribute("data-theme-tuned")
}

export function ThemeTuner() {
  const [open, setOpen] = useState(false)
  const [t, setT] = useState<ThemeSettings>(DEFAULTS)
  const [copied, setCopied] = useState(false)

  // a saved theme applies on every page load, panel open or not
  useEffect(() => {
    const saved = load()
    if (saved) { setT(saved); apply(saved) } // eslint-disable-line react-hooks/set-state-in-effect
    const onOpen = () => setOpen(true)
    window.addEventListener(EVENT, onOpen)
    return () => window.removeEventListener(EVENT, onOpen)
  }, [])

  const set = (patch: Partial<ThemeSettings>) => {
    const next = { ...t, ...patch }
    setT(next)
    apply(next)
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private mode — still applies for this visit */ }
  }
  const reset = () => {
    setT(DEFAULTS)
    apply(null)
    try { localStorage.removeItem(KEY) } catch { /* ignore */ }
  }
  const copy = () => {
    const css = `:root {\n${Object.entries(themeVars(t)).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}`
    navigator.clipboard?.writeText(css)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  if (!open) return null
  return (
    <div role="dialog" aria-label="ปรับสีธีม" className="fixed bottom-5 left-5 z-50 max-h-[calc(100vh-2.5rem)] w-80 space-y-3 overflow-y-auto rounded-3xl bg-popover p-4 text-sm shadow-2xl ring-1 ring-foreground/10 print:hidden">
      <div className="flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-xl bg-primary/10 text-primary"><PaletteIcon className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">ปรับสีธีม</p>
          <p className="text-2xs text-muted-foreground">เห็นผลทันที · บันทึกในเบราว์เซอร์นี้</p>
        </div>
        <Button size="icon-sm" variant="ghost" aria-label="ปิด" onClick={() => setOpen(false)}><XIcon /></Button>
      </div>

      {/* live preview — every control shows here, whatever page is open */}
      <div className="overflow-hidden rounded-2xl ring-1 ring-foreground/10" style={{ background: t.pageBg2 ? `linear-gradient(135deg, ${t.pageBg}, ${t.pageBg2})` : t.pageBg }}>
        <div className="relative space-y-2 p-3">
          <span className="absolute -top-3 right-6 size-14 rounded-full bg-primary/40 blur-md" aria-hidden />
          <span className="absolute bottom-0 left-4 size-10 rounded-full bg-info/40 blur-md" aria-hidden />
          <div className="relative rounded-xl bg-card p-2.5 shadow-sm ring-1 ring-foreground/5">
            <p className="text-2xs text-muted-foreground">ตัวอย่างการ์ด</p>
            <p className="text-lg font-semibold tabular-nums">61 <span className="text-xs font-normal text-primary">นักเรียน</span></p>
          </div>
          <div className="ai-aurora relative rounded-xl p-2.5"><p className="text-xs font-medium text-info-ink">✦ ตัวอย่างการ์ด AI</p></div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <Button variant="ghost" size="inline" key={p.name} type="button" onClick={() => p.name === "ปกติ" ? reset() : set({ ...DEFAULTS, ...p.t })} className="flex items-center gap-1.5 rounded-full border bg-background py-1 pr-2.5 pl-1 text-xs hover:bg-muted">
            <span className="size-4 rounded-full ring-1 ring-foreground/10" style={{ background: p.swatch }} />{nm(p.name)}
          </Button>
        ))}
      </div>

      <Group title="พื้นหลังหน้า">
        <ColorRow label="สี" value={t.pageBg} onChange={(pageBg) => set({ pageBg })} />
        <ColorRow label="ไล่สีไปที่" value={t.pageBg2} optional onChange={(pageBg2) => set({ pageBg2 })} />
      </Group>

      <Group title="การ์ด">
        <ColorRow label="สี" value={t.cardColor} onChange={(cardColor) => set({ cardColor })} />
        <Slider label="ความทึบ" value={t.cardOpacity} min={20} max={100} unit="%" onChange={(cardOpacity) => set({ cardOpacity })} />
        <Slider label="เบลอด้านหลัง" value={t.cardBlur} min={0} max={30} unit="px" onChange={(cardBlur) => set({ cardBlur })} />
        <Slider label="เส้นขอบ" value={t.cardRing} min={0} max={30} unit="%" onChange={(cardRing) => set({ cardRing })} />
        {t.cardOpacity < 100 && !t.pageBg2 && t.pageBg.toLowerCase() === "#ffffff" && <p className="text-2xs text-warning">การ์ดโปร่งบนพื้นขาวจะไม่เห็นความต่าง — ลองเปลี่ยนสีพื้นหลัง หรือใส่ &quot;ไล่สีไปที่&quot;</p>}
      </Group>

      <Group title="สีอื่น">
        {/* owner 2026-11-10: tap a brand colour → the whole system re-themes */}
        <div className="flex flex-wrap items-center gap-1.5">
          {BRAND_SWATCHES.map((c) => (
            <Button variant="ghost" size="inline" key={c} type="button" aria-label={`สีแบรนด์ ${c}`} onClick={() => set({ primary: c })}
              className={cn("size-6 rounded-full ring-1 ring-foreground/10 transition hover:scale-110", (t.primary || "").toLowerCase() === c.toLowerCase() && "ring-2 ring-offset-2 ring-offset-popover ring-foreground")}
              style={{ background: c }} />
          ))}
          <Button variant="ghost" size="inline" type="button" aria-label="สีแบรนด์ค่าเดิม" onClick={() => set({ primary: "" })}
            className={cn("grid size-6 place-items-center rounded-full border border-dashed text-muted-foreground transition hover:bg-muted", !t.primary && "ring-2 ring-offset-2 ring-offset-popover ring-foreground")}><RotateCcwIcon className="size-3" /></Button>
        </div>
        <ColorRow label="สีแบรนด์ (หรือใส่เอง)" value={t.primary} optional placeholder="ค่าเดิม" onChange={(primary) => set({ primary })} />
        <Slider label="ฝ้าขาวบนการ์ด AI" value={t.aiWash} min={0} max={100} unit="%" onChange={(aiWash) => set({ aiWash })} />
      </Group>

      <div className="flex gap-2 pt-1">
        <Button size="sm" variant="ghost" onClick={reset}><RotateCcwIcon /> ค่าเดิม</Button>
        <Button size="sm" className="ml-auto" onClick={copy}>{copied ? <CheckIcon /> : <CopyIcon />} {copied ? "คัดลอกแล้ว" : "คัดลอก CSS"}</Button>
      </div>
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2 rounded-2xl bg-muted/50 p-3">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      {children}
    </section>
  )
}

function ColorRow({ label, value, onChange, optional, placeholder = "ไม่ใช้" }: { label: string; value: string; onChange: (v: string) => void; optional?: boolean; placeholder?: string }) {
  return (
    <label className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-xs">{label}</span>
      <Input type="color" value={value || "#ffffff"} onChange={(e) => onChange(e.target.value)} className={cn("h-7 w-9 cursor-pointer rounded-md border bg-transparent p-0.5", !value && "opacity-40")} />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-7 min-w-0 flex-1 rounded-lg bg-background px-2 font-mono text-xs uppercase outline-none" />
      {optional && value && <Button variant="link" size="inline" type="button" onClick={() => onChange("")} className="text-xs text-muted-foreground underline">ล้าง</Button>}
    </label>
  )
}

function Slider({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-xs">{label}</span>
      <Input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-auto w-auto flex-1 border-0 bg-transparent p-0 accent-primary" />
      <span className="w-10 text-right text-xs tabular-nums">{value}{unit}</span>
    </label>
  )
}
