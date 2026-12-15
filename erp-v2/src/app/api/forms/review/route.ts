import { NextResponse } from "next/server"
import { reviewSubmission } from "@/server/form-store"

export async function POST(req: Request) {
  let body: { id?: string; status?: "approved" | "rejected"; sessionId?: string; studentId?: string; notice?: { text: string; sentBy: string; sentAt: string; delivered: boolean } }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ ok: false, error: "invalid json" }, { status: 400 })
  }
  if (!body.id || (body.status !== "approved" && body.status !== "rejected")) return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 })
  await reviewSubmission(body.id, body.status, { sessionId: body.sessionId, studentId: body.studentId, notice: body.notice })
  return NextResponse.json({ ok: true })
}
