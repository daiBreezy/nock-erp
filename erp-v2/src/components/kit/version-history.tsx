"use client"

// ประวัติเวอร์ชัน (owner 2026-12-25): every Confirm Change is one version; pick any one to go back to it.
// Going back is saved as a new version, so the later ones stay in the list and can be brought back too (server/design-git.ts).
import { useState } from "react"
import { HistoryIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { fmtDateTime } from "@/domain/dates"
import { report } from "@/lib/feedback"

interface Version { id: string; n: number; at: string; subjects: string[]; restoreOf?: number }

const ask = async (body: object) => {
  const res = await fetch("/api/design-versions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null)
  const got = (await res?.json().catch(() => null)) as { error?: string; versions?: Version[]; git?: { note?: string } } | null
  return res?.ok ? { ok: true as const, got } : { ok: false as const, error: got?.error ?? "ติดต่อเครื่องที่รันโปรเจกต์ไม่ได้" }
}
/** "design(erp-v2): Confirm Change จาก /kit — button-h-s, primary" → "button-h-s, primary" */
const what = (v: Version) => v.restoreOf ? `กลับไปเวอร์ชัน ${v.restoreOf}` : v.subjects.map((s) => s.split(" — ").slice(1).join(" — ") || s).join(" · ")

export function VersionHistory() {
  const [open, setOpen] = useState(false)
  const [versions, setVersions] = useState<Version[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sure, setSure] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const load = async () => {
    setVersions(null); setError(null); setSure(null)
    const r = await ask({ list: true })
    if (r.ok) setVersions(r.got?.versions ?? []); else setError(r.error)
  }
  const restore = async (n: number) => {
    setBusy(true)
    const r = await ask({ restore: n })
    setBusy(false)
    const note = r.ok ? r.got?.git?.note : undefined
    if (!report(r.ok ? { ok: true, value: null, warnings: note ? [note] : [] } : r, `กลับไปเวอร์ชัน ${n} แล้ว (บันทึกเป็นเวอร์ชันใหม่)`)) return
    setOpen(false)
    // globals.css and component files changed under the page: start it again from the new code
    setTimeout(() => window.location.reload(), 800)
  }
  return (
    <>
      <Button variant="ghost" size="icon-s" aria-label="ประวัติเวอร์ชัน" title="ประวัติเวอร์ชัน" onClick={() => { setOpen(true); void load() }}><HistoryIcon /></Button>
      <Dialog open={open} onOpenChange={(o) => !o && !busy && setOpen(false)}>
        <DialogContent className="lg:max-w-2xl">
          <DialogHeader>
            <DialogTitle>ประวัติเวอร์ชัน</DialogTitle>
            <DialogDescription>กด Confirm Change หนึ่งครั้ง = หนึ่งเวอร์ชัน · กลับไปเวอร์ชันไหนก็ได้ ระบบจะบันทึกเป็นเวอร์ชันใหม่ เวอร์ชันหลังจากนั้นยังอยู่ครบ</DialogDescription>
          </DialogHeader>
          <div className="max-h-96 overflow-y-auto">
            {error ? <p className="text-sm text-danger">{error}</p>
              : !versions ? <p className="text-sm text-muted-foreground">กำลังโหลด…</p>
              : !versions.length ? <p className="text-sm text-muted-foreground">ยังไม่มีเวอร์ชัน · กด Confirm Change ครั้งแรกแล้วจะขึ้นที่นี่</p>
              : <ul className="divide-y">
                {versions.map((v, i) => (
                  <li key={v.id} className="grid min-h-14 grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2 text-sm">
                    <span className="font-semibold tabular-nums">{`เวอร์ชัน ${v.n}`}</span>
                    <span className="min-w-0"><span className="block truncate">{what(v)}</span><span className="block text-xs text-muted-foreground tabular-nums">{fmtDateTime(v.at)}</span></span>
                    {i === 0 ? <span className="text-xs text-muted-foreground">ที่ใช้อยู่</span>
                      : sure === v.n ? <span className="flex gap-2"><Button variant="outline" size="xs" onClick={() => setSure(null)} disabled={busy}>ยกเลิก</Button><Button size="xs" onClick={() => restore(v.n)} disabled={busy}>{busy ? "กำลังย้อน…" : "ยืนยัน"}</Button></span>
                      : <Button variant="outline" size="xs" onClick={() => setSure(v.n)} disabled={busy}>กลับไปเวอร์ชันนี้</Button>}
                  </li>
                ))}
              </ul>}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>ปิด</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
