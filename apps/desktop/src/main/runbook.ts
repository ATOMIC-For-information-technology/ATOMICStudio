import { existsSync, openSync, readSync, closeSync, readdirSync, statSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { projectBrain } from './index-service'
import { dependencyAudit } from './dependency'
import { audit } from './audit'
import { buildRunbook, type Runbook, type RunbookInput } from '../shared/runbook'

/** Read at most `max` bytes of a manifest as text; '' when absent/unreadable. Never throws. */
function readHead(file: string, max = 256 * 1024): string {
  let fd: number | undefined
  try {
    fd = openSync(file, 'r')
    const buf = Buffer.alloc(max)
    const n = readSync(fd, buf, 0, max, 0)
    return buf.toString('utf8', 0, n)
  } catch {
    return ''
  } finally {
    if (fd !== undefined)
      try {
        closeSync(fd)
      } catch {
        /* ignore */
      }
  }
}
const isFile = (p: string): boolean => {
  try {
    return statSync(p).isFile()
  } catch {
    return false
  }
}
/** Names in a folder (bounded), [] when it isn't a readable folder. */
function names(dir: string, cap = 400): string[] {
  try {
    return readdirSync(dir).slice(0, cap)
  } catch {
    return []
  }
}
const stripLineComments = (src: string, marker: RegExp): string => src.replace(marker, '')

/** Go: which folders hold a runnable `package main` (root → '.', plus cmd/<name>). */
function goMainDirs(root: string): string[] {
  const isMainDir = (dir: string): boolean =>
    names(dir)
      .filter((f) => f.endsWith('.go') && !f.endsWith('_test.go'))
      .slice(0, 40)
      .some((f) => {
        const src = readHead(join(dir, f), 64 * 1024)
        // `//go:build ignore` files (code generators and the like) are not part of the package, so a
        // `package main` there does NOT make this folder a runnable program.
        if (/^\s*\/\/\s*(go:build|\+build)\b.*\bignore\b/m.test(src)) return false
        return /^\s*package\s+main\b/m.test(src) && /^\s*func\s+main\s*\(\s*\)/m.test(src)
      })
  const out: string[] = []
  if (isMainDir(root)) out.push('.')
  for (const d of names(join(root, 'cmd'), 40)) if (isMainDir(join(root, 'cmd', d))) out.push(`cmd/${d}`)
  return out
}

/** Rust: is plain `cargo run` unambiguous (root package, exactly one binary target)? */
function cargoSignals(root: string): { cargoHasBin: boolean; cargoWorkspace: boolean } {
  const toml = stripLineComments(readHead(join(root, 'Cargo.toml')), /^\s*#.*$/gm)
  const hasPackage = /^\s*\[package\]/m.test(toml)
  const cargoWorkspace = /^\s*\[workspace\]/m.test(toml)
  // Auto-discovered binaries (src/main.rs, src/bin/*.rs, src/bin/<name>/main.rs), unless switched off.
  const autobins = !/^\s*autobins\s*=\s*false\b/m.test(toml)
  const found = new Set<string>()
  if (autobins) {
    if (isFile(join(root, 'src', 'main.rs'))) found.add('src/main.rs')
    for (const f of names(join(root, 'src', 'bin'), 60)) {
      if (f.endsWith('.rs')) found.add(`src/bin/${f}`)
      else if (isFile(join(root, 'src', 'bin', f, 'main.rs'))) found.add(`src/bin/${f}/main.rs`)
    }
  }
  // [[bin]] entries: one with an explicit `path` elsewhere is an EXTRA program; one without a path
  // (or pointing at an auto-discovered file) just names a binary already counted.
  const binBlocks = toml.split(/^\s*\[\[bin\]\]\s*$/m).slice(1).map((b) => b.split(/^\s*\[/m)[0])
  for (const b of binBlocks) {
    const m = /^\s*path\s*=\s*["']([^"']+)["']/m.exec(b)
    if (m) found.add(m[1].replace(/\\/g, '/').replace(/^\.\//, ''))
  }
  const bins = Math.max(binBlocks.length, found.size)
  // `default-run` settles which binary `cargo run` picks even when there are several.
  const defaultRun = /^\s*default-run\s*=/m.test(toml)
  return { cargoHasBin: hasPackage && (bins === 1 || (bins > 1 && defaultRun)), cargoWorkspace }
}

/** Java: Spring Boot / Gradle application plugin, read from the ROOT build file only. */
function javaSignals(root: string): { springBoot?: 'plugin' | 'mentioned'; gradleApplication: boolean; hasGradle: boolean; hasPomXml: boolean; javaWrapper: boolean } {
  const hasPomXml = isFile(join(root, 'pom.xml'))
  const gradleFile = ['build.gradle', 'build.gradle.kts'].find((f) => isFile(join(root, f)))
  let springBoot: 'plugin' | 'mentioned' | undefined
  let gradleApplication = false
  if (hasPomXml) {
    const pom = readHead(join(root, 'pom.xml')).replace(/<!--[\s\S]*?-->/g, '')
    // A parent/aggregator pom (packaging "pom", or a <modules> list) is not itself runnable, and a plugin
    // that appears only under <pluginManagement> is configured for children, not switched on here.
    const aggregator = /<packaging>\s*pom\s*<\/packaging>/.test(pom) || /<modules>/.test(pom)
    const active = pom.replace(/<pluginManagement>[\s\S]*?<\/pluginManagement>/g, '')
    if (!aggregator && /<artifactId>\s*spring-boot-maven-plugin\s*<\/artifactId>/.test(active)) springBoot = 'plugin'
    else if (/spring-boot/.test(pom)) springBoot = 'mentioned'
  } else if (gradleFile) {
    const g = readHead(join(root, gradleFile))
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    // `apply false` only makes the plugin available to sub-projects — the root has no bootRun then.
    const pluginLine = g.split('\n').find((l) => /org\.springframework\.boot/.test(l) && /\b(id|apply\s+plugin)\b/.test(l))
    if (pluginLine && !/apply\s+false|apply\(\s*false\s*\)/.test(pluginLine)) springBoot = 'plugin'
    else if (/spring-boot|org\.springframework\.boot/.test(g)) springBoot = 'mentioned'
    gradleApplication = /^\s*(id\s*\(?\s*['"]application['"]\s*\)?|`?application`?)\s*(\/\/.*)?$/m.test(g) || /apply\s+plugin:\s*['"]application['"]/.test(g)
  }
  // Only the wrapper THIS platform can run counts (a repo with just mvnw.cmd has no ./mvnw on a Mac).
  const win = process.platform === 'win32'
  const javaWrapper = hasPomXml ? isFile(join(root, win ? 'mvnw.cmd' : 'mvnw')) : isFile(join(root, win ? 'gradlew.bat' : 'gradlew'))
  return { springBoot, gradleApplication, hasGradle: !!gradleFile, hasPomXml, javaWrapper }
}

/** .NET: project files at the root, one folder deep, and wherever a root solution file points
 * (the usual layout is src/<Name>/<Name>.csproj); `runnable` = an app rather than a library. */
function dotnetSignals(root: string): { dotnetProjects: { path: string; runnable: boolean }[]; hasSln: boolean; dotnetSolutions: string[] } {
  const isProj = (f: string): boolean => /\.(cs|fs|vb)proj$/i.test(f)
  const top = names(root)
  const paths: string[] = top.filter((f) => isProj(f) && isFile(join(root, f)))
  const add = (p: string): void => {
    if (paths.length < 40 && !paths.includes(p) && isFile(join(root, p))) paths.push(p)
  }
  for (const d of top) {
    if (paths.length >= 40) break
    if (d.startsWith('.') || d === 'node_modules' || d === 'bin' || d === 'obj' || /\./.test(d) && isFile(join(root, d))) continue
    for (const f of names(join(root, d), 200)) if (isProj(f)) add(`${d}/${f}`)
  }
  const dotnetSolutions = top.filter((f) => /\.slnx?$/i.test(f) && isFile(join(root, f))).slice(0, 10)
  // Project paths quoted inside the solution file(s) — relative, inside the folder, and really there.
  for (const sln of dotnetSolutions)
    for (const m of readHead(join(root, sln)).matchAll(/"([^"\r\n]+\.(?:cs|fs|vb)proj)"/gi)) {
      const rel = m[1].replace(/\\/g, '/').replace(/^\.\//, '')
      if (!rel.startsWith('/') && !/^[A-Za-z]:/.test(rel) && !rel.split('/').includes('..')) add(rel)
    }
  const dotnetProjects = paths.slice(0, 40).map((p) => {
    const xml = readHead(join(root, p), 64 * 1024).replace(/<!--[\s\S]*?-->/g, '')
    const runnable =
      /<OutputType>\s*(Win)?Exe\s*<\/OutputType>/i.test(xml) || /\b(Sdk|Name)\s*=\s*["']Microsoft\.NET\.Sdk\.(Web|Worker|BlazorWebAssembly)(\/[^"']*)?["']/i.test(xml)
    return { path: p, runnable }
  })
  return { dotnetProjects, hasSln: dotnetSolutions.length > 0, dotnetSolutions }
}

/** Harvest projectBrain + package.json scripts + Dependency Health + .env presence, then fold to
 * a Runbook. All signals already exist; this is a pure gatherer + one buildRunbook() call. */
export async function runbook(root: string): Promise<Runbook> {
  const brain = await projectBrain(root)
  const dep = dependencyAudit(root)

  // A package.json that EXISTS but won't parse is still a JS app (with a broken manifest) — don't
  // misdiagnose it as a static/unknown project just because JSON.parse threw.
  const hasPackageJson = existsSync(join(root, 'package.json'))
  let scripts: Record<string, string> = {}
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { scripts?: unknown }
    if (pkg.scripts && typeof pkg.scripts === 'object') scripts = pkg.scripts as Record<string, string>
  } catch {
    /* broken/absent manifest → no scripts, but hasPackageJson already reflects presence */
  }

  const phantomPackages = dep.findings.filter((f) => f.kind === 'phantom').map((f) => f.package)
  const missingEnv = brain.envVars.filter((v) => v.referenced && !v.declared).map((v) => v.name) // NAMES only
  const dbModels = brain.dbSchema.reduce((n, s) => n + s.models.length, 0)

  // Python signals (only meaningful when there's no package.json — Node stays primary).
  const hasRequirementsTxt = existsSync(join(root, 'requirements.txt'))
  const hasPyproject = existsSync(join(root, 'pyproject.toml'))
  const pythonEntry = ['manage.py', 'app.py', 'main.py', 'wsgi.py', 'asgi.py'].find((f) => existsSync(join(root, f)))
  const pythonPackageManager = brain.stack.packageManagers.includes('poetry') ? 'poetry' : 'pip'

  // Other stacks. Presence of a manifest only — we never probe whether the toolchain is installed.
  const hasGoMod = isFile(join(root, 'go.mod'))
  const hasCargoToml = isFile(join(root, 'Cargo.toml'))
  const hasComposerJson = isFile(join(root, 'composer.json'))
  const hasGemfile = isFile(join(root, 'Gemfile'))
  const java = javaSignals(root)
  const dotnet = dotnetSignals(root)
  const composeFile = ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml'].find((f) => isFile(join(root, f)))

  audit('runbook', root)
  const source: RunbookInput = {
    packageManager: brain.stack.packageManagers[0] || 'npm',
    hasPackageJson,
    hasLockfile: dep.hasLockfile,
    scripts,
    phantomPackages,
    missingEnv,
    hasEnvFile: existsSync(join(root, '.env')),
    hasEnvExample: existsSync(join(root, '.env.example')) || existsSync(join(root, '.env.sample')),
    dbModels,
    isStaticHtml: !hasPackageJson && existsSync(join(root, 'index.html')),
    partial: brain.partial,
    hasRequirementsTxt,
    hasPyproject,
    pythonPackageManager,
    pythonEntry,
    pythonFrameworks: brain.stack.frameworks.filter((f) => /django|flask|fastapi/i.test(f)),
    hasGoMod,
    goMainDirs: hasGoMod ? goMainDirs(root) : [],
    hasCargoToml,
    ...(hasCargoToml ? cargoSignals(root) : {}),
    hasComposerJson,
    hasArtisan: hasComposerJson && isFile(join(root, 'artisan')),
    phpEntry: hasComposerJson ? ['public/index.php', 'index.php'].find((f) => isFile(join(root, f))) : undefined,
    hasGemfile,
    hasRails: hasGemfile && isFile(join(root, 'bin', 'rails')),
    hasRackup: hasGemfile && isFile(join(root, 'config.ru')),
    hasJekyll: hasGemfile && isFile(join(root, '_config.yml')) && /\b(jekyll|github-pages)\b/i.test(stripLineComments(readHead(join(root, 'Gemfile'), 64 * 1024), /^\s*#.*$/gm)),
    ...java,
    ...dotnet,
    composeFile,
    isWindows: process.platform === 'win32'
  }
  // Only WHICH start script exists matters to the wording, so the script bodies stay in this process.
  const named: Record<string, string> = {}
  for (const k of ['dev', 'start', 'serve']) if (scripts[k]) named[k] = k
  return { ...buildRunbook(source), source: { ...source, scripts: named } }
}
