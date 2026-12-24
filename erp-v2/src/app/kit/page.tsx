// /kit — the Design System page (owner 2026-12-24): see every shared part live, and change the colours.
// Reads the real files (globals.css + the source tree) so what it shows can't drift from the app.
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { createElement, Suspense, type ComponentType, type ReactNode } from "react"
import * as Lucide from "@/components/icons"
import { TodayIcon } from "@/components/app/today-icon"
import { DesktopOnly } from "@/components/kit/desktop-only"
import { KitApp } from "@/components/kit/kit-app"
import { COMPONENTS, EDITABLE_COLOURS, TYPE_STEPS } from "@/data/design-system"
import { designHash } from "@/design/artifact-copy"
import { scanIcons } from "@/design/icon-scan"
import { parseTokens, pxOf } from "@/design/css-tokens"

const SRC = join(process.cwd(), "src")

/** the app's own source: /kit and tests don't count */
function sources() {
  return readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.|node_modules|^(app|components)\/kit\/|^design\/|^data\//.test(f))
    .map((f) => ({ f, text: readFileSync(join(SRC, f), "utf8") }))
}
type Sources = ReturnType<typeof sources>

/** in how many files each component is really used (its own file doesn't count) */
function usage(texts: Sources): Record<string, number> {
  return Object.fromEntries(COMPONENTS.map((c) => {
    const re = new RegExp((c.tags ?? [c.id]).map((t) => (/^[a-z]/.test(t) ? `\\b${t}\\(` : `<${t}\\b`)).join("|"))
    return [c.id, texts.filter(({ f, text }) => f !== c.file && re.test(text)).length]
  }))
}

/** in how many files each colour / text size is used: what "Confirm Change" says it will reach */
function reach(texts: Sources): Record<string, number> {
  const count = (re: RegExp) => texts.filter(({ text }) => re.test(text)).length
  return Object.fromEntries([
    ...EDITABLE_COLOURS.map((c) => [c.name, count(new RegExp(`(?:-|--)${c.name}(?![\\w-])`))]),
    ...TYPE_STEPS.map(({ step }) => [`type-${step}`, count(new RegExp(`(?<![\\w-])text-${step}(?![\\w-])`))]),
  ])
}

/** the Artifact copy: same as the code, or older? (written by npm run design:published) */
function copyState() {
  try {
    const { at, hash } = JSON.parse(readFileSync(join(SRC, "design/artifact-copy.json"), "utf8")) as { at: string; hash: string }
    return { at: at.slice(0, 10), fresh: hash === designHash(SRC) }
  } catch { return null }
}

/** every icon the app draws, by size; drawn here so the page doesn't have to load the whole icon library */
function icons(texts: Sources, buttonIcon: number) {
  const groups = scanIcons(texts, buttonIcon, ["TodayIcon"]), all = Lucide as unknown as Record<string, ComponentType<{ className?: string }>>
  const pictures: Record<string, ReactNode> = Object.fromEntries([...new Set(groups.flatMap((g) => g.icons.map((i) => i.name)))].flatMap((n) => {
    const node = n === "TodayIcon" ? <TodayIcon day={24} className="size-full" /> : all[n] && createElement(all[n], { className: "size-full" })
    return node ? [[n, node]] : []
  }))
  return { groups, pictures }
}

export default function KitPage() {
  const texts = sources()
  const tokens = parseTokens(readFileSync(join(SRC, "app/globals.css"), "utf8"))
  return <Suspense fallback={null}><DesktopOnly><KitApp tokens={tokens} usage={usage(texts)} reach={reach(texts)} copy={copyState()} icons={icons(texts, pxOf(tokens, "button-icon"))} canSave={process.env.NODE_ENV === "development"} /></DesktopOnly></Suspense>
}
