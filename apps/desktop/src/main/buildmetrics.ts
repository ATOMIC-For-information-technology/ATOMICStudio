import { app } from 'electron'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { createHash } from 'node:crypto'
import type { BundleDelta, BundleFileChange, BundleMeasure, BundleSnapshot } from '../shared/types'
import type { Said } from '../shared/say'
import { formatBytes, formatPercent } from '../shared/sizefmt'

// The one copy of the byte formatter lives in shared/sizefmt (the card uses the same one).
export { formatBytes, formatPercent }

/**
 * Build metrics — "did my app get bigger?", asked on purpose.
 *
 * This is an OPT-IN probe. Nothing calls it automatically: a person presses "Check app size" and
 * it measures the build output that is ALREADY on disk. It never runs the project's build — that
 * goes through the script guard and the terminal like every other command — so the honest limit of
 * this module is that it can only describe the last build somebody ran. When the source is newer
 * than that build it says so rather than reporting a stale number as the current one.
 *
 * Two halves, deliberately separate:
 *   - `bundleDelta` / `bundleHeadline` / `formatBytes` are PURE folds over two {file → bytes} maps.
 *   - `measureBuildOutput` / `measureBundle` touch the disk, bounded on files and depth.
 *
 * The only thing persisted is one small JSON per project under userData (the same shape of
 * storage as the architecture baseline): the latest measurement and the one before it.
 */

/** Tried in this order; the first that is a folder with at least one file in it wins — unless the
 * person has picked one for this project (see `setBundleOutput`), in which case theirs wins. */
export const OUTPUT_CANDIDATES = ['dist', 'build', 'out', '.next/static', '.output/public'] as const
export const MAX_OUTPUT_FILES = 5000
export const MAX_OUTPUT_DEPTH = 12
const MAX_SOURCE_FILES = 6000
const MAX_SOURCE_DEPTH = 8
const TOP_N = 8

const NO_OUTPUT = 'no build output yet'
export const STALE_NOTE = 'The build output looks out of date — run your build first, then check again.'

// Folders that are never "your source": installed packages, version control, caches, and every
// folder a build writes INTO (otherwise a fresh build would mark itself out of date).
const SOURCE_SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.output', '.nuxt', '.svelte-kit', '.turbo', '.cache', '.vercel', 'coverage', 'release', 'target', 'vendor'])
/** What a built web app is made of. A candidate folder holding none of these is only a fallback. */
const WEB_OUTPUT = /\.(?:html?|[cm]?js|css|wasm)$/i
const SOURCE_EXT = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|css|s[ac]ss|less|html?)$/i

// ------------------------------------------------------------------ pure

/** Source maps are debugging aids, not something a visitor downloads — kept out of the total. */
export const isSourceMap = (path: string): boolean => /\.map$/i.test(path)

/**
 * Bundlers stamp a content hash into file names (`app-3f9a2c1b.js`, `main.81bbd0e2.css`), so the
 * same file has a different name after every build. Compared by raw name every such file would
 * read as "one removed, one added" and nothing would ever be reported as having grown.
 *
 * This strips a trailing hash segment so the two builds can be paired. It is a HEURISTIC, used
 * only when the stripped name is unique in a snapshot (see `keyed`); a name that would collide
 * keeps its exact path. It never affects the totals — only which list a file lands in.
 */
export function stableName(path: string): string {
  const slash = path.lastIndexOf('/')
  const dir = path.slice(0, slash + 1)
  const base = path.slice(slash + 1)
  const m = /^(.*?)[-._]([A-Za-z0-9_-]{8,})((?:\.[A-Za-z0-9]+)+)$/.exec(base)
  if (!m) return path
  const hash = m[2]
  // A real word ("component", "polyfills") is not a hash: require a digit, or mixed case.
  const looksHashed = /\d/.test(hash) || (/[a-z]/.test(hash) && /[A-Z]/.test(hash))
  if (!looksHashed || !m[1]) return path
  return `${dir}${m[1]}${m[3]}`
}

/** A size is a whole, finite, non-negative number of bytes; anything else counts as 0. */
const bytesOf = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

/** Only a plain {path → bytes} object is a snapshot; null, arrays and strings are "no files". */
const asFiles = (files: unknown): Record<string, number> =>
  files && typeof files === 'object' && !Array.isArray(files) ? (files as Record<string, number>) : {}

/**
 * {stable name → path} for the files in `paths` whose stable name is unique among them.
 * Used only on files that did NOT match by exact path, on each side separately, so a file that
 * is still there under the same name can never be reported as removed and added again.
 */
function uniqueStable(paths: string[]): Map<string, string> {
  const counts = new Map<string, number>()
  for (const p of paths) counts.set(stableName(p), (counts.get(stableName(p)) ?? 0) + 1)
  const out = new Map<string, string>()
  for (const p of paths) if (counts.get(stableName(p)) === 1) out.set(stableName(p), p)
  return out
}

const sumBytes = (files: Record<string, number>): number =>
  Object.keys(files).reduce((t, p) => (isSourceMap(p) ? t : t + bytesOf(files[p])), 0)

/** The one sentence a non-coder reads. Never a bare number, never a claim about WHY. */
export function bundleHeadline(totalBefore: number, totalAfter: number): string {
  totalBefore = bytesOf(totalBefore)
  totalAfter = bytesOf(totalAfter)
  const delta = totalAfter - totalBefore
  if (delta === 0) return 'No size change'
  const dir = delta > 0 ? 'bigger' : 'smaller'
  // A percentage of nothing is meaningless, and "<1%" is more honest than "0%".
  let pct = ''
  if (totalBefore > 0) {
    // formatPercent never rounds 99.6% up to "100%" — that would read as "all of it".
    pct = ` (${formatPercent((Math.abs(delta) / totalBefore) * 100)})`
  }
  return `Your app got ${formatBytes(delta)} ${dir}${pct}`
}

/**
 * Pure diff of two size snapshots ({relative path → bytes}).
 *
 * Source maps are ignored on both sides. `added`/`removed` are files present on one side only;
 * `grew`/`shrank` are files on both sides whose size changed; `top` is the N largest changes of
 * any kind by absolute size, which is the list worth showing a person.
 */
export function bundleDelta(before: Record<string, number>, after: Record<string, number>, topN: number = TOP_N): BundleDelta {
  const bf = asFiles(before)
  const af = asFiles(after)
  const has = (o: Record<string, number>, p: string): boolean => Object.prototype.hasOwnProperty.call(o, p)
  const added: BundleFileChange[] = []
  const removed: BundleFileChange[] = []
  const grew: BundleFileChange[] = []
  const shrank: BundleFileChange[] = []
  const pair = (prevPath: string, curPath: string): void => {
    const prev = bytesOf(bf[prevPath])
    const cur = bytesOf(af[curPath])
    if (cur > prev) grew.push({ path: curPath, before: prev, after: cur, delta: cur - prev, kind: 'grew' })
    else if (cur < prev) shrank.push({ path: curPath, before: prev, after: cur, delta: cur - prev, kind: 'shrank' })
  }
  // 1) The same path on both sides is the same file — always, whatever its name looks like.
  const afterOnly: string[] = []
  for (const p of Object.keys(af)) {
    if (isSourceMap(p)) continue
    if (has(bf, p)) pair(p, p)
    else afterOnly.push(p)
  }
  const beforeOnly = Object.keys(bf).filter((p) => !isSourceMap(p) && !has(af, p))
  // 2) Of what is left, pair files that differ only by a content hash (see `stableName`), and
  //    only when that pairing is unambiguous on BOTH sides.
  const ub = uniqueStable(beforeOnly)
  const ua = uniqueStable(afterOnly)
  const renamedFrom = new Set<string>()
  for (const p of afterOnly) {
    const k = stableName(p)
    const prevPath = k !== p && ua.get(k) === p ? ub.get(k) : undefined
    if (prevPath !== undefined && stableName(prevPath) !== prevPath) {
      renamedFrom.add(prevPath)
      pair(prevPath, p)
    } else {
      added.push({ path: p, before: 0, after: bytesOf(af[p]), delta: bytesOf(af[p]), kind: 'added' })
    }
  }
  for (const p of beforeOnly) {
    if (!renamedFrom.has(p)) removed.push({ path: p, before: bytesOf(bf[p]), after: 0, delta: -bytesOf(bf[p]), kind: 'removed' })
  }
  // Biggest first, then by path so the order never depends on directory-listing order.
  const byChange = (x: BundleFileChange, y: BundleFileChange): number => Math.abs(y.delta) - Math.abs(x.delta) || (x.path < y.path ? -1 : x.path > y.path ? 1 : 0)
  for (const list of [added, removed, grew, shrank]) list.sort(byChange)
  const totalBefore = sumBytes(bf)
  const totalAfter = sumBytes(af)
  const delta = totalAfter - totalBefore
  return {
    totalBefore,
    totalAfter,
    delta,
    percent: totalBefore > 0 ? Math.round((delta / totalBefore) * 1000) / 10 : null,
    added,
    removed,
    grew,
    shrank,
    top: [...added, ...removed, ...grew, ...shrank].sort(byChange).slice(0, Math.max(0, Math.floor(Number(topN)) || 0)),
    headline: bundleHeadline(totalBefore, totalAfter)
  }
}

// ------------------------------------------------------------------ disk

interface Walked {
  files: Record<string, number>
  newest: number
  truncated: boolean
}

/** Bounded, symlink-free walk. Unreadable entries are skipped, never thrown. */
function walk(dir: string, maxFiles: number, maxDepth: number, keep: (name: string, isDir: boolean, depth: number) => boolean): Walked {
  const out: Walked = { files: {}, newest: 0, truncated: false }
  let count = 0
  const visit = (abs: string, rel: string, depth: number): void => {
    let names: string[]
    try {
      names = readdirSync(abs).sort()
    } catch {
      return
    }
    for (const name of names) {
      if (count >= maxFiles) {
        out.truncated = true
        return
      }
      const p = join(abs, name)
      let st
      try {
        st = lstatSync(p) // lstat: a symlink is never followed out of the project
      } catch {
        continue
      }
      const r = rel ? `${rel}/${name}` : name
      if (st.isDirectory()) {
        if (!keep(name, true, depth)) continue
        if (depth >= maxDepth) {
          out.truncated = true
          continue
        }
        visit(p, r, depth + 1)
      } else if (st.isFile()) {
        if (!keep(name, false, depth)) continue
        out.files[r] = st.size
        if (st.mtimeMs > out.newest) out.newest = st.mtimeMs
        count++
      }
    }
  }
  visit(dir, '', 0)
  return out
}

/**
 * Where a candidate output folder REALLY is, or null when it must not be measured.
 *
 * Some setups make the output folder a link to somewhere else (a shared build cache, a sibling
 * package). The link is followed ONLY when what it points at is still inside the project: both
 * ends are resolved to their real location first, so a link that leads out of the project — or
 * back to the project folder itself — is refused rather than measured.
 */
export function resolveOutputDir(root: string, candidate: string): string | null {
  try {
    const realRoot = realpathSync(root)
    const real = realpathSync(join(root, candidate))
    const rel = relative(realRoot, real)
    // '' = the project itself; '..' = outside it; absolute = another drive altogether.
    if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) return null
    return statSync(real).isDirectory() ? real : null
  } catch {
    return null
  }
}

interface Scanned {
  candidate: string
  w: Walked
  /** Holds something a browser loads — the sign of a finished app rather than, say, an icon folder. */
  web: boolean
}

/** Every candidate folder that holds at least one file right now, in candidate order. */
function scanOutputs(root: string): Scanned[] {
  const found: Scanned[] = []
  // Two candidate names can be the SAME folder ("build" linked to "dist"). That is one build, not a
  // choice between two — only the first name is offered.
  const seen = new Set<string>()
  for (const candidate of OUTPUT_CANDIDATES) {
    const dir = resolveOutputDir(root, candidate)
    if (!dir || seen.has(dir)) continue
    seen.add(dir)
    // A finished Next.js build always writes .next/BUILD_ID; the development preview does not.
    if (candidate === '.next/static' && !existsSync(join(root, '.next', 'BUILD_ID'))) continue
    const w = walk(dir, MAX_OUTPUT_FILES, MAX_OUTPUT_DEPTH, () => true)
    const names = Object.keys(w.files)
    if (names.length === 0) continue // an empty folder is not a build
    found.push({ candidate, w, web: names.some((p) => WEB_OUTPUT.test(p)) })
  }
  return found
}

/** The project folder itself may be reached through a link (a project kept on another drive, say) —
 * that is still the project, so it is followed. Every output folder is then checked against the
 * project's REAL location (see `resolveOutputDir`), so this never widens what can be measured. */
const isDirFollowed = (p: string): boolean => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

const validRoot = (root: unknown): root is string => typeof root === 'string' && !!root && isAbsolute(root) && isDirFollowed(root)

/** The output folders a person could pick between for this project, in the order they are tried. */
export function outputCandidates(root: string): string[] {
  return validRoot(root) ? scanOutputs(root).map((s) => s.candidate) : []
}

function snapshotOf(root: string, chosen: Scanned): BundleSnapshot {
  const { candidate, w } = chosen
  const paths = Object.keys(w.files)
  const maps = paths.filter(isSourceMap)

  // Is the source newer than this build? Only code-like files count, so editing a note or a
  // log does not make a perfectly current build look stale.
  const src = walk(root, MAX_SOURCE_FILES, MAX_SOURCE_DEPTH, (name, dirEntry) =>
    dirEntry ? !(SOURCE_SKIP.has(name) || name.startsWith('.')) : SOURCE_EXT.test(name)
  )
  const stale = src.newest > 0 && w.newest > 0 && src.newest > w.newest

  return {
    capturedAt: Date.now(),
    outputDir: candidate,
    files: w.files,
    total: sumBytes(w.files),
    fileCount: paths.length - maps.length,
    sourceMapBytes: maps.reduce((t, p) => t + w.files[p], 0),
    sourceMapCount: maps.length,
    truncated: w.truncated,
    builtAt: w.newest > 0 ? Math.round(w.newest) : null,
    stale,
    staleNote: stale ? STALE_NOTE : null
  }
}

/**
 * Which folder is "the app". The person's own pick wins whenever that folder still holds a build.
 * Otherwise folder names are only a hint: "build" is also where desktop apps keep their icons, and
 * ".next/static" is also written by the development preview. So the first candidate that holds
 * something a browser loads wins; a non-empty folder with nothing like that is the fallback.
 */
function pickOutput(scans: Scanned[], preferred?: string | null): Scanned | null {
  return (preferred ? scans.find((s) => s.candidate === preferred) : undefined) ?? scans.find((s) => s.web) ?? scans[0] ?? null
}

const BAD_ROOT = 'That project folder could not be read.'

/**
 * Measure the project's existing build output. Does not build anything.
 * No output folder (or only empty ones) → `{ error: 'no build output yet' }`.
 * `preferred` is the folder the person picked; it is used only while it still holds a build.
 */
export function measureBuildOutput(root: string, preferred?: string | null): BundleSnapshot | { error: string } {
  if (!validRoot(root)) return { error: BAD_ROOT }
  const chosen = pickOutput(scanOutputs(root), preferred)
  return chosen ? snapshotOf(root, chosen) : { error: NO_OUTPUT }
}

// ------------------------------------------------------------------ persistence

interface Stored {
  current: BundleSnapshot | null
  previous: BundleSnapshot | null
  /** The output folder the person picked as "the app" for this project; null = let Studio choose. */
  choice: string | null
  /** The last check (and the one before it) of each OTHER output folder, so trying a different
   * folder and coming back does not throw away the comparison that was already there. */
  shelf: Record<string, Shelved>
}

interface Shelved {
  current: BundleSnapshot
  previous: BundleSnapshot | null
}

/** Only known folder names, each holding valid snapshots OF THAT FOLDER, are read back. */
function validShelf(raw: unknown): Record<string, Shelved> {
  const out: Record<string, Shelved> = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [dir, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isCandidate(dir) || !v || typeof v !== 'object') continue
    const { current, previous } = v as { current?: unknown; previous?: unknown }
    if (!validSnapshot(current) || current.outputDir !== dir) continue
    out[dir] = { current, previous: validSnapshot(previous) && previous.outputDir === dir ? previous : null }
  }
  return out
}

/** "/p" and "/p/" (and "/p/./") are the same project, so they must share one store file. */
export function normalizeProjectRoot(root: string): string {
  return typeof root === 'string' && isAbsolute(root) ? resolve(root) : root
}

function storePath(project: string): string {
  const dir = join(app.getPath('userData'), 'bundle-size')
  mkdirSync(dir, { recursive: true })
  return join(dir, createHash('sha1').update(normalizeProjectRoot(project)).digest('hex') + '.json')
}

const isCandidate = (v: unknown): v is string => typeof v === 'string' && (OUTPUT_CANDIDATES as readonly string[]).includes(v)

/** A stored snapshot must have exactly the fields the diff reads — anything else is discarded. */
export function validSnapshot(s: unknown): s is BundleSnapshot {
  if (!s || typeof s !== 'object') return false
  const o = s as Record<string, unknown>
  if (typeof o.capturedAt !== 'number' || typeof o.outputDir !== 'string' || typeof o.total !== 'number') return false
  if (!o.files || typeof o.files !== 'object' || Array.isArray(o.files)) return false
  for (const v of Object.values(o.files as Record<string, unknown>)) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return false
  }
  return true
}

/** Never throws. A corrupt or old-shape file reads as "nothing stored"; each part is checked on its own. */
function loadStored(project: string): Stored {
  const empty: Stored = { current: null, previous: null, choice: null, shelf: {} }
  try {
    const p = storePath(project)
    if (!existsSync(p)) return empty
    const raw = JSON.parse(readFileSync(p, 'utf8')) as { current?: unknown; previous?: unknown; choice?: unknown; shelf?: unknown } | null
    if (!raw || typeof raw !== 'object') return empty
    const current = validSnapshot(raw.current) ? raw.current : null
    return {
      current,
      // A "previous" with no valid "current" beside it is not a comparison anybody made.
      previous: current && validSnapshot(raw.previous) ? raw.previous : null,
      // Only one of the known folder names is ever accepted back — never a path from a file.
      choice: isCandidate(raw.choice) ? raw.choice : null,
      shelf: validShelf(raw.shelf)
    }
  } catch {
    return empty
  }
}

/**
 * Remember which output folder is "the app" for this project (null = let Studio choose again).
 * Only one of the known candidate folders that holds a build RIGHT NOW can be picked — this never
 * takes a free-form path. The earlier measurements are kept; they simply stop being compared with
 * a different folder (see `measureBundle`).
 */
export function setBundleOutput(root: string, outputDir: string | null): { ok: boolean; error?: string; said?: Said[] } {
  const project = normalizeProjectRoot(root)
  if (!validRoot(project)) return { ok: false, error: BAD_ROOT, said: [{ code: 'size.badRoot' }] }
  if (outputDir !== null && !(isCandidate(outputDir) && outputCandidates(project).includes(outputDir))) {
    return { ok: false, error: 'That folder does not hold a finished build right now, so it was not picked.', said: [{ code: 'size.notABuild' }] }
  }
  try {
    const stored = loadStored(project)
    writeFileSync(storePath(project), JSON.stringify({ ...stored, choice: outputDir } satisfies Stored), 'utf8')
    return { ok: true }
  } catch {
    return { ok: false, error: 'Your pick could not be saved. Nothing was changed.', said: [{ code: 'size.pickNotSaved' }] }
  }
}

const sameFiles = (a: Record<string, number>, b: Record<string, number>): boolean => {
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  return ka.every((k) => a[k] === b[k])
}

/**
 * Measure now and compare with the last DIFFERENT measurement of the same output folder.
 *
 * Pressing the button twice without rebuilding must not erase the comparison: an identical
 * re-measure keeps comparing against the build before it, instead of shifting itself into the
 * "previous" slot and reporting "no change" forever after.
 */
export function measureBundle(root: string): BundleMeasure {
  const project = normalizeProjectRoot(root)
  if (!validRoot(project)) return { error: BAD_ROOT, said: [{ code: 'size.badRoot' }], snapshot: null, delta: null, previousAt: null, partial: false, candidates: [], chosenDir: null }
  const stored = loadStored(project)
  const scans = scanOutputs(project)
  const candidates = scans.map((s) => s.candidate)
  const chosen = pickOutput(scans, stored.choice)
  if (!chosen) return { error: NO_OUTPUT, said: [{ code: 'size.noOutput' }], snapshot: null, delta: null, previousAt: null, partial: false, candidates, chosenDir: stored.choice }
  const snap = snapshotOf(project, chosen)
  // The earlier checks of THIS folder: the live pair when it was the folder measured last time,
  // otherwise the pair set aside when the person switched away from it. A different output folder
  // is a different thing being measured — never diff across them.
  const sameDir = !!stored.current && stored.current.outputDir === snap.outputDir
  const base: Shelved | null = sameDir && stored.current ? { current: stored.current, previous: stored.previous } : stored.shelf[snap.outputDir] ?? null
  // The same build measured again: keep the time it was FIRST measured, so the next comparison
  // says "compared with the check on <when that build was first seen>", not the latest re-press.
  const recheck = !!base && sameFiles(base.current.files, snap.files)
  let previous: BundleSnapshot | null = base ? (recheck ? base.previous : base.current) : null
  if (previous && previous.outputDir !== snap.outputDir) previous = null
  const current: BundleSnapshot = recheck && base ? { ...snap, capturedAt: base.current.capturedAt } : snap
  // Set the folder being left aside (so coming back to it still has something to compare with).
  const shelf: Record<string, Shelved> = { ...stored.shelf }
  delete shelf[snap.outputDir]
  if (stored.current && !sameDir && isCandidate(stored.current.outputDir)) shelf[stored.current.outputDir] = { current: stored.current, previous: stored.previous }
  try {
    writeFileSync(storePath(project), JSON.stringify({ current, previous, choice: stored.choice, shelf } satisfies Stored), 'utf8')
  } catch {
    /* never throw — the measurement is still returned; only the next comparison is lost */
  }
  return {
    snapshot: snap,
    delta: previous ? bundleDelta(previous.files, snap.files) : null,
    previousAt: previous ? previous.capturedAt : null,
    // Either side hitting a cap means some files were not counted, so a difference may be an artifact.
    partial: snap.truncated || !!(previous && previous.truncated),
    candidates,
    // The remembered pick, even when that folder is empty right now — the card says so in words.
    chosenDir: stored.choice
  }
}
