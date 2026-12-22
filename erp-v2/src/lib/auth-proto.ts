// Prototype sign-in state (owner 2026-12-23): no real accounts — this only remembers "remember me" + the email in THIS browser,
// so the screens behave like the real thing. The real ERP (Dev) replaces this with its own auth.
const KEY = "nockerp-auth"
export const DEMO_OTP = "123456"
export const OTP_LENGTH = 6
export const RESEND_SECONDS = 30

/** the company code picks the workspace you sign in to (owner 2026-12-23: Liclass has its own) — prototype codes */
export const WORKSPACES = [
  { code: "NOCK", name: "NockAcademy" },
  { code: "LICLASS", name: "Liclass" },
] as const
export const findWorkspace = (code: string) => WORKSPACES.find((w) => w.code === code.trim().toUpperCase())

type Saved = { remember: boolean; email: string; company: string; name: string; /** a picture (URL / data URL) — unset = the initial on a circle */ photo?: string }
export function readAuth(): Saved {
  try { const raw = localStorage.getItem(KEY); if (raw) return { remember: false, email: "", company: "", name: "", ...JSON.parse(raw) } } catch { /* private mode */ }
  return { remember: false, email: "", company: "", name: "" }
}
export function saveAuth(s: Saved) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode */ } }
export function forgetAuth() { try { localStorage.removeItem(KEY) } catch { /* private mode */ } }

export const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())
export const validPassword = (v: string) => v.length >= 8 && /\d/.test(v)
export const validPhone = (v: string) => /^0\d{8,9}$/.test(v.replace(/[\s-]/g, ""))
/** a@b.com → a•••@b.com (shown on the OTP screen) */
export const maskEmail = (v: string) => { const [n, d] = v.split("@"); return d ? `${n.slice(0, 2)}•••@${d}` : v }

/** the one initial shown on the "welcome back" card */
export const initialOf = (name: string, email: string) => ((name || email).trim()[0] ?? "?").toUpperCase()
