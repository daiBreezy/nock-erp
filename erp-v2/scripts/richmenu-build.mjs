// Builds the four LINE Rich Menu images (owner design 2026-12-14: Rich Menu 1 · 2 · 3-1 · 3-2) → public/brand/richmenu-*.jpg
// Run:  node scripts/richmenu-build.mjs      (needs Google Chrome on this Mac + sharp from node_modules)
// The button list per menu mirrors src/domain/rules/rich-menu.ts (RICH_MENU) — change one, change the other.
import { execFileSync } from "node:child_process"
import { mkdtempSync, writeFileSync, readFileSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import sharp from "sharp"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
const iconNode = async (name) => (await import(pathToFileURL(join(root, `node_modules/lucide-react/dist/esm/icons/${name}.mjs`)).href)).__iconData.node
const svg = async (name, px) => {
  const body = (await iconNode(name)).map(([tag, a]) => `<${tag} ${Object.entries(a).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("")
  return `<svg width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
}
// calendar with a dot (design "นัดสอบ / ทดลองเรียน")
const calendarDot = (px) => `<svg width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><circle cx="16" cy="16" r="1.6" fill="#fff"/></svg>`

const T = { catalog: ["book-open", "คอร์สเรียน"], enroll: ["user-plus", "สมัครเรียน"], trial: ["@calendar", "นัดสอบ /<br>ทดลองเรียน"], admin: ["headset", "คุยกับแอดมิน"], study: ["book-open-text", "ข้อมูลการเรียน"], leave: ["calendar-x", "แจ้งลา"], bus: ["navigation-2", "รอบรถวันนี้"] }
// layouts: grid areas on a 2500-wide canvas; `big` tiles are lighter and larger
const MENUS = {
  1: { h: 1686, cols: "1fr 1fr 1fr", rows: "1fr 1fr", areas: `"a a a" "b c d"`, tiles: ["catalog:a:big", "enroll:b", "trial:c", "admin:d"] },
  2: { h: 1686, cols: "5fr 3fr", rows: "1fr 1fr", areas: `"a b" "a c"`, tiles: ["study:a:big", "leave:b", "admin:c"] },
  "3-1": { h: 1686, cols: "5fr 3fr", rows: "1fr 1fr", areas: `"a b" "a c"`, tiles: ["bus:a:big", "study:b", "admin:c"] },
  "3-2": { h: 843, cols: "5fr 3fr", rows: "1fr", areas: `"a b"`, tiles: ["bus:a:big", "admin:b"] },
}

const swirl = `<svg class="sw" viewBox="0 0 400 400"><path d="M20 300C80 120 220 60 300 140S330 300 190 330 60 250 140 160" stroke="rgba(0,0,0,.07)" stroke-width="34" fill="none" stroke-linecap="round"/></svg>`

async function html(key) {
  const m = MENUS[key]
  const tiles = []
  for (const spec of m.tiles) {
    const [id, area, big] = spec.split(":")
    const [ic, label] = T[id]
    const px = big ? 300 : 190
    const icon = ic === "@calendar" ? calendarDot(px) : await svg(ic, px)
    tiles.push(`<div class="t ${big ? "big" : ""}" style="grid-area:${area}">${swirl}${icon}<span>${label}</span></div>`)
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
html,body{width:2500px;height:${m.h}px;background:#c93a40;overflow:hidden;font-family:"Sukhumvit Set","Thonburi","Noto Sans Thai",sans-serif}
.g{display:grid;width:2500px;height:${m.h}px;gap:8px;grid-template-columns:${m.cols};grid-template-rows:${m.rows};grid-template-areas:${m.areas};padding:8px}
.t{position:relative;overflow:hidden;border-radius:36px;background:#f9484f;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:42px;text-align:center}
.t.big{background:#ff5a5f;gap:70px}
.t span{font-size:96px;font-weight:600;line-height:1.2}
.t.big span{font-size:140px}
.sw{position:absolute;right:-60px;bottom:-80px;width:900px;height:900px;opacity:.9}
.t>*:not(.sw){position:relative;z-index:1}
</style></head><body><div class="g">${tiles.join("")}</div></body></html>`
}

const dir = mkdtempSync(join(tmpdir(), "richmenu-"))
for (const key of Object.keys(MENUS)) {
  const f = join(dir, `${key}.html`), png = join(dir, `${key}.png`)
  writeFileSync(f, await html(key))
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", `--window-size=2500,${MENUS[key].h}`, `--screenshot=${png}`, pathToFileURL(f).href], { stdio: "ignore" })
  const out = join(root, "public/brand", `richmenu-${key}.jpg`)
  let q = 90, buf
  do { buf = await sharp(png).resize(2500, MENUS[key].h).jpeg({ quality: q }).toBuffer(); q -= 6 } while (buf.length > 950_000 && q > 40)
  writeFileSync(out, buf)
  console.log(`richmenu-${key}.jpg  2500x${MENUS[key].h}  ${Math.round(buf.length / 1024)} KB`)
}
