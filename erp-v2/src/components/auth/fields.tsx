"use client"

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react"
import { EyeIcon, EyeOffIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useT } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { OTP_LENGTH, findWorkspace } from "@/lib/auth-proto"

/** label + control + ONE fixed-height line under it (the red error, else the hint) — always there, so nothing below it jumps when it fills in */
export function AuthField({ label, error, hint, hintTone, children }: { label: string; error?: string; hint?: React.ReactNode; hintTone?: "success"; children: React.ReactNode }) {
  const t = useT()
  return (
    <div className="space-y-2">
      <Label className="text-sm">{t(label)}</Label>
      {children}
      <p role={error ? "alert" : undefined} className={cn("-mt-1 min-h-7 pb-2 text-sm", error ? "text-danger" : hintTone === "success" ? "text-success-ink" : "text-muted-foreground")}>{error ? t(error) : hint}</p>
    </div>
  )
}

export const inputClass = "h-12 rounded-full text-base"

/** password with a show / hide eye */
export function PasswordInput({ value, onChange, invalid, autoComplete, placeholder }: { value: string; onChange: (v: string) => void; invalid?: boolean; autoComplete?: string; placeholder?: string }) {
  const t = useT()
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <Input type={shown ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} autoComplete={autoComplete} placeholder={placeholder ?? t("กรอกรหัสผ่าน")} className={cn(inputClass, "pr-14")} />
      <Button type="button" variant="ghost" size="icon-s" aria-label={t(shown ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน")} aria-pressed={shown} onClick={() => setShown((s) => !s)} className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground">
        {shown ? <EyeOffIcon /> : <EyeIcon />}
      </Button>
    </div>
  )
}

/** the OTP: six boxes — type, paste, or backspace through them; fires `onComplete` when the sixth digit lands */
export function OtpInput({ value, onChange, invalid, onComplete }: { value: string; onChange: (v: string) => void; invalid?: boolean; onComplete?: (v: string) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const t = useT()
  // the latest value, kept in a ref so two digits typed faster than a render do not overwrite each other
  const cur = useRef(value)
  useEffect(() => { cur.current = value }, [value])
  const set = (next: string) => { const v = next.replace(/\D/g, "").slice(0, OTP_LENGTH); cur.current = v; onChange(v); if (v.length === OTP_LENGTH) onComplete?.(v); return v }
  const focus = (i: number) => refs.current[Math.max(0, Math.min(OTP_LENGTH - 1, i))]?.focus()
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !cur.current[i] && i > 0) { e.preventDefault(); set(cur.current.slice(0, i - 1)); focus(i - 1) }
    if (e.key === "ArrowLeft") focus(i - 1)
    if (e.key === "ArrowRight") focus(i + 1)
  }
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => { e.preventDefault(); const v = set(e.clipboardData.getData("text")); focus(v.length) }
  return (
    <div className="flex justify-between gap-2" role="group" aria-label={t("รหัส OTP")}>
      {Array.from({ length: OTP_LENGTH }, (_, i) => (
        <Input key={i} ref={(el) => { refs.current[i] = el }} value={value[i] ?? ""} inputMode="numeric" pattern="\d*" autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`${t("หลักที่")} ${i + 1}`} aria-invalid={invalid}
          onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); const c = cur.current; if (!d) { set(c.slice(0, i)); return }
            // several digits at once (SMS / keyboard auto-fill, fast typing) → spread them over the boxes from here; one digit over a filled box → replace it
            const add = c[i] ? d[d.length - 1] : d; const v = set(c.slice(0, i) + add + c.slice(i + add.length)); focus(Math.min(i + add.length, v.length)) }}
          onKeyDown={(e) => onKey(i, e)} onPaste={onPaste} onFocus={(e) => e.currentTarget.select()}
          className={cn("h-14 rounded-2xl px-0 text-center text-xl font-semibold tabular-nums", invalid && "border-danger bg-danger/5")} />
      ))}
    </div>
  )
}

/** the company code → the workspace it opens (shows its name under the box once the code is right) */
export function CompanyCodeField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const t = useT()
  const ws = findWorkspace(value)
  return (
    <AuthField label="รหัสบริษัท (Company Code)" error={error} hint={ws ? `${t("เข้าสู่ Workspace")}: ${ws.name}` : undefined} hintTone="success">
      <Input value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="organization" placeholder="NOCK / LICLASS" aria-invalid={!!error} className={cn(inputClass, "uppercase placeholder:normal-case")} />
    </AuthField>
  )
}
