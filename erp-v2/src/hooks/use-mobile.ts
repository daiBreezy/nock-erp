import * as React from "react"

const MOBILE_BREAKPOINT = 768
const query = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(query)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

export function useIsMobile() {
  return React.useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
}

// owner 2026-11-02: panels slide up from the bottom on phones AND tablet-portrait; only a wide landscape
// screen (iPad landscape / desktop, ≥1024px) gets the right-hand side panel.
const sideQuery = "(min-width: 1024px)"
function subscribeSide(onChange: () => void) {
  const mql = window.matchMedia(sideQuery)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}
/** true when a sheet should be a right-hand side panel; false → a bottom sheet. */
export function useSidePanel() {
  return React.useSyncExternalStore(subscribeSide, () => window.matchMedia(sideQuery).matches, () => false)
}

// owner 2026-12-15: "phone" = below the sm breakpoint (640px) — what the pages' `max-sm:` rules use. Menus that are popovers on bigger screens open as a bottom sheet here.
const phoneQuery = "(max-width: 639px)"
function subscribePhone(onChange: () => void) {
  const mql = window.matchMedia(phoneQuery)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}
export function useIsPhone() {
  return React.useSyncExternalStore(subscribePhone, () => window.matchMedia(phoneQuery).matches, () => false)
}

// owner 2026-12-24: a real computer — wide AND with a mouse, so a tablet lying on its side is not one. For pages that exist on a computer only (/kit).
const desktopQuery = "(min-width: 1024px) and (hover: hover) and (pointer: fine)"
function subscribeDesktop(onChange: () => void) {
  const mql = window.matchMedia(desktopQuery)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}
export function useIsDesktop() {
  return React.useSyncExternalStore(subscribeDesktop, () => window.matchMedia(desktopQuery).matches, () => false)
}
