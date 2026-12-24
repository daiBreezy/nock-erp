import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import ts from "typescript"
import { expect, it } from "vitest"

// owner 2026-12-24: an icon you can press always sits in a ghost area — Button size icon-s (40, icon 20), or icon-xs (24, icon 16) in a tight place.
// Pages never set the body or the icon size themselves (ICON_RULES in data/design-system.ts).
const SRC = join(__dirname, "..")
/** an icon inside something that is not an icon button: an add tile, a colour to pick, a timetable cell */
const NOT_ICON_BUTTONS = ["app/billing/page.tsx", "app/liff/form/enroll.tsx", "components/app/theme-settings.tsx", "components/settings/subject-color-picker.tsx"]
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx") && !f.includes(".test.") && !f.startsWith("components/kit/"))
const ICON = /^(<\w*Icon\b[^>]*\/>|\{[^<]*<\w*Icon\b[^>]*\/>(\s*:\s*<\w*Icon\b[^>]*\/>)?\s*\)?\})$/

it("every icon-only Button uses icon-xs / icon-s / icon-m and leaves the sizes alone", () => {
  const bad: string[] = []
  for (const f of files) {
    const sf = ts.createSourceFile(f, readFileSync(join(SRC, f), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
    const visit = (n: ts.Node) => {
      // any icon button, also one with a count badge or used as a menu trigger: the body size is never set by hand
      if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText() === "Button") {
        const get = (name: string) => n.attributes.properties.find((p) => p.name?.getText() === name)?.getText() ?? ""
        if (get("size").includes("icon-") && /(^|[\s"'`])(max-sm:|sm:|lg:)?(size|h)-\d/.test(get("className"))) bad.push(`${relative(".", f)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} sets its own body size`)
      }
      if (ts.isJsxElement(n) && n.openingElement.tagName.getText() === "Button") {
        const kids = n.children.map((c) => c.getText().trim()).filter(Boolean)
        const attr = (name: string) => n.openingElement.attributes.properties.find((p) => p.name?.getText() === name)?.getText() ?? ""
        const size = attr("size"), at = `${relative(".", f)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`
        if (kids.length && kids.every((k) => ICON.test(k))) {
          if (!size.includes("icon-")) { if (!NOT_ICON_BUTTONS.includes(f)) bad.push(`${at} needs size icon-s / icon-xs`) }
          else {
            if (/size-\d/.test(kids.join())) bad.push(`${at} sets its own icon size`)
          }
        }
      }
      ts.forEachChild(n, visit)
    }
    visit(sf)
  }
  expect(bad).toEqual([])
})
