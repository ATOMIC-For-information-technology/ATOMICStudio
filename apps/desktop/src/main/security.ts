import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import * as fsService from './fs-service'
import { audit } from './audit'
import { qualifyClean, type CapReason, type Coverage } from '../shared/coverage'
import { inEnglish, message, type Said } from '../shared/say'
import type { SecurityFinding, SecurityReport } from '../shared/types'

/**
 * Pre-Ship Security Gate — a non-coder-readable "is this safe to launch?" check.
 * Scans the project for the mistakes AI app-builders ship silently: hardcoded
 * secrets/keys, committed .env files, private keys, and world-open access. Every
 * finding is phrased as a plain-English "fix this before you go live". This is a
 * heuristic gate, not a full audit — it catches the CVE-2025-48757 class.
 */

const SCAN_EXT = /\.(tsx?|jsx?|mjs|cjs|vue|svelte|py|rb|php|go|rs|java|json|ya?ml|env|txt|html|sh)$/i
const MAX_FILE = 512 * 1024
const MAX_FILES = 600

/** Secret rules are never 'low' — that severity is reserved for tidy-up notes (junk folders). */
type SecretSeverity = Exclude<SecurityFinding['severity'], 'low'>

interface Rule {
  id: string
  re: RegExp
  severity: SecretSeverity
}

/** What each rule says to a person is the wording entry `security.rule.<id>`. */
const RULES: Rule[] = [
  { id: 'aws-key', re: /AKIA[0-9A-Z]{16}/, severity: 'critical' },
  { id: 'private-key', re: /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY(?: BLOCK)?-----/, severity: 'critical' },
  { id: 'google-key', re: /AIza[0-9A-Za-z_-]{35}/, severity: 'high' },
  // \b before sk- (so it can't match inside ta**sk-**, di**sk-**, ri**sk-** …) and
  // a no-hyphen tail (so a real key's high-entropy run matches but kebab-case
  // words like task-management-controller do not). Optional proj- catches new keys.
  { id: 'openai-key', re: /\bsk-(?:proj-)?[A-Za-z0-9_]{20,}/, severity: 'high' },
  { id: 'slack-token', re: /xox[baprs]-[0-9A-Za-z-]{10,}/, severity: 'high' },
  { id: 'generic-secret', re: /(?:api[_-]?key|secret|password|passwd|token)\s*[:=]\s*["'][^"'\s]{12,}["']/i, severity: 'medium' },
  { id: 'jwt', re: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, severity: 'medium' }
]

// Placeholders that should NOT be flagged. Tested against the MATCHED secret
// itself (not the whole line) so an innocuous token elsewhere on the line — a
// TS generic, `example.com`, a comment — can never suppress a real key.
const PLACEHOLDER = /(your[_-]?key|example|placeholder|xxx+|changeme|dummy|test[_-]?key|not-needed|redacted|\*{3,})/i

const MAX_VISITED = 20_000 // hard bound on directory entries traversed (huge asset trees)

// ---- Upload-Safety: which present secret/junk files would go to GitHub because .gitignore misses them ----
// Files that must NEVER be pushed (excluding .env — scanProject's committed-.env rule already covers it).
// Covers modern OpenSSH private keys (ed25519/ecdsa/dsa, incl. FIDO _sk) — not just id_rsa.
const LEAK_SENSITIVE = /(^|\/)(id_(rsa|dsa|ecdsa|ed25519)(_sk)?(\.[A-Za-z0-9]+)?|[^/]+\.pem|[^/]+\.key|[^/]+\.p12|[^/]+\.pfx|credentials\.json|service-account\.json)$/i

// Glob → regex: ** crosses directories (.*), * stays within a segment ([^/]*), ? is one non-slash char.
const globToRegex = (g: string): string =>
  g
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '[^/]')
    .replace(/\u0000/g, '.*')

/** Conservative gitignore match: does `pattern` ignore `path`? Handles trailing-slash dirs, leading-slash
 * anchors, *.ext / ? globs, `**` cross-directory globs, and per-segment basename matching. NOT a full
 * gitignore engine — but it errs toward matching (a MISS would falsely warn), so a leading double-star
 * and bare names both resolve a file at any depth. */
function matchGitignore(pattern: string, path: string): boolean {
  let pat = pattern
  const anchored = pat.startsWith('/')
  if (anchored) pat = pat.replace(/^\/+/, '')
  const dirOnly = pat.endsWith('/')
  if (dirOnly) pat = pat.replace(/\/+$/, '')
  const anyDepth = pat.startsWith('**/')
  if (anyDepth) pat = pat.slice(3) // "**/name" ignores name at ANY depth (incl. root)
  if (!pat) return false
  const parts = path.split('/')
  if (!pat.includes('/') && !anchored) {
    // basename pattern → matches ANY path segment. A directory-only pattern (name/) matches only a
    // DIRECTORY, so it must land on a non-leaf segment — never a same-named FILE.
    const rx = new RegExp('^' + globToRegex(pat) + '$')
    return (dirOnly ? parts.slice(0, -1) : parts).some((s) => rx.test(s))
  }
  // anchored or contains a slash → match from the project root. A dir-only pattern must be FOLLOWED by
  // a slash (i.e. the path is under that directory); otherwise allow an optional "everything under it" tail.
  const body = globToRegex(pat)
  // A leading double-star keeps its "any depth" meaning when more path follows it (e.g. the common
  // "**/node_modules/**"): the rest may start at the root or under any folder.
  return new RegExp('^' + (anyDepth ? '(.*/)?' : '') + body + (dirOnly ? '/' : '(/.*)?$')).test(path)
}

/** Did `pattern` ignore `path` by excluding one of its PARENT DIRECTORIES (vs matching the leaf file)?
 * Git can't re-include a file whose parent dir is excluded, so a `!` negation must not override this. */
function isDirExclusion(pattern: string, path: string): boolean {
  let pat = pattern
  if (pat.startsWith('/')) pat = pat.replace(/^\/+/, '')
  if (pat.endsWith('/')) return true // an explicit directory pattern
  const anyDepth = pat.startsWith('**/')
  if (anyDepth) pat = pat.slice(3)
  const parts = path.split('/')
  if (!pat.includes('/')) {
    const rx = new RegExp('^' + globToRegex(pat) + '$')
    return parts.slice(0, -1).some((s) => rx.test(s)) // matched a non-leaf segment → a parent dir
  }
  return new RegExp('^' + (anyDepth ? '(.*/)?' : '') + globToRegex(pat) + '/').test(path) // matched a strict prefix → a parent dir
}

/** PURE: of the PRESENT sensitive/junk paths, which are NOT protected by .gitignore. Later rules and
 * `!negation` override earlier ones (gitignore semantics). `sensitive` = a secret file (vs bulky junk). */
export function scanIgnore(gitignoreText: string, presentPaths: string[]): { path: string; sensitive: boolean }[] {
  const rules = gitignoreText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  const isIgnored = (p: string): boolean => {
    let ig = false
    let byDir = false // whether the current ignore came from excluding a PARENT DIRECTORY
    for (const raw of rules) {
      const neg = raw.startsWith('!')
      const pat = neg ? raw.slice(1) : raw
      if (!matchGitignore(pat, p)) continue
      if (neg) {
        // Git rule: a file whose parent directory is excluded cannot be re-included by `!`. So a
        // negation only un-ignores when the ignore was a direct file match, never a parent-dir exclusion.
        if (!byDir) ig = false
      } else {
        ig = true
        byDir = isDirExclusion(pat, p)
      }
    }
    return ig
  }
  const out: { path: string; sensitive: boolean }[] = []
  for (const p of presentPaths) if (!isIgnored(p)) out.push({ path: p, sensitive: LEAK_SENSITIVE.test(p) })
  return out
}

// ---- Upload-Safety, junk half: bulky/generated things that are PRESENT but that .gitignore misses ----
// These are LOW tidy-up notes, never security problems: uploading node_modules is wasteful, not a leak.
const JUNK_DIRS = new Set(['node_modules', 'dist', 'build', '.next', '.venv', '__pycache__'])
const JUNK_MAX_DEPTH = 4 // junk that matters sits near the top; deeper is a monorepo's business
const JUNK_MAX_ENTRIES = 5000 // hard bound on directory entries this pass may look at
const JUNK_MAX_DIRS = 8 // one row per junk folder, capped so a monorepo can't flood the gate
// What a GENERATED `build` folder looks like one level in. `build/` is also where desktop apps keep
// hand-made packaging resources (icons, entitlements) that MUST be uploaded — so a bare name is not enough.
// A plain .js/.css file is NOT proof: `build/` is just as often a folder of hand-written build SCRIPTS
// (build/webpack.config.js, build/build.js) that must be uploaded. Only things a person does not write
// by hand count — compiled binaries, source maps, minified or content-hashed bundles, a web build's
// index.html / asset manifest. Missing a real output folder says nothing false; telling someone to
// stop uploading their own scripts would.
const BUILD_OUTPUT_FILE = /(\.(map|class|jar|o|obj|pyc|whl|exe|dll|so|dylib|apk|aab|ipa)|\.min\.(m?js|css)|[.-][0-9a-f]{8,}\.(m?js|css)|^index\.html|^asset-manifest\.json|^bundle\.js)$/i
const BUILD_OUTPUT_DIR = new Set(['static', 'intermediates', 'outputs', 'generated', 'classes', 'libs', 'cmakefiles', 'debug', 'release'])

export interface JunkPresence {
  /** Project-relative junk FOLDERS found (never descended into). */
  dirs: string[]
  /** Project-relative .DS_Store files found. */
  dsStore: string[]
  /** Project-relative *.log files found. */
  logs: string[]
  /** The look-around hit its depth/entry bound, so there may be more than is listed. */
  capped: boolean
}

function looksGeneratedBuild(abs: string): boolean {
  try {
    return readdirSync(abs, { withFileTypes: true })
      .slice(0, 200)
      .some((d) => (d.isDirectory() ? BUILD_OUTPUT_DIR.has(d.name.toLowerCase()) || /^(bdist|lib|temp)\./i.test(d.name) : BUILD_OUTPUT_FILE.test(d.name)))
  } catch {
    return false
  }
}

/** Which junk folders/files are PRESENT in the project (bounded, shallow, never follows symlinks,
 * never opens a file, never descends into a junk folder or .git). Says nothing about .gitignore. */
export function findJunk(root: string): JunkPresence {
  const out: JunkPresence = { dirs: [], dsStore: [], logs: [], capped: false }
  let seen = 0
  const walk = (rel: string, depth: number): void => {
    let entries: import('node:fs').Dirent[]
    try {
      entries = readdirSync(rel ? join(root, rel) : root, { withFileTypes: true })
    } catch {
      return
    }
    for (const d of entries) {
      if (++seen > JUNK_MAX_ENTRIES) {
        out.capped = true
        return
      }
      const path = rel ? `${rel}/${d.name}` : d.name
      if (d.isSymbolicLink()) continue
      if (d.isDirectory()) {
        if (d.name === '.git') continue
        if (JUNK_DIRS.has(d.name)) {
          if (d.name !== 'build' || looksGeneratedBuild(join(root, path))) {
            out.dirs.push(path)
            continue
          }
        }
        if (depth >= JUNK_MAX_DEPTH) out.capped = true
        else walk(path, depth + 1)
      } else if (d.name === '.DS_Store') out.dsStore.push(path)
      else if (/\.log$/i.test(d.name)) out.logs.push(path)
    }
  }
  walk('', 0)
  return out
}

/** A .gitignore that sits ABOVE the opened folder, with the folder's path below it ("apps/web"). */
export interface OuterIgnore {
  prefix: string
  text: string
}

/**
 * When the opened folder is INSIDE a bigger git project (an app in a monorepo), the .gitignore files
 * above it apply too — that is usually where "node_modules" is listed. Walks up to the folder that
 * holds `.git` and returns each .gitignore found on the way. Not inside a git project (or the opened
 * folder is itself the top) → nothing: a stray .gitignore in some parent folder governs nothing.
 * Bounded, read-only, never throws.
 */
export function outerIgnores(root: string): OuterIgnore[] {
  try {
    if (existsSync(join(root, '.git'))) return []
    const found: OuterIgnore[] = []
    let dir = root
    for (let i = 0; i < 12; i++) {
      const up = dirname(dir)
      if (up === dir) return [] // reached the top of the disk without meeting a git project
      dir = up
      const prefix = relative(dir, root).split(/[\\/]+/).join('/')
      try {
        found.push({ prefix, text: readFileSync(join(dir, '.gitignore'), 'utf8') })
      } catch {
        /* no .gitignore at this level */
      }
      if (existsSync(join(dir, '.git'))) return found
    }
    return []
  } catch {
    return []
  }
}

/**
 * PURE: turn present junk + the .gitignore text into LOW findings — only for what .gitignore does NOT
 * cover. One row per junk folder (capped), and ONE grouped row each for .DS_Store and *.log files so
 * twenty log files are one note, not twenty. Wording is "would be uploaded if you pushed" + the exact
 * line to add; it never claims a leak.
 */
export function junkFindings(gitignoreText: string, junk: Pick<JunkPresence, 'dirs' | 'dsStore' | 'logs'>, outer: OuterIgnore[] = []): SecurityFinding[] {
  const unignored = (paths: string[]): string[] => {
    let left = scanIgnore(gitignoreText, paths).map((x) => x.path)
    // A .gitignore higher up the same git project covers this folder too (see outerIgnores).
    for (const o of Array.isArray(outer) ? outer : []) {
      if (!left.length || !o || typeof o.text !== 'string' || !o.prefix) continue
      const head = o.prefix + '/'
      const still = new Set(scanIgnore(o.text, left.map((p) => head + p)).map((x) => x.path.slice(head.length)))
      left = left.filter((p) => still.has(p))
    }
    return left
  }
  const out: SecurityFinding[] = []
  // A folder is probed as "<dir>/_" so directory-only patterns ("node_modules/", "dist/*") match it.
  const dirs = unignored(junk.dirs.map((d) => `${d}/_`)).map((p) => p.slice(0, -2))
  for (const d of dirs.slice(0, JUNK_MAX_DIRS)) {
    const name = d.split('/').pop() ?? d
    const what = name === 'node_modules' || name === '.venv' ? 'junkLibraries' : name === '__pycache__' ? 'junkCache' : 'junkBuild'
    out.push({ severity: 'low', file: d, line: 0, ...message(`security.${what}`, { dir: d, line: `${name}/` }) })
  }
  if (dirs.length > JUNK_MAX_DIRS) {
    const extra = dirs.length - JUNK_MAX_DIRS
    out.push({ severity: 'low', file: dirs[JUNK_MAX_DIRS], line: 0, ...message('security.junkMore', { n: extra }) })
  }
  const group = (paths: string[], code: string): void => {
    const left = unignored(paths)
    if (!left.length) return
    out.push({ severity: 'low', file: left[0], line: 0, ...message(code, { n: left.length }) })
  }
  group(junk.dsStore, 'security.dsStore')
  group(junk.logs, 'security.logs')
  return out
}

/**
 * Per-line secret/key scan — the SINGLE matching loop shared by the whole-project gate (scanProject)
 * AND the staged-edit guard (scanStagedSecrets), so the two can never drift on rules or placeholders.
 * Returns one finding per matching line (first matching rule wins), with a 1-based line number RELATIVE
 * to the passed array; the caller supplies the file path. Placeholder tokens are suppressed. Pure.
 */
export function scanLines(lines: string[]): { severity: SecretSeverity; line: number; message: string; said?: Said[] }[] {
  const out: { severity: SecretSeverity; line: number; message: string; said?: Said[] }[] = []
  lines.forEach((line, i) => {
    if (out.length >= 100) return
    if (line.length > 4000) return
    for (const rule of RULES) {
      const m = rule.re.exec(line)
      // Test the placeholder filter against the MATCHED secret, not the whole line.
      if (m && !PLACEHOLDER.test(m[0])) {
        out.push({ severity: rule.severity, line: i + 1, ...message(`security.rule.${rule.id}`) })
        break
      }
    }
  })
  return out
}

export function scanProject(root: string): SecurityReport {
  const findings: SecurityFinding[] = []
  let files = 0
  let visited = 0
  // Every branch below that silently gives up is recorded here, so a clean verdict can never be stated
  // about a part of the project this scan never opened.
  const reasons = new Set<CapReason>()
  let findingsTotal = 0
  const leakFiles: string[] = [] // present sensitive files (id_rsa/*.pem/*.key/credentials…) collected during the walk

  const noteCaps = (): void => {
    if (files >= MAX_FILES) reasons.add('file-cap')
    if (visited >= MAX_VISITED) reasons.add('entry-cap')
    if (findings.length >= 100) reasons.add('finding-cap')
  }
  const walk = (rel: string): void => {
    if (files >= MAX_FILES || visited >= MAX_VISITED || findings.length >= 100) {
      noteCaps()
      return
    }
    for (const entry of fsService.listDir(root, rel)) {
      if (files >= MAX_FILES || visited >= MAX_VISITED || findings.length >= 100) {
        noteCaps()
        return
      }
      visited++ // count EVERY entry so a huge non-code tree can't run unbounded
      if (entry.isDir) {
        walk(entry.path)
        continue
      }
      // A committed .env is itself a finding (should be gitignored). Real env
      // files only — .example/.sample/.template/.dist are meant to be committed.
      if (/(^|\/)\.env(\.|$)/.test(entry.path) && !/\.(example|sample|template|dist)$/.test(entry.path)) {
        findings.push({ severity: 'high', file: entry.path, line: 0, ...message('security.envFile') })
      }
      // Upload-Safety: remember a present secret file (a private key, credentials…) so we can later
      // check whether .gitignore actually shields it from a GitHub push.
      if (LEAK_SENSITIVE.test(entry.path)) leakFiles.push(entry.path)
      if (!SCAN_EXT.test(entry.name)) continue
      files++
      try {
        const abs = join(root, entry.path)
        if (statSync(abs).size > MAX_FILE) {
          reasons.add('too-big') // counted as scanned, but its contents were never read
          continue
        }
        const lines = readFileSync(abs, 'utf8').split('\n')
        for (const f of scanLines(lines)) {
          findingsTotal++ // the TRUE number found, even past the collection cap
          if (findings.length >= 100) {
            reasons.add('finding-cap')
            continue
          }
          findings.push({ severity: f.severity, file: entry.path, line: f.line, message: f.message, said: f.said })
        }
      } catch {
        reasons.add('unreadable')
      }
    }
  }
  walk('')

  // Upload-Safety: which present SECRET files would go to GitHub because .gitignore misses them —
  // directly enforcing "never upload secrets". .env is deliberately NOT re-checked here (the committed-.env
  // finding above already covers it: dedup, never double-reported). Absent .gitignore → nothing protected.
  let gitignore = ''
  try {
    gitignore = readFileSync(join(root, '.gitignore'), 'utf8')
  } catch {
    /* no .gitignore → every secret file is unprotected */
  }
  if (leakFiles.length && findings.length < 100) {
    for (const leak of scanIgnore(gitignore, leakFiles)) {
      findingsTotal++
      if (findings.length >= 100) {
        reasons.add('finding-cap')
        continue
      }
      findings.push({ severity: 'high', file: leak.path, line: 0, ...message('security.leak', { file: leak.path }) })
    }
  }

  // Upload-Safety, junk half: generated/bulky things .gitignore misses → LOW tidy-up notes. They are
  // listed but never counted as problems: `ok`, the verdict's count and its wording ignore them.
  // Never let a junk look-around throw the whole gate.
  let notes: SecurityFinding[] = []
  try {
    notes = junkFindings(gitignore, findJunk(root), outerIgnores(root))
  } catch {
    notes = []
  }
  for (const n of notes) {
    findingsTotal++
    if (findings.length >= 100) {
      reasons.add('finding-cap')
      continue
    }
    findings.push(n)
  }

  const rank = { critical: 3, high: 2, medium: 1, low: 0 }
  findings.sort((a, b) => rank[b.severity] - rank[a.severity])
  const worst = findings[0]?.severity
  const problems = findings.filter((f) => f.severity !== 'low').length
  const tidy = findings.length - problems
  // NOTE: rendering fewer rows than we found is NOT a coverage gap — `moreLine` says "…and N more".
  // 'finding-cap' means we genuinely STOPPED COLLECTING, i.e. more problems exist than we hold.
  const coverage: Coverage = { read: files, capped: reasons.size > 0, reasons: [...reasons], shown: Math.min(findings.length, 60), total: Math.max(findingsTotal, findings.length) }
  // NEVER an unqualified all-clear about a project we only partly read: on a partial scan the
  // confident "Looks safe to ship" lead is DROPPED entirely, not merely footnoted.
  const answer: Said = !problems
    ? { code: coverage.capped ? 'security.verdict.cleanPart' : 'security.verdict.clean' }
    : { code: worst === 'critical' ? 'security.verdict.critical' : 'security.verdict.fix', vars: { n: problems } }
  const tidyNote: Said[] = tidy ? [{ code: 'security.verdict.tidy', vars: { n: tidy } }] : []
  const lead = inEnglish([answer])
  const verdict = [problems ? lead : qualifyClean(lead, coverage), ...tidyNote.map((t) => inEnglish([t]))].join(' ')

  audit('security-scan', `${findings.length} findings in ${files} files`)
  return { ok: problems === 0, verdict, said: [answer, ...tidyNote], findings: findings.slice(0, 60), filesScanned: files, coverage, findingsTotal: coverage.total ?? findings.length }
}
