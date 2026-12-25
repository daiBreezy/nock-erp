"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { useT } from "@/lib/i18n"
import { DEMO_OTP, OTP_LENGTH, RESEND_SECONDS, maskEmail } from "@/lib/auth-proto"
import { AuthLayout } from "./auth-layout"
import { OtpInput } from "./fields"

/** OTP: six digits sent to the email (prototype: 123456) · resend after 30 s · sign up → home, forgot password → set a new one */
export function VerifyForm() {
  const t = useT()
  const router = useRouter()
  const params = useSearchParams()
  const email = params.get("email") ?? ""
  const reset = params.get("purpose") === "reset"
  const [code, setCode] = useState("")
  const [wrong, setWrong] = useState(false)
  const [busy, setBusy] = useState(false)
  const [left, setLeft] = useState(RESEND_SECONDS)
  const [sent, setSent] = useState(false)
  useEffect(() => {
    if (left <= 0) return
    const id = window.setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => window.clearTimeout(id)
  }, [left])
  const check = (v: string) => {
    if (v.length < OTP_LENGTH) { setWrong(true); return }
    if (v !== DEMO_OTP) { setWrong(true); return }
    setWrong(false); setBusy(true)
    window.setTimeout(() => router.push(reset ? `/reset-password?email=${encodeURIComponent(email)}` : "/"), 500)
  }
  const resend = () => { setCode(""); setWrong(false); setSent(true); setLeft(RESEND_SECONDS) }
  return (
    <AuthLayout cta={<Button size="m" type="submit" form="auth-form" disabled={busy} className="w-full text-base">{t(busy ? "กำลังตรวจสอบ…" : "ยืนยัน")}</Button>} title="ยืนยันรหัส OTP" back={{ href: reset ? "/forgot-password" : "/signup", label: "กลับ" }}
      subtitle={t("เราส่งรหัส 6 หลักไปที่ {0}", [maskEmail(email) || "—"])}>
      <form id="auth-form" onSubmit={(e) => { e.preventDefault(); check(code) }} className="space-y-5">
        <OtpInput value={code} onChange={(v) => { setCode(v); setWrong(false); if (v.length < OTP_LENGTH) setSent(false) }} invalid={wrong} onComplete={check} />
        {wrong && <p role="alert" className="text-sm text-danger">{t("รหัสไม่ถูกต้อง ลองอีกครั้ง")}</p>}
        {sent && !wrong && <p role="status" className="text-sm text-success-ink">{t("ส่งรหัสใหม่แล้ว")}</p>}
      </form>
      <p className="text-center text-base text-muted-foreground">
        {t("ไม่ได้รับรหัส?")}{" "}
        {left > 0
          ? <span className="tabular-nums">{t("ส่งอีกครั้งได้ใน {0} วิ", [left])}</span>
          : <Button type="button" variant="link" size="inline" onClick={resend} className="text-base font-medium">{t("ส่งรหัสอีกครั้ง")}</Button>}
      </p>
    </AuthLayout>
  )
}
