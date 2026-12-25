"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { useT } from "@/lib/i18n"
import { findWorkspace, validEmail, validPassword, validPhone } from "@/lib/auth-proto"
import { AuthLayout } from "./auth-layout"
import { AuthField, CompanyCodeField, PasswordInput, inputClass } from "./fields"

/** Sign up: name · email · phone · password (+ confirm) · accept the terms → OTP → home */
export function SignupForm() {
  const t = useT()
  const router = useRouter()
  const [f, setF] = useState({ company: "", name: "", email: "", phone: "", password: "", confirm: "" })
  const [terms, setTerms] = useState(false)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [busy, setBusy] = useState(false)
  const up = (k: keyof typeof f) => (v: string) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })) }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const next = {
      company: findWorkspace(f.company) ? undefined : f.company.trim() ? "ไม่พบรหัสบริษัทนี้" : "กรอกรหัสบริษัท",
      name: f.name.trim() ? undefined : "กรอกชื่อ-นามสกุล",
      email: validEmail(f.email) ? undefined : "กรอกอีเมลให้ถูกต้อง",
      phone: validPhone(f.phone) ? undefined : "เบอร์โทรไม่ถูกต้อง",
      password: validPassword(f.password) ? undefined : "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษรและมีตัวเลข",
      confirm: f.confirm === f.password ? undefined : "รหัสผ่านไม่ตรงกัน",
      terms: terms ? undefined : "ต้องยอมรับข้อกำหนดก่อนสมัคร",
    }
    setErrors(next)
    if (Object.values(next).some(Boolean)) return
    setBusy(true)
    window.setTimeout(() => router.push(`/verify?purpose=signup&email=${encodeURIComponent(f.email.trim())}`), 500)
  }
  return (
    <AuthLayout cta={<Button size="m" type="submit" form="auth-form" disabled={busy} className="w-full text-base">{t(busy ? "กำลังส่งรหัส…" : "ต่อไป")}</Button>} title="สร้างบัญชีพนักงาน" subtitle={t("กรอกข้อมูลของคุณ แล้วเรายืนยันอีเมลด้วยรหัส OTP")}
      footer={<>{t("มีบัญชีอยู่แล้ว?")} <Link href="/login" className="font-medium text-primary hover:underline">{t("ลงชื่อเข้าใช้")}</Link></>}>
      <form id="auth-form" onSubmit={submit} noValidate>
        <CompanyCodeField value={f.company} onChange={up("company")} error={errors.company} />
        <AuthField label="ชื่อ-นามสกุล" error={errors.name}>
          <Input value={f.name} onChange={(e) => up("name")(e.target.value)} autoComplete="name" placeholder={t("ชื่อ นามสกุล")} aria-invalid={!!errors.name} className={inputClass} />
        </AuthField>
        <AuthField label="อีเมล" error={errors.email}>
          <Input type="email" value={f.email} onChange={(e) => up("email")(e.target.value)} autoComplete="email" inputMode="email" placeholder="name@nockacademy.com" aria-invalid={!!errors.email} className={inputClass} />
        </AuthField>
        <AuthField label="เบอร์โทร" error={errors.phone}>
          <Input type="tel" value={f.phone} onChange={(e) => up("phone")(e.target.value)} autoComplete="tel" inputMode="tel" placeholder="08x-xxx-xxxx" aria-invalid={!!errors.phone} className={inputClass} />
        </AuthField>
        <AuthField label="รหัสผ่าน" error={errors.password} hint={t("อย่างน้อย 8 ตัวอักษร และมีตัวเลข")}>
          <PasswordInput value={f.password} onChange={up("password")} autoComplete="new-password" invalid={!!errors.password} />
                  </AuthField>
        <AuthField label="ยืนยันรหัสผ่าน" error={errors.confirm}>
          <PasswordInput value={f.confirm} placeholder={t("กรอกรหัสผ่านอีกครั้ง")} onChange={up("confirm")} autoComplete="new-password" invalid={!!errors.confirm} />
        </AuthField>
        <div>
          <label className="flex min-h-11 items-start gap-3 text-base"><Checkbox checked={terms} onCheckedChange={(v) => { setTerms(!!v); setErrors((e) => ({ ...e, terms: undefined })) }} size="s" className="mt-0.5" aria-invalid={!!errors.terms} />{t("ฉันยอมรับข้อกำหนดการใช้งานและนโยบายความเป็นส่วนตัว")}</label>
          <p role={errors.terms ? "alert" : undefined} className="min-h-5 text-sm text-danger">{errors.terms ? t(errors.terms) : ""}</p>
        </div>
      </form>
    </AuthLayout>
  )
}
