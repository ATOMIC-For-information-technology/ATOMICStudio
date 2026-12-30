import type { Translator } from '../i18n/core'

/**
 * The undo steps are named in the main process, in English, when they are recorded (`snapshot()` and
 * `checkpoint()` in main/undo.ts). This puts the FIXED half of those names into the chosen language and
 * leaves the user's own half — a file name, or the request they typed — exactly as it is. A name this
 * table does not know is shown unchanged.
 */
const KNOWN: { re: RegExp; key: string; blank: 'name' | 'text' }[] = [
  { re: /^edit (.+)$/s, key: 'edit', blank: 'name' },
  { re: /^delete folder (.+)$/s, key: 'deleteFolder', blank: 'name' },
  { re: /^delete (.+)$/s, key: 'delete', blank: 'name' },
  { re: /^auto-fix \((.+)\)$/s, key: 'autoFix', blank: 'name' },
  { re: /^Restore (.+) to last backup$/s, key: 'restore', blank: 'name' },
  { re: /^goal: (.+)$/s, key: 'goal', blank: 'text' },
  { re: /^Before: (.+)$/s, key: 'before', blank: 'text' }
]

export function undoLabel(label: string, tr: Translator): string {
  if (tr.locale === 'en') return label
  if (label === 'Apply design tokens') return tr.t('shell.history.label.tokens')
  for (const k of KNOWN) {
    const m = k.re.exec(label)
    // "edit the header (src/App.tsx)" is something the user typed that happens to start with "edit": leave it.
    if (m && !(k.blank === 'name' && / \(.+\)$/.test(m[1]))) {
      return tr.tf(`shell.history.label.${k.key}`, { [k.blank]: k.blank === 'name' ? tr.ltr(m[1]) : m[1] })
    }
  }
  return label
}
