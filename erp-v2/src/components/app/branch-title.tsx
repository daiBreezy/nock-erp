import { nm } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type B = { brand: "nockacademy" | "liclass"; code: string; name: string }

/** the brand's logo as a small thumb (owner 2026-12-08) — Nockacademy icon / Liclass "Li" */
export function BranchLogo({ brand, className }: { brand: B["brand"]; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a small brand logo from /public
  return <img src={brand === "liclass" ? "/brand/liclass-icon.svg" : "/brand/logo-icon.png"} alt={brand === "liclass" ? "Liclass" : "Nockacademy"} className={cn("size-10 shrink-0 object-contain", className)} />
}

/** "LIS・TL・ทองหล่อ" — brand and code in the text's own weight, the full branch name light and faded (the one way a branch is titled in lists) */
export function BranchTitle({ b, className }: { b: B; className?: string }) {
  return <span className={className}>{b.brand === "liclass" ? "LIS" : "NAS"}・{b.code}<span className="font-light text-muted-foreground">・{nm(b.name)}</span></span>
}
