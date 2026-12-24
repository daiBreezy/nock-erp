"use client"

// /kit › สี (owner 2026-12-24): key colours on top (like Material Theme Builder), every colour made from them below.
import { useMemo, type ReactNode } from "react"
import { MoonIcon, SunIcon, WandSparklesIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { MenuSheet } from "@/components/app/menu-sheet"
import { ColourPanel } from "@/components/app/theme-settings"
import { COLOUR_PAIRS, colourName, EDITABLE_COLOURS, SCHEME, SCHEME_CUSTOM, SCHEME_ROWS } from "@/data/design-system"
import { STRIP, keysOf, paletteOf, readings, runEngine, withPrimary, type KeyName, type Keys, type Look, offPalette, swatches } from "@/design/colour-engine"
import { parseColour, rgbToHex, toneOf } from "@/design/colour-math"
import { leaderOf, valueIn, type CssTokens, type Mode, type TokenEdit } from "@/design/css-tokens"
import { tx } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const KEY_GROUPS: { title: string; keys: { id: KeyName; label: string; use: string }[] }[] = [
  { title: "Core colors", keys: [
    { id: "primary", label: "Primary", use: "ปุ่มหลัก แท็บที่เลือก ลิงก์" },
    { id: "danger", label: "Error", use: "ขาด ด่วน ปุ่มลบ" },
    { id: "neutral", label: "Neutral", use: "พื้น เส้น ตัวหนังสือ" },
  ] },
  { title: "Extended colors", keys: [
    { id: "success", label: "Success", use: "สำเร็จ มาเรียน วิชาวิทย์" },
    { id: "warning", label: "Warning", use: "รอ ต้องตาม วิชาไทย" },
    { id: "info", label: "Info", use: "ใหม่ ยังไม่ถึง AI วิชาอังกฤษ" },
    { id: "special", label: "Special", use: "เครดิต ส่วนลด โน้ต วิชาสังคม" },
  ] },
  { title: "Subject & tag colors", keys: [
    { id: "rose", label: "Rose", use: "วิชาคณิต แท็กเครดิต" },
    { id: "orange", label: "Orange", use: "แท็ก Follow-up ใกล้ปิดการขาย" },
    { id: "lime", label: "Lime", use: "ความพึงพอใจ และวิชาที่เลือกสีนี้" },
    { id: "teal", label: "Teal", use: "ช่วงพิเศษ แท็กครอบครัว" },
    { id: "indigo", label: "Indigo", use: "แท็ก Lead ใบแจ้งหนี้รายเดือน" },
    { id: "pink", label: "Pink", use: "วันเกิด ส่วนลด" },
    { id: "slate", label: "Slate", use: "แท็กนักเรียน และวิชาที่เลือกสีนี้" },
  ] },
]
export const MODE_NAME: Record<Mode, string> = { light: "โหมดสว่าง", dark: "โหมดมืด" }

interface Props { tokens: CssTokens; edits: TokenEdit[]; setEdits: (e: TokenEdit[]) => void; readOnly: boolean }
function looksOf(tokens: CssTokens, edits: TokenEdit[]) {
  const m = new Map(edits.map((e) => [`${e.mode}:${e.name}`, e.value]))
  const saved: Look = (name, mode) => valueIn(tokens, name, mode) ?? ""
  // dark falls back to light, edited or not
  const now: Look = (name, mode) => m.get(`${mode}:${name}`) ?? (mode === "dark" && !(name in tokens.dark) ? m.get(`light:${name}`) : undefined) ?? saved(name, mode)
  return { saved, now }
}
const useLooks = (tokens: CssTokens, edits: TokenEdit[]) => useMemo(() => looksOf(tokens, edits), [tokens, edits])

/** the edits after one colour was picked by hand; the main colour also works out its text, menu tints and dark version */
function editColour(tokens: CssTokens, edits: TokenEdit[], name: string, mode: Mode, value: string): TokenEdit[] {
  const { saved, now } = looksOf(tokens, edits)
  return name === "primary" && mode === "light" ? newPrimary(keysOf(now), value, edits, saved) : [...edits.filter((e) => e.name !== name || e.mode !== mode), { name, mode, value }]
}

/** changing a colour from the side panel: what the clicked thing uses → the token behind it (null = not one of the app's own colours) */
export interface InkEditor { mode: Mode; tokenOf: (ink: string | null) => string | null; valueOf: (token: string) => string; /** as CSS, see-through ones included */ cssOf: (token: string) => string; set: (token: string, hex: string) => void; reading: (token: string) => ReactNode }
export function useInkEditor(tokens: CssTokens, edits: TokenEdit[], setEdits: (e: TokenEdit[]) => void, mode: Mode): InkEditor {
  return useMemo(() => {
    const { now } = looksOf(tokens, edits)
    return {
      mode,
      tokenOf: (ink) => { const t = ink && leaderOf(tokens, ink, mode); return t && EDITABLE_COLOURS.some((c) => c.name === t) && parseColour(now(t, mode)) ? t : null },
      valueOf: (t) => hexOf(now(t, mode)),
      cssOf: (t) => now(t, mode),
      set: (t, hex) => setEdits(editColour(tokens, edits, t, mode, hex)),
      reading: (t) => { const r = readings(now, mode, COLOUR_PAIRS).find((x) => x.name === t); return r ? <Reading {...r} /> : null },
    }
  }, [tokens, edits, setEdits, mode])
}
const hexOf = (value: string) => { const c = parseColour(value); return c ? rgbToHex(c) : "#000000" }

/** the greys are remade only when they lean to the main colour */
function newPrimary(keys: Keys, hex: string, edits: TokenEdit[], saved: Look) {
  const next = withPrimary(keys, hex)
  return runEngine(next, edits, saved, next.neutral === keys.neutral ? ["primary"] : ["primary", "neutral"])
}

/** the round colour; press it to pick another one */
function Dot({ value, label, onPick }: { value: string; label: string; onPick?: (hex: string) => void }) {
  const look = "size-10 shrink-0 rounded-full ring-1 ring-foreground/15 ring-inset"
  if (!onPick) return <span className={look} style={{ background: value }} />
  return (
    <MenuSheet picker title={label} align="start" className="w-72" trigger={(T) => <T render={<Button variant="ghost" size="inline" type="button" aria-label={`เลือกสี ${label}`} style={{ background: value }} className={cn(look, "p-0")} />} />}>
      <ColourPanel value={hexOf(value)} onChange={onPick} />
    </MenuSheet>
  )
}

/** the engine: pick a key colour → its palette, and every colour made from it, follow */
export function EnginePanel({ tokens, edits, setEdits, readOnly }: Props) {
  const { saved, now } = useLooks(tokens, edits)
  const keys: Keys = keysOf(now)
  // nothing left for the engine to change, apart from what was picked by hand
  const settled = useMemo(() => runEngine(keysOf(now), edits.filter((e) => !e.auto), now).every((e) => !e.auto), [now, edits])
  const off = useMemo(() => offPalette(now).length, [now])
  const hard = (["light", "dark"] as const).map((mode) => ({ mode, names: [...new Set(readings(now, mode, COLOUR_PAIRS).filter((r) => !r.ok).map((r) => r.name))] })).filter((h) => h.names.length)
  const pick = (id: KeyName, hex: string) => setEdits(id === "primary" ? newPrimary(keys, hex, edits, saved) : runEngine({ ...keys, [id]: hex }, edits, saved, [id]))
  return (
    <section className="@container space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 text-sm">
          {hard.length ? hard.map((h) => <p key={h.mode}><span className="font-medium text-danger-ink">{`${MODE_NAME[h.mode]} อ่านยาก ${h.names.length} สี`}</span> <span className="text-xs text-muted-foreground">{h.names.map(colourName).join(" · ")}</span></p>)
            : <p className="font-medium text-success-ink">อ่านออกครบทุกสี ทั้งสองโหมด</p>}
          <p className="text-xs text-muted-foreground">{off ? tx("{0} สีใน Theme ยังไม่ได้มาจาก Core Color", [off]) : "ทุกสีใน Theme มาจาก Core Color"}</p>
        </div>
        {!readOnly && <Button variant="tonal" disabled={settled} onClick={() => setEdits(runEngine(keys, edits, saved))}><WandSparklesIcon />ใช้สีจาก Core Color</Button>}
      </div>
      {KEY_GROUPS.map((g) => (
        <div key={g.title}>
          <h3 className="text-base font-semibold">{g.title}</h3>
          <ul>
            {g.keys.map((k) => (
              <li key={k.id} className="grid items-center gap-x-6 gap-y-2 border-b py-2 @3xl:grid-cols-[16rem_minmax(0,1fr)]">
                <div className="flex min-w-0 items-center gap-3">
                  <Dot value={keys[k.id]} label={k.label} onPick={readOnly ? undefined : (hex) => pick(k.id, hex)} />
                  <div className="min-w-0"><p className="text-sm font-medium">{k.label}</p><p className="text-xs text-muted-foreground">{k.use}</p></div>
                </div>
                <Palette id={k.id} colour={keys[k.id]} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">แถบสีเป็นตัวอย่าง ตัวเลขคือความสว่าง (Tone) 0 ดำ ถึง 100 ขาว ช่องใน Theme ที่เขียน P-45 คือ Primary ที่ความสว่าง 45 ส่วนช่องที่เขียนรหัสสีคือสีที่ไม่ได้มาจาก Core Color</p>
    </section>
  )
}

function Palette({ id, colour }: { id: KeyName; colour: string }) {
  const steps = useMemo(() => paletteOf(id, colour).filter((s) => STRIP.includes(s.tone)), [id, colour])
  return (
    <div className="flex h-10 overflow-hidden rounded-lg ring-1 ring-foreground/10">
      {steps.map((s) => (
        <span key={s.tone} className={cn("grid min-w-0 flex-1 place-items-center text-2xs tabular-nums", toneOf(parseColour(s.value) ?? [0, 0, 0]) > 55 ? "text-black" : "text-white")} style={{ background: s.value }}>{s.tone}</span>
      ))}
    </div>
  )
}

const MODES: Mode[] = ["light", "dark"]
const THEME_NAME: Record<Mode, string> = { light: "Light Theme", dark: "Dark Theme" }

/** every colour by its role, laid out like MD3's scheme table (owner 2026-12-24): each fill with what sits on it, light and dark side by side */
export function ColourPage({ tokens, edits, setEdits, readOnly }: Props) {
  const { now } = useLooks(tokens, edits)
  const origin = useMemo(() => swatches(now), [now])
  const read = new Map(MODES.flatMap((m) => readings(now, m, COLOUR_PAIRS).map((r) => [`${m}:${r.name}`, r] as const)))
  return (
    <div className="@container">
      <div className="grid gap-8 @4xl:grid-cols-2">
        {MODES.map((mode) => {
          const cell = (name: string) => (
            <Role key={name} name={name} from={origin.get(`${mode}:${name}`)} mode={mode} now={now} edited={edits.some((e) => e.name === name && e.mode === mode)} reading={read.get(`${mode}:${name}`)}
              onPick={readOnly ? undefined : (v) => setEdits(editColour(tokens, edits, name, mode, v))} />
          )
          const rows = (list: string[][]) => <div className="space-y-1">{list.map((r) => <div key={r[0]} className="flex gap-1">{r.map(cell)}</div>)}</div>
          return (
            <section key={mode} className="min-w-0 space-y-4">
              <h3 className="flex items-center gap-2 text-base font-semibold">{mode === "light" ? <SunIcon className="size-5" /> : <MoonIcon className="size-5" />}{THEME_NAME[mode]}</h3>
              {SCHEME.map((families) => {
                const deep = Math.max(...families.map((f) => f.cells.length))
                return (
                  <div key={families[0].id} className="grid auto-cols-fr grid-flow-col gap-1" style={{ gridTemplateRows: `repeat(${deep}, auto)` }}>
                    {/* one grid, so every row lines up; a family with fewer roles has a taller fill */}
                    {families.flatMap((f) => f.cells.map((name, i) => <div key={name} className="grid min-w-0" style={{ gridRow: i ? undefined : `span ${deep - f.cells.length + 1}` }}>{cell(name)}</div>))}
                  </div>
                )
              })}
              {rows(SCHEME_ROWS)}
              <div className="space-y-1"><p className="text-xs text-muted-foreground">ของ ERP เอง (ไม่มีใน MD3)</p>{rows(SCHEME_CUSTOM)}</div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

const LETTER: Partial<Record<KeyName, string>> = { primary: "P-", danger: "E-", neutral: "N-" }
/** "P-45" = that very swatch of the palette above, as MD3 writes it; a colour that is not from a palette shows its own value */
function originOf(from: { key: KeyName; tone: number; letter?: string } | undefined, value: string) {
  if (from) return `${from.letter ?? LETTER[from.key] ?? ""}${from.tone}`
  return parseColour(value) ? hexOf(value).toUpperCase() : /\/ ([\d.]+%)/.exec(value)?.[1] ?? ""
}

function Role({ name, from, mode, now, edited, reading, onPick }: { name: string; /** the swatch it is */ from?: { key: KeyName; tone: number }; mode: Mode; now: Look; edited: boolean; reading?: { ratio: number; ok: boolean; min: number }; onPick?: (hex: string) => void }) {
  const info = EDITABLE_COLOURS.find((c) => c.name === name)
  const see = (n: string) => now(n === "secondary" ? "muted" : n, mode) // Secondary Container is the same grey (it follows muted)
  const value = see(name), solid = parseColour(value), title = colourName(name)
  const partner = info?.text ?? info?.on ?? (name === "secondary" ? "secondary-foreground" : null)
  // a see-through colour is drawn over the page it sits on, and has no picker
  const ground = solid ? value : `linear-gradient(${value}, ${value}), ${now("background", mode)}`
  const ink = partner ? see(partner) : toneOf(solid ?? parseColour(now("background", mode)) ?? [0, 0, 0]) > 55 ? "#000000" : "#ffffff"
  const look = "flex min-h-14 w-full min-w-0 flex-1 basis-0 flex-col items-stretch justify-between gap-1 rounded-lg p-2 text-left text-xs leading-tight font-medium ring-1 ring-foreground/10 ring-inset"
  const body = (
    <>
      <span className="wrap-anywhere">{title}</span>
      <span className="flex flex-wrap items-center justify-end gap-1 tabular-nums">
        {edited && <span className="rounded-full bg-background px-1.5 text-2xs text-primary">แก้แล้ว</span>}
        {reading && !reading.ok && <span className="rounded-full bg-background px-1.5 text-2xs text-danger-ink">{reading.min === 3 ? "จางไป" : "อ่านยาก"}</span>}
        <span>{originOf(from, value)}</span>
      </span>
    </>
  )
  if (!onPick || !info || !solid) return <div className={look} style={{ background: ground, color: ink }} title={info?.use ?? "ตาม Surface Container Highest"}>{body}</div>
  return (
    <MenuSheet picker title={title} align="start" className="w-72"
      trigger={(T) => <T render={<Button variant="ghost" size="inline" type="button" aria-label={`เลือกสี ${title} · ${MODE_NAME[mode]}`} style={{ background: ground, color: ink }} className={cn(look, "whitespace-normal")} />}>{body}</T>}>
      <div className="space-y-1 pb-3 text-xs">
        <div className="flex items-baseline justify-between gap-2"><p className="text-sm font-medium">{title}</p>{reading && <Reading {...reading} />}</div>
        <p className="text-muted-foreground">{info.use}</p>
        <p className="font-mono text-muted-foreground">{name}</p>
      </div>
      <ColourPanel value={hexOf(value)} onChange={onPick} />
    </MenuSheet>
  )
}

const Reading = ({ ratio, ok, min }: { ratio: number; ok: boolean; min: number }) => (
  <p className={cn("whitespace-nowrap tabular-nums", ok ? "text-muted-foreground" : "font-medium text-danger-ink")}>{min === 3 ? (ok ? "เห็นชัด" : "จางไป") : ok ? "อ่านออก" : "อ่านยาก"} {ratio.toFixed(1)}</p>
)
