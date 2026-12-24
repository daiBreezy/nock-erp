import { NextResponse } from "next/server"

/** the Design System's files are written only on this Mac while developing; the shared demo and other devices can look, never write */
export function onlyHere(req: Request) {
  const host = req.headers.get("host") ?? ""
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
  return process.env.NODE_ENV === "development" && local && req.headers.get("origin") === `http://${host}`
    ? null : NextResponse.json({ error: "บันทึกได้เฉพาะบนเครื่องที่รันโปรเจกต์นี้ (localhost)" }, { status: 403 })
}
