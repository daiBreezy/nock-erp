"use client"

// Text sizes on /kit (owner 2026-12-24): change the size here, try it at once, then Save → Confirm Change.
// The values are the --type-* names in globals.css, so every text of the app follows. Buttons are changed by clicking one in its example.
import { RangeStepper } from "@/components/app/page-layout"
import { SIZE_TOKENS, TYPE_STEPS } from "@/data/design-system"
import { asRem, pxOf, type CssTokens, type TokenEdit } from "@/design/css-tokens"
import { cn } from "@/lib/utils"

export interface SizeEdit { tokens: CssTokens; edits: TokenEdit[]; setEdits: (f: (all: TokenEdit[]) => TokenEdit[]) => void; readOnly: boolean }

export const valueOf = ({ tokens, edits }: SizeEdit, name: string) => edits.find((e) => e.name === name)?.value ?? tokens.light[name]
export const put = ({ tokens, setEdits }: SizeEdit, name: string, value: string) =>
  setEdits((all) => [...all.filter((e) => e.name !== name), ...(value === (name.includes("@") ? tokens.over?.[name] : tokens.light[name]) ? [] : [{ name, mode: "light" as const, value }])])

/** − 14px + ; the old value stands under it once it is changed (its place is always kept, so nothing moves) */
function SizeStepper({ ed, name, step = 1 }: { ed: SizeEdit; name: string; step?: number }) {
  const { min, max } = SIZE_TOKENS.find((t) => t.name === name)!
  const now = pxOf({ light: { [name]: valueOf(ed, name) } }, name), was = pxOf(ed.tokens, name)
  const go = (d: number) => put(ed, name, asRem(Math.min(max, Math.max(min, now + d))))
  return (
    <div className="w-fit space-y-0.5 py-1">
      {ed.readOnly ? <p className="text-sm tabular-nums">{now}px</p> : <RangeStepper plusMinus label={`${now}px`} onPrev={() => go(-step)} onNext={() => go(step)} prevDisabled={now <= min} />}
      <p className={cn("text-center text-xs text-muted-foreground tabular-nums", now === was && "invisible")}>{`เดิม ${was}px`}</p>
    </div>
  )
}

const Head = ({ cols, names }: { cols: string; names: string[] }) => (
  <div className={cn("grid items-center gap-x-4 border-b pb-2 text-xs text-muted-foreground", cols)}>{names.map((n, i) => <span key={i}>{n}</span>)}</div>
)

const TYPE_COLS = "grid-cols-[minmax(0,1fr)_14.5rem_14.5rem]"
export function TypeEditor({ ed }: { ed: SizeEdit }) {
  return (
    <section>
      <Head cols={TYPE_COLS} names={["", "Size", "Line height"]} />
      <ul className="divide-y">
        {TYPE_STEPS.map(({ step, use }) => (
          <li key={step} className={cn("grid items-center gap-x-4 py-1", TYPE_COLS)}>
            <div className="min-w-0">
              {/* only the sample follows what is being tried: the controls keep their size */}
              <p className="truncate font-medium" style={{ fontSize: valueOf(ed, `type-${step}`), lineHeight: valueOf(ed, `type-${step}-line`) }}>คลาส Math ม.3</p>
              <p className="truncate text-xs text-muted-foreground"><span className="font-medium text-foreground">{step}</span> · <span>{use}</span></p>
            </div>
            <SizeStepper ed={ed} name={`type-${step}`} />
            <SizeStepper ed={ed} name={`type-${step}-line`} />
          </li>
        ))}
      </ul>
    </section>
  )
}
