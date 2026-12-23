import { RADIUS_MAX, RADIUS_MIN, RADIUS_RATIO, radiusFor } from "./sizes"

/**
 * Radius table (owner 2026-12-23): every corner radius the system uses, drawn as a card edge so the size can be judged by eye.
 * Rule: radius = short side × 22.37%, kept in 12–28px; all corners here are squircle (Corner Smoothing 1).
 */
const ROWS = [
  { name: "ต่ำสุด (min)", token: "RADIUS_MIN", px: RADIUS_MIN, short: null, use: "ขอบล่างของช่วงที่บีบ — ชิ้นเล็กไม่โค้งน้อยกว่านี้" },
  { name: "Card เตี้ย", token: "rounded-card-sm", px: 17, short: 74, use: "Kpi (สูง ~74px)" },
  { name: "Card", token: "rounded-card", px: 28, short: 223, use: "Card มาตรฐาน, dialog, sheet (สูงกว่า ~125px)" },
] as const

const SQ = { cornerShape: "squircle" } as React.CSSProperties

export function RadiusTable() {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        สูตร: รัศมี = ด้านสั้น × {(RADIUS_RATIO * 100).toFixed(2)}% · บีบให้อยู่ในช่วง {RADIUS_MIN}–{RADIUS_MAX}px · มุมทั้งหมดเป็น squircle
      </p>
      <div className="overflow-x-auto rounded-card-sm ring-1 ring-foreground/5">
        <table className="w-full min-w-[34rem] border-collapse text-sm">
          <thead>
            <tr className="h-10 bg-muted/50 text-left text-xs text-muted-foreground">
              <th className="px-4 font-medium">ตัวอย่างขอบ</th>
              <th className="px-4 font-medium">ชื่อ</th>
              <th className="px-4 text-right font-medium">รัศมี</th>
              <th className="px-4 text-right font-medium">ด้านสั้น</th>
              <th className="px-4 font-medium">ใช้กับ</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.name} className="border-t">
                <td className="px-4 py-3">
                  <div className="h-16 w-28 bg-card shadow-md ring-1 ring-foreground/10" style={{ ...SQ, borderRadius: r.px }} />
                </td>
                <td className="px-4">
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-muted-foreground">{r.token}</div>
                </td>
                <td className="px-4 text-right tabular-nums">{r.px}px</td>
                <td className="px-4 text-right tabular-nums text-muted-foreground">
                  {r.short ? `${r.short}px → ${radiusFor(r.short)}` : "—"}
                </td>
                <td className="px-4 text-muted-foreground">{r.use}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
