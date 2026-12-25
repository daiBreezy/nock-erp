"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useT } from "@/lib/i18n"
import { validEmail } from "@/lib/auth-proto"
import { AuthLayout } from "./auth-layout"
import { AuthField, inputClass } from "./fields"

/** Forgot password: the email → an OTP → a new password */
export function ForgotForm() {
  const t = useT()
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!validEmail(email)) { setError("กรอกอีเมลให้ถูกต้อง"); return }
    setError(undefined); setBusy(true)
    window.setTimeout(() => router.push(`/verify?purpose=reset&email=${encodeURIComponent(email.trim())}`), 500)
  }
  return (
    <AuthLayout cta={<Button size="m" type="submit" form="auth-form" disabled={busy} className="w-full text-base">{t(busy ? "กำลังส่งรหัส…" : "ส่งรหัส OTP")}</Button>} title="ลืมรหัสผ่าน" back={{ href: "/login", label: "กลับไปลงชื่อเข้าใช้" }} subtitle={t("ใส่อีเมลที่ใช้สมัคร เราจะส่งรหัส OTP ไปให้เพื่อตั้งรหัสผ่านใหม่")}>
      <form id="auth-form" onSubmit={submit} noValidate>
        <AuthField label="อีเมล" error={error}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" placeholder="name@nockacademy.com" aria-invalid={!!error} className={inputClass} />
        </AuthField>
      </form>
    </AuthLayout>
  )
}
