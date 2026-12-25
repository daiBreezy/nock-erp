"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { LinkIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { useT } from "@/lib/i18n"
import { DEMO_INVITE } from "@/data/auth-demo"
import { findWorkspace, initialOf, saveAuth, validPassword, validPhone } from "@/lib/auth-proto"
import { AuthLayout } from "./auth-layout"
import { AuthField, PasswordInput, inputClass } from "./fields"
import { PersonCard, WorkspaceCard } from "./workspace-card"

/**
 * The page an invitation email opens (owner 2026-12-23). The Admin already gave the company, the email and the name, so the
 * person only chooses a password: no company code, no OTP (opening the emailed link already proved the email is theirs).
 */
export function InviteForm() {
  const params = useSearchParams()
  const expired = params.get("state") === "expired"
  const invite = { ...DEMO_INVITE, company: params.get("company") ?? DEMO_INVITE.company, email: params.get("email") ?? DEMO_INVITE.email, name: params.get("name") ?? DEMO_INVITE.name }
  return expired || !findWorkspace(invite.company) ? <DeadLink /> : <Activate invite={invite} />
}

function DeadLink() {
  const t = useT()
  return (
    <AuthLayout title="ลิงก์เชิญนี้ใช้ไม่ได้แล้ว" subtitle={t("ลิงก์หมดอายุหรือถูกใช้ไปแล้ว — ขอให้ Admin ส่งคำเชิญใหม่ให้คุณ")}
      cta={<Button size="m" nativeButton={false} render={<Link href="/login" />} className="w-full text-base">{t("ไปหน้าลงชื่อเข้าใช้")}</Button>}>
      <div className="grid place-items-center py-6 text-muted-foreground"><LinkIcon className="size-12" /></div>
    </AuthLayout>
  )
}

function Activate({ invite }: { invite: typeof DEMO_INVITE }) {
  const t = useT()
  const router = useRouter()
  const [name, setName] = useState(invite.name)
  const [phone, setPhone] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [terms, setTerms] = useState(false)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [busy, setBusy] = useState(false)
  const clear = (k: string) => setErrors((e) => ({ ...e, [k]: undefined }))
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const next = {
      name: name.trim() ? undefined : "กรอกชื่อ-นามสกุล",
      phone: !phone.trim() || validPhone(phone) ? undefined : "เบอร์โทรไม่ถูกต้อง",
      password: validPassword(password) ? undefined : "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษรและมีตัวเลข",
      confirm: confirm === password ? undefined : "รหัสผ่านไม่ตรงกัน",
      terms: terms ? undefined : "ต้องยอมรับข้อกำหนดก่อนเปิดใช้งาน",
    }
    setErrors(next)
    if (Object.values(next).some(Boolean)) return
    setBusy(true)
    // from now on this device opens straight to "welcome back" (company + person known, only the password left)
    window.setTimeout(() => { saveAuth({ remember: true, email: invite.email, company: invite.company, name: name.trim() }); router.push("/") }, 600)
  }
  return (
    <AuthLayout title="ยินดีต้อนรับ" subtitle={t("{0} เชิญคุณเข้าใช้งาน — ตั้งรหัสผ่านเพื่อเริ่มต้น", [invite.invitedBy])}
      cta={<Button size="m" type="submit" form="auth-form" disabled={busy} className="w-full text-base">{t(busy ? "กำลังเปิดใช้งาน…" : "เปิดใช้งานบัญชี")}</Button>}>
      <div className="space-y-3">
        <WorkspaceCard code={invite.company} />
        <PersonCard name="" email={invite.email} initial={initialOf(name, invite.email)} />
      </div>
      <form id="auth-form" onSubmit={submit} noValidate>
        <AuthField label="ชื่อ-นามสกุล" error={errors.name}>
          <Input value={name} onChange={(e) => { setName(e.target.value); clear("name") }} autoComplete="name" placeholder={t("ชื่อ นามสกุล")} aria-invalid={!!errors.name} className={inputClass} />
        </AuthField>
        <AuthField label="เบอร์โทร (ไม่บังคับ)" error={errors.phone}>
          <Input type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); clear("phone") }} autoComplete="tel" inputMode="tel" placeholder="08x-xxx-xxxx" aria-invalid={!!errors.phone} className={inputClass} />
        </AuthField>
        <AuthField label="ตั้งรหัสผ่าน" error={errors.password} hint={t("อย่างน้อย 8 ตัวอักษร และมีตัวเลข")}>
          <PasswordInput value={password} onChange={(v) => { setPassword(v); clear("password") }} autoComplete="new-password" invalid={!!errors.password} />
        </AuthField>
        <AuthField label="ยืนยันรหัสผ่าน" error={errors.confirm}>
          <PasswordInput value={confirm} placeholder={t("กรอกรหัสผ่านอีกครั้ง")} onChange={(v) => { setConfirm(v); clear("confirm") }} autoComplete="new-password" invalid={!!errors.confirm} />
        </AuthField>
        <div>
          <label className="flex min-h-11 items-start gap-3 text-base"><Checkbox checked={terms} onCheckedChange={(v) => { setTerms(!!v); clear("terms") }} size="s" className="mt-0.5" aria-invalid={!!errors.terms} />{t("ฉันยอมรับข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัว")}</label>
          <p role={errors.terms ? "alert" : undefined} className="min-h-5 text-sm text-danger">{errors.terms ? t(errors.terms) : ""}</p>
        </div>
      </form>
    </AuthLayout>
  )
}
