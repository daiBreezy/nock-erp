"use client"

import { planRoom } from "@/domain/rules/visualize"

// owner 2026-12-09: a classroom seen from above (top-down, pixel-art feel). Same room every time: back wall with windows + board,
// teacher's desk, a desk + avatar per student on a rug in the subject's colour. Its HEIGHT is set by the caller (= the length of the class).

export type RoomState = "upcoming" | "live" | "ended"
export interface SceneRoom {
  id: string
  name: string
  subject: string
  /** the subject's colour (hex) — the rug and the board's writing */
  color: string
  time: string
  state: RoomState
  /** `note` = the student's Calendar note for this class (shown as a speech bubble) */
  students: { id: string; src: string; note?: string }[]
  teacher: { src: string } | null
  /** pre-translated: "5 คน" */
  count: string
}

/** drawn ONCE per page: the floor planks + the round avatar mask every room refers to */
export function RoomDefs() {
  return (
    <svg width={0} height={0} className="absolute" aria-hidden>
      <defs>
        <pattern id="vz-plank" width={48} height={24} patternUnits="userSpaceOnUse">
          <rect width={48} height={24} fill="#dcbd8f" />
          <rect x={24} width={24} height={12} fill="#d5b583" />
          <rect y={12} width={24} height={12} fill="#e2c597" />
          <path d="M0 12H48M0 0H48M0 0V12M24 12V24" stroke="#c4a06c" strokeWidth={1} fill="none" />
        </pattern>
        <clipPath id="vz-round" clipPathUnits="objectBoundingBox"><circle cx={0.5} cy={0.5} r={0.5} /></clipPath>
      </defs>
    </svg>
  )
}

const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

export function RoomTop({ room, w, h }: { room: SceneRoom; w: number; h: number }) {
  const plan = planRoom(room.students.length, w, h)
  const dim = room.state === "live" ? 1 : room.state === "upcoming" ? 0.7 : 0.55
  const wall = plan.wallH
  const face = (src: string, cx: number, cy: number, r: number) => (
    <g>
      <circle cx={cx} cy={cy} r={r + 1.5} fill="#fff" />
      {/* svg <image>: a data URL */}
      <image href={src} x={cx - r} y={cy - r} width={r * 2} height={r * 2} clipPath="url(#vz-round)" preserveAspectRatio="xMidYMid slice" />
    </g>
  )
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block" shapeRendering="geometricPrecision" aria-hidden>
      <g style={{ filter: room.state === "ended" ? "grayscale(0.55)" : undefined }}>
        {/* room shell + floor */}
        <rect width={w} height={h} rx={8} fill="#efe6d2" />
        <rect x={4} y={Math.max(wall, 4)} width={w - 8} height={h - Math.max(wall, 4) - 4} fill="url(#vz-plank)" />
        {wall > 0 && <>
          <rect x={4} y={wall - 3} width={w - 8} height={3} fill="#b99d6b" />
          {/* windows */}
          {[0.07, 0.73].map((f) => (
            <g key={f}>
              <rect x={w * f} y={5} width={w * 0.2} height={wall - 12} fill="#8cc8ec" stroke="#f7f1e2" strokeWidth={2} />
              <path d={`M${w * f + w * 0.1} 5V${wall - 7}`} stroke="#f7f1e2" strokeWidth={1.5} />
            </g>
          ))}
          {/* the board: the subject written on it */}
          <rect x={w * 0.33} y={4} width={w * 0.34} height={wall - 9} rx={2} fill="#f8f8f3" stroke="#8d6b43" strokeWidth={2} />
          <text x={w / 2} y={wall / 2 + 2} textAnchor="middle" fontSize={wall > 24 ? 13 : 10} fontWeight={700} fill={room.color}>{cut(room.subject, 12)}</text>
        </>}
        {/* rug under the desks */}
        <rect x={10} y={plan.rugTop} width={w - 20} height={h - plan.rugTop - 10} rx={8} fill={room.color} fillOpacity={0.16} />
        {/* the teacher at the front */}
        {plan.teacherDesk && <>
          <rect x={w / 2 - 40} y={wall + 10} width={80} height={20} rx={2} fill="#a8713f" stroke="#7a4d26" strokeWidth={1.5} />
          <rect x={w / 2 - 14} y={wall + 14} width={28} height={9} rx={1} fill="#334155" />
          {room.teacher ? face(room.teacher.src, w / 2 - 58, wall + 22, 14) : null}
          <rect x={w - 26} y={wall + 6} width={14} height={14} rx={7} fill="#4c9a4a" />
          <rect x={w - 22} y={wall + 18} width={6} height={5} fill="#8a5a33" />
        </>}
        {/* the students */}
        {plan.seats.map((s, i) => (
          <g key={room.students[i].id} opacity={dim}>
            <rect x={s.x - 22} y={s.y} width={44} height={20} rx={2} fill="#c58b52" stroke="#8e5d30" strokeWidth={1.5} />
            <rect x={s.x - 8} y={s.y + 4} width={16} height={11} rx={1} fill="#f5f1e6" />
            <rect x={s.x - 13} y={s.y + 24} width={26} height={16} rx={4} fill="#6b7a8f" />
            {face(room.students[i].src, s.x, s.y + 29, 12)}
          </g>
        ))}
        {plan.extra > 0 && (
          <g><circle cx={w - 22} cy={h - 22} r={13} fill="#111827" /><text x={w - 22} y={h - 18} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">+{plan.extra}</text></g>
        )}
        {/* not started / finished: a veil over the room */}
        {room.state !== "live" && <rect width={w} height={h} rx={8} fill="#1f2937" fillOpacity={room.state === "ended" ? 0.16 : 0.06} />}
        {/* a student with a Note: a speech bubble over their desk */}
        {plan.seats.map((s, i) => {
          const note = room.students[i].note
          if (!note) return null
          const text = cut(note, 22)
          const bw = Math.min(w - 8, 14 + text.length * 6.4), bh = 20
          const bx = Math.max(4, Math.min(w - 4 - bw, s.x - bw / 2)), by = Math.max(2, s.y - bh - 6)
          const tx = Math.max(bx + 8, Math.min(bx + bw - 8, s.x))
          return (
            <g key={`n-${room.students[i].id}`}>
              <title>{note}</title>
              <path d={`M${bx + 6} ${by}H${bx + bw - 6}Q${bx + bw} ${by} ${bx + bw} ${by + 6}V${by + bh - 6}Q${bx + bw} ${by + bh} ${bx + bw - 6} ${by + bh}H${tx + 5}L${tx} ${by + bh + 6}L${tx - 5} ${by + bh}H${bx + 6}Q${bx} ${by + bh} ${bx} ${by + bh - 6}V${by + 6}Q${bx} ${by} ${bx + 6} ${by}Z`} fill="#fffdf4" stroke="#8d6b43" strokeWidth={1.2} />
              <text x={bx + bw / 2} y={by + 14} textAnchor="middle" fontSize={10.5} fill="#3b2f1e">{text}</text>
            </g>
          )
        })}
        <rect x={1} y={1} width={w - 2} height={h - 2} rx={8} fill="none" stroke={room.state === "live" ? "#34d399" : "#a8967a"} strokeWidth={room.state === "live" ? 3 : 2} />
      </g>
    </svg>
  )
}
