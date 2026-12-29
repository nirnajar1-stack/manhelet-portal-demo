/**
 * The single source of "now" for the mockup. The demo is fixed on
 * 29.12.2026 at 10:00 local time, whatever the machine clock says.
 * Set VITE_DEMO_MODE=false to turn demo mode off.
 */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE !== 'false'
export const DEMO_DATE = '2026-12-29'

const START = new Date(`${DEMO_DATE}T10:00:00`).getTime()
let ticks = 0
let ids = 0

export function now(): Date {
  return DEMO_MODE ? new Date(START + ticks * 1000) : new Date()
}

const pad = (n: number) => String(n).padStart(2, '0')

export function dateOf(d: Date = now()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Timestamp for a new record. Each one is a second later than the last, so
 * records keep their order. Written as local time, like the seeded tasks.
 */
export function stamp(): string {
  if (!DEMO_MODE) return new Date().toISOString()
  ticks += 1
  const d = now()
  return `${dateOf(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function nextId(): string {
  ids += 1
  return `${now().getTime()}-${ids}`
}

/** All demo records live in memory, so a fresh page load restores the seed. */
export function resetDemo(homeUrl: string) {
  try {
    localStorage.removeItem('manhelet-task-center-view')
  } catch {
    /* storage unavailable */
  }
  window.location.assign(homeUrl)
}
