// Shows the chosen variants on the example (inside its iframe): the component's own classes for the new choice, plus whatever the place adds.
import { cn } from "cn"
import { pillClass, type Tone } from "@/components/app/badges"
import { badgeVariants } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { checkboxClass, type CheckboxSize } from "@/components/ui/checkbox"
import { switchClass } from "@/components/ui/switch"
import { selectTriggerClass, type SelectSize } from "@/components/ui/select"
import { partOf, PROPS, samePart, WAS, type Kind, type Props, type VariantTry } from "@/design/variant"

const CLASSES: Record<Kind, (p: Props) => string> = {
  Button: (p) => buttonVariants(p as Parameters<typeof buttonVariants>[0]),
  Badge: (p) => badgeVariants(p as Parameters<typeof badgeVariants>[0]),
  Pill: (p) => pillClass(p.tone as Tone),
  NativeSelect: (p) => selectTriggerClass(p.size as SelectSize),
  Checkbox: (p) => checkboxClass(p.size as CheckboxSize),
  Switch: () => switchClass, // its size is read from data-size
}
const words = (s: string) => s.split(/\s+/).filter(Boolean)

/** safe to run again and again: after a try, and whenever the example draws something new */
export function showVariants(root: ParentNode, tries: VariantTry[]) {
  root.querySelectorAll(`[data-slot],[data-variant],[${WAS}]`).forEach((el) => {
    const part = partOf(el)
    if (!part) return
    const it = tries.find((t) => samePart(t, part)), changed = el.hasAttribute(WAS)
    if (!it && !changed) return
    const own = new Set(words(CLASSES[part.kind](part.props)))
    const next = it ? cn(CLASSES[part.kind](it.to), words(part.was).filter((c) => !own.has(c)).join(" ")) : part.was
    if (el.getAttribute("class") !== next) el.setAttribute("class", next)
    for (const [k, v] of Object.entries(it?.to ?? part.props)) if (el.getAttribute(`data-${k}`) !== v) el.setAttribute(`data-${k}`, v)
    if (it && !changed) { el.setAttribute(WAS, part.was); el.setAttribute(PROPS, JSON.stringify(part.props)) }
    if (!it) { el.removeAttribute(WAS); el.removeAttribute(PROPS) }
  })
}
