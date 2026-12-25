"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n"
import { validPassword } from "@/lib/auth-proto"
import { AuthLayout } from "./auth-layout"
import { AuthField, PasswordInput } from "./fields"

/** Set a new password (after the OTP) → back to sign in with a green "done" line */
export function ResetForm() {
  const t = useT()
  const router = useRouter()
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [busy, setBusy] = useState(false)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const next = { password: validPassword(password) ? undefined : "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษรและมีตัวเลข", confirm: confirm === password ? undefined : "รหัสผ่านไม่ตรงกัน" }
    setErrors(next)
    if (next.password || next.confirm) return
    setBusy(true)
    window.setTimeout(() => router.push("/login?reset=1"), 500)
  }
  return (
    <AuthLayout cta={<Button size="m" type="submit" form="auth-form" disabled={busy} className="w-full text-base">{t(busy ? "กำลังบันทึก…" : "บันทึกรหัสผ่านใหม่")}</Button>} title="ตั้งรหัสผ่านใหม่" subtitle={t("เลือกรหัสผ่านใหม่ที่คุณจำได้")}>
      <form id="auth-form" onSubmit={submit} noValidate>
        <AuthField label="รหัสผ่านใหม่" error={errors.password} hint={t("อย่างน้อย 8 ตัวอักษร และมีตัวเลข")}>
          <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" invalid={!!errors.password} />
                  </AuthField>
        <AuthField label="ยืนยันรหัสผ่าน" error={errors.confirm}>
          <PasswordInput value={confirm} placeholder={t("กรอกรหัสผ่านอีกครั้ง")} onChange={setConfirm} autoComplete="new-password" invalid={!!errors.confirm} />
        </AuthField>
      </form>
    </AuthLayout>
  )
}
