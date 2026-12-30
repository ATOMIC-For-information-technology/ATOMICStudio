/**
 * Size wording — the ONE copy of "how many bytes is that, in words a person reads".
 *
 * Pure, no I/O, no imports: the main process (build metrics) and the renderer (the App size card)
 * both use it, so a number can never be worded two different ways on the two sides.
 */

/** 1536 → "1.5 KB". Always a magnitude; the caller supplies the direction in words. */
export function formatBytes(n: number): string {
  const v = Math.round(Math.abs(Number.isFinite(n) ? n : 0))
  if (v < 1024) return `${v} ${v === 1 ? 'byte' : 'bytes'}`
  const units = ['KB', 'MB', 'GB']
  let x = v / 1024
  let i = 0
  // 1023.5 and up would print as "1024 KB"; step to the next unit so it reads "1 MB".
  while (x >= 1023.5 && i < units.length - 1) {
    x /= 1024
    i++
  }
  // One decimal below 10 ("1.5 KB"), none above ("12 KB") — false precision reads as certainty.
  const s = x < 10 ? (Math.round(x * 10) / 10).toString() : Math.round(x).toString()
  return `${s} ${units[i]}`
}

/**
 * A percentage as a person reads it: a whole number ("38%"), "less than 1%" for a tiny one.
 *
 * The one exception is a round hundred the real figure has NOT reached. 99.6% rounded to a whole
 * number prints "100%", which reads as "all of it" (or "exactly doubled") when it is not — so that
 * case keeps one decimal, cut rather than rounded: 99.6 → "99.6%", 99.97 → "99.9%", never "100%".
 * A magnitude only; anything that is not a finite number reads as 0.
 */
export function formatPercent(p: number): string {
  const v = Math.abs(Number.isFinite(p) ? p : 0)
  if (v === 0) return '0%'
  if (v < 1) return 'less than 1%'
  const whole = Math.round(v)
  if (whole % 100 === 0 && v < whole) return `${Math.floor(v * 10 + 1e-9) / 10}%`
  return `${whole}%`
}
