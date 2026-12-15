// owner 2026-12-09: Visualize — the school seen from above, laid out like the Calendar day board:
// a column per teacher, time running down, a room per class whose HEIGHT is the length of the class. Every student an avatar.
// Pure geometry. No UI here (components/visualize/room-top.tsx draws it).

/** pixels of board height for one hour — a 1-hour room is this tall */
export const HOUR_PX = 200
/** width of one teacher's column */
export const LANE_PX = 308

export interface Span { id: string; startMin: number; endMin: number }

/** classes of one teacher that overlap in time stand side by side: { col, cols } per id (same idea as the calendar's day board) */
export function packLane(list: Span[]): Map<string, { col: number; cols: number }> {
  const sorted = [...list].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin)
  const colEnds: number[] = []
  const pos = new Map<string, { col: number; cols: number }>()
  let group: string[] = [], groupEnd = -1
  const flush = () => {
    const n = Math.max(1, ...group.map((id) => pos.get(id)!.col + 1))
    group.forEach((id) => (pos.get(id)!.cols = n))
    group = []; colEnds.length = 0
  }
  for (const s of sorted) {
    if (s.startMin >= groupEnd && group.length) flush()
    let c = colEnds.findIndex((e) => e <= s.startMin)
    if (c === -1) { colEnds.push(s.endMin); c = colEnds.length - 1 } else colEnds[c] = s.endMin
    pos.set(s.id, { col: c, cols: 1 })
    group.push(s.id)
    groupEnd = Math.max(groupEnd, s.endMin)
  }
  if (group.length) flush()
  return pos
}

export interface RoomPlan {
  /** the back-wall band at the top (windows + board); 0 = none (a short class has no room for it) */
  wallH: number
  teacherDesk: boolean
  seats: { x: number; y: number }[]
  /** students that did not fit — shown as "+N" */
  extra: number
  /** the rug under the desks: top y */
  rugTop: number
}

const CELL_W = 56, CELL_H = 54

/** what a room of `w × h` pixels holds: how the wall, the teacher's desk and the students' desks are laid out (taller room = more rows, wider = more columns) */
export function planRoom(n: number, w: number, h: number): RoomPlan {
  const wallH = h >= 150 ? 34 : h >= 90 ? 20 : 0
  const teacherDesk = h >= 150
  const top = wallH + (teacherDesk ? 40 : 6)
  const availH = Math.max(CELL_H, h - top - 6)
  const maxCols = Math.max(1, Math.floor((w - 12) / CELL_W))
  const rowsAllowed = Math.max(1, Math.floor(availH / CELL_H))
  const cap = rowsAllowed * maxCols
  const shown = n > cap ? cap - 1 : n
  const extra = n - shown
  const cols = Math.min(maxCols, Math.max(Math.ceil(shown / rowsAllowed), shown <= 3 ? shown : Math.ceil(shown / 2)), Math.max(shown, 1))
  const rows = Math.ceil(shown / cols) || 0
  const rowGap = rows > 1 ? Math.min(CELL_H * 1.4, (availH - CELL_H) / (rows - 1)) : 0
  const y0 = top + (availH - (CELL_H + rowGap * Math.max(0, rows - 1))) / 2
  const seats: { x: number; y: number }[] = []
  for (let i = 0; i < shown; i++) {
    const row = Math.floor(i / cols)
    const inRow = row === rows - 1 ? shown - row * cols : cols
    const col = i - row * cols
    const step = Math.min(CELL_W * 1.3, (w - 12) / Math.max(1, inRow))
    seats.push({ x: w / 2 + (col - (inRow - 1) / 2) * step, y: y0 + row * rowGap })
  }
  return { wallH, teacherDesk, seats, extra, rugTop: top - 4 }
}

/** the board's time span: the day's classes padded to whole hours (never less than 2 hours, so an empty day still shows a board) */
export function dayRange(sessions: { startMin: number; endMin: number }[]): { from: number; to: number } {
  if (!sessions.length) return { from: 9 * 60, to: 18 * 60 }
  const from = Math.max(0, Math.floor(Math.min(...sessions.map((s) => s.startMin)) / 60) * 60)
  const to = Math.min(24 * 60, Math.max(from + 120, Math.ceil(Math.max(...sessions.map((s) => s.endMin)) / 60) * 60))
  return { from, to }
}
