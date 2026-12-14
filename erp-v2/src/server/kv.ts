import { promises as fs } from "fs"
import path from "path"

/**
 * Shared storage for the prototype's server JSON (owner 2026-12-14: LINE must stay open without the office Mac's
 * tunnel). On Vercel every serverless instance has its own /tmp that is wiped on redeploy, so tokens/inbox vanish
 * or differ between instances. When an Upstash/Vercel-KV Redis is attached (KV_REST_API_URL / UPSTASH_REDIS_REST_URL)
 * the JSON files are kept there instead — one copy every instance sees. Without it (local) it is the plain file.
 * The real system keeps this in Dev's database.
 */
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN

export const sharedStore = Boolean(URL_ && TOKEN)

const keyOf = (file: string) => `nock-erp:${path.basename(file)}`

async function cmd(args: string[]): Promise<unknown> {
  const res = await fetch(URL_!, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
  })
  const j = (await res.json()) as { result?: unknown; error?: string }
  if (!res.ok || j.error) throw new Error(j.error ?? `kv ${res.status}`)
  return j.result
}

/** Like `fs.readFile(file, "utf8")` — throws when missing so callers' catch → empty store still works. */
export async function readData(file: string): Promise<string> {
  if (!sharedStore) return fs.readFile(file, "utf8")
  const v = await cmd(["GET", keyOf(file)])
  if (typeof v !== "string") throw new Error("ENOENT")
  return v
}

/** Like `fs.writeFile(file, text)` (creates the folder locally). */
export async function writeData(file: string, text: string): Promise<void> {
  if (sharedStore) { await cmd(["SET", keyOf(file), text]); return }
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, text, "utf8")
}

export async function removeData(file: string): Promise<void> {
  if (sharedStore) { await cmd(["DEL", keyOf(file)]); return }
  await fs.rm(file, { force: true })
}
