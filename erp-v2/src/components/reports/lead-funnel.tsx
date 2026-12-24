"use client"

import { useId } from "react"
import { fmtNum, fmtPct } from "@/components/reports/charts"
import { tx } from "@/lib/i18n"
import { BAND_FLOW, PEAK, WINDOW, rand, sparkSpots, windowAt } from "@/components/reports/sankey"

export interface FunnelStep { key: string; label: string; count: number; ofPrev: number | null }

/**
 * Lead funnel (owner 2026-12-08, ref "Case Funnel"): one smooth area per step, each sloping down to the height of the next,
 * dashed dividers between the steps, the big number + name + "% of the step before" under each. Hidden behind "ดู Funnel".
 * The light is the Sankey's (owner 2026-10-22): the funnel rests soft and a window of full colour runs left → right with a
 * bright core and white twinkling sparkles inside the shape.
 */
export function LeadFunnel({ steps }: { steps: FunnelStep[] }) {
  const id = useId().replace(/:/g, "")
  const n = steps.length
  const max = Math.max(1, ...steps.map((s) => s.count))
  const W = 1200, H = 144, slot = W / n
  const y = (c: number) => H - Math.max(c > 0 ? 3 : 0, (c / max) * H)
  const win = W * 0.6, from = -win, to = W, cycle = (BAND_FLOW.seconds * (W + win)) / (W / 3)
  const move = <><animate attributeName="x1" from={from} to={to} dur={`${cycle}s`} repeatCount="indefinite" /><animate attributeName="x2" from={from + win} to={to + win} dur={`${cycle}s`} repeatCount="indefinite" /></>
  const shape = (i: number) => {
    const x0 = i * slot, x1 = (i + 1) * slot
    const y0 = y(steps[i].count), y1 = i < n - 1 ? y(steps[i + 1].count) : y0, mx = (x0 + x1) / 2
    return `M${x0},${H} L${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1} L${x1},${H} Z`
  }
  const at = (x: number, u: number) => (x + win * (1 - u)) / (W + win)
  return (
    <div className="relative">
      {/* dashed dividers between the steps (owner 2026-12-08), through the shape and the numbers */}
      {steps.slice(1).map((s, i) => <span key={s.key} aria-hidden className="pointer-events-none absolute inset-y-0 z-10 border-l border-dashed border-foreground/15" style={{ left: `${((i + 1) / n) * 100}%` }} />)}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-36 w-full" role="img" aria-label="Lead funnel">
        <defs>
          <linearGradient id={`${id}-g`} gradientUnits="userSpaceOnUse" x1="0" x2={W} y1="0" y2="0">
            {/* owner 2026-12-08: starts sky blue, ends in the theme colour (the colour of the conversion rate) */}
            <stop offset="0" stopColor="color-mix(in oklab, var(--color-info) 60%, white)" />
            <stop offset="1" stopColor="var(--color-primary)" />
          </linearGradient>
          <linearGradient id={`${id}-fw`} gradientUnits="userSpaceOnUse" x1={from} x2={from + win} y1="0" y2="0">
            {WINDOW.map(([o, a]) => <stop key={o} offset={o} stopColor="#fff" stopOpacity={a} />)}
            {move}
          </linearGradient>
          <linearGradient id={`${id}-fc`} gradientUnits="userSpaceOnUse" x1={from} x2={from + win} y1="0" y2="0">
            {[[0, 0], [PEAK - 0.1, 0], [PEAK - 0.04, 0.5], [PEAK, 1], [PEAK + 0.03, 0.5], [Math.min(1, PEAK + 0.07), 0], [1, 0]].map(([o, a]) => <stop key={o} offset={o} stopColor={BAND_FLOW.core} stopOpacity={a * BAND_FLOW.coreOpacity * 2} />)}
            {move}
          </linearGradient>
          <mask id={`${id}-lm`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}><rect width={W} height={H} fill={`url(#${id}-fw)`} /></mask>
          <mask id={`${id}-sm`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>{steps.map((s, i) => <path key={s.key} d={shape(i)} fill="#fff" />)}</mask>
          <filter id={`${id}-spark`} x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation={BAND_FLOW.sparkGlow} result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {/* resting colour, soft */}
        {steps.map((s, i) => <path key={s.key} fill={`url(#${id}-g)`} fillOpacity={1} d={shape(i)} />)}
        {/* the light: full colour seen through the moving window */}
        <g mask={`url(#${id}-lm)`} className="pointer-events-none">
          {steps.map((s, i) => <path key={`l${s.key}`} fill={`url(#${id}-g)`} d={shape(i)} />)}
        </g>
        <g className="pointer-events-none">{steps.map((s, i) => <path key={`c${s.key}`} fill={`url(#${id}-fc)`} d={shape(i)} />)}</g>
        {/* sparkles: white glowing dots riding the light, more where it is brighter */}
        <g mask={`url(#${id}-sm)`} filter={`url(#${id}-spark)`} className="pointer-events-none">
          {sparkSpots(7, 70).map((u, k) => {
            const glow = windowAt(u), seed = 31 + k * 13
            const tA = at(0, u), tB = at(W, u), e = 0.01
            const yy = H * (0.1 + rand(seed + 7) * 0.85), r = BAND_FLOW.sparkSize * 5 * (0.5 + rand(seed + 3) * 1.2)
            const jx = (rand(seed + 9) - 0.5) * 40, jy = (rand(seed + 11) - 0.5) * 24
            return (
              <g key={k} transform={`translate(0 ${yy})`}>
                <g>
                  <animateTransform attributeName="transform" type="translate" values={`0 0;${jx} ${jy};${-jy} ${jx / 2};0 0`} dur={`${0.8 + rand(seed + 13) * 1.6}s`} repeatCount="indefinite" />
                  <circle r={r} fill="#fff" opacity={0}>
                    <animateMotion path={`M0,0 L${W},0`} keyPoints="0;0;1;1" keyTimes={`0;${tA};${tB};1`} calcMode="linear" dur={`${cycle}s`} repeatCount="indefinite" />
                    <animate attributeName="opacity" values={`0;0;${glow};${glow};0;0`} keyTimes={`0;${tA};${tA + e};${tB - e};${tB};1`} dur={`${cycle}s`} repeatCount="indefinite" />
                    <animate attributeName="r" values={`${r};${r * 1.8};${r * 0.6};${r}`} dur={`${0.4 + rand(seed + 5) * 0.9}s`} repeatCount="indefinite" />
                  </circle>
                </g>
              </g>
            )
          })}
        </g>
      </svg>
      <div className="mt-3 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => (
          <div key={s.key} className="min-w-0 px-3 first:pl-0">
            <p className="text-2xl font-semibold tabular-nums text-primary" style={{ opacity: 0.45 + (i / Math.max(1, n - 1)) * 0.55 }}>{fmtNum(s.count)}</p>
            <p className="truncate text-xs font-medium">{tx(s.label)}</p>
            <p className="text-2xs text-muted-foreground tabular-nums">{i === 0 ? tx("ทั้งหมด") : tx("{0} ของขั้นก่อน", [fmtPct(s.ofPrev)])}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
