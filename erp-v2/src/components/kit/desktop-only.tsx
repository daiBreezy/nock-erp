"use client"

// /kit is for a computer only (owner 2026-12-24): a tablet or phone gets this note instead, and nothing of the page is built.
import type { ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/app/empty"
import { useIsDesktop } from "@/hooks/use-mobile"

export function DesktopOnly({ children }: { children: ReactNode }) {
  const desktop = useIsDesktop()
  const router = useRouter()
  if (desktop) return children
  return (
    <div className="grid min-h-[80dvh] place-items-center">
      <Empty text="หน้า Design System เปิดได้บนคอมพิวเตอร์เท่านั้น" action={<Button onClick={() => router.push("/")}>กลับ</Button>} />
    </div>
  )
}
