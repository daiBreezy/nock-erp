import { forwardRef } from "react"
// eslint-disable-next-line no-restricted-imports -- types of the library itself
import type { LucideIcon, LucideProps } from "lucide-react"

/** a Lucide icon that also carries its Material Symbol: a letter of our own small font, drawn in the same 24 × 24 box, so size and colour classes work on both */
export function withSymbol(Icon: LucideIcon, name: string, char: string): LucideIcon {
  const Both = forwardRef<SVGSVGElement, LucideProps>(function Both({ children, ...props }, ref) {
    // Lucide hides an icon from screen readers only while it has nothing inside
    const silent = !children && !Object.keys(props).some((k) => k.startsWith("aria-") || k === "role" || k === "title")
    return <Icon ref={ref} {...(silent ? { "aria-hidden": true } : {})} {...props}>{[<text key="symbol" data-symbol={name} x="0" y="24" fontSize="24" fill="currentColor" stroke="none">{char}</text>, children]}</Icon>
  })
  Both.displayName = Icon.displayName
  Object.assign(Both, { isIcon: true }) // Button narrows the side an icon stands on (owner 2026-12-25)
  return Both as LucideIcon
}
