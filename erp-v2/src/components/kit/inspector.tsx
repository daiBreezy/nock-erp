"use client"

// The side panel of /kit (owner 2026-12-24): what the clicked thing is made of. As tall as the window, like the menu on the left. It lies over the right edge of the page and never
// takes width from the example, which must keep its size while you look at it.
import { Fragment, useState, type PointerEvent, type ReactNode } from "react"
import { LinkIcon, RotateCcwIcon, UnlinkIcon, XIcon } from "@/components/icons"
import { NativeSelect } from "@/components/app/native-select"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { ResizeHandle } from "@/components/ui/sheet"
import { colourName, PICK_GROUPS } from "@/data/design-system"
import { isAbout, swapFor, type InkProp } from "@/design/class-swap"
import { ctlName, inkDecl, lookName, readInk } from "@/design/css-tokens"
import { CONTROL_NAME, CONTROL_PX, CONTROL_SIZES } from "@/design/row-controls"
import { spaceName, type Ink, type Inspected } from "@/design/inspect"
import { SHAPES, shapePx, type ShapeProp } from "@/design/shape"
import { sizeToken, spaceSteps } from "@/design/space"
import { reachOf } from "@/design/reach"
import { choicesFor, isChanged, samePart, type Part, type Props, type VariantTry } from "@/design/variant"
import { cn } from "@/lib/utils"
import type { InkEditor } from "./colour-page"
import { InkMenu, type Swapper } from "./ink-menu"
import { useFound } from "./use-found"

/** its width until its left edge is dragged */
export const PANEL_W = 360

export interface Picked { info: Inspected; /** where it is on screen, so the page can move it out from under the panel */ x: { left: number; right: number }; layer: (i: number) => void; clear: () => void }

export interface Edit { editor: InkEditor; swapper: Swapper; /** the value `row-pr-s@switch` has of its own, null while linked */ own: (name: string) => string | null; setOwn: (name: string, value: string) => void; /** back to the shared value */ link: (name: string) => void; /** px of a size token, the ones being tried out included */ sizeOf: (token: string) => number; /** that size is changed and not saved yet */ tried: (token: string) => boolean; /** changes that size everywhere it is used */ setSize: (token: string, px: number) => void; /** back to what is saved */ resetSize: (token: string) => void }

export interface VariantEdit { tries: VariantTry[]; change: (part: Part, to: Props) => void }

export function InspectorPanel({ picked, edit, variants, width, onWidth }: { width: number; /** null = as it was */ onWidth: (w: number | null) => void; variants: VariantEdit | null; picked: Picked | null; /** null = look only */ edit: Edit | null }) {
  if (!picked) return null
  return (
    <aside aria-label="รายละเอียดของสิ่งที่เลือก" className="absolute inset-y-0 -right-4 z-30 border-l bg-background px-4" style={{ width }}>
      {/* room stays for the menu and the header's switches */}
      <ResizeHandle onResize={onWidth} onReset={() => onWidth(null)} min={300} spare={600} />
      <div className="sticky top-0 flex h-dvh flex-col pt-5">
      <header className="flex items-start justify-between gap-2 pb-3">
        <div className="min-w-0"><h2 className="truncate text-base font-semibold">{picked.info.name}</h2>{picked.info.sub && <p className="truncate text-xs text-muted-foreground">{picked.info.sub}</p>}</div>
        <Button variant="ghost" size="icon-s" aria-label="ปิดรายละเอียด" className="-mt-2 -mr-2" onClick={picked.clear}><XIcon /></Button>
      </header>
      {/* clipped sideways: a dropdown's hidden input reaches past the edge and let the panel slide (px-1 = room for the focus ring) */}
      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain"><div className="space-y-4 overflow-x-clip px-1 pt-1 pb-4 [&_button]:text-xs"><Parts picked={picked} />{variants && picked.info.part && <Variants part={picked.info.part} {...variants} />}<Details picked={picked} edit={edit} /></div></div>
      </div>
    </aside>
  )
}

/** which part of it: first in the panel, so it stays put while the rest changes with the part */
function Parts({ picked: { info: i, layer } }: { picked: Picked }) {
  if (i.layers.length < 2) return null
  const label = (l: string, k: number) => (i.layers.indexOf(l) === i.layers.lastIndexOf(l) ? l : `${l} ${i.layers.slice(0, k + 1).filter((x) => x === l).length}`)
  return <PickRow label="ส่วน" value={String(i.at)} options={i.layers.map((l, k) => ({ value: String(k), label: label(l, k) }))} onChange={(k) => layer(Number(k))} />
}

/** every line of the panel: its name, then its value or dropdown at the same x */
const COLS = "grid grid-cols-[9rem_minmax(0,1fr)] gap-2 text-xs"

/** a name and its dropdown */
type Link = { on: boolean; toggle: () => void }
const LinkButton = ({ link }: { link: Link }) => <Button variant="ghost" size="icon-xs" aria-pressed={!link.on} aria-label={link.on ? "ใช้ค่ากลาง · กดเพื่อแยก" : "แยกเฉพาะแถวแบบนี้ · กดเพื่อ Link กลับ"} title={link.on ? "ใช้ค่ากลาง · กดเพื่อแยก" : "แยกเฉพาะแถวแบบนี้ · กดเพื่อ Link กลับ"} onClick={link.toggle} className={cn(!link.on && "text-primary")}>{link.on ? <LinkIcon /> : <UnlinkIcon />}</Button>
function PickRow({ label, value, options, disabled, onChange, link }: { link?: Link; label: string; value: string; disabled?: boolean; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <div className={cn(COLS, "items-center")}>
      <span className="flex items-center gap-1 text-muted-foreground">
        {link && <LinkButton link={link} />}
        {label}
      </span>
      <NativeSelect size="xs" value={value} options={options} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-label={label} />
    </div>
  )
}

/** like an instance's properties in Figma: press one and the example wears it */
function Variants({ part, tries, change }: { part: Part } & VariantEdit) {
  const it = tries.find((t) => samePart(t, part)), now = it?.to ?? part.props
  return (
    <Group title="Variant">
      {choicesFor(part).map(({ prop, options }) => (
        <PickRow key={prop} label={prop[0].toUpperCase() + prop.slice(1)} value={now[prop]} options={options.map((o) => ({ value: o, label: o }))} onChange={(o) => change(part, { ...now, [prop]: o })} />
      ))}
      {it && isChanged(it) && (
        <div className="space-y-1 text-xs text-muted-foreground">
          <p>{it.found === undefined ? "กำลังหาในโค้ด" : it.found ? "กด Save แล้ว Confirm Change เพื่อใช้ทั้งแอป" : "ลองดูได้ในตัวอย่างนี้ แต่ Save ไม่ได้ เพราะแต่ละหน้าเลือกเอง"}</p>
          <Button variant="link" size="inline" className="text-xs" onClick={() => change(part, part.props)}>คืนค่าเดิม</Button>
        </div>
      )}
    </Group>
  )
}

const KIND = { text: "ตัวหนังสือ", icon: "ไอคอน", bg: "พื้น", border: "เส้นขอบ" } as const
const n = (v: number) => `${v}px`
/** one list of sizes for every Icon Area menu; each menu only drops what cannot fit (owner 2026-12-24) */
const AREA_SIZES = [16, 20, 24] // no bigger: a 32 or 40 box cut the words of every narrow control (owner 2026-12-24)
/** an icon button's (or a checkbox / radio / switch's) tap area: its own setting, so nothing else moves (owner 2026-12-24) */
function IconTapRow({ token, info, edit }: { info: Inspected; token: NonNullable<Inspected["tapToken"]>; edit: Edit }) {
  const [base, sizes] = token.endsWith("-s") ? [48, [32, 40, 48, 56]] : [40, [24, 32, 40, 48]]
  return <TokenRow label="Tap area" token={token} info={info} edit={edit} options={sizes.map((v) => ({ value: String(v), label: `${token.startsWith("switch") ? `${v}px` : `${v} × ${v}px`}${v === base ? " · Default" : ""}` }))} />
}

function Details({ picked: { info: i }, edit }: { picked: Picked; edit: Edit | null }) {
  const r = i.radius, oneRadius = new Set(r.px).size === 1
  return (
    <>
      <SizeGroup info={i} edit={edit} />
      {edit && <ControlGroup info={i} edit={edit} />}
      {!i.bare && <Group title="มุมโค้ง">
        <ShapeRow label="รัศมี" prop="radius" info={i} now={r.full ? "full" : r.name ?? (r.px.every((x) => !x) ? "none" : null)} px={r.full ? Math.min(i.w, i.h) / 2 : oneRadius ? r.px[0] : null} edit={edit} />
      </Group>}
      {i.colours.length > 0 && (
        <Group title="สี">
          {i.colours.map((c) => (
            <div key={c.kind}>
              <InkRow label={KIND[c.kind]} kind={c.kind} ink={c.rest} info={i} edit={edit} />
              {c.hover && <InkRow label="ตอนชี้" kind={c.kind} ink={c.hover} sub info={i} edit={edit} />}
            </div>
          ))}
          {i.opacity < 1 && <Row label="ความทึบ" value={`${Math.round(i.opacity * 100)}%`} />}
          {i.shadow && <Row label="เงา" value={i.shadow} />}
        </Group>
      )}
      {i.type && (
        <Group title="ตัวอักษร">
          <ShapeRow label="ขนาด" prop="type" info={i} px={i.type.px} edit={edit} />
          <ShapeRow label="ความหนา" prop="weight" info={i} px={i.type.weight} edit={edit} />
          <Row label="ความสูงบรรทัด" value={n(i.type.line)} />
          <Row label="ฟอนต์" value={i.type.family} />
        </Group>
      )}
      {i.icon && (
        <Group title="ไอคอน">
          <ShapeRow label="ขนาด" prop="icon" info={i} px={i.icon.px} edit={edit} />
          {i.iconButton && i.areaToken && /^(button-icon-area-icon-|row-area)/.test(i.areaToken) ? (edit
              ? <TokenRow label="Icon Area" token={i.areaToken} info={i} edit={edit} options={AREA_SIZES.filter((v) => v >= i.icon!.px && v <= i.iconButton!).map((v) => ({ value: String(v), label: `${v} × ${v}px${v === 24 ? " · Default" : ""}` }))} />
              : <Row label="Icon Area" value="24 × 24px" />)
            /* beside words the box is as high as their line: nothing to choose (owner 2026-12-24) */
            : i.iconLine ? <Row label="Icon Area" value={`${i.iconLine} × ${n(i.iconLine)} · ตามบรรทัดตัวอักษร`} />
            : edit && i.tapToken?.startsWith("check") ? (i.bare && <IconTapRow token={i.tapToken} info={i} edit={edit} />)
            : !i.rowTap && <Row label="Tap area" value={i.iconTap ? `${i.iconTap[0]} × ${n(i.iconTap[1])}` : "—"} />}
          {/* inside a row or a button the whole of it is tapped, not the icon alone */}
          {i.rowTap && (edit && i.areaToken === "row-area-nav"
            ? <TokenRow label="Tap area" token={i.navHeight} info={i} edit={edit} options={[36, 40, 48, 56].map((v) => ({ value: String(v), label: `ทั้งแถว · สูง ${v}px${v === (i.navHeight === "row-h-nav-m" ? 48 : 40) ? " · Default" : ""}` }))} />
            : <Row label="Tap area" value={`ทั้งแถว · ${n(i.rowTap[0])} × ${n(i.rowTap[1])}`} />)}
          {edit && <Reach items={[
            ...(sizeToken(i.shape.icon?.target) ? [["ขนาด", sizeToken(i.shape.icon?.target)!.name] as [string, string]] : []),
            ...(i.iconButton && i.areaToken && /^(button-icon-area-icon-|row-area)/.test(i.areaToken) ? [["Icon Area", i.areaToken] as [string, string]] : []),
          ]} />}
          <Row label="ความหนาเส้น" value={i.icon.stroke === null ? String(i.icon.weight) : n(i.icon.stroke)} />
          {i.icon.name && <Row label="ชื่อ" value={i.icon.name} />}
        </Group>
      )}
    </>
  )
}

const Group = ({ title, action, children }: { title: string; /** at the right end of its heading */ action?: ReactNode; children: ReactNode }) => <section className="space-y-1 border-t pt-3 first:border-t-0 first:pt-0"><div className="flex min-h-6 items-center justify-between"><h3 className="text-sm font-semibold">{title}</h3>{action}</div>{children}</section>
const Row = ({ label, value, name }: { label: string; value: string; name?: string | null }) => (
  <div className={cn(COLS, "min-h-7 items-center")}>
    <span className="text-muted-foreground">{label}</span>
    <span className="min-w-0 tabular-nums">{value}{name && <span className="ml-2 text-xs text-muted-foreground">{name}</span>}</span>
  </div>
)

/** a value of a list row: linked to the shared one, or on its own for this kind of row. `name` is what to read and write */
function linkOf(edit: Edit | null, info: Inspected, shared: string, now: () => string | null) {
  const own = edit && info.rowKind ? `${shared}@${info.rowKind}` : null
  const value = own ? edit!.own(own) : null
  const link: Link | undefined = own && (value !== null || now() !== null) ? { on: value === null, toggle: () => (value === null ? edit!.setOwn(own, now()!) : edit!.link(own)) } : undefined
  return { name: value === null ? shared : own!, own: own ?? shared, value, apart: value !== null, link }
}
/** the same for a size of globals.css */
const sizeLink = (edit: Edit, info: Inspected, token: string) => linkOf(edit, info, token, () => `${edit.sizeOf(token) / 16}rem`)
function TokenRow({ label, token, info, edit, options }: { label: string; token: string; info: Inspected; edit: Edit; options: { value: string; label: string }[] }) {
  const at = sizeLink(edit, info, token)
  return <PickRow label={label} link={at.link} value={String(edit.sizeOf(at.name))} options={options} onChange={(v) => edit.setSize(at.name, Number(v))} />
}

/** the sizes of what stands in the row. Linked = the size the page asks for; choosing one unlinks it for rows like this */
function ControlGroup({ info, edit }: { info: Inspected; edit: Edit }) {
  if (!info.rowKind || !info.rowSize || !info.controls.length) return null
  return (
    <Group title="ของในแถว">
      {info.controls.map(({ control, size }) => {
        const at = linkOf(edit, info, ctlName(control, info.rowSize!), () => size)
        return <PickRow key={control} label={CONTROL_NAME[control]} link={at.link} value={at.value ?? size} options={CONTROL_SIZES[control].map((v) => ({ value: v, label: `${v} · ${CONTROL_PX[control][v]}px` }))} onChange={(v) => edit.setOwn(at.own, v)} />
      })}
    </Group>
  )
}

const SHAPE_NAME: Record<ShapeProp, (key: string, px: string) => string> = {
  radius: (k, px) => (k === "full" ? "แคปซูล" : k === "none" ? "ไม่มี · 0px" : `${k} · ${px}px`),
  type: (k, px) => `${k} · ${px}px`,
  weight: (k, px) => `${k[0].toUpperCase()}${k.slice(1)} · ${px}`,
  icon: (_, px) => `${px}px`,
}

/** a corner, a text size or an icon size: a dropdown like Variant's (owner 2026-12-24). A choice shows on the example at once and is written into the component on Save */
function ShapeRow({ label, prop, info, now, px, edit }: { label: string; prop: ShapeProp; info: Inspected; /** the choice it has, when its px alone does not say */ now?: string | null; px: number | null; edit: Edit | null }) {
  const src = info.shape[prop], size = sizeToken(src?.target)
  const found = useFound(edit ? src : undefined, edit?.swapper.page ?? "")
  const swap = src && edit?.swapper.swaps.find((s) => isAbout(s, src))
  const sizeOf = (t: string) => edit?.sizeOf(t) ?? 0
  const pxOf = (k: string) => { const v = shapePx(prop, k, sizeOf); return v === null ? null : Math.round(v * 10) / 10 }
  // corners are listed smallest first, whatever their names (card-sm sits between xl and 2xl)
  const keys = Object.keys(SHAPES[prop].css)
  if (prop === "radius") keys.sort((a, b) => (pxOf(a) ?? Infinity) - (pxOf(b) ?? Infinity))
  const key = swap?.token ?? now ?? keys.find((k) => pxOf(k) === px) ?? null
  const unit = prop === "weight" ? "" : "px", own = px === null ? "หลายค่า" : `${px}${unit}`
  if (!edit) return <Row label={label} value={own} name={key === "full" ? "radius-full" : prop === "radius" ? key && `radius-${key}` : prop === "type" ? info.type?.name : null} />
  // the icon size of a Button or a List row is one of the sizes of globals.css: that one is changed
  if (prop === "icon" && size) {
    const at = sizeLink(edit, info, size.name)
    return <SizeRow label={label} link={at.link} value={edit.sizeOf(at.name)} steps={spaceSteps("icon", src!.target!, edit.sizeOf(at.name))} onChange={(v) => edit.setSize(at.name, v)} />
  }
  const say = (k: string | null) => (k ? SHAPE_NAME[prop](k, String(pxOf(k))) : own)
  const pick = (to: string) => {
    if (!found || !src || !to) return
    const was = now ?? keys.find((k) => pxOf(k) === px) ?? null
    const next = swapFor(found, src, to)
    // back to what the code says: nothing left to save
    const first = swap ? swap.say?.[0] : say(was)
    edit.swapper.add(first === say(to) ? { ...next, to: src.target! } : { ...next, say: [first ?? own, say(to)] })
  }
  const part = prop === "icon" ? "icon" : info.rowPart
  const at = part ? linkOf(edit, info, lookName(prop, part), () => (key ? SHAPES[prop].css[key] : null)) : null
  if (at?.apart) {
    const mine = keys.find((k) => SHAPES[prop].css[k] === at.value) ?? ""
    return <div className="pb-1"><PickRow label={label} link={at.link} value={mine} options={keys.map((k) => ({ value: k, label: say(k) }))} onChange={(k) => edit.setOwn(at.own, SHAPES[prop].css[k])} /></div>
  }
  return (
    <div className="space-y-0.5 pb-1">
      <PickRow label={label} link={at?.link} value={key ?? ""} disabled={!found} options={[...(key ? [] : [{ value: "", label: own }]), ...keys.map((k) => ({ value: k, label: say(k) }))]} onChange={pick} />
      {found === null && <p className="pl-29 text-xs text-muted-foreground">เปลี่ยนจากที่นี่ไม่ได้</p>}
    </div>
  )
}

/** one colour: a dropdown like Variant's, without its hex code (owner 2026-12-24) */
function InkRow({ label, kind: of, ink, sub, info, edit }: { label: string; kind: InkProp | "icon"; ink: Ink; sub?: boolean; info: Inspected; edit: Edit | null }) {
  // a colour chosen but not saved yet: the class on the element is still the old one
  const src = ink.source
  // the colour of an icon is a text colour, on the icon alone
  const kind: InkProp = of === "icon" ? "text" : of, part = of === "icon" ? "icon" : info.rowPart
  const swap = src && edit?.swapper.swaps.find((s) => isAbout(s, src))
  const token = swap ? swap.token : edit?.editor.tokenOf(ink.name) ?? null
  let hex = swap && edit ? edit.editor.valueOf(swap.token).toUpperCase() : ink.hex
  let alpha = swap ? Number(/\/(\d+)$/.exec(swap.to)?.[1] ?? 100) / 100 : ink.alpha
  let name = swap ? swap.token : ink.name
  let said = name === "accent" ? "secondary" : name // the name the code uses, not the colour its value follows
  const listed = (t: string | null) => PICK_GROUPS.some((g) => g.tokens.some((x) => x.name === t))
  const at = part ? linkOf(edit, info, lookName(kind, part, sub), () => (said && listed(said) ? inkDecl(kind, said, Math.round(alpha * 100)) : null)) : null
  const mine = at?.apart ? readInk(at.value!) : null
  if (mine && edit) { name = said = mine.token; alpha = mine.pct / 100; hex = edit.editor.valueOf(mine.token).toUpperCase() }
  const body = (
    <>
      <span className={cn("size-4 shrink-0 rounded-full ring-1 ring-foreground/15", !hex && "border border-dashed")} style={hex ? { background: hex, opacity: alpha } : undefined} />
      <span className="min-w-0 flex-1 truncate text-left" title={name ? colourName(name) : undefined}>{!hex ? "โปร่งใส" : name ? colourName(name) : "สีผสม"}{hex && alpha < 1 && ` · ${Math.round(alpha * 100)}%`}</span>
    </>
  )
  return (
    <div className={cn(COLS, "pb-1")}>
      <span className={cn("flex h-(--button-h-xs) items-center gap-1 text-muted-foreground", sub && "pl-3 text-xs")}>{at?.link && <LinkButton link={at.link} />}{label}</span>
      <div className="min-w-0">
        {!edit || (!token && !src) ? <div className="flex h-(--button-h-xs) items-center gap-2">{body}</div>
          // the row to tick
          : <InkMenu token={listed(said) ? said : token} ink={ink} editor={edit.editor} swapper={edit.swapper} own={mine ? (t, pct) => edit.setOwn(at!.own, inkDecl(kind, t, pct)) : undefined} ownPct={mine?.pct}>{body}</InkMenu>}
      </div>
    </div>
  )
}

type SpaceKey = keyof Inspected["space"]
/** a height, inner space or gap: what it is now and how to change it (null = not from here) */
function useSpace(info: Inspected, prop: SpaceKey, px: number, edit: Edit | null) {
  const src = info.space[prop], shared = sizeToken(src?.target)
  // a list row's value can be unlinked: it then has a name of its own for this kind of row
  const own = shared && info.rowKind ? `${shared.name}@${info.rowKind}` : null
  const apart = !!own && edit?.own(own) != null
  const token = shared && apart ? { ...shared, name: own! } : shared
  const found = useFound(edit && src && !token ? src : undefined, edit?.swapper.page ?? "")
  const swap = src && edit?.swapper.swaps.find((s) => isAbout(s, src))
  // while a new size slides into place the measure is not there yet: what is being tried out counts as well
  if (!edit || !src || !(src.fits || swap || (token && edit.tried(token.name)) || apart)) return { name: null, value: px, steps: [], set: null, reset: null, link: undefined }
  const value = token ? edit.sizeOf(token.name) : swap ? Number(swap.token) * 4 : px
  const steps = spaceSteps(src.prop as "height", src.target!, value)
  if (token) return { name: token.name, value, steps, set: (v: number) => edit.setSize(token.name, v), reset: edit.tried(token.name) ? () => edit.resetSize(token.name) : null, link: own ? { on: !apart, toggle: () => (apart ? edit.link(own) : edit.setSize(own, value)) } : undefined }
  if (!found) return { name: null, value, steps: [], set: null, reset: null, link: undefined }
  const set = (v: number) => edit.swapper.add(v === src.px ? { ...swapFor(found, src, String(v / 4)), to: src.target! } : { ...swapFor(found, src, String(v / 4)), say: [`${SPACE_NAME[src.prop as string]} · ${src.px}px`, `${v}px`] })
  return { name: null, value, steps, set, reset: swap ? () => set(src.px) : null, link: undefined }
}
const SPACE_NAME: Record<string, string> = { height: "Height", padX: "Padding X", padL: "Padding left", padR: "Padding right", padY: "Padding Y", pad: "Padding", gap: "Gap" }

const SizeRow = ({ label, value, steps, onChange, link }: { label: string; value: number; steps: number[]; onChange: ((v: number) => void) | null; link?: Link }) => (
  <PickRow label={label} link={link} value={String(value)} disabled={!onChange} options={(onChange ? steps : [value]).map((v) => ({ value: String(v), label: `${v}px` }))} onChange={(v) => onChange?.(Number(v))} />
)
type Space = ReturnType<typeof useSpace>

/** the part of the size box a row of values is about */
type Spot = "width" | "height" | "padL" | "padR" | "lead" | "trail" | "gap" | "picture"
const LIT = "rounded-md bg-primary/25 ring-2 ring-primary"
/** pointing at a row of values lights its place up in the size box (owner 2026-12-24) */
const Hot = ({ at, on, children }: { at: Spot; on: (spot: Spot | null) => void; children: ReactNode }) => <div onPointerEnter={() => on(at)} onPointerLeave={() => on(null)}>{children}</div>

/** "มีผลกับ": what else follows each value of a group; values that reach the same places share a line */
function Reach({ items }: { items: [label: string, token: string | null][] }) {
  const by = new Map<string, string[]>()
  for (const [label, token] of items) { const to = reachOf(token), had = by.get(to); if (!had) by.set(to, [label]); else if (!had.includes(label)) had.push(label) }
  if (!by.size) return null
  return (
    <div role="note" className="space-y-1 rounded-lg bg-muted p-2 text-xs">
      <p className="font-medium">แก้แล้วมีผลกับ</p>
      {[...by].map(([to, labels]) => <p key={to} className="text-muted-foreground"><span className="text-foreground">{labels.map((l, k) => <span key={l}>{k > 0 && ", "}{l}</span>)}</span> : <span>{to}</span></p>)}
    </div>
  )
}

function SizeGroup({ info: i, edit }: { info: Inspected; edit: Edit | null }) {
  const [hot, setHot] = useState<Spot | null>(null)
  const l = useSpace(i, "padL", i.pad[3], edit), r = useSpace(i, "padR", i.pad[1], edit), y = useSpace(i, "padY", i.pad[0], edit), h = useSpace(i, "height", i.h, edit)
  const gap = useSpace(i, "gap", i.gap ?? 0, edit), lead = useSpace(i, "lead", 0, edit), trail = useSpace(i, "trail", 0, edit)
  const isRow = !!i.space.lead
  const resets = [l, r, y, h, ...(isRow ? [lead, trail] : [gap])].flatMap((v) => v.reset ?? [])
  return (
    // the button keeps its place; it wakes up once something here is changed and not saved yet
    <Group title="ขนาดและระยะ" action={edit && !i.bare && <Button variant="ghost" size="icon-xs" aria-label="คืนค่าเดิม" title="คืนค่าเดิม" disabled={!resets.length} onClick={() => resets.forEach((back) => back())}><RotateCcwIcon /></Button>}>
      {!i.bare && <BoxModel info={i} l={l} r={r} y={y} gaps={{ lead, trail, gap }} edit={edit} hot={hot} />}
      {i.icon && i.bare && <IconBox info={i} edit={edit} />}
      {i.bare || !edit ? <Row label="กว้าง × สูง" value={`${i.w} × ${n(i.h)}`} /> : <><Hot at="width" on={setHot}><Row label="ความกว้าง" value={n(i.w)} /></Hot><Hot at="height" on={setHot}><SizeRow label="ความสูง" value={h.value} steps={h.steps} onChange={h.set} link={h.link} /></Hot></>}
      {edit && i.picture && <Hot at="picture" on={setHot}><TokenRow label="ขนาดรูป" token={i.rowSize === "media-xs" ? "row-picture-xs" : i.rowSize === "media-m" ? "row-picture-m" : "row-picture"} info={i} edit={edit} options={[24, 32, 40, 48, 56, 64].map((v) => ({ value: String(v), label: `${v} × ${v}px${v === 40 ? " · Default" : ""}` }))} /></Hot>}
      {edit && i.switchEnd && <Hot at="padR" on={setHot}><TokenRow label="หลัง Switch" token="row-switch-pr" info={i} edit={edit} options={[0, 4, 8, 12, 16, 20, 24].map((v) => ({ value: String(v), label: `${v}px${v === 0 ? " · Default" : ""}` }))} /></Hot>}
      {edit && i.tapToken ? !(i.bare && i.tapToken.startsWith("check")) && <IconTapRow token={i.tapToken} info={i} edit={edit} />
        : (i.onlyIcon ? i.iconTap : i.tap) && <Row label="Tap area" value={`${(i.onlyIcon ? i.iconTap : i.tap)![0]} × ${n((i.onlyIcon ? i.iconTap : i.tap)![1])}`} />}
      {isRow && edit ? <><Hot at="padL" on={setHot}><SizeRow label="ระยะซ้าย" value={l.value} steps={l.steps} onChange={l.set} link={l.link} /></Hot><Hot at="padR" on={setHot}><SizeRow label="ระยะขวา" value={r.value} steps={r.steps} onChange={r.set} link={r.link} /></Hot><Hot at="lead" on={setHot}><SizeRow label="หลังไอคอนหน้า" value={lead.value} steps={lead.steps} onChange={lead.set} link={lead.link} /></Hot><Hot at="trail" on={setHot}><SizeRow label="ก่อนส่วนท้าย" value={trail.value} steps={trail.steps} onChange={trail.set} link={trail.link} /></Hot></>
        : i.gap !== null && (edit ? <Hot at="gap" on={setHot}><SizeRow label="ช่องว่างข้างใน" value={gap.value} steps={gap.steps} onChange={gap.set} /></Hot> : <Row label="ช่องว่างข้างใน" value={n(i.gap)} name={spaceName(i.gap)} />)}
      {!(i.icon && i.bare) && i.margin.some((m) => m !== 0) && <Row label="ระยะด้านนอก" value={i.margin.join(" · ")} />}
      {edit && <Reach items={[
        ...([["ความสูง", h], ["ขอบซ้าย", l], ["ขอบขวา", r], ["ขอบบนล่าง", y], ...(isRow ? [["หลังไอคอนหน้า", lead], ["ก่อนส่วนท้าย", trail]] : [["ช่องว่างข้างใน", gap]])] as [string, Space][]).flatMap(([label, v]): [string, string | null][] => (v.set ? [[label, v.name]] : [])),
        ...(i.tapToken ? [["Tap area", i.tapToken] as [string, string]] : []),
      ]} />}
    </Group>
  )
}

/** mouse px to the next step while dragging a number */
const DRAG_STEP = 6
/** a number in the box (owner 2026-12-24): hold it and drag left / right for less / more, or press it for the list */
function PadNumber({ label, value, steps, onChange }: { label: string; value: number; steps: number[]; onChange: ((v: number) => void) | null }) {
  const [open, setOpen] = useState(false)
  if (!onChange) return <span className="grid h-6 place-items-center">{value}</span>
  // the page itself holds the mouse, not this button: every new number reads the panel again and may draw the button anew, and the drag has to go on (over the example too)
  const hold = (e: PointerEvent) => {
    if (e.button !== 0) return
    const root = document.documentElement, x = e.clientX, at = steps.indexOf(value), wasOpen = open, off = new AbortController(), on = { signal: off.signal }
    let last = value, moved = false
    root.setPointerCapture(e.pointerId)
    root.addEventListener("pointermove", (m) => {
      const dx = m.clientX - x
      if (Math.abs(dx) > 3 && !moved) { moved = true; root.style.cursor = "ew-resize" }
      const to = steps[Math.min(steps.length - 1, Math.max(0, at + Math.trunc(dx / DRAG_STEP)))]
      if (moved && to !== last) { last = to; onChange(to) }
    }, on)
    const end = (press: boolean) => { off.abort(); root.style.cursor = ""; if (press) setTimeout(() => setOpen(!wasOpen)) }
    root.addEventListener("pointerup", () => end(!moved), on)
    root.addEventListener("pointercancel", () => end(false), on)
  }
  return (
    <DropdownMenu open={open} onOpenChange={(o, ev) => { if (ev?.reason !== "trigger-press") setOpen(o) }}>
      {/* the mouse opens it on letting go (hold); a click without a mouse is the keyboard's */}
      <DropdownMenuTrigger data-no-pan="" onPointerDown={hold} onClick={(e) => { if (e.detail === 0) setOpen((o) => !o) }}
        render={<Button variant="ghost" size="inline" aria-label={`${label} ${value}px`} title="ลากซ้ายขวาเพื่อปรับ" className="mx-auto grid h-6 min-w-8 cursor-ew-resize touch-none place-items-center rounded-full bg-background px-2 text-xs font-medium text-primary hover:text-primary" />}>{value}</DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="max-h-80">
        <DropdownMenuRadioGroup value={String(value)} onValueChange={(v) => onChange(Number(v))}>{steps.map((v) => <DropdownMenuRadioItem key={v} value={String(v)} closeOnClick>{`${v}px`}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** said on hover only: the box shows numbers, no names (owner 2026-12-24) */
const PART = { icon: "ไอคอน", text: "ข้อความ", picture: "รูป" } as const

/** the padding on each side, drawn around the size (owner 2026-12-24: changed right here), and inside it what the control is made of, in order: icon · words · icon, with the space between each */
/** a picked icon, drawn like the box of a control: the icon in the middle, its area round it (owner 2026-12-24) */
function IconBox({ info, edit }: { info: Inspected; edit: Edit | null }) {
  // the number in the middle changes the icon too, like the same box of a button (owner 2026-12-24)
  const size = sizeToken(info.shape.icon?.target)
  const icon = info.icon!.px, area = info.iconButton ? icon + 2 * info.margin[3] : (info.iconTap?.[0] ?? icon)
  const side = <span className="grid h-6 place-items-center">{Math.max(0, Math.round((area - icon) * 5) / 10)}</span>
  return (
    <div role="group" aria-label="พื้นที่รอบไอคอน" className="my-2 grid grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center rounded-lg bg-primary-soft text-center text-xs text-primary tabular-nums">
      <div className="col-span-3 py-1">{side}</div>
      {side}
      <div className="min-w-0 rounded-sm bg-background px-1 py-1 text-foreground"><div title="ไอคอน" className="grid min-h-6 place-items-center rounded-md bg-muted">{edit && size ? <PadNumber label="ขนาดไอคอน" value={edit.sizeOf(size.name)} steps={spaceSteps("icon", info.shape.icon!.target!, edit.sizeOf(size.name))} onChange={(v) => edit.setSize(size.name, v)} /> : `${icon} × ${icon}`}</div></div>
      {side}
      <div className="col-span-3 py-1">{side}</div>
    </div>
  )
}

function BoxModel({ info, l, r, y, gaps, edit, hot }: { info: Inspected; l: Space; r: Space; y: Space; gaps: Record<"lead" | "trail" | "gap", Space>; edit: Edit | null; hot: Spot | null }) {
  const [top, , bottom] = info.pad
  // a side with a space of its own does not follow the other one
  const side = (own: number, label: string) => (own === top ? <PadNumber label={label} value={y.value} steps={y.steps} onChange={y.set} /> : <PadNumber label={label} value={own} steps={[]} onChange={null} />)
  const iconSize = sizeToken(info.shape.icon?.target)
  return (
    <div role="group" aria-label="ระยะขอบใน" className={cn("my-2 grid grid-cols-[2.5rem_minmax(0,1fr)_2.5rem] items-center rounded-lg bg-primary-soft text-center text-xs text-primary tabular-nums", hot === "height" && "ring-2 ring-primary")}>
      <div className="col-span-3 py-1">{side(top, "ขอบบน")}</div>
      <div className={cn(hot === "padL" && LIT)}><PadNumber label="ขอบซ้าย" value={l.value} steps={l.steps} onChange={l.set} /></div>
      <div className={cn("min-w-0 min-h-8 rounded-sm bg-background py-1 text-foreground", hot === "width" && "ring-2 ring-primary")}>
        {info.row.length > 1 && (
          <div className="flex items-stretch px-1">
            {info.row.map((p, i) => {
              const gap = gaps[p.by], own = !!info.space[p.by] && (info.space[p.by]!.px === p.before || p.by !== "gap")
              return (
                <Fragment key={i}>
                  {i > 0 && <div className={cn("flex shrink-0 items-center text-primary", hot === p.by && LIT)}>{own ? <PadNumber label={p.by === "lead" ? "หลังไอคอนหน้า" : p.by === "trail" ? "ก่อนส่วนท้าย" : "ช่องว่างข้างใน"} value={gap.value} steps={gap.steps} onChange={gap.set} /> : <PadNumber label="ช่องว่างข้างใน" value={p.before} steps={[]} onChange={null} />}</div>}
                  <div title={PART[p.kind]} className={cn("min-w-0 rounded-md bg-muted p-1", p.kind === "text" ? "flex-1" : "shrink-0", hot === "picture" && i === 0 && LIT)}>
                    {p.icon !== null && iconSize && edit && p.icon === info.icon?.px ? <PadNumber label="ขนาดไอคอน" value={edit.sizeOf(iconSize.name)} steps={spaceSteps("icon", info.shape.icon!.target!, edit.sizeOf(iconSize.name))} onChange={(v) => edit.setSize(iconSize.name, v)} /> : <span className="grid h-6 place-items-center px-2">{p.icon ?? p.w}</span>}
                  </div>
                </Fragment>
              )
            })}
          </div>
        )}
      </div>
      <div className={cn(hot === "padR" && LIT)}><PadNumber label="ขอบขวา" value={r.value} steps={r.steps} onChange={r.set} /></div>
      <div className="col-span-3 py-1">{side(bottom, "ขอบล่าง")}</div>
    </div>
  )
}
