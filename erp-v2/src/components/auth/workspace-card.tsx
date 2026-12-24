"use client"

import { findWorkspace } from "@/lib/auth-proto"
import { useT } from "@/lib/i18n"

/** "which company am I in" — a framed row: the brand icon + the workspace name. Used where the code is already known (invitation · welcome back). */
export function WorkspaceCard({ code }: { code: string }) {
  const t = useT()
  const ws = findWorkspace(code)
  if (!ws) return null
  const icon = ws.code === "LICLASS" ? "/brand/liclass-icon.svg" : "/brand/logo-icon.png"
  return (
    <div className="flex min-h-16 items-center gap-3 rounded-2xl border border-border px-3">
      {/* eslint-disable-next-line @next/next/no-img-element -- brand icon */}
      <img src={icon} alt="" className="size-10 shrink-0 rounded-xl object-contain" />
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{t("Workspace")}</p>
        <p className="truncate text-base font-semibold">{ws.name}</p>
      </div>
    </div>
  )
}

/** the person: their picture (else an initial in a circle) + name + (masked) email */
export function PersonCard({ name, email, initial, photo }: { name: string; email: string; initial: string; photo?: string }) {
  return (
    <div className="flex min-h-16 items-center gap-3 rounded-2xl border border-border px-3">
      {photo
        // eslint-disable-next-line @next/next/no-img-element -- a data URL / a file in /public
        ? <img src={photo} alt={name} className="size-10 shrink-0 rounded-full object-cover" />
        : <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-base font-semibold text-primary">{initial}</span>}
      <div className="min-w-0">
        {name && <p className="truncate text-base font-semibold">{name}</p>}
        <p className="truncate text-sm text-muted-foreground">{email}</p>
      </div>
    </div>
  )
}
