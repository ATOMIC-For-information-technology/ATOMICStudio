/**
 * Delete-safety fold — the "tell me what I'm about to lose" step. Deleting from the file tree used to be
 * instant and permanent: two clicks erased a folder and everything inside it, with no size, no contents,
 * and no way back (the undo stack only knows about files the app WROTE). This turns the second click
 * into an informed one. PURE: interface in, plain English out, no I/O — same shape as worksafety.ts.
 *
 * Honesty rules this fold exists to enforce:
 *  - a count we couldn't finish is never printed as if it were exact
 *  - "nothing unsaved here" is only ever said when git actually told us so
 *  - if the Trash isn't available, the button must say the deletion is permanent
 */
import type { Speaker } from './speaker'

export interface DeletePreviewInput {
  /** Project-relative path being deleted. */
  relPath: string
  isDir: boolean
  files: number
  dirs: number
  bytes: number
  /** The walk hit its cap — `files`/`dirs`/`bytes` are lower bounds, not totals. */
  countCapped: boolean
  /**
   * WHY the count is incomplete, so the sentence can be true. 'too-big' = we stopped counting;
   * 'skipped-noise' = we counted what you can see but not build/dependency folders; 'unreadable' = part
   * of it could not be opened. Saying "it's big enough that I stopped counting" about a 3-file folder
   * that merely contains node_modules is false.
   */
  capReason?: 'too-big' | 'skipped-noise' | 'unreadable'
  /** Did we actually get an answer from git? False ⇒ we know NOTHING about backup state. */
  gitKnown: boolean
  /** Not a git project at all (vs. tracked-but-this-path-is-ignored) — different sentences. */
  noRepo?: boolean
  /** This exact path is on the ignore list: it has NEVER been backed up, which is not the same as unknown. */
  pathIgnored?: boolean
  /** The backup numbers below are a FLOOR (git's output was cut off, or more rows exist than we hold). */
  backupCountsCapped?: boolean
  /** Files under this path that git has never seen (kind 'new'). */
  neverBackedUp: number
  /** Files under this path changed since the last backup (kind 'modified'). */
  changedNotBackedUp: number
  /** A single small text file we snapshot first, so the app's own ↩ Undo can bring it back. */
  canRestoreWithUndo: boolean
  /** Does this volume support the Trash? False ⇒ the delete really is permanent. */
  trashAvailable: boolean
  /** What the OS calls it: "Trash" on macOS/Linux, "Recycle Bin" on Windows. */
  trashName?: string
}

export interface DeletePreview {
  headline: string
  lines: string[]
  band: 'amber' | 'red'
  /** The exact words on the confirm button — it must never say "Trash" when the delete is permanent. */
  confirmLabel: string
}

/** A fixed sentence: the speaker's when one is given, else the English beside it. */
const say = (tr: Speaker | undefined, key: string, english: string, vars?: Record<string, string | number>): string =>
  tr ? (vars ? tr.tf(key, vars) : tr.t(key)) : english

/** A counted phrase, in the right plural form for the language. */
const sayN = (tr: Speaker | undefined, key: string, n: number, english: string, vars?: Record<string, string | number>): string =>
  tr ? tr.tn(key, n, vars) : english

const plural = (n: number, one: string, many = one + 's'): string => `${n} ${n === 1 ? one : many}`

function sizeText(bytes: number, tr?: Speaker): string {
  if (bytes >= 1024 * 1024) {
    const n = (bytes / (1024 * 1024)).toFixed(1)
    return say(tr, 'shell.del.mb', `${n} MB`, { n })
  }
  if (bytes >= 1024) {
    const n = Math.round(bytes / 1024)
    return say(tr, 'shell.del.kb', `${n} KB`, { n })
  }
  return say(tr, 'shell.del.bytes', `${bytes} bytes`, { n: bytes })
}

/** `tr` is the speaker for the chosen language; without one the fold answers in the English written here. */
export function describeDeletion(i: DeletePreviewInput, tr?: Speaker): DeletePreview {
  const name = i.relPath.split('/').filter(Boolean).pop() || i.relPath
  const lines: string[] = []
  const size = sizeText(i.bytes, tr)
  const files = sayN(tr, 'shell.del.files', i.files, plural(i.files, 'file'))

  // --- what is about to go ---
  if (!i.isDir) {
    lines.push(say(tr, 'shell.del.oneFile', `This is one file (${size}).`, { size }))
  } else if (i.countCapped) {
    // NEVER print a capped count as an exact total — and say the TRUE reason it is incomplete.
    if (i.capReason === 'unreadable') {
      lines.push(say(tr, 'shell.del.unreadable', `I couldn't look inside part of this folder, so there is more here than I can show you.`))
    } else if (i.capReason === 'skipped-noise') {
      lines.push(
        say(tr, 'shell.del.skippedNoise', `This folder holds ${files} you can see (${size}), plus build and dependency folders I didn't count — those go too.`, { files, size })
      )
    } else {
      lines.push(say(tr, 'shell.del.tooBig', `This folder holds at least ${files} — it's big enough that I stopped counting.`, { files }))
    }
  } else if (i.files === 0 && i.dirs === 0) {
    lines.push(say(tr, 'shell.del.emptyFolder', 'This folder is empty.'))
  } else {
    const folders = i.dirs > 0 ? sayN(tr, 'shell.del.folders', i.dirs, plural(i.dirs, 'folder')) : ''
    lines.push(
      folders
        ? say(tr, 'shell.del.holdsBoth', `This folder holds ${files} and ${folders} (${size}).`, { files, folders, size })
        : say(tr, 'shell.del.holds', `This folder holds ${files} (${size}).`, { files, size })
    )
  }

  // --- is any of it unbacked-up work? ---
  let unsaved = 0
  if (i.pathIgnored) {
    // Different from "unknown": we know FOR CERTAIN it was never backed up.
    lines.push(say(tr, 'shell.del.ignored', 'This is on the project’s ignore list, so it has never been backed up — this is the only copy.'))
  } else if (!i.gitKnown) {
    // We genuinely do not know. Say exactly that — never render a reassuring "0 never backed up".
    lines.push(
      i.noRepo
        ? say(tr, 'shell.del.unknownNoRepo', "I can't tell whether any of this is backed up — this project isn't set up for backups.")
        : say(tr, 'shell.del.unknown', "I can't tell whether any of this is backed up.")
    )
  } else {
    unsaved = i.neverBackedUp + i.changedNotBackedUp
    if (unsaved === 0) {
      lines.push(say(tr, 'shell.del.allBackedUp', 'All of it is already backed up, so it can be recovered later.'))
    } else {
      const atLeast = (what: string): string => (i.backupCountsCapped ? say(tr, 'shell.del.atLeast', `at least ${what}`, { what }) : what)
      const bits: string[] = []
      if (i.neverBackedUp > 0) bits.push(atLeast(sayN(tr, 'shell.del.never', i.neverBackedUp, `${plural(i.neverBackedUp, 'file')} never backed up`)))
      if (i.changedNotBackedUp > 0) bits.push(atLeast(sayN(tr, 'shell.del.changed', i.changedNotBackedUp, `${plural(i.changedNotBackedUp, 'file')} changed since the last backup`)))
      const what = bits.length === 2 ? say(tr, 'shell.del.and', bits.join(' and '), { a: bits[0], b: bits[1] }) : bits[0]
      lines.push(say(tr, 'shell.del.onlyHere', `${what} — that work exists ONLY here.`, { what }))
    }
  }

  // --- how (and whether) it can be undone ---
  const rawBin = i.trashName || 'Trash'
  const bin = say(tr, `shell.del.bin.${rawBin}`, rawBin)
  if (!i.trashAvailable) {
    lines.push(say(tr, 'shell.del.noBin', `The ${bin} is not available for this location, so deleting here is permanent.`, { bin }))
  } else if (i.canRestoreWithUndo) {
    lines.push(
      i.isDir
        ? say(tr, 'shell.del.undoFolder', `It goes to the ${bin}, and the ↩ Undo button in this app puts the whole folder back.`, { bin })
        : say(tr, 'shell.del.undoFile', `It goes to the ${bin}, and the ↩ Undo button in this app brings it straight back.`, { bin })
    )
  } else {
    // Too big / binary for the undo stack — still recoverable, just not by us. Name the real route.
    lines.push(say(tr, 'shell.del.noUndo', `It goes to the ${bin} — too much to undo inside the app, so restore it from there.`, { bin }))
  }

  // Red when it is genuinely unrecoverable-by-this-app: no Trash, or real unbacked-up work is at stake,
  // or we're deleting blind (unknown backup state on a folder). Amber otherwise.
  const blind = (!i.gitKnown || i.pathIgnored === true) && i.isDir
  const band: 'amber' | 'red' = !i.trashAvailable || unsaved > 0 || blind || i.pathIgnored === true ? 'red' : 'amber'

  const shown = tr ? tr.ltr(name) : name
  const what = i.isDir ? say(tr, 'shell.del.theFolder', `the folder “${name}”`, { name: shown }) : say(tr, 'shell.del.theFile', `“${name}”`, { name: shown })
  const headline = !i.trashAvailable
    ? say(tr, 'shell.del.askPermanent', `Permanently delete ${what}?`, { what })
    : unsaved > 0
      ? sayN(tr, 'shell.del.askUnsaved', unsaved, `Delete ${what}? ${plural(unsaved, 'file')} here ${unsaved === 1 ? 'is' : 'are'} not backed up.`, { what })
      : say(tr, 'shell.del.ask', `Delete ${what}?`, { what })

  return { headline, lines, band, confirmLabel: i.trashAvailable ? say(tr, 'shell.del.moveToBin', `Move to ${bin}`, { bin }) : say(tr, 'shell.del.permanent', 'Delete permanently') }
}
