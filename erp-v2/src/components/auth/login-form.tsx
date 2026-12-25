"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { CheckCircle2Icon } from "@/components/icons"
import { TipFacts } from "@/components/app/info-tip"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { useT } from "@/lib/i18n"
import { findWorkspace, initialOf, maskEmail, readAuth, saveAuth, validEmail } from "@/lib/auth-proto"
import { AuthLayout } from "./auth-layout"
import { PersonCard, WorkspaceCard } from "./workspace-card"
import { AuthField, CompanyCodeField, PasswordInput, inputClass } from "./fields"


/** the two ways in: this device knows you (company + person remembered → only the password) · or the full form */
export function LoginForm() {
  const saved = readAuth()
  const known = saved.remember && !!findWorkspace(saved.company) && validEmail(saved.email)
  const [switching, setSwitching] = useState(false)
  return known && !switching ? <WelcomeBack saved={saved} onSwitch={() => setSwitching(true)} /> : <FullLogin blank={switching} />
}

function useLoginTip() {
  const t = useT()
  return <TipFacts title={t("Prototype — ข้อมูลทดลอง")} rows={[{ label: t("รหัสบริษัท"), value: "NOCK · LICLASS" }, { label: t("อีเมล / รหัสผ่าน"), value: t("กรอกอะไรก็ได้") }, { label: "OTP", value: "123456" }, { label: t("หน้าคำเชิญ"), value: "/invite" }]} />
}

/** Welcome back: the company and the person are already known — the only thing left is the password */
function WelcomeBack({ saved, onSwitch }: { saved: ReturnType<typeof readAuth>; onSwitch: () => void }) {
  const t = useT()
  const router = useRouter()
  const tip = useLoginTip()
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!password) { setError("กรอกรหัสผ่าน"); return }
    setBusy(true)
    window.setTimeout(() => router.push("/"), 600)
  }
  return (
    <AuthLayout title="ยินดีต้อนรับกลับ" subtitle={t("ใส่รหัสผ่านเพื่อเข้าใช้งานต่อ")} tip={tip}
      cta={<Button size="m" type="submit" form="auth-form" disabled={busy} className="w-full text-base">{t(busy ? "กำลังตรวจสอบ…" : "ลงชื่อเข้าใช้")}</Button>}
      footer={<>{t("ไม่ใช่คุณ?")} <Button type="button" variant="link" size="inline" onClick={onSwitch} className="text-base font-medium">{t("เปลี่ยนบัญชี")}</Button></>}>
      <div className="space-y-3">
        <WorkspaceCard code={saved.company} />
        <PersonCard name={saved.name} email={maskEmail(saved.email)} initial={initialOf(saved.name, saved.email)} photo={saved.photo} />
      </div>
      <form id="auth-form" onSubmit={submit} noValidate>
        <AuthField label="รหัสผ่าน" error={error}>
          <PasswordInput value={password} onChange={(v) => { setPassword(v); setError(undefined) }} autoComplete="current-password" invalid={!!error} />
        </AuthField>
        <div className="flex justify-end">
          <Link href="/forgot-password" className="flex min-h-11 items-center pl-3 text-base font-medium text-primary hover:underline">{t("ลืมรหัสผ่าน?")}</Link>
        </div>
      </form>
    </AuthLayout>
  )
}

/** Sign in: company code + email + password + "remember me" (keeps who you are on this device) → home. Sign-up is by invitation only. */
function FullLogin({ blank }: { blank?: boolean }) {
  const t = useT()
  const router = useRouter()
  const justReset = useSearchParams().get("reset") === "1"
  const [company, setCompany] = useState(() => (blank ? "" : readAuth().company))
  const [email, setEmail] = useState(() => (blank ? "" : readAuth().email))
  const [password, setPassword] = useState("")
  const [remember, setRemember] = useState(() => (blank ? false : readAuth().remember))
  const tip = useLoginTip()
  const [errors, setErrors] = useState<{ company?: string; email?: string; password?: string }>({})
  const [busy, setBusy] = useState(false)
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const next = { company: findWorkspace(company) ? undefined : company.trim() ? "ไม่พบรหัสบริษัทนี้" : "กรอกรหัสบริษัท", email: validEmail(email) ? undefined : "กรอกอีเมลให้ถูกต้อง", password: password ? undefined : "กรอกรหัสผ่าน" }
    setErrors(next)
    if (next.company || next.email || next.password) return
    setBusy(true)
    window.setTimeout(() => { saveAuth({ remember, email: remember ? email.trim() : "", company: remember ? company.trim().toUpperCase() : "", name: remember ? readAuth().name : "" }); router.push("/") }, 600)
  }
  return (
    <AuthLayout tip={tip} cta={<Button size="m" type="submit" form="auth-form" disabled={busy} className="w-full text-base">{t(busy ? "กำลังตรวจสอบ…" : "ลงชื่อเข้าใช้")}</Button>} title="ลงชื่อเข้าใช้" subtitle={t("ยินดีต้อนรับกลับ — ใช้บัญชีพนักงานของคุณ")}
      footer={t("ได้รับอีเมลเชิญ? กดลิงก์ในอีเมลเพื่อเปิดใช้งาน")}>
      {justReset && (
        <p role="status" className="flex items-start gap-2 rounded-2xl bg-success-soft px-4 py-3 text-sm text-success-ink"><CheckCircle2Icon className="mt-0.5 size-4 shrink-0" />{t("ตั้งรหัสผ่านใหม่เรียบร้อย — ลงชื่อเข้าใช้ได้เลย")}</p>
      )}
      <form id="auth-form" onSubmit={submit} noValidate>
        <CompanyCodeField value={company} onChange={(v) => { setCompany(v); setErrors((e) => ({ ...e, company: undefined })) }} error={errors.company} />
        <AuthField label="อีเมล" error={errors.email}>
          <Input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErrors((x) => ({ ...x, email: undefined })) }} autoComplete="email" inputMode="email" placeholder="name@nockacademy.com" aria-invalid={!!errors.email} className={inputClass} />
        </AuthField>
        <AuthField label="รหัสผ่าน" error={errors.password}>
          <PasswordInput value={password} onChange={(v) => { setPassword(v); setErrors((x) => ({ ...x, password: undefined })) }} autoComplete="current-password" invalid={!!errors.password} />
        </AuthField>
        <div className="flex items-center justify-between gap-3 pt-1">
          <label className="flex min-h-11 items-center gap-3 text-base"><Checkbox checked={remember} onCheckedChange={(v) => setRemember(!!v)} className="size-5" />{t("จดจำฉันไว้ในอุปกรณ์นี้")}</label>
          <Link href="/forgot-password" className="flex min-h-11 shrink-0 items-center pl-3 text-base font-medium text-primary hover:underline">{t("ลืมรหัสผ่าน?")}</Link>
        </div>
      </form>
    </AuthLayout>
  )
}
