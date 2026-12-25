"use client"

import { useRef, useState } from "react"
import { ImagePlusIcon, RefreshCwIcon, Trash2Icon } from "@/components/icons"
import { toast } from "@/lib/toast"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { staffAvatar, studentAvatar } from "@/lib/avatar"
import { slipDataUrl } from "@/lib/image"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { nm } from "@/lib/i18n"

interface Person { id: string; nickname: string; photo?: string; gender?: "male" | "female" }

/**
 * a person's uploaded photo — else (owner 2026-12-03) a cartoon made from their id: a student gets "dylan", a teacher / staff member (anyone with `roles`) gets "micah"
 * (lib/avatar.ts). Nobody is ever a blank circle. The cartoon is only a stand-in, so it is shown faded (owner 2026-12-08); an uploaded photo is shown in full colour.
 */
/** the picture of a person in front of their name in a select / filter list (owner 2026-12-25) */
export const personThumb = (p: Person | undefined) => (p ? <PersonAvatar person={p} className="size-7" /> : undefined)

export function PersonAvatar({ person, className }: { person: Person; className?: string }) {
  const src = person.photo || ("roles" in person ? staffAvatar(person.id) : studentAvatar(person.id, person.gender))
  // eslint-disable-next-line @next/next/no-img-element -- a data URL / a file in /public, nothing for next/image to optimise
  return <img src={src} alt={person.nickname} className={cn("size-9 shrink-0 rounded-full object-cover", !person.photo && "opacity-50", className)} />
}

/**
 * Photo column of a people table (owner 2026-10-12: photo and name in their own columns — staff, students): click →
 * a small popup to upload / change / remove the photo. The click never reaches the row (that one opens the side
 * panel). `onSave` returns false when the store refused (the toast says why). Without permission: just the picture.
 */
export function PhotoCell({ person, disabled, onSave, size }: { person: Person; disabled?: boolean; onSave: (photo: string | undefined, msg: string) => boolean; /** the avatar size class (a panel header uses a bigger one) */ size?: string }) {
  const [open, setOpen] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  if (disabled) return <PersonAvatar person={person} className={size} />
  const setPhoto = (photo: string | undefined, msg: string) => { if (onSave(photo, msg)) setOpen(false) }
  const item = "flex w-full items-center justify-start gap-2 rounded-lg px-2 py-1 text-left text-sm hover:bg-muted"
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<Button variant="ghost" size="inline" type="button" aria-label={`รูปของ ${nm(person.nickname)}`} title="คลิกเพื่อเปลี่ยนรูป" className="rounded-full focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none hover:ring-2 hover:ring-primary/30" />}>
          <PersonAvatar person={person} className={size} />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-44 gap-0 p-1">
          <p className="px-2 pb-1 text-xs text-muted-foreground">รูปของ {nm(person.nickname)}</p>
          <Button variant="ghost" size="inline" type="button" className={item} onClick={() => file.current?.click()}>
            {person.photo ? <><RefreshCwIcon className="size-4" />เปลี่ยนรูป</> : <><ImagePlusIcon className="size-4" />อัปโหลดรูป</>}
          </Button>
          {person.photo && (
            <Button variant="ghost" size="inline" type="button" className={cn(item, "text-danger")} onClick={() => setPhoto(undefined, "เอารูปออกแล้ว")}><Trash2Icon className="size-4" />เอารูปออก</Button>
          )}
          <Input ref={file} type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ""
            if (!f) return
            try { setPhoto(await slipDataUrl(f, 256), person.photo ? "เปลี่ยนรูปแล้ว" : "อัปโหลดรูปแล้ว") } catch { toast.error("อ่านรูปไม่ได้ — ลองไฟล์อื่น") }
          }} />
        </PopoverContent>
      </Popover>
    </div>
  )
}

/**
 * owner 2026-12-03 — the picture row at the top of a Create / Edit form (staff, student): the current picture (the cartoon while none is uploaded),
 * an upload / change button and "remove". Controlled — the form keeps `value` and saves it with the rest.
 */
export function PhotoField({ person, value, onChange }: { person: Person; value?: string; onChange: (photo: string | undefined) => void }) {
  const file = useRef<HTMLInputElement>(null)
  return (
    <div className="flex items-center gap-3">
      <PersonAvatar person={{ ...person, photo: value }} className="size-14" />
      <div className="flex flex-wrap gap-1.5">
        <Button type="button" variant="outline" size="s" onClick={() => file.current?.click()}>{value ? <><RefreshCwIcon /> เปลี่ยนรูป</> : <><ImagePlusIcon /> อัปโหลดรูป</>}</Button>
        {value && <Button type="button" variant="ghost" size="s" className="text-danger" onClick={() => onChange(undefined)}><Trash2Icon /> เอารูปออก</Button>}
      </div>
      <Input ref={file} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ""
        if (!f) return
        try { onChange(await slipDataUrl(f, 256)) } catch { toast.error("อ่านรูปไม่ได้ — ลองไฟล์อื่น") }
      }} />
    </div>
  )
}
