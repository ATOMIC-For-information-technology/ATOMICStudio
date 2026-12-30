/**
 * Keyboard-hint labels that match the machine the app is actually running on.
 *
 * Every shortcut in the UI used to be written as a literal "⌘S". On Windows and Linux that symbol means
 * nothing — the key is Ctrl — so a non-coder reading the hint would press the wrong thing (or hunt for a
 * key their keyboard doesn't have). The shortcut HANDLERS already accept both modifiers; only the
 * printed labels were macOS-only.
 *
 * Detection uses the UA platform string rather than an IPC call so a label never renders wrong for a
 * frame while an async answer is in flight.
 */
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '')

/** The command/control key: ⌘ on macOS, Ctrl elsewhere. */
export const MOD = isMac ? '⌘' : 'Ctrl+'
/** The shift key: ⇧ on macOS, Shift+ elsewhere. */
export const SHIFT = isMac ? '⇧' : 'Shift+'
/** The alt/option key: ⌥ on macOS, Alt+ elsewhere. */
export const ALT = isMac ? '⌥' : 'Alt+'

/** U+2066 LEFT-TO-RIGHT ISOLATE and U+2069 POP DIRECTIONAL ISOLATE — invisible, zero-width. */
export const LRI = '\u2066'
export const PDI = '\u2069'

/**
 * Pin a shortcut label to left-to-right reading order, whatever the direction of the text around it.
 *
 * On the Arabic (right-to-left) screen "⌘O" was drawn as "O⌘": the ⌘ symbol has no direction of its
 * own, so it took the direction of the Arabic line and jumped to the other side of the letter. Wrapping
 * the label in a left-to-right isolate fixes that at the source, so it also holds in places CSS cannot
 * reach — tooltips (`title`), placeholders, and labels dropped into the middle of a sentence. The two
 * marks are invisible and take no width. Idempotent, so a chord built from two labels can be wrapped
 * again as a whole (`ltr(`${key('K')} ${key('T')}`)`) to keep its two halves in order.
 */
export function ltr(label: string): string {
  if (!label) return label
  if (label.startsWith(LRI) && label.endsWith(PDI) && label.indexOf(PDI) === label.length - 1) return label
  return `${LRI}${label}${PDI}`
}

/**
 * Build a shortcut label: `key('S')` → "⌘S" or "Ctrl+S"; `key('P', { shift: true })` → "⌘⇧P" or
 * "Ctrl+Shift+P". Pass the letter as the user would see it on the key cap. The result is wrapped by
 * `ltr()` so it reads the same on the Arabic screen as on the English one.
 */
export function key(letter: string, opts?: { shift?: boolean; alt?: boolean }): string {
  return ltr(`${MOD}${opts?.alt ? ALT : ''}${opts?.shift ? SHIFT : ''}${letter}`)
}
