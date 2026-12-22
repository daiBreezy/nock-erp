import { cn } from "@/lib/utils"

/** a calendar page with TODAY's date number inside (1–31), no divider line so the number can be big — the "back to today" icon (owner 2026-12-22; lucide only has the "1" one) */
export function TodayIcon({ day, className }: { day: number; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={cn("size-[18px]", className)} aria-hidden>
      <path d="M8 2v4" /><path d="M16 2v4" />
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <text x="12" y="18.2" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="currentColor" stroke="none" style={{ fontFamily: "inherit" }}>{day}</text>
    </svg>
  )
}
