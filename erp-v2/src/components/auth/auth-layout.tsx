"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { ZapIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { InfoTip } from "@/components/app/info-tip"
import { LanguageChip } from "@/components/app/app-shell"
import { useApplyThemePrefs } from "@/components/app/theme-settings"
import { useT } from "@/lib/i18n"

/**
 * The frame of every sign-in screen (owner 2026-12-23): the logo, a language switch, one column pinned to the TOP (never vertically centred — an error line or the workspace name appearing must not push the fields around) — no card, no sidebar.
 * `back` = a link above the title (a step back); `tip` = the prototype hint as an ⓘ beside the footer line.
 */
export function AuthLayout({ title, subtitle, back, footer, tip, cta, children }: { title: string; subtitle?: ReactNode; back?: { href: string; label: string }; footer?: ReactNode; /** the prototype hint — an ⓘ next to the footer line (not a grey paragraph at the bottom) */ tip?: ReactNode; /** the main button — pinned to the bottom of the screen on every sign-in page (a Button with form="auth-form") */ cta?: ReactNode; children: ReactNode }) {
  useApplyThemePrefs()
  const t = useT()
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background px-6 pt-6 pb-4">
      <header className="mx-auto flex w-full max-w-sm shrink-0 items-center justify-between pb-3">
        <Link href="/login" aria-label="Learno" className="flex h-10 items-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- brand logo, black on light / white on dark */}
          <img src="/brand/learno-logo-light.png" alt="Learno" className="h-7 w-auto dark:hidden" />
          {/* eslint-disable-next-line @next/next/no-img-element -- brand logo */}
          <img src="/brand/learno-logo-dark.png" alt="Learno" className="hidden h-7 w-auto dark:block" />
        </Link>
        {/* the same language dropdown as the menu's Filter (grey pill · chevron) */}
        <div className="flex"><LanguageChip filter short side="bottom" /></div>
      </header>
      {/* only this middle part scrolls (long forms) — the logo + language on top and the button at the bottom never move */}
      <div className="-mx-6 min-h-0 flex-1 overflow-y-auto px-6">
      <main className="mx-auto flex w-full max-w-sm flex-col justify-start pt-9 pb-6">
        {back && <Link href={back.href} className="mb-6 inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">‹ {t(back.label)}</Link>}
        <h1 className="text-2xl font-semibold">{t(title)}</h1>
        {subtitle && <p className="mt-2 text-base text-muted-foreground">{subtitle}</p>}
        <div className="mt-8 space-y-5">{children}</div>
      </main>
      </div>
      <div className="mx-auto w-full max-w-sm shrink-0 bg-background pt-3 pb-[max(env(safe-area-inset-bottom),0.5rem)]">
        {cta}
        {/* owner 2026-12-23: prototype shortcut on every sign-in / sign-up page — straight in, no email or password */}
        <Button size="m" nativeButton={false} render={<Link href="/" />} variant="tonal" className="mt-2 w-full text-base"><ZapIcon />{t("เข้าใช้เลย (ทดลอง)")}</Button>
        {(footer || tip) && <div className="mt-4 flex items-center justify-center gap-2 text-center text-base text-muted-foreground"><span>{footer}</span>{tip && <InfoTip text={tip} />}</div>}
      </div>
    </div>
  )
}
