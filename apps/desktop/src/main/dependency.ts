import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { architectureMap } from './index-service'
import { audit } from './audit'
import { inEnglish, message, type Said } from '../shared/say'
import type { DependencyFinding, DependencyReport } from '../shared/types'

/**
 * Dependency Health — a fully OFFLINE audit of package.json + lockfile, mirroring the
 * Security Gate's scan→verdict→findings discipline. It catches exactly what an AI-generated
 * app ships silently: unpinned version ranges (installs can drift/break), a missing lockfile
 * (installs not reproducible), a package declared in both deps and devDeps, a dependency that's
 * installed-but-never-imported, and a package imported-but-never-declared (a "phantom" that
 * breaks a clean install). NO network calls — it never invents CVEs, "out of date", or malware;
 * the language is "double-check the spelling" / "consider pinning", never a false scare.
 */

const MAX_FILE = 512 * 1024
// Non-semver specs that are INTENTIONAL (monorepo / local / registry protocol) — never "unpinned".
const NON_SEMVER = /^(workspace|file|link|portal|catalog|npm|git|github|git\+|http|https|bitbucket|gitlab):/i
// Node builtins a phantom check must ignore (bare 'fs', 'path', … and their node: forms).
const NODE_BUILTINS = new Set([
  'assert', 'async_hooks', 'buffer', 'child_process', 'cluster', 'console', 'constants', 'crypto', 'dgram',
  'diagnostics_channel', 'dns', 'domain', 'events', 'fs', 'http', 'http2', 'https', 'inspector', 'module', 'net', 'os',
  'path', 'perf_hooks', 'process', 'punycode', 'querystring', 'readline', 'repl', 'stream', 'string_decoder', 'sys',
  'timers', 'tls', 'trace_events', 'tty', 'url', 'util', 'v8', 'vm', 'wasi', 'worker_threads', 'zlib'
])
// Config-loaded-by-name tools/plugins are referenced as strings, not imports — never "unused".
const PLUGIN_NAME = /(^|\/)(eslint-plugin-|eslint-config-|babel-plugin-|babel-preset-|@babel\/plugin|@babel\/preset|postcss-|stylelint-|remark-|rehype-|vite-plugin-|rollup-plugin-|webpack)|(-loader$)|(-plugin$)/
const RANK: Record<DependencyFinding['severity'], number> = { high: 3, medium: 2, low: 1 }

// Curated map of KNOWN typosquats → the real package they impersonate. A curated blocklist (NOT a
// generic edit-distance scan) is used deliberately: a distance-1 scan against popular names accuses
// legitimate packages that merely *look* similar (nuxt≈next, vuex≈vue, vike≈vite, vest≈jest are all
// real, mainstream packages). This list only names the actual supply-chain typos seen in the wild, so
// we honour Dependency Health's contract — "never a false scare".
const KNOWN_TYPOSQUATS: Record<string, string> = {
  crossenv: 'cross-env',
  expres: 'express', expresss: 'express', exprees: 'express', exspress: 'express',
  loadsh: 'lodash', loadash: 'lodash', lodahs: 'lodash', lodas: 'lodash',
  momnet: 'moment', momment: 'moment',
  mongose: 'mongoose', monggose: 'mongoose', mongoos: 'mongoose',
  axioss: 'axios', axois: 'axios', aixos: 'axios',
  reqeust: 'request', reqest: 'request',
  chalck: 'chalk', chak: 'chalk',
  reactt: 'react', raect: 'react', recat: 'react',
  webpak: 'webpack', wbepack: 'webpack',
  typescirpt: 'typescript', typscript: 'typescript', tpyescript: 'typescript',
  dotnev: 'dotenv', dotenb: 'dotenv',
  nodemn: 'nodemon',
  jqeury: 'jquery', jquerry: 'jquery',
  eslnt: 'eslint', eslnit: 'eslint',
  pretttier: 'prettier', pretier: 'prettier',
  tailwindcs: 'tailwindcss', tailwnidcss: 'tailwindcss'
}
// Heavy runtime libs with a lighter, drop-in-ish suggestion (advisory only — size, never "bad").
const HEAVYWEIGHT: Record<string, string> = { moment: 'dependency.heavyMoment', lodash: 'dependency.heavyLodash' }
// Two packages that do the same job — only flagged when BOTH are present.
const OVERLAP_GROUPS: { name: string; members: string[] }[] = [
  { name: 'overlapDates', members: ['moment', 'dayjs', 'date-fns', 'luxon'] },
  { name: 'overlapHttp', members: ['axios', 'node-fetch', 'got', 'superagent'] },
  { name: 'overlapIds', members: ['uuid', 'nanoid', 'cuid'] }
]

// Packages that are legitimately in `dependencies` but used IMPLICITLY (a runtime shim/polyfill
// or a framework loaded by config), so a "you never import this" nudge would be a false alarm.
const IMPLICIT_RUNTIME = new Set([
  'tslib', 'core-js', 'core-js-pure', 'regenerator-runtime', '@babel/runtime', 'reflect-metadata',
  'zone.js', 'dotenv', 'source-map-support', 'whatwg-fetch'
])

/** Pure string-in → findings-out (unit-testable). importedPkgs = external package names actually imported. */
export function analyzeManifest(pkgJsonText: string, lockText: string | null, importedPkgs: Set<string>): DependencyFinding[] {
  let pkg: unknown
  try {
    pkg = JSON.parse(pkgJsonText)
  } catch {
    return [] // malformed package.json → calm empty result, never a throw
  }
  if (!pkg || typeof pkg !== 'object') return []
  const obj = (v: unknown): Record<string, string> => (v && typeof v === 'object' ? (v as Record<string, string>) : {})
  const deps = obj((pkg as { dependencies?: unknown }).dependencies)
  const devDeps = obj((pkg as { devDependencies?: unknown }).devDependencies)
  // A package listed as a peer/optional dependency IS declared — never a phantom when imported.
  const peerOpt = { ...obj((pkg as { peerDependencies?: unknown }).peerDependencies), ...obj((pkg as { optionalDependencies?: unknown }).optionalDependencies) }
  const hasLockfile = lockText != null
  const findings: DependencyFinding[] = []

  // Missing lockfile → installs aren't reproducible (only meaningful if there ARE deps).
  if (!hasLockfile && (Object.keys(deps).length || Object.keys(devDeps).length))
    findings.push({
      severity: 'medium',
      kind: 'no-lockfile',
      package: '',
      ...message('dependency.noLockfile')
    })

  // Unpinned ranges across ALL declared deps (a wildcard is always risky; a ^/~ range is only a
  // drift risk WITHOUT a lockfile — with one, the version is locked, so we don't nag).
  for (const [name, rangeRaw] of Object.entries({ ...devDeps, ...deps })) {
    const range = String(rangeRaw ?? '').trim()
    if (NON_SEMVER.test(range)) continue
    const wildcard = range === '' || range === '*' || range === 'x' || range === 'X' || range.toLowerCase() === 'latest'
    if (wildcard)
      findings.push({
        severity: 'high',
        kind: 'unpinned',
        package: name,
        ...(range ? message('dependency.anyVersion', { name, range }) : message('dependency.noVersion', { name }))
      })
    else if (!hasLockfile && /^[\^~]|^>=?|^</.test(range))
      findings.push({
        severity: 'low',
        kind: 'unpinned',
        package: name,
        ...message('dependency.range', { name, range })
      })
  }

  // Same package in both deps and devDeps.
  const devSet = new Set(Object.keys(devDeps))
  for (const name of Object.keys(deps))
    if (devSet.has(name))
      findings.push({ severity: 'medium', kind: 'duplicate', package: name, ...message('dependency.duplicate', { name }) })

  // Unused: declared in DEPENDENCIES (never devDeps — those are build/config tools, not imported)
  // but never imported. @types/* are type-only and never imported at runtime → excluded.
  for (const [name, rangeRaw] of Object.entries(deps)) {
    if (name.startsWith('@types/') || IMPLICIT_RUNTIME.has(name) || PLUGIN_NAME.test(name)) continue // type-only / implicit-runtime / config-loaded-by-name
    if (NON_SEMVER.test(String(rangeRaw ?? ''))) continue
    if (!importedPkgs.has(name))
      findings.push({ severity: 'low', kind: 'unused', package: name, ...message('dependency.unused', { name }) })
  }

  // Phantom: imported in code but declared nowhere (breaks a clean install). Skip node builtins.
  const declared = new Set([...Object.keys(deps), ...Object.keys(devDeps), ...Object.keys(peerOpt)])
  for (const name of importedPkgs) {
    if (!name || NODE_BUILTINS.has(name) || name.startsWith('node:') || declared.has(name)) continue
    findings.push({ severity: 'medium', kind: 'phantom', package: name, ...message('dependency.phantom', { name }) })
  }

  const allNames = [...Object.keys(deps), ...Object.keys(devDeps)]
  // Typosquat: a declared name that MATCHES a curated list of real supply-chain typos → a likely
  // spelling slip. A gentle QUESTION, never a malware accusation — and never fired for a legitimate
  // package that merely resembles a popular one (nuxt/vuex/vike/… are not in the list, so never flagged).
  for (const name of allNames) {
    const real = KNOWN_TYPOSQUATS[name.toLowerCase()]
    if (real && real !== name) findings.push({ severity: 'medium', kind: 'typosquat', package: name, ...message('dependency.typo', { name, real }) })
  }
  // Heavyweight: a large runtime dep with a lighter alternative (dependencies only — size, not "bad").
  for (const name of Object.keys(deps)) {
    if (HEAVYWEIGHT[name]) findings.push({ severity: 'low', kind: 'heavyweight', package: name, ...message(HEAVYWEIGHT[name], { name }) })
  }
  // Overlap: two packages doing the same job — flag the group ONCE when 2+ are present.
  const declaredSet = new Set(allNames)
  for (const g of OVERLAP_GROUPS) {
    const present = g.members.filter((m) => declaredSet.has(m))
    if (present.length >= 2) findings.push({ severity: 'low', kind: 'overlap', package: present.join(' + '), ...message(`dependency.${g.name}`, { names: { all: present } }) })
  }

  return findings.sort((a, b) => RANK[b.severity] - RANK[a.severity] || a.package.localeCompare(b.package))
}

// ---------------------------------------------------------------- Offline license check
// Reads the license each DIRECT runtime dependency DECLARES in node_modules/<pkg>/package.json.
// Fully offline, advisory only: it reports what the package itself states and never guesses — a
// package that isn't installed, or a license we don't recognise, produces NO finding.
const MAX_LICENSE_PKGS = 400
const MAX_LICENSE_LABEL = 60
const SAFE_PKG_NAME = /^(@[a-z0-9~][a-z0-9._~-]*\/)?[a-z0-9~][a-z0-9._~-]*$/i
export type LicenseLevel = 'missing' | 'unknown' | 'permissive' | 'weak' | 'strong'
const LEVEL_RANK: Record<Exclude<LicenseLevel, 'missing' | 'unknown'>, number> = { permissive: 0, weak: 1, strong: 2 }

/** The license a package.json DECLARES, as one expression string — null when none is declared.
 * Handles the modern "license" string, the legacy {type} object, and the legacy "licenses" array
 * (old npm convention: a list means "any one of these", so it is joined with OR). */
export function declaredLicense(pkg: unknown): string | null {
  if (!pkg || typeof pkg !== 'object') return null
  const one = (v: unknown): string | null => {
    if (typeof v === 'string') return v.trim() || null
    if (v && typeof v === 'object') {
      const t = (v as { type?: unknown; name?: unknown }).type ?? (v as { name?: unknown }).name
      return typeof t === 'string' && t.trim() ? t.trim() : null
    }
    return null
  }
  const many = (v: unknown): string | null => {
    if (!Array.isArray(v)) return one(v)
    const parts = v.slice(0, 20).map(one).filter((x): x is string => !!x)
    return parts.length ? (parts.length === 1 ? parts[0] : parts.map((x) => `(${x})`).join(' OR ')) : null
  }
  const p = pkg as { license?: unknown; licenses?: unknown }
  return many(p.license) ?? many(p.licenses)
}

/** One license name (SPDX id or free text) → how restrictive it is. Unrecognised → 'unknown'. */
function classifyOne(raw: string): LicenseLevel {
  const s = raw.trim().toUpperCase()
  if (!s) return 'unknown'
  // Order matters: AGPL and LGPL both contain "GPL".
  if (/AGPL|\bAFFERO\b|^SSPL|SERVER SIDE PUBLIC/.test(s)) return 'strong'
  if (/LGPL|\bLESSER\b|\bLIBRARY GENERAL PUBLIC/.test(s)) return 'weak' // incl. "GNU Lesser GPL"
  if (/\bGPL|GENERAL PUBLIC LICEN/.test(s) || /^OSL-/.test(s)) return 'strong'
  if (/^MPL\b|MOZILLA PUBLIC|^EPL\b|ECLIPSE PUBLIC|^CDDL|^EUPL|^CECILL|^CC-BY-SA/.test(s)) return 'weak'
  if (/\b(MIT|ISC|BSD|APACHE|UNLICENSE|CC0|ZLIB|WTFPL|0BSD|BLUEOAK|PUBLIC DOMAIN|X11|PYTHON-2\.0|ARTISTIC-2\.0|CC-BY-[34]\.0)\b/.test(s)) return 'permissive'
  return 'unknown'
}
const known = (l: LicenseLevel): l is 'permissive' | 'weak' | 'strong' => l === 'permissive' || l === 'weak' || l === 'strong'
/** OR = the user may CHOOSE, so the least restrictive recognised option wins ("GPL-3.0 OR MIT" is
 * permissive). An unrecognised option is not treated as an escape hatch. */
const pickOr = (ls: LicenseLevel[]): LicenseLevel => {
  const k = ls.filter(known)
  return k.length ? k.reduce((a, b) => (LEVEL_RANK[b] < LEVEL_RANK[a] ? b : a)) : 'unknown'
}
/** AND = every part applies, so the most restrictive recognised part wins. */
const pickAnd = (ls: LicenseLevel[]): LicenseLevel => {
  const k = ls.filter(known)
  return k.length ? k.reduce((a, b) => (LEVEL_RANK[b] > LEVEL_RANK[a] ? b : a)) : 'unknown'
}

/** Pure: a declared license expression → its level. Understands SPDX expressions (OR / AND / WITH,
 * brackets); falls back to a free-text read ("GNU GPL v3", "Dual MIT/GPL"). Never throws. */
export function classifyLicense(expr: string | null | undefined): LicenseLevel {
  const text = (expr ?? '').trim()
  // UNLICENSED = npm's marker for "no permission granted" (NOT the permissive "Unlicense").
  if (!text || /^\(?\s*UNLICENSED\s*\)?$/i.test(text)) return 'missing'
  if (/^SEE LICEN[SC]E IN /i.test(text)) return 'unknown' // custom terms in a file — we don't guess
  const toks = (text.slice(0, 600).match(/\(|\)|[^\s()]+/g) ?? []).slice(0, 80)
  let i = 0
  const isOp = (t: string | undefined, op: string): boolean => !!t && t.toUpperCase() === op
  const atom = (): LicenseLevel => {
    const t = toks[i]
    if (t === undefined || t === ')' || isOp(t, 'OR') || isOp(t, 'AND') || isOp(t, 'WITH')) throw new Error('bad')
    if (t === '(') {
      i++
      const v = or()
      if (toks[i] !== ')') throw new Error('bad')
      i++
      return v
    }
    i++
    // "MIT/GPL" and "MIT,GPL" written as ONE word are the legacy way to offer a choice (not a URL).
    const alts = t.includes('://') ? [t] : t.split(/[/,]/).filter(Boolean)
    let v = alts.length > 1 ? pickOr(alts.map(classifyOne)) : classifyOne(t)
    if (isOp(toks[i], 'WITH')) {
      // "GPL-2.0 WITH Classpath-exception": an exception loosens the terms — still worth a look.
      i += 2
      if (i > toks.length) throw new Error('bad')
      if (v === 'strong') v = 'weak'
    }
    return v
  }
  const and = (): LicenseLevel => {
    const parts = [atom()]
    while (isOp(toks[i], 'AND')) {
      i++
      parts.push(atom())
    }
    return pickAnd(parts)
  }
  function or(): LicenseLevel {
    const parts = [and()]
    while (isOp(toks[i], 'OR')) {
      i++
      parts.push(and())
    }
    return pickOr(parts)
  }
  try {
    const v = or()
    if (i === toks.length) return v
  } catch {
    /* not a valid SPDX expression — read it as free text below */
  }
  // Free text. "A/B", "A, B" and "A or B" are the legacy ways to offer a choice.
  const alts = text.split(/\s*[/,]\s*|\s+or\s+/i).filter(Boolean)
  return alts.length > 1 ? pickOr(alts.map(classifyOne)) : classifyOne(text)
}

/** Pure: one installed package's package.json TEXT → a license finding, or null (fine / unknown /
 * unreadable). Advisory wording only — it reports what the package declares, nothing more. */
export function licenseFinding(name: string, installedPkgJsonText: string, hasLicenseFile?: () => boolean): DependencyFinding | null {
  let pkg: unknown
  try {
    pkg = JSON.parse(installedPkgJsonText.replace(/^\uFEFF/, '')) // tolerate a byte-order mark
  } catch {
    return null // malformed → say nothing rather than guess
  }
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) return null
  const expr = declaredLicense(pkg)
  const level = classifyLicense(expr)
  // Nothing declared in package.json, but the package ships a LICENSE file: it DOES state its terms —
  // we just don't read licence prose offline, so say nothing rather than claim "no license".
  if (level === 'missing' && !expr && hasLicenseFile?.()) return null
  if (level === 'missing')
    return {
      severity: 'low',
      kind: 'license-missing',
      package: name,
      ...message(expr ? 'dependency.unlicensed' : 'dependency.noLicense', { name })
    }
  if (level !== 'strong' && level !== 'weak') return null
  // eslint-disable-next-line no-control-regex
  const clean = (expr ?? '').replace(/[\u0000-\u001f\u007f"`<>]/g, ' ').replace(/\s+/g, ' ').trim()
  const label = clean.length > MAX_LICENSE_LABEL ? clean.slice(0, MAX_LICENSE_LABEL) + '…' : clean
  return level === 'strong'
    ? {
        severity: 'medium',
        kind: 'license-copyleft',
        package: name,
        ...message('dependency.strongLicense', { name, license: label })
      }
    : {
        severity: 'low',
        kind: 'license-copyleft',
        package: name,
        ...message('dependency.weakLicense', { name, license: label })
      }
}

/** Reads node_modules for each DIRECT runtime dependency (dependencies + optionalDependencies —
 * devDependencies are build tools that aren't shipped inside the product). `checked: null` means
 * node_modules is absent, so NOTHING is said about licenses. Bounded; never throws. */
export function licenseFindings(root: string, pkgJsonText: string): { findings: DependencyFinding[]; checked: number | null } {
  try {
    const nm = join(root, 'node_modules')
    if (!existsSync(nm) || !statSync(nm).isDirectory()) return { findings: [], checked: null }
    const pkg = JSON.parse(pkgJsonText) as { dependencies?: unknown; optionalDependencies?: unknown } | null
    if (!pkg || typeof pkg !== 'object') return { findings: [], checked: 0 }
    const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
    const direct = { ...obj(pkg.optionalDependencies), ...obj(pkg.dependencies) }
    const findings: DependencyFinding[] = []
    let checked = 0
    for (const [name, spec] of Object.entries(direct)) {
      if (checked >= MAX_LICENSE_PKGS) break
      if (!SAFE_PKG_NAME.test(name) || name.includes('..')) continue // never build a path from an odd name
      if (/^(workspace|file|link|portal):/i.test(String(spec ?? ''))) continue // the user's own local package
      let text: string | null = null
      const dir = join(nm, name)
      const hasLicenseFile = (): boolean => {
        try {
          return readdirSync(dir).slice(0, 2000).some((f) => /^(licen[sc]e|copying|unlicense)([.-]|$)/i.test(f))
        } catch {
          return false
        }
      }
      try {
        const p = join(dir, 'package.json')
        if (existsSync(p) && statSync(p).size <= MAX_FILE) text = readFileSync(p, 'utf8')
      } catch {
        text = null
      }
      if (text == null) continue // not installed / unreadable → say nothing
      checked++
      const f = licenseFinding(name, text, hasLicenseFile)
      if (f) findings.push(f)
    }
    return { findings, checked }
  } catch {
    return { findings: [], checked: null }
  }
}

const readIfSmall = (p: string): string | null => {
  try {
    return existsSync(p) && statSync(p).size <= MAX_FILE ? readFileSync(p, 'utf8') : existsSync(p) ? '' : null
  } catch {
    return null
  }
}

const NO_MANIFEST: Said[] = [{ code: 'dependency.verdict.noManifest' }]

export function dependencyAudit(root: string): DependencyReport {
  const pkgPath = join(root, 'package.json')
  const pkgText = readIfSmall(pkgPath)
  if (pkgText == null) return { ok: true, verdict: inEnglish(NO_MANIFEST), said: NO_MANIFEST, findings: [], depCount: 0, hasLockfile: false }

  // Cover every package manager's lockfile (bun.lockb is BINARY — presence is all we need).
  let lockText: string | null = null
  for (const ln of ['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock']) {
    const t = readIfSmall(join(root, ln))
    if (t != null) {
      lockText = t
      break
    }
  }
  if (lockText == null && existsSync(join(root, 'bun.lockb'))) lockText = '' // binary bun lockfile → present
  // full:true so the imported-package set is COMPLETE — a package ranked past the top-20 must not
  // look "unused".
  const imported = new Set(architectureMap(root, { full: true }).externalDeps.map((d) => d.name))
  const lic = licenseFindings(root, pkgText)
  const findings = [...analyzeManifest(pkgText, lockText, imported), ...lic.findings].sort((a, b) => RANK[b.severity] - RANK[a.severity] || a.package.localeCompare(b.package))

  let depCount = 0
  try {
    const p = JSON.parse(pkgText)
    depCount = Object.keys(p.dependencies ?? {}).length + Object.keys(p.devDependencies ?? {}).length
  } catch {
    /* already handled in analyzeManifest */
  }
  const high = findings.filter((f) => f.severity === 'high').length
  const ok = findings.length === 0
  const said: Said[] = [
    ok
      ? { code: 'dependency.verdict.ok' }
      : high
        ? { code: 'dependency.verdict.breaking', vars: { n: findings.length, high } }
        : { code: 'dependency.verdict.check', vars: { n: findings.length } }
  ]
  const verdict = inEnglish(said)
  audit('dependency-audit', `${root}: ${findings.length} findings`)
  return { ok, verdict, said, findings, depCount, hasLockfile: lockText != null, licensesChecked: lic.checked }
}
