// The Claude Artifact copy of the Design System (owner 2026-12-24): built FROM the code, never edited by hand.
//   npm run design:export   → writes design-system/project/… (git-ignored); then publish that folder to the Artifact
//   npm run design:published → after publishing: remembers what was sent, so /kit can say if the copy is out of date
// Values come from app/globals.css + components/app/sizes.ts, the list from data/design-system.ts, the live examples are
// the real components (components/kit/demos.tsx) bundled into one script. Prose lives in src/design/artifact/*.md.
import { mkdirSync, readFileSync, rmSync, writeFileSync, cpSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import tailwind from "@tailwindcss/postcss"
import postcss from "postcss"
import { build, createServer } from "vite"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const SRC = path.join(ROOT, "src")
const OUT = path.join(ROOT, "design-system/project")
const NS = "LearnoERP"
const alias = { "@": SRC }
const quiet = { configFile: false, root: ROOT, logLevel: "warn" }

// ── load the lists (TypeScript) ─────────────────────────────────────────────────────────────────────────────────
const server = await createServer({ ...quiet, resolve: { alias }, server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", optimizeDeps: { noDiscovery: true } })
const load = (f) => server.ssrLoadModule(`/src/${f}`)
const [DS, CT, TAGS, SIZES, COPY] = await Promise.all(["data/design-system.ts", "design/css-tokens.ts", "components/app/tags.ts", "components/app/sizes.ts", "design/artifact-copy.ts"].map(load))
await server.close()

if (process.argv.includes("--published")) {
  writeFileSync(path.join(SRC, "design/artifact-copy.json"), JSON.stringify({ at: new Date().toISOString(), hash: COPY.designHash(SRC) }, null, 2) + "\n")
  console.log("remembered: the Artifact now matches the code")
  process.exit(0)
}

const css = readFileSync(path.join(SRC, "app/globals.css"), "utf8")
const tokens = CT.parseTokens(css)
rmSync(OUT, { recursive: true, force: true })
const write = (f, text) => { const to = path.join(OUT, f); mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, text) }

// ── tokens ──────────────────────────────────────────────────────────────────────────────────────────────────────
const info = Object.fromEntries(DS.EDITABLE_COLOURS.map((c) => [c.name, `${c.label}: ${c.use}`]))
const NOT_COLOUR = new Set(["radius", "shadow-color", ...DS.SIZE_TOKENS.map((t) => t.name)])
/** var(--x) → the format's own alias {x} */
const colour = (v) => { const m = /^var\(--([\w-]+)\)$/.exec(v); return m ? `{${m[1]}}` : v }
const colours = Object.keys(tokens.light).filter((n) => !NOT_COLOUR.has(n)).map((name) => ({
  name, value: { light: colour(CT.valueIn(tokens, name, "light")), dark: colour(CT.valueIn(tokens, name, "dark")) }, usage: info[name] ?? DS.HIDDEN_TOKENS[name],
}))
const LOGO = [["brand-learno", "#aa5aff", "Learno"], ["brand-nockacademy", "#ff5a5e", "Nock Academy"], ["brand-liclass", "#01afef", "Liclass"]]
  .map(([name, value, who]) => ({ name, value, usage: `สีโลโก้ ${who} ใช้กับโลโก้เท่านั้น ห้ามวางตัวหนังสือทับ` }))
const tagColours = Object.entries(TAGS.HUE).map(([hue, { hex }]) => ({ name: `tag-${hue}`, value: `{${/var\(--color-([\w-]+)\)/.exec(hex)[1]}}`, usage: "แท่งและจุดในกราฟที่แทนแท็กสีนี้ (tags.ts)" }))

const rem = (n) => `${Math.round(n * 16 * 100) / 100}px`
function px(v) {
  const base = parseFloat(tokens.light.radius)
  const m = /^calc\(var\(--radius\) \* ([\d.]+)\)$/.exec(v)
  if (m) return rem(base * Number(m[1]))
  if (v === "var(--radius)") return rem(base)
  if (/^[\d.]+rem$/.test(v)) return rem(parseFloat(v))
  throw new Error(`radius I can't read: ${v}`)
}
/** color-mix(in oklab, var(--shadow-color) 7%, transparent) = the shadow colour at 7% */
const shadow = (v, mode) => v.replace(/color-mix\(in oklab, var\(--shadow-color\) ([\d.]+)%, transparent\)/g, (_, a) => CT.valueIn(tokens, "shadow-color", mode).replace(")", ` / ${a}%)`))
const at = (name) => CT.pxOf(tokens, name)
const S = { row: Object.fromEntries(DS.ROW_SIZES.map((z) => [z, at(`row-h-${z}`)])), button: Object.fromEntries(DS.BUTTON_SIZES.map((z) => [z, at(`button-h-${z}`)])), field: { s: at("button-h-s") } }
const tok = {
  name: "Learno ERP", version: 2,
  color: { themes: [{ id: "light", name: "สว่าง" }, { id: "dark", name: "มืด" }], tokens: [...colours, ...LOGO, ...tagColours] },
  type: {
    fonts: [
      { family: "Noto Sans", file: "fonts/NotoSans-Latin-Variable.woff2", weight: "100 900", style: "normal" },
      { family: "Noto Sans Thai", file: "fonts/NotoSansThai-Thai-Variable.woff2", weight: "100 900", style: "normal" },
    ],
    families: { sans: '"Noto Sans", "Noto Sans Thai", "Noto Sans JP", system-ui, sans-serif' },
    groups: [{ name: "Text", family: "sans", styles: DS.TYPE_SCALE.map((t) => ({ name: t.name, fontSize: `${at(`type-${t.step}`)}px`, lineHeight: `${at(`type-${t.step}-line`)}px`, fontWeight: t.weight, sample: t.sample, usage: `${t.use} (${t.cls})` })) }],
  },
  spacing: { tokens: DS.SPACING_INFO.map((s) => ({ name: s.name, value: `${s.px}px`, usage: s.use })) },
  radius: { tokens: [...DS.RADIUS_INFO.map((r) => ({ name: r.name, value: px(tokens.theme[r.name]?.replace(/^calc\((.*) \* var\(--sq, 1\)\)$/, "$1")), usage: `${r.use} (${r.cls})` })), { name: "radius-full", value: "9999px", usage: "ปุ่มไอคอน ป้าย Segmented (rounded-full)" }] },
  size: { note: "ความสูงของสิ่งที่กดได้ มาจาก components/app/sizes.ts", tokens: [
    ...Object.entries(S.button).map(([k, v]) => ({ name: `button-${k}`, value: `${v}px`, usage: `ปุ่ม ${k}` })),
    ...Object.entries(S.field).map(([k, v]) => ({ name: `field-${k}`, value: `${v}px`, usage: "ช่องกรอก ช่องเลือก ชิป" })),
    ...Object.entries(S.row).map(([k, v]) => ({ name: `row-${k}`, value: `${v}px`, usage: `แถวรายการ ${k}` })),
    { name: "tap-area", value: `${SIZES.TAP_AREA_PX}px`, usage: "พื้นที่กดจริงของปุ่มและช่องที่เตี้ยกว่านี้" },
  ] },
  shadow: { tokens: DS.SHADOW_INFO.map((s) => ({ name: s.name, value: { light: shadow(tokens.theme[s.name], "light"), dark: shadow(tokens.theme[s.name], "dark") }, usage: `${s.use} (${s.cls})` })) },
  breakpoint: { note: "มี 3 ขนาดจอเท่านั้น", tokens: [
    { name: "bp-base", value: "0px", usage: "มือถือ (ไม่มี prefix)" }, { name: "bp-sm", value: "640px", usage: "แท็บเล็ต (sm:)" }, { name: "bp-lg", value: "1024px", usage: "คอม (lg:)" },
  ] },
  meta: { source: "code", paths: { tokens: ["src/app/globals.css", "src/components/app/sizes.ts", "src/components/app/tags.ts"], list: "src/data/design-system.ts" } },
}
write("tokens.json", JSON.stringify(tok, null, 1))

const decl = (list, mode) => list.map((t) => { const v = typeof t.value === "string" ? t.value : t.value[mode]; return `  --${t.name}: ${v.replace(/^\{(.+)\}$/, "var(--$1)")};` }).join("\n")
const themed = [...tok.color.tokens, ...tok.shadow.tokens]
write("tokens.css", `/* Learno ERP — generated from tokens.json */
:root, [data-theme="light"] {\n${decl(themed, "light")}\n}
[data-theme="dark"] {\n${decl(themed.filter((t) => typeof t.value !== "string"), "dark")}\n}
:root {\n${decl([...tok.spacing.tokens, ...tok.radius.tokens, ...tok.size.tokens, ...tok.breakpoint.tokens], "light")}\n  --font-sans: ${tok.type.families.sans};\n}
${tok.type.groups[0].styles.map((s) => `.${s.name} { font-family: var(--font-sans); font-size: ${s.fontSize}; line-height: ${s.lineHeight}; font-weight: ${s.fontWeight}; }`).join("\n")}
${tok.type.fonts.map((f) => `@font-face { font-family: "${f.family}"; src: url("${f.file}") format("woff2"); font-weight: ${f.weight}; font-style: normal; font-display: swap; }`).join("\n")}
`)

// ── the real components, one script ─────────────────────────────────────────────────────────────────────────────
// Nothing of the business may travel: the app store, the demo data and the Next.js router are replaced by empty stand-ins.
const STUBS = {
  "@/store/store": `const s = { userId: "design-system" }; export const useStore = Object.assign((f) => f(s), { getState: () => s, setState() {}, subscribe: () => () => {} })`,
  // the owner's picture lists stay out: the copy only needs a plain square where a course picture goes
  // which clash the fixer is showing: the calendar card only reads it, the copy has none
  "@/store/conflict-fix": `const s = { preview: null, docked: false, open() {} }; export const useConflictFix = Object.assign((f) => f(s), { getState: () => s })`,
  "@/data/photos": `export const courseThumb = (c) => c.thumb || "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'%3E%3Crect width='1' height='1' fill='%23ccc'/%3E%3C/svg%3E"`,
  "@/lib/i18n-dict": `export const DICTIONARY = {}`, // the EN / JA texts of every page
  "next/link": `import { createElement } from "react"; export default function Link({ href, prefetch, replace, scroll, ...p }) { return createElement("a", { href: "#", ...p, onClick: (e) => { e.preventDefault(); p.onClick?.(e) } }) }`,
  "next/navigation": `const r = { push() {}, replace() {}, back() {}, refresh() {}, prefetch() {} }; const q = new URLSearchParams(); export const useRouter = () => r; export const usePathname = () => "/"; export const useSearchParams = () => q; export const useParams = () => ({}); export const redirect = () => {}; export const notFound = () => {}`,
}
const ENTRY = "virtual:entry"
const files = [...new Set(DS.COMPONENTS.map((c) => c.file))]
const entry = `import { createElement } from "react"
import * as React from "react"
import { createRoot } from "react-dom/client"
import { DEMOS } from "@/components/kit/demos"
import { Toaster } from "@/components/ui/toast"
${files.map((f, i) => `import * as m${i} from "@/${f.replace(/\.tsx?$/, "")}"`).join("\n")}
const parts = {}
for (const m of [${files.map((_, i) => `m${i}`).join(", ")}]) for (const k in m) if (typeof m[k] === "function" || (m[k] && m[k].$$typeof)) parts[k] = m[k]
const render = (el, node) => createRoot(el).render(node)
const mount = (id, el) => render(el, createElement(React.Fragment, null, createElement("div", { className: "bg-background p-4 text-foreground sm:p-6" }, createElement(DEMOS[id])), createElement(Toaster)))
export default { ...parts, React, createElement, render, mount }`
const plugin = {
  name: "design-export", enforce: "pre",
  resolveId(id) { // the "@/" alias may already have been turned into a path
    const name = id.replace(`${SRC}/`, "@/").replace("./i18n-dict", "@/lib/i18n-dict")
    return id.endsWith(ENTRY) ? `\0${ENTRY}` : name in STUBS ? `\0${name}` : null
  },
  load: (id) => (id === `\0${ENTRY}` ? entry : STUBS[id.slice(1)] && id[0] === "\0" ? STUBS[id.slice(1)] : null),
}
process.env.NODE_ENV = "production" // createServer above left it on development, which compiles JSX for the dev runtime
const res = await build({
  ...quiet, publicDir: false, plugins: [plugin], resolve: { alias }, define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
  build: { write: false, minify: true, target: "es2022", lib: { entry: ENTRY, name: NS, formats: ["iife"], fileName: () => "bundle.js" }, rollupOptions: { output: { exports: "default" }, onwarn: (w, warn) => { if (w.code !== "MODULE_LEVEL_DIRECTIVE") warn(w) } } },
})
const chunk = (Array.isArray(res) ? res[0] : res).output.find((o) => o.type === "chunk")
const mods = Object.keys(chunk.modules).map((m) => m.replace(/\?.*$/, "").replace(/^\0/, ""))
const own = mods.filter((m) => m.startsWith(SRC)).map((m) => path.relative(SRC, m)).sort()
const private_ = own.filter((m) => /^(data|store|lib\/i18n-dict)\//.test(m) && m !== "data/design-system.ts")
if (private_.length) throw new Error(`these must not be published: ${private_.join(", ")}`)
const code = chunk.code.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "\\x3C!--")
const header = `/* @ds-bundle: ${JSON.stringify({ format: 4, namespace: NS, components: DS.COMPONENTS.map((c) => ({ name: c.id })) })} */\n`
write("components/bundle.js", `${header}${code}\nwindow.${NS} = ${NS};\n`)

// ── the stylesheet: globals.css compiled for exactly those files ────────────────────────────────────────────────
const from = path.join(SRC, "app/globals.css")
const input = css
  .replace('@import "tailwindcss";', '@import "tailwindcss" source(none);')
  .replace("@custom-variant dark (&:is(.dark *));", `${own.filter((m) => /\.tsx?$/.test(m)).map((m) => `@source "../${m}";`).join("\n")}\n@custom-variant dark (&:is([data-theme="dark"] *));`)
  .replace(/^\.dark \{/m, '[data-theme="dark"] {')
if (/source\(none\)/.test(input) === false || /^\.dark/m.test(input)) throw new Error("globals.css changed shape — update design-export.mjs")
const styled = await postcss([tailwind({ optimize: { minify: true } })]).process(input, { from })
// the copy has no files beside it: carry the icon font in use inside the stylesheet, leave the others out
const material = /--icon-material:\s*inline/.test(css), iconFont = /--icon-font:\s*"Material Symbols (\w+)"/.exec(css)[1]
const sheet = styled.css.replace(/@font-face\s*\{[^}]*Material Symbols (\w+)[^}]*\}/g, (block, style) => material && style === iconFont
  ? block.replace(/url\([^)]*\)/, () => `url(data:font/woff2;base64,${readFileSync(path.join(SRC, `components/icons/material-${style.toLowerCase()}.woff2`)).toString("base64")})`) : "")
write("components/bundle.css", `${sheet.replace(/<\/style/gi, "<\\/style")}\n:root { --font-latin: "Noto Sans"; --font-thai: "Noto Sans Thai"; }\n`)

// ── one page per component ──────────────────────────────────────────────────────────────────────────────────────
/** these open something, so their frame needs room; the rest grow to fit */
const OPENS = new Set(["DropdownMenu", "NativeSelect", "DateRangePicker", "Toast", "Noti", "InfoTip", "PackageBadge", "GradeChips"])
for (const g of DS.COMPONENT_GROUPS) for (const c of g.items) {
  const height = c.tall ? 600 : g.id === "overlays" ? 520 : OPENS.has(c.id) ? 400 : 120
  write(`components/${c.id}/preview.html`, `<!-- @dsCard group="${g.title}" height=${height} subtitle="${c.what}" -->
<!doctype html>
<html lang="th">
<head><meta charset="utf-8"><title>${c.id}</title></head>
<body><div id="root"></div><script>${NS}.mount("${c.id}", document.getElementById("root"))</script></body>
</html>
`)
  const li = (a) => a.map((t) => `- ${t}`).join("\n")
  const doc = c.doc ? `\n\n---\n\n${readFileSync(path.join(ROOT, c.doc), "utf8")}` : ""
  write(`components/${c.id}/README.md`, `# ${c.id}\n\n${c.what}\n\n## ใช้แบบนี้\n\n${li(c.use)}\n\n## อย่าใช้แบบนี้\n\n${li(c.avoid)}\n\nไฟล์จริง: \`erp-v2/src/${c.file}\`${doc}\n`)
}

// ── prose, with the numbers filled in ───────────────────────────────────────────────────────────────────────────
const fill = {
  principles: DS.PRINCIPLES.map((p, i) => `${i + 1}. **${p.title}** ${p.body}`).join("\n"),
  components: DS.COMPONENT_GROUPS.map((g) => `| ${g.title} | ${g.items.map((c) => `\`${c.id}\``).join(" ")} |`).join("\n"),
  sizes: `ปุ่ม ${Object.values(S.button).join(" / ")} · ช่องกรอก ${S.field.s} · แถวรายการ ${Object.values(S.row).join(" / ")} · พื้นที่กดจริงอย่างน้อย ${SIZES.TAP_AREA_PX} (หน่วย px)`,
  radii: tok.radius.tokens.map((r) => `- \`${r.name}\` ${r.value}: ${r.usage}`).join("\n"),
  icon: `ไอคอน ${at("button-icon")} › Ghost Area (ตัวปุ่ม) ${S.button.s} › Tap area ${SIZES.TAP_AREA_PX} (หน่วย px)`,
  iconRules: [...DS.ICON_RULES.use, ...DS.ICON_RULES.avoid.map((t) => `ห้าม${t}`)].map((t) => `- ${t}`).join("\n"),
  type: DS.TYPE_SCALE.map((t) => `- \`${t.name}\` ${at(`type-${t.step}`)}/${at(`type-${t.step}-line`)}: ${t.use}`).join("\n"),
}
for (const f of ["README.md", "rules.md", "theming.md"]) {
  write(f, readFileSync(path.join(SRC, "design/artifact", f), "utf8").replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in fill)) throw new Error(`{{${k}}}?`); return fill[k] }))
}
cpSync(path.join(SRC, "design/artifact/Cover.html"), path.join(OUT, "components/Cover/preview.html"), { recursive: true })

const kb = (f) => `${Math.round(readFileSync(path.join(OUT, f)).length / 1024)} KB`
console.log(`design-system/project: ${DS.COMPONENTS.length} components from ${own.length} source files · bundle.js ${kb("components/bundle.js")} · bundle.css ${kb("components/bundle.css")}`)
if (process.argv.includes("--list")) console.log(own.join("\n"))
