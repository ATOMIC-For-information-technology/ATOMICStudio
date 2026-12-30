import type { DependencyFinding, DependencyReport, DesignReview, DriftReport, ProjectInsight, SecurityReport, StagedEdit } from './types'
import type { Translator } from '../renderer/src/i18n/core'

/** A fixed sentence: the dictionary's when a speaker is given, else the English beside it. */
const say = (tr: Translator | undefined, key: string, english: string, vars?: Record<string, string | number>): string =>
  tr ? (vars ? tr.tf(key, vars) : tr.t(key)) : english
/** A counted sentence, in the right plural form for the language. */
const sayN = (tr: Translator | undefined, key: string, n: number, english: string, vars?: Record<string, string | number>): string =>
  tr ? tr.tn(key, n, vars) : english

/**
 * Fix-First Action Plan — the triage spine. A PURE fold over the signals the app already
 * computes (tech-debt/tests from Insight, the Security Gate, Design Review, Architecture Drift)
 * into ONE ranked "do these next" list, so a non-coder gets a plain-English to-do instead of
 * reading four dashboards and a bare 0-100 score. No I/O, no model — recomputed on demand.
 */
export type ActionSeverity = 'critical' | 'high' | 'medium' | 'low'
/** Which shipped tool fixes this item — the card's "go here" button routes on it. */
export type ActionKind = 'security' | 'tests' | 'drift' | 'design' | 'debt' | 'deps'

/** Which of the four dependency items this is — language-neutral, so nothing has to read the title. */
export type DepsTopic = 'packages' | 'lockfile' | 'licenses' | 'tidy'

export interface ActionItem {
  severity: ActionSeverity
  kind: ActionKind
  /** Set on every 'deps' item. Code branches on THIS: `title` is wording and changes with the language. */
  topic?: DepsTopic
  title: string
  detail: string
  /**
   * The ONE file this item is about, when it has one (a row clicked in the Fragile-files watchlist).
   * Plan-level items leave it unset. `fixInstruction` narrows the seeded instruction to this file so
   * clicking one row can never seed a project-wide "remove unused/dead files" refactor.
   */
  file?: string
}
export interface ActionPlan {
  summary: string
  items: ActionItem[]
}
export interface ActionSignals {
  insight?: ProjectInsight | null
  security?: SecurityReport | null
  design?: DesignReview | null
  drift?: DriftReport | null
  dependency?: DependencyReport | null
}

/** Dependency findings that can actually break a clean install: a package imported but not declared
 * (phantom), or a wildcard version that can install anything (high-severity unpinned). Pure. */
export function depInstallBreakers(r?: DependencyReport | null): DependencyFinding[] {
  return (r?.findings ?? []).filter((f) => f.kind === 'phantom' || (f.kind === 'unpinned' && f.severity === 'high'))
}

const RANK: Record<ActionSeverity, number> = { critical: 3, high: 2, medium: 1, low: 0 }

/** The Security Gate findings that are real PROBLEMS. A 'low' finding is a tidy-up note (a junk folder
 * .gitignore misses) — it is shown in the gate, but it is never counted, ranked, or sent to the AI as
 * a security issue, so it can never colour Ship-Readiness by itself. Pure. */
export function securityProblems(r?: Pick<SecurityReport, 'findings'> | null): SecurityReport['findings'] {
  return (r?.findings ?? []).filter((f) => f.severity !== 'low')
}

// ---------------------------------------------------------------- Fix-Verify (did the fix work?)
export type VerifyStatus = 'fixed' | 'improved' | 'unchanged' | 'worse'
export interface FixVerification {
  kind: ActionKind
  status: VerifyStatus
  before: number
  after: number
  /** COUNT-only plain-English verdict — never any finding text or value (Secret Handling Protocol). */
  headline: string
}
/** The deps variant of an item. The English title is read only for an item that carries no `topic`. */
function depsTopic(item: Pick<ActionItem, 'title' | 'topic'>): DepsTopic {
  if (item.topic) return item.topic
  if (/lockfile/i.test(item.title)) return 'lockfile'
  if (/licens/i.test(item.title)) return 'licenses'
  if (/tidy/i.test(item.title)) return 'tidy'
  return 'packages'
}

const KIND_NOUN: Record<ActionKind, string> = {
  security: 'security issues',
  design: 'design nits',
  debt: 'debt items',
  tests: 'missing tests',
  drift: 'removed things',
  deps: 'package problems'
}

/** A license note is ADVISORY (read offline from installed packages) — never a dependency problem to fix. */
export const isLicenseNote = (f: Pick<DependencyFinding, 'kind'>): boolean => f.kind === 'license-copyleft' || f.kind === 'license-missing'

/** Is this Action Plan item the "Check package licenses" one? (The same test `fixInstruction` routes on.) */
export function isLicenseItem(item?: Pick<ActionItem, 'kind' | 'title' | 'topic'> | null): boolean {
  return !!item && item.kind === 'deps' && (item.topic ? item.topic === 'licenses' : /licens/i.test(item.title))
}

/**
 * The ONE count Fix-Verify uses for dependencies, on BOTH sides of a fix (the before-count taken
 * when "Fix with AI" is clicked, and the after-count taken once the fix is applied).
 *
 * License notes are advisory, so they are NOT dependency problems: a tidy fix that removes every
 * unused package but leaves a license note behind has fixed everything it set out to fix and must
 * read "Fixed", not "Better". The exception is when the item being fixed IS the license item —
 * then license notes are exactly what is being counted, and nothing else.
 * A report that has not been run (null) counts 0. Pure.
 */
export function depsProblemCount(r: DependencyReport | null | undefined, licenseItem = false): number {
  return (r?.findings ?? []).filter((f) => isLicenseNote(f) === licenseItem).length
}

/** How many problems of a kind exist right now — mirrors buildActionPlan's per-kind counting so
 * the card and the verify verdict never disagree. `item` is the Action Plan item being fixed, when
 * there is one; only the dependency count needs it (to tell the license item from the others). Pure. */
export function kindProblemCount(kind: ActionKind, s: ActionSignals, item?: Pick<ActionItem, 'kind' | 'title' | 'topic'> | null): number {
  switch (kind) {
    case 'security':
      return securityProblems(s.security).length
    case 'design':
      return s.design ? s.design.hardcodedColors + s.design.nearDuplicates.length : 0
    case 'debt':
      return (s.insight?.debt ?? []).filter((d) => d.kind !== 'untested').length
    case 'tests':
      // 'unknown' contributes 0: a count we never established must not let Fix-Verify report
      // "Fixed — 1 missing test → 0" for something that was never actually missing.
      return s.insight ? (testsClaim(s.insight) === 'no' ? 1 : 0) : 0
    case 'drift': {
      const d = s.drift
      return d?.hasBaseline ? d.modules.removed.length + d.edges.removed.length + d.externalDeps.removed.length : 0
    }
    case 'deps': {
      // Count every dependency PROBLEM (not just install-breakers) so Fix-Verify tracks EVERY deps item —
      // adding a lockfile or removing an unused dep must read as "Fixed", not a spurious "No change".
      // License notes are advisory and only counted for the license item (see depsProblemCount). With
      // no item to go by, the plan's own rule applies: nothing but license notes ⇒ it is the license item.
      const findings = s.dependency?.findings ?? []
      const licenseItem = item ? isLicenseItem(item) : findings.length > 0 && findings.every(isLicenseNote)
      return depsProblemCount(s.dependency, licenseItem)
    }
    default:
      return 0
  }
}

/** Compare a before/after problem count into a calm, COUNT-ONLY verdict. Pure. */
export function verifyFix(kind: ActionKind, before: number, after: number, partial = false, tr?: Translator): FixVerification {
  const noun = tr ? tr.t(`insight.verify.noun.${kind in KIND_NOUN ? kind : 'issues'}`) : (KIND_NOUN[kind] ?? 'issues')
  const v = { before, after, noun }
  let status: VerifyStatus
  let headline: string
  if (after <= 0 && before > 0) {
    status = 'fixed'
    headline = partial
      ? say(tr, 'insight.verify.fixedPartial', `Looks fixed — ${before} ${noun} → 0 (large project, partial view).`, v)
      : say(tr, 'insight.verify.fixed', `Fixed — ${before} ${noun} → 0.`, v)
  } else if (after < before) {
    status = 'improved'
    headline = say(tr, 'insight.verify.improved', `Better — ${before} → ${after} ${noun}.`, v)
  } else if (after > before) {
    status = 'worse'
    headline = say(tr, 'insight.verify.worse', `Careful — went ${before} → ${after} ${noun}. Undo and try again.`, v)
  } else {
    status = 'unchanged'
    headline = say(tr, 'insight.verify.unchanged', `No change — still ${after} ${noun}.`, v)
  }
  return { kind, status, before, after, headline }
}

// ---------------------------------------------------------------- Apply-time guardrail: Blind-Edit
/** True when the agent OVERWROTE an EXISTING file WITHOUT reading it first — the scariest silent
 * pattern for a non-coder (the AI confidently rewrites a file it never looked at). A brand-new file
 * (isNew) is NEVER a blind edit: there was nothing to read. Pure — the boolean is already computed on
 * every StagedEdit (readBeforeWrite); this just makes it its own unmissable badge at the Apply moment. */
export function isBlindEdit(e: Pick<StagedEdit, 'isNew' | 'readBeforeWrite'>): boolean {
  return !e.isNew && !e.readBeforeWrite
}

/**
 * A plain-English instruction to hand the built-in agent for a "Fix with AI" click. Pure and
 * safe: for a security item it names only the finding's file:line (NEVER the message, which
 * could echo a secret value — Secret Handling Protocol); other kinds use the item's own
 * aggregate title/detail (no sensitive content). Never throws on missing signals.
 */
export function fixInstruction(item: ActionItem, s: ActionSignals = {}, tr?: Translator): string {
  const text = instructionText(item, s, tr)
  // This is a prompt as well as something on screen: the invisible direction marks must not reach the model.
  return tr ? text.replace(/[\u2066\u2069]/g, '') : text
}

function instructionText(item: ActionItem, s: ActionSignals, tr?: Translator): string {
  switch (item.kind) {
    case 'security': {
      const locs = securityProblems(s.security).slice(0, 5).map((f) => `${f.file}${f.line ? ':' + f.line : ''}`).filter(Boolean)
      const list = locs.join(', ')
      const where = locs.length ? say(tr, 'insight.fix.securityWhere', ` (e.g. ${list})`, { list }) : ''
      return say(tr, 'insight.fix.security', `Fix the security issues the Pre-Ship Security Gate flagged${where}: move any hardcoded secret, key or token out of the source and load it from an environment variable instead. Do not print the secret value.`, { where })
    }
    case 'debt':
      // A row about ONE file must stay about that file: seeding a whole-project "remove unused/dead
      // files" instruction from a single click is how a non-coder ends up with a sweeping refactor
      // (and a delete) they never asked for.
      if (item.file)
        return say(tr, 'insight.fix.debtFile', `Clean up the single file ${item.file} (${item.detail}) — tidy it in place: split it up if it is too long and resolve its TODOs, keeping behavior identical. Do not change or delete any other file.`, { file: item.file, detail: item.detail })
      return say(tr, 'insight.fix.debt', `Reduce the project's code debt (${item.detail}) — split oversized files into smaller modules and remove unused/dead files, keeping behavior identical.`, { detail: item.detail })
    case 'design':
      return say(tr, 'insight.fix.design', `Improve the design-system consistency (${item.detail}) — replace hardcoded colors with the project's design tokens and merge near-duplicate colors.`, { detail: item.detail })
    case 'tests':
      return say(tr, 'insight.fix.tests', "Add unit tests for the project's main modules using its existing test runner.")
    case 'deps': {
      const topic = depsTopic(item)
      // The deps kind has three variants — seed the instruction that matches THIS item, so a lockfile /
      // tidy item never gets a missing-packages instruction that describes work that doesn't exist.
      if (topic === 'lockfile') return say(tr, 'insight.fix.lockfile', "Generate a lockfile: run the project's package manager install once (e.g. npm install) and commit the resulting lockfile so the installed versions stay consistent.")
      if (topic === 'licenses') return say(tr, 'insight.fix.licenses', 'Review the package licenses flagged in Dependency Health: for each one, explain in plain English what its license asks for, and suggest a similar package with a permissive license (such as MIT) where one exists. Do not remove or swap any package without asking first.')
      if (topic === 'tidy') return say(tr, 'insight.fix.tidy', 'Tidy the dependencies: remove packages that are installed but never imported, replace any heavyweight library with a lighter alternative, and de-duplicate.')
      return say(tr, 'insight.fix.packages', "Fix the dependency problems: add any packages the code imports that are missing from package.json, and pin any wildcard (*) versions to a specific version so an install can't silently change them.")
    }
    default:
      return `${item.title}. ${item.detail}`
  }
}
const plural = (n: number, s: string): string => `${n} ${s}${n === 1 ? '' : 's'}`

// ---------------------------------------------------------------- Ship-Readiness (one traffic light)
export interface ShipReadiness {
  band: 'green' | 'amber' | 'red'
  /** One plain-English line — count/kind only, never a leaked value. */
  verdict: string
  topBlocker: ActionItem | null
  /** True when a key check hasn't run or the picture is capped — we then never claim GREEN. */
  incomplete: boolean
}

/**
 * A single honest traffic light over the already-ranked action plan: "is it safe to ship, and if not,
 * what's the ONE thing stopping me?". PURE — a fold over folds, no scanning, no I/O. RED only for a
 * real ship-blocker (a critical/high security leak or a dependency install-breaker); AMBER for tidy-ups
 * or when checks are incomplete; GREEN only when the plan is empty AND nothing is unchecked/partial.
 */
/**
 * Do we KNOW whether this project has tests?
 *  - 'yes'     we saw a test file
 *  - 'no'      we read the whole project and there were none
 *  - 'unknown' we only read a sample and saw none — the tests folder may be past where we stopped
 * Fails to 'unknown' on missing data: honest beats reassuring, and beats accusing.
 */
export function testsClaim(insight?: { hasTests?: boolean; coverage?: { capped?: boolean } } | null): 'yes' | 'no' | 'unknown' {
  if (!insight || typeof insight.hasTests !== 'boolean') return 'unknown'
  if (insight.hasTests) return 'yes'
  return insight.coverage?.capped ? 'unknown' : 'no'
}

export function buildShipReadiness(plan: ActionPlan, s: ActionSignals = {}, tr?: Translator): ShipReadiness {
  const topBlocker = plan.items[0] ?? null
  // Mid-sentence, so English drops the capital. Arabic has none to drop.
  const first = topBlocker ? (tr && tr.locale !== 'en' ? topBlocker.title : topBlocker.title.toLowerCase()) : ''
  const hasSecurityBlocker = plan.items.some((it) => it.kind === 'security' && (it.severity === 'critical' || it.severity === 'high'))
  const hasDepBlocker = depInstallBreakers(s.dependency).length > 0
  const red = hasSecurityBlocker || hasDepBlocker
  // Can't honestly say GREEN if the Security Gate never ran or the index is a partial sample.
  // A scan that stopped early is not a scan: it can be clean about the part it read and blind to the
  // rest, so it can never license a GREEN "safe to ship".
  const notScanned = s.security == null || s.security.coverage?.capped === true
  const partial = (s.insight?.fileCount ?? 0) >= 300 || (s.drift?.partial ?? false)
  const incomplete = notScanned || partial
  if (red) {
    return { band: 'red', verdict: topBlocker ? say(tr, 'insight.ship.redFirst', `Not safe to ship yet — first: ${first}.`, { first }) : say(tr, 'insight.ship.red', 'Not safe to ship yet — a blocker needs fixing.'), topBlocker, incomplete }
  }
  if (plan.items.length === 0 && !incomplete) {
    return { band: 'green', verdict: say(tr, 'insight.ship.green', 'Looks safe to ship — nothing urgent to fix.'), topBlocker: null, incomplete: false }
  }
  if (incomplete && plan.items.length === 0) {
    return { band: 'amber', verdict: say(tr, 'insight.ship.almost', 'Almost — run the pre-ship checks (Security Gate + dependencies) to be sure.'), topBlocker, incomplete }
  }
  return { band: 'amber', verdict: topBlocker ? say(tr, 'insight.ship.amberFirst', `A few tidy-ups first — top of the list: ${first}.`, { first }) : say(tr, 'insight.ship.amber', 'A few tidy-ups before you ship.'), topBlocker, incomplete }
}

export function buildActionPlan(s: ActionSignals, tr?: Translator): ActionPlan {
  const items: ActionItem[] = []

  // 1. Security Gate — the ship-blocker. One item, severity = the worst finding.
  const findings = securityProblems(s.security)
  if (findings.length) {
    const worst = findings.reduce<ActionSeverity>((a, f) => (RANK[f.severity] > RANK[a] ? f.severity : a), 'medium')
    const crit = findings.filter((f) => f.severity === 'critical').length
    items.push({
      severity: worst,
      kind: 'security',
      title: sayN(tr, 'insight.plan.security.title', findings.length, `Fix ${plural(findings.length, 'security issue')} before shipping`),
      detail: crit
        ? sayN(tr, 'insight.plan.security.critical', crit, `${crit} critical (a hardcoded secret/key). Open the Security Gate.`)
        : say(tr, 'insight.plan.security.review', 'Open the Security Gate to review.')
    })
  }

  // 1b. Dependencies — missing/loose packages that can break a clean install. ONE item; an
  // install-breaker (phantom / wildcard) ranks high (just below a security leak). A null report
  // (audit not yet run) adds NOTHING — never a false "0 problems".
  const dep = s.dependency
  if (dep && dep.findings.length) {
    const breakers = depInstallBreakers(dep)
    const noLock = dep.findings.some((f) => f.kind === 'no-lockfile')
    if (breakers.length)
      items.push({ severity: 'high', kind: 'deps', topic: 'packages', title: say(tr, 'insight.plan.packages.title', 'Fix missing or loose packages'), detail: sayN(tr, 'insight.plan.packages.detail', breakers.length, `${plural(breakers.length, 'package')} could stop a clean install (missing, or unpinned to any version).`) })
    else if (noLock) items.push({ severity: 'medium', kind: 'deps', topic: 'lockfile', title: say(tr, 'insight.plan.lockfile.title', 'Add a lockfile'), detail: say(tr, 'insight.plan.lockfile.detail', 'No lockfile — the installed versions can drift over time.') })
    // License notes (read offline from installed packages) are ADVISORY — never an install-breaker, and
    // never folded into a "tidy / remove unused packages" item that would describe the wrong work.
    else if (dep.findings.every((f) => f.kind === 'license-copyleft' || f.kind === 'license-missing'))
      items.push({ severity: dep.findings.some((f) => f.severity !== 'low') ? 'medium' : 'low', kind: 'deps', topic: 'licenses', title: say(tr, 'insight.plan.licenses.title', 'Check package licenses'), detail: sayN(tr, 'insight.plan.licenses.detail', dep.findings.length, `${plural(dep.findings.length, 'package')} with license terms worth reading before you sell a closed product.`) })
    else {
      const notes = dep.findings.filter((f) => f.kind !== 'license-copyleft' && f.kind !== 'license-missing').length // license notes are not tidy work — never counted here
      items.push({ severity: 'low', kind: 'deps', topic: 'tidy', title: say(tr, 'insight.plan.tidy.title', 'Tidy the dependencies'), detail: sayN(tr, 'insight.plan.tidy.detail', notes, `${plural(notes, 'dependency note')} (unused, heavyweight, or duplicate).`) })
    }
  }

  // 2. Missing tests — the synthetic "(project)" untested row OR no tests at all → ONE item.
  // 'unknown' (we only read a sample and saw none) is a QUESTION, not a high-severity accusation.
  const untested = (s.insight?.debt ?? []).filter((d) => d.kind === 'untested')
  const claim = testsClaim(s.insight)
  if (s.insight && claim === 'unknown') {
    items.push({
      severity: 'medium',
      kind: 'tests',
      title: say(tr, 'insight.plan.testsUnknown.title', 'Check whether this project has tests'),
      detail: sayN(tr, 'insight.plan.testsUnknown.detail', s.insight.coverage?.read ?? 0, `I only read ${s.insight.coverage?.read ?? 0} files and didn't see any tests — I can't be sure there are none.`)
    })
  } else if (s.insight && (claim === 'no' || untested.length > 0)) {
    items.push({
      severity: 'high',
      kind: 'tests',
      title: say(tr, 'insight.plan.tests.title', 'Add tests'),
      detail: claim === 'no' ? say(tr, 'insight.plan.tests.none', 'This project has no tests yet.') : sayN(tr, 'insight.plan.tests.files', untested.length, `${plural(untested.length, 'file')} without a test.`)
    })
  }

  // 3. Architecture drift — only when a baseline exists AND something was REMOVED (a real regression risk).
  const d = s.drift
  if (d?.hasBaseline) {
    const removed = d.modules.removed.length + d.edges.removed.length + d.externalDeps.removed.length
    if (removed > 0)
      items.push({
        severity: 'medium',
        kind: 'drift',
        title: say(tr, 'insight.plan.drift.title', 'Review architecture drift'),
        detail: d.partial
          ? sayN(tr, 'insight.plan.drift.detailPartial', removed, `${plural(removed, 'thing')} removed since your baseline (may be partial).`)
          : sayN(tr, 'insight.plan.drift.detail', removed, `${plural(removed, 'thing')} removed since your baseline.`)
      })
  }

  const comma = say(tr, 'insight.comma', ', ')

  // 4. Code debt — oversized/dead/todo (untested already folded into the tests item).
  const debt = (s.insight?.debt ?? []).filter((x) => x.kind !== 'untested')
  const oversized = debt.filter((x) => x.kind === 'oversized').length
  const dead = debt.filter((x) => x.kind === 'dead').length
  const todos = debt.filter((x) => x.kind === 'todo').length
  if (oversized || dead)
    items.push({
      severity: 'medium',
      kind: 'debt',
      title: say(tr, 'insight.plan.debt.title', 'Clean up code debt'),
      detail: [oversized ? sayN(tr, 'insight.plan.debt.oversized', oversized, plural(oversized, 'oversized file')) : '', dead ? sayN(tr, 'insight.plan.debt.dead', dead, plural(dead, 'unused file')) : ''].filter(Boolean).join(comma) + '.'
    })
  if (todos) items.push({ severity: 'low', kind: 'debt', title: say(tr, 'insight.plan.todos.title', 'Resolve TODOs'), detail: sayN(tr, 'insight.plan.todos.detail', todos, `${plural(todos, 'TODO')} left in the code.`) })

  // 5. Design system — hardcoded colors / near-duplicates → a low-priority tidy-up.
  const dz = s.design
  if (dz && (dz.hardcodedColors > 0 || dz.nearDuplicates.length > 0)) {
    // Each clause is conditional so a fully-tokenized project with near-dup TOKENS never reads
    // the nonsensical "0 hardcoded colors".
    const parts = [
      dz.hardcodedColors > 0 ? sayN(tr, 'insight.plan.design.hardcoded', dz.hardcodedColors, plural(dz.hardcodedColors, 'hardcoded color')) : '',
      dz.nearDuplicates.length > 0 ? sayN(tr, 'insight.plan.design.similar', dz.nearDuplicates.length, plural(dz.nearDuplicates.length, 'near-duplicate')) : ''
    ].filter(Boolean)
    items.push({ severity: 'low', kind: 'design', title: say(tr, 'insight.plan.design.title', 'Tidy the design system'), detail: parts.join(comma) + '.' })
  }

  // Stable severity sort (equal ranks keep the order above), then cap.
  const ranked = items.map((it, i) => ({ it, i })).sort((a, b) => RANK[b.it.severity] - RANK[a.it.severity] || a.i - b.i)
  const capped = ranked.slice(0, 12).map((x) => x.it)
  const summary = !capped.length
    ? say(tr, 'insight.plan.clear', 'All clear — nothing urgent to fix right now.')
    : capped.some((x) => x.severity === 'critical')
      ? sayN(tr, 'insight.plan.summaryCritical', capped.length, `${plural(capped.length, 'thing')} to do — including something critical.`)
      : sayN(tr, 'insight.plan.summary', capped.length, `${plural(capped.length, 'thing')} to do.`)
  return { summary, items: capped }
}
