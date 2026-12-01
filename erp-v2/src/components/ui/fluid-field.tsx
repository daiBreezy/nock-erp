"use client"

import * as React from "react"
import { themePrimaryRgb } from "@/lib/css-color"
import { cn } from "@/lib/utils"

/**
 * owner 2026-12-01 — "BG Bottom": a fluid-noise background (a WebGL simplex-noise shader: soft beams of light drifting through a dark field).
 * Ported from the pasted Aura "fluid field" — the same fragment shader — but drawn straight on a canvas (no iframe, no three.js / Tailwind / GSAP from a CDN) and coloured
 * from the app THEME (--color-primary) instead of a fixed blue, so it follows the theme tuner. Renders at half resolution (it is all soft light), pauses off-screen / in a hidden tab,
 * and under "reduce motion" it paints one still frame.
 */
const VERT = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`
const FRAG = `
precision highp float;
uniform float u_time; uniform vec2 u_res; uniform vec3 u_base; uniform vec3 u_a; uniform vec3 u_b; uniform float u_gain;
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy)); vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz; x12.xy -= i1; i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0; vec3 h = abs(x) - 0.5; vec3 ox = floor(x + 0.5); vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g; g.x = a0.x * x0.x + h.x * x0.y; g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy; uv.x *= u_res.x / u_res.y;
  vec2 st = uv * 0.7;
  st += vec2(snoise(st + u_time * 0.05), snoise(st - u_time * 0.05)) * 0.3;
  float beam = smoothstep(0.1, 0.8, snoise(vec2(st.x + st.y * 1.5 - u_time * 0.15, u_time * 0.02)));
  vec3 glow = mix(u_a, u_b, snoise(uv * 1.5 + u_time * 0.1) * 0.5 + 0.5);
  gl_FragColor = vec4(u_base + glow * beam * u_gain, 1.0);
}`

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)
  if (!s) return null
  gl.shaderSource(s, src); gl.compileShader(s)
  return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null
}

export function FluidField({ className, scale = 0.5, gain = 0.62 }: {
  className?: string
  /** render resolution against the CSS size (0.5 = half — plenty for soft light) */
  scale?: number
  /** how strong the beams are (0‒1) */
  gain?: number
}) {
  const ref = React.useRef<HTMLCanvasElement>(null)
  React.useEffect(() => {
    const cvs = ref.current
    if (!cvs) return
    const gl = cvs.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" })
    if (!gl) return // no WebGL: the card's plain dark background stays
    const vs = compile(gl, gl.VERTEX_SHADER, VERT), fs = compile(gl, gl.FRAGMENT_SHADER, FRAG)
    const prog = gl.createProgram()
    if (!vs || !fs || !prog) return
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, "p")
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (n: string) => gl.getUniformLocation(prog, n)
    const uTime = U("u_time"), uRes = U("u_res"), uBase = U("u_base"), uA = U("u_a"), uB = U("u_b"), uGain = U("u_gain")

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let raf = 0, visible = true, frame = 0
    const t0 = performance.now()
    const setColours = () => {
      const [r, g, b] = themePrimaryRgb(cvs)
      gl.uniform3f(uBase, r * 0.07, g * 0.07, b * 0.07 + 0.01)         // a near-black tinted by the theme
      gl.uniform3f(uA, r, g, b)                                        // the beams: the theme colour …
      gl.uniform3f(uB, r + (1 - r) * 0.4, g + (1 - g) * 0.4, b + (1 - b) * 0.4) // … melting into a lighter shade of it
    }
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      cvs.width = Math.max(2, Math.round(cvs.clientWidth * dpr * scale)); cvs.height = Math.max(2, Math.round(cvs.clientHeight * dpr * scale))
      gl.viewport(0, 0, cvs.width, cvs.height); gl.uniform2f(uRes, cvs.width, cvs.height)
      if (reduce) draw(8)
    }
    function draw(t: number) {
      if (frame++ % 90 === 0) setColours() // the theme can change while the page is open
      gl!.uniform1f(uTime, t); gl!.uniform1f(uGain, gain)
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4)
    }
    const loop = () => {
      raf = 0
      if (!visible || document.hidden) return
      draw((performance.now() - t0) / 1000)
      raf = requestAnimationFrame(loop)
    }
    const wake = () => { if (!reduce && visible && !document.hidden && !raf) raf = requestAnimationFrame(loop) }
    setColours()
    const ro = new ResizeObserver(resize); ro.observe(cvs)
    const io = new IntersectionObserver(([e]) => { visible = e?.isIntersecting ?? true; wake() }, { threshold: 0.01 }); io.observe(cvs)
    document.addEventListener("visibilitychange", wake)
    resize(); wake()
    return () => { if (raf) cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", wake) }
  }, [scale, gain])
  return <canvas ref={ref} aria-hidden className={cn("pointer-events-none absolute inset-0 h-full w-full", className)} />
}

export default FluidField
