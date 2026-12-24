import { describe, expect, it } from "vitest"
import { scanIcons } from "./icon-scan"

const at = (code: string) => scanIcons([{ f: "a.tsx", text: `import { PencilIcon, XIcon as Close } from "@/components/icons"\n${code}` }], 20).map((g) => `${g.px}:${g.icons.map((i) => i.name)}`)

describe("the icons /kit lists", () => {
  it("own size, then the button's or menu's around it, under lucide's name", () => {
    expect(at(`const A = () => <Button><PencilIcon className="size-3.5" /></Button>`)).toEqual(["14:PencilIcon"])
    expect(at(`const A = () => <Button variant="ghost"><Close /></Button>`)).toEqual(["20:XIcon"])
    expect(at(`const A = () => <Button size="icon-xs"><Close /></Button>`)).toEqual(["16:XIcon"])
    expect(at(`const A = () => <Menu render={<Button size="icon-xs" />}><Close /></Menu>`)).toEqual(["16:XIcon"])
    expect(at(`function Row() { return <li className="[&_svg:not([class*='size-'])]:size-4" /> }\nconst A = () => <Row><Close /></Row>`)).toEqual(["16:XIcon"])
  })
  it("an icon kept in a list is as big as the file draws it", () => {
    expect(at(`const L = [{ icon: PencilIcon }]\nconst A = () => L.map((x) => <x.icon className="size-5" />)`)).toEqual(["20:PencilIcon"])
  })
  it("says so when the code can't tell", () => expect(at("const A = [PencilIcon]")).toEqual(["null:PencilIcon"]))
})
