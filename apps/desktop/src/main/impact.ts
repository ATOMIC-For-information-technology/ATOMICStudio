import { architectureMap } from './index-service'
import { gitHotspots } from './git-insight'
import { inEnglish, type Said } from '../shared/say'
import type { BlastRadius, ConfigAdvisory, GitHotspot } from '../shared/types'

/** A file counts as "frequently changed" at this many commits in the recent history git hotspots read. */
const BUSY_COMMITS = 5

/**
 * Blast Radius — the missing counterpart to the AI Confidence Meter. Confidence says HOW CAREFUL
 * the AI was; Blast Radius says HOW LOAD-BEARING the place it touched is, at the one irreversible
 * moment (Apply). It rides the existing import graph (architectureMap): the more files that
 * depend on a staged file — directly and one hop further — the higher the risk if it breaks.
 * Advisory only: it never blocks or delays Apply.
 *
 * `churn` (optional) is the git-hotspot list for this project (project-relative paths). When a staged
 * file is BOTH relied on by other files AND frequently changed, its summary says so — that pairing is
 * where breaks tend to start. It only ever ADDS a sentence: bands and counts are untouched, and with
 * no churn (no git, or it was not ready in time) the result is exactly what it was before.
 */
export function blastRadius(root: string, paths: string[], churn?: GitHotspot[] | null): Record<string, BlastRadius> {
  const map = architectureMap(root)
  const churnBy = new Map<string, GitHotspot>()
  for (const h of Array.isArray(churn) ? churn : []) if (h && typeof h.file === 'string') churnBy.set(h.file, h)
  // Reverse adjacency: file → the SET of files that import it (a Set so importing the same target
  // via two import statements counts the dependent once, not twice).
  const importers = new Map<string, Set<string>>()
  for (const e of map.edges) {
    let s = importers.get(e.to)
    if (!s) importers.set(e.to, (s = new Set()))
    s.add(e.from)
  }
  const entries = new Set(map.nodes.filter((n) => n.isEntry).map((n) => n.path))
  const known = new Set(map.nodes.map((n) => n.path))
  const graphCapped = map.edges.length >= 2000 // mirror architectureMap's edge cap
  const out: Record<string, BlastRadius> = {}

  for (const p of paths) {
    const direct = [...(importers.get(p) ?? [])]
    // Bounded 2-hop: dependents + who imports THEM. Dedup so a shared importer counts once.
    const reachSet = new Set<string>(direct)
    for (const d of direct) for (const d2 of importers.get(d) ?? []) reachSet.add(d2)
    reachSet.delete(p) // never count the file itself
    const isEntry = entries.has(p)
    const dependents = direct.length
    const reach = reachSet.size
    // A brand-new / unindexed staged file isn't in the graph yet → its reach is unknown, not 0.
    const indexed = known.has(p) || importers.has(p)
    const partial = graphCapped || !indexed

    let band: BlastRadius['band']
    if (isEntry || reach >= 8) band = 'high'
    else if (reach >= 3) band = 'medium'
    else band = 'low'

    let said: Said
    if (!indexed) {
      band = 'low'
      said = { code: 'blast.unknown' }
    } else if (isEntry) {
      said = { code: 'blast.entry' }
    } else if (band === 'high') {
      said = { code: 'blast.high', vars: { n: reach } }
    } else if (band === 'medium') {
      said = { code: 'blast.medium', vars: { n: dependents } }
    } else if (partial) {
      // The graph hit its size cap, so importer edges for this file may have been dropped — the
      // count is a FLOOR, never a clean bill of health. Don't reassure on an incomplete graph.
      said = { code: 'blast.partial' }
    } else {
      said = { code: 'blast.low' }
    }

    out[p] = { dependents, reach, isEntry, band, summary: inEnglish([said]), said: [said], partial }

    const hot = churnBy.get(p.replace(/\\/g, '/'))
    if (hot && hot.commits > 0) {
      out[p].churn = { commits: hot.commits, churn: hot.churn }
      // Only worth saying when other files genuinely rely on it; a busy leaf file is ordinary work.
      if (indexed && (isEntry || band !== 'low') && hot.commits >= BUSY_COMMITS) {
        out[p].busy = true
        const both: Said[] = [said, { code: 'blast.busy', vars: { n: hot.commits } }]
        out[p].summary = inEnglish(both)
        out[p].said = both
      }
    }
  }
  return out
}

// Churn is read once per project and reused briefly, so a burst of staged edits costs one `git log`.
const CHURN_TTL_MS = 60_000
const churnCache = new Map<string, { at: number; value: Promise<GitHotspot[] | null> }>()

/**
 * Blast Radius + git churn, for the IPC handler. Git is the only slow part, so it is BOUNDED: if the
 * history is not back within `waitMs`, this answers with the plain (churn-free) result rather than
 * hold the Apply cards up — the read keeps going in the background and is cached for the next call.
 * Not a git repo, git missing, or any git error → identical to blastRadius(root, paths). Never throws
 * because of git.
 */
export async function blastRadiusWithChurn(
  root: string,
  paths: string[],
  opts?: { getChurn?: (root: string) => Promise<GitHotspot[]>; waitMs?: number }
): Promise<Record<string, BlastRadius>> {
  const getChurn = opts?.getChurn ?? ((r: string) => gitHotspots(r, 400))
  const waitMs = opts?.waitMs ?? 1200
  const now = Date.now()
  let entry = opts?.getChurn ? undefined : churnCache.get(root) // an injected reader (tests) is never cached
  if (!entry || now - entry.at > CHURN_TTL_MS) {
    let value: Promise<GitHotspot[] | null>
    try {
      value = Promise.resolve(getChurn(root)).then((v) => (Array.isArray(v) ? v : null), () => null)
    } catch {
      value = Promise.resolve(null)
    }
    entry = { at: now, value }
    if (!opts?.getChurn) {
      const mine = entry
      churnCache.set(root, mine)
      // Only a real history is worth remembering: "no git yet" must be re-asked next time, so a
      // project that gets its first commits a moment later is not stuck churn-less for a minute.
      void value.then((v) => {
        if ((!v || v.length === 0) && churnCache.get(root) === mine) churnCache.delete(root)
      })
    }
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<null>((res) => {
    timer = setTimeout(() => res(null), waitMs)
    if (typeof timer === 'object' && timer && 'unref' in timer) timer.unref()
  })
  const churn = await Promise.race([entry.value, timeout])
  if (timer) clearTimeout(timer)
  return blastRadius(root, paths, churn)
}

/**
 * Wiring/Config Guard — the blind spot Blast Radius can't see. The riskiest files to overwrite (your
 * secrets file, your dependency list, your deploy/CI config) usually have NOTHING importing them, so
 * they read as "low impact" today. This is a pure, curated matcher over a short set of well-known
 * plumbing files by basename/segment — no graph, no I/O. Advisory only; never blocks Apply.
 */
/** `label` and `why` are wording entries: `guard.label.<label>` and `guard.why.<why>`. */
const CONFIG_MATCHERS: { test: (base: string, rel: string) => boolean; label: string; why: string }[] = [
  { test: (b) => b === '.env' || (b.startsWith('.env.') && !/\.(example|sample|template)$/.test(b)), label: 'secretsFile', why: 'env' },
  { test: (b) => b === 'package.json', label: 'dependencyList', why: 'packageJson' },
  { test: (b) => b === 'package-lock.json' || b === 'yarn.lock' || b === 'pnpm-lock.yaml' || b === 'npm-shrinkwrap.json' || b === 'bun.lockb', label: 'lockfile', why: 'jsLock' },
  { test: (b, rel) => /(^|\/)\.github\/workflows\//.test(rel) || b === '.gitlab-ci.yml' || b === '.travis.yml' || b === 'azure-pipelines.yml', label: 'ciDeployConfig', why: 'ci' },
  { test: (b) => b === 'dockerfile' || b.startsWith('dockerfile.') || b === 'docker-compose.yml' || b === 'docker-compose.yaml' || b === 'compose.yml' || b === 'compose.yaml', label: 'containerConfig', why: 'docker' },
  { test: (b) => /^tsconfig(\.\w+)?\.json$/.test(b) || /^(electron\.)?(vite|vitest)\.config\.[mc]?[jt]s$/.test(b) || /^(next|nuxt|svelte|astro|remix|rollup|webpack|esbuild|tailwind|postcss|babel)\.config\.[mc]?[jt]s$/.test(b), label: 'buildConfig', why: 'jsBuild' },
  // ---- Beyond the JS world. Same discipline: exact well-known names (or a tell-tale extension / folder),
  // never "any .yaml" or "any .json". Each family says WHY in its own plain words. ----
  { test: (b) => b === 'go.sum' || b === 'cargo.lock' || b === 'pipfile.lock' || b === 'poetry.lock' || b === 'uv.lock' || b === 'gemfile.lock' || b === 'composer.lock' || b === 'pubspec.lock' || b === 'podfile.lock' || b === 'gradle.lockfile' || b === 'packages.lock.json', label: 'lockfile', why: 'otherLock' },
  { test: (b) => b === 'go.mod', label: 'dependencyList', why: 'go' },
  { test: (b) => b === 'cargo.toml', label: 'dependencyList', why: 'rust' },
  { test: (b, rel) => b === 'pyproject.toml' || b === 'pipfile' || /^requirements([-_.][a-z0-9]+)*\.txt$/.test(b) || /(^|\/)requirements\/[^/]+\.txt$/.test(rel), label: 'dependencyList', why: 'python' },
  { test: (b) => b === 'gemfile', label: 'dependencyList', why: 'ruby' },
  { test: (b) => b === 'composer.json', label: 'dependencyList', why: 'php' },
  { test: (b) => b === 'pom.xml' || /^(build|settings)\.gradle(\.kts)?$/.test(b), label: 'buildConfig', why: 'java' },
  { test: (b) => /\.(csproj|fsproj|vbproj|sln)$/.test(b), label: 'buildConfig', why: 'dotnet' },
  { test: (b) => b === 'pubspec.yaml', label: 'dependencyList', why: 'flutter' },
  { test: (b) => b === 'podfile', label: 'dependencyList', why: 'ios' },
  // app.json only where an Expo/app config plausibly lives — not a data file that happens to share the name.
  // The same folder rule covers app.config.*: Angular keeps an ordinary src/app/app.config.ts that has nothing to do with app stores.
  { test: (b, rel) => b === 'eas.json' || ((b === 'app.json' || /^app\.config\.[mc]?[jt]s$/.test(b)) && !/(^|\/)(src|lib|data|public|assets|fixtures?|tests?|__tests__|mocks?|locales?|i18n|docs?)\//.test(rel)), label: 'mobileAppConfig', why: 'mobile' },
  { test: (b) => b === 'androidmanifest.xml', label: 'mobileAppConfig', why: 'android' },
  { test: (b) => b === 'info.plist', label: 'mobileAppConfig', why: 'plist' },
  // conf.d/ is shared by other programs (supervisor, PHP, MySQL…) — their files are not web-server config.
  { test: (b, rel) => b === 'nginx.conf' || b === 'caddyfile' || (/\.conf$/.test(b) && (/(^|\/)(nginx|sites-available|sites-enabled)\//.test(rel) || (/(^|\/)conf\.d\//.test(rel) && !/(^|\/)(supervisord?|php[\w.-]*|mysql|mariadb|postgres(ql)?|redis|fail2ban|rsyslog|logrotate|systemd)\//.test(rel)))), label: 'webServerConfig', why: 'webServer' },
  { test: (b) => /\.(tf|tfvars)$/.test(b) || b === '.terraform.lock.hcl', label: 'infrastructureConfig', why: 'terraform' },
  // Kubernetes ONLY under a k8s/ or kubernetes/ folder (or the unmistakable kustomization file) — never any random .yaml.
  { test: (b, rel) => (/\.(ya?ml|json)$/.test(b) && /(^|\/)(k8s|kubernetes)\//.test(rel)) || /^kustomization\.ya?ml$/.test(b), label: 'deploymentConfig', why: 'kubernetes' },
  // DB migrations ONLY on known ORM/DB layouts (or a .sql file under a migrations dir) — NOT any folder
  // literally named "migrations" (e.g. an account/data-migration UI is ordinary code, not a schema change).
  { test: (b, rel) => /(^|\/)(prisma|supabase)\/migrations\//.test(rel) || /(^|\/)db\/migrate\//.test(rel) || /(^|\/)alembic\/versions\//.test(rel) || (/(^|\/)migrations?\//.test(rel) && /\.sql$/.test(b)) || b === 'schema.prisma', label: 'databaseMigration', why: 'migration' }
]

export function configAdvisory(paths: string[]): Record<string, ConfigAdvisory> {
  const out: Record<string, ConfigAdvisory> = {}
  for (const p of paths) {
    const rel = p.replace(/\\/g, '/')
    const base = (rel.split('/').pop() ?? '').toLowerCase()
    const hit = CONFIG_MATCHERS.find((m) => m.test(base, rel.toLowerCase()))
    if (!hit) {
      out[p] = { sensitive: false, label: '', why: '' }
      continue
    }
    const saidLabel: Said[] = [{ code: `guard.label.${hit.label}` }]
    const saidWhy: Said[] = [{ code: `guard.why.${hit.why}` }]
    out[p] = { sensitive: true, label: inEnglish(saidLabel), why: inEnglish(saidWhy), saidLabel, saidWhy }
  }
  return out
}
