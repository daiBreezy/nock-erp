#!/usr/bin/env node
// npm run line — keeps LINE working with one command (owner 2026-10-15: "ทำไมฉันต้องคอยทำใหม่ตลอด")
//
// 1. opens a public URL to the dev server (cloudflared quick tunnel — or LINE_PUBLIC_URL if you have a fixed domain)
// 2. points the Messaging API webhook at it and runs LINE's webhook test
// 3. points the LIFF app (parent forms + parent app) at it — needs LINE_LOGIN_CHANNEL_SECRET in .env.local
// 4. writes the URL to .data/public-url.json (links / images the server sends use it)
// 5. watches the tunnel: if it drops, it opens a new one and does 2–4 again
// 6. (owner 2026-10-19: Rich Menu was very slow) parents get a production build on its own port (3311), not the dev
//    server — 11 MB of dev JS became ~0.25 MB. It rebuilds by itself when the code changes. LINE_DEV=1 = old way.
//
// Rich menu links use https://liff.line.me/<LIFF_ID> — they never change, so nothing to do there.
import { spawn } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const PORT = Number(process.env.PORT ?? 3310)
const PARENT_PORT = Number(process.env.LINE_PORT ?? 3311)

function loadEnv() {
  const file = join(root, ".env.local")
  const env = {}
  if (existsSync(file)) for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "")
  }
  return { ...env, ...process.env }
}
const env = loadEnv()
const log = (...a) => console.log(`[line ${new Date().toLocaleTimeString("th-TH")}]`, ...a)
const DEV = env.LINE_DEV === "1"
/** the port the tunnel serves — the fast production copy, or the dev server with LINE_DEV=1 */
const TARGET = DEV ? PORT : PARENT_PORT

// ---- the parents' production server: build into the spare folder, then swap (the running copy is never touched)
const npx = process.platform === "win32" ? "npx.cmd" : "npx"
let server = null, slot = "a", builtAt = 0, building = false
const run = (args, dist) => new Promise((res) => {
  const p = spawn(npx, ["next", ...args], { cwd: root, env: { ...process.env, NEXT_DIST_DIR: dist }, stdio: ["ignore", "pipe", "pipe"] })
  let out = ""
  p.stdout.on("data", (d) => { out += d }); p.stderr.on("data", (d) => { out += d })
  p.on("exit", (code) => res({ code, out }))
})
function latestChange(dir = join(root, "src")) {
  let t = 0
  for (const f of readdirSync(dir)) {
    const p = join(dir, f), st = statSync(p)
    t = Math.max(t, st.isDirectory() ? latestChange(p) : st.mtimeMs)
  }
  return t
}
async function buildAndServe() {
  if (building) return
  building = true
  const next = slot === "a" ? "b" : "a", dist = `.next-line-${next}`
  const started = Date.now()
  log(server ? "code changed — rebuilding the parents' pages…" : "building the parents' pages (fast production copy)…")
  const b = await run(["build"], dist)
  building = false
  if (b.code !== 0) { log("✗ build failed — parents keep the previous copy:\n" + b.out.split("\n").filter((l) => /error|Error/.test(l)).slice(0, 8).join("\n")); builtAt = Date.now(); return }
  builtAt = started
  const old = server
  if (old) { old.kill(); await new Promise((r) => setTimeout(r, 800)) }
  server = spawn(npx, ["next", "start", "-p", String(PARENT_PORT)], { cwd: root, env: { ...process.env, NEXT_DIST_DIR: dist }, stdio: "ignore" })
  slot = next
  // the copy before the old one can go
  const stale = join(root, `.next-line-${next === "a" ? "b" : "a"}`)
  setTimeout(() => { try { if (old) rmSync(stale, { recursive: true, force: true }) } catch {} }, 5000)
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${PARENT_PORT}/liff/form`); break } catch { await new Promise((r) => setTimeout(r, 500)) } }
  log(`✓ parents' pages up to date (${Math.round((Date.now() - started) / 1000)} s) — http://localhost:${PARENT_PORT}`)
}
function watchCode() {
  // a change waits until edits stop for 20 s, then one rebuild
  setInterval(() => {
    if (building) return
    const t = latestChange()
    if (t > builtAt && Date.now() - t > 20_000) void buildAndServe()
  }, 10_000)
}
process.on("exit", () => server?.kill())
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { server?.kill(); process.exit(0) })

async function line(path, init = {}, token = env.LINE_CHANNEL_ACCESS_TOKEN) {
  const r = await fetch(`https://api.line.me${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers } })
  const text = await r.text()
  if (!r.ok) throw new Error(`${r.status} ${text}`)
  return text ? JSON.parse(text) : {}
}

async function devServerUp() {
  try { await fetch(`http://localhost:${PORT}/api/line/status`); return true } catch { return false }
}

async function setWebhook(base) {
  const endpoint = `${base}/api/line/webhook`
  await line("/v2/bot/channel/webhook/endpoint", { method: "PUT", body: JSON.stringify({ endpoint }) })
  // the tunnel's DNS can take a few seconds to answer — retry LINE's test a few times
  for (let i = 0; i < 6; i++) {
    try {
      const t = await line("/v2/bot/channel/webhook/test", { method: "POST", body: JSON.stringify({ endpoint }) })
      if (t.success) return log("✓ Webhook", endpoint)
      log(`… webhook test: ${t.statusCode ?? ""} ${t.reason ?? ""} — retrying`)
    } catch (e) { log("… webhook test failed:", e.message) }
    await new Promise((r) => setTimeout(r, 5000))
  }
  log("⚠ Webhook set, but LINE's test didn't pass yet:", endpoint)
}

async function setLiff(base) {
  const liffId = env.NEXT_PUBLIC_LIFF_ID
  const secret = env.LINE_LOGIN_CHANNEL_SECRET
  if (!liffId) return log("⚠ NEXT_PUBLIC_LIFF_ID missing in .env.local — skipped LIFF")
  const url = `${base}/liff/form`
  if (!secret) return log(`⚠ LIFF not updated automatically — add LINE_LOGIN_CHANNEL_SECRET to .env.local (LINE Developers › LINE Login channel ${liffId.split("-")[0]} › Basic settings › Channel secret). For now set the LIFF Endpoint URL by hand: ${url}`)
  const body = new URLSearchParams({ grant_type: "client_credentials", client_id: liffId.split("-")[0], client_secret: secret })
  const tr = await fetch("https://api.line.me/v2/oauth/accessToken", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body })
  if (!tr.ok) return log("⚠ LIFF: couldn't get a LINE Login token —", tr.status, await tr.text())
  const { access_token } = await tr.json()
  await line(`/liff/v1/apps/${liffId}`, { method: "PUT", body: JSON.stringify({ view: { type: "full", url } }) }, access_token)
  log("✓ LIFF endpoint", url)
}

function savePublicUrl(base) {
  const dir = join(root, ".data")
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, "public-url.json"), JSON.stringify({ url: base, at: new Date().toISOString() }, null, 2))
}

async function syncAll(tunnelBase) {
  log("Public URL:", tunnelBase)
  savePublicUrl(tunnelBase)
  // owner 2026-12-14: LINE_PUBLIC_BASE in .env.local (e.g. https://nock-erp-three.vercel.app) pins the webhook + LIFF there
  // instead of the quick tunnel, whose address changes every time it dies — the tunnel then is only a local fallback.
  const base = (env.LINE_PUBLIC_BASE || "").replace(/\/$/, "") || tunnelBase
  if (base !== tunnelBase) log("LINE_PUBLIC_BASE → LINE points at", base, "(not the tunnel)")
  if (!env.LINE_CHANNEL_ACCESS_TOKEN) { log("⚠ LINE_CHANNEL_ACCESS_TOKEN missing in .env.local — skipped webhook"); return }
  try { await setWebhook(base) } catch (e) { log("✗ Webhook:", e.message) }
  try { await setLiff(base) } catch (e) { log("✗ LIFF:", e.message) }
  log("พร้อมใช้งาน — เปิด LINE OA ได้เลย (ปิดหน้าต่างนี้ = LINE ใช้ไม่ได้)")
}

function cloudflaredBin() {
  for (const p of [join(homedir(), ".local/bin/cloudflared"), "/opt/homebrew/bin/cloudflared", "/usr/local/bin/cloudflared"]) if (existsSync(p)) return p
  return "cloudflared"
}

function startTunnel() {
  const cf = spawn(cloudflaredBin(), ["tunnel", "--url", `http://localhost:${TARGET}`, "--no-autoupdate"], { stdio: ["ignore", "pipe", "pipe"] })
  let url = null, synced = false, lastError = 0
  const onData = (buf) => {
    const s = buf.toString()
    // "api.trycloudflare.com" is Cloudflare's own API (it shows up in cloudflared's error lines when the network drops) —
    // never our tunnel. Taking it as the public URL pointed the LINE webhook + LIFF at a page that says "Method Not Allowed".
    const m = [...s.matchAll(/https:\/\/([a-z0-9-]+)\.trycloudflare\.com/g)].find((x) => x[1] !== "api")
    if (m && !url) { url = m[0]; setTimeout(() => syncAll(url).then(() => { synced = true }), 3000) }
    // a quick tunnel that Cloudflare forgot never comes back — start a fresh one
    if (/Tunnel not found|failed to sufficiently increase receive buffer|Unauthorized/.test(s) && synced && Date.now() - lastError > 60_000) {
      lastError = Date.now()
      log("tunnel lost — opening a new one")
      cf.kill()
    }
  }
  cf.stdout.on("data", onData)
  cf.stderr.on("data", onData)
  cf.on("exit", (code) => { log(`cloudflared exited (${code}) — restarting in 5 s`); setTimeout(startTunnel, 5000) })
  // also check from outside every 2 minutes: if the public URL stops answering, restart
  const watch = setInterval(async () => {
    if (!url || !synced) return
    try {
      const r = await fetch(`${url}/liff/form`, { signal: AbortSignal.timeout(15000) })
      if (r.status >= 500 && r.status !== 503) throw new Error(String(r.status))
    } catch (e) {
      log("public URL not answering —", e.message, "— restarting tunnel"); clearInterval(watch); cf.kill()
    }
  }, 120_000)
  cf.on("exit", () => clearInterval(watch))
}

if (!(await devServerUp())) log(`⚠ dev server isn't answering on http://localhost:${PORT} — start it (npm run dev -- -p ${PORT}); LINE will work as soon as it's up`)
if (!DEV) { await buildAndServe(); watchCode() }
if (env.LINE_PUBLIC_URL) {
  // a fixed domain (e.g. ngrok static domain / Cloudflare named tunnel) — set it once, nothing changes later
  await syncAll(env.LINE_PUBLIC_URL.replace(/\/$/, ""))
} else {
  startTunnel()
}
