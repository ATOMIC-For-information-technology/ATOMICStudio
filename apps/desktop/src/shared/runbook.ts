import { EN, say, type SaidVar, type Translator } from './say'

/**
 * Run Doctor — the deterministic "how do I run this, and why won't it?" preflight. A non-coder's
 * single most frequent wall on any AI-generated or freshly-cloned repo. PURE fold over signals the
 * app already computes (projectBrain + package.json scripts + dependencyAudit + .env presence) into
 * one ranked, calm, plain-English checklist: install → env → database → start, with copy-to-run
 * commands. Copy-only (never auto-executes); env vars are NAMES only, never values; no model.
 * The wording (`run` in `i18n/locales/parts/review.*.ts`) is English unless a speaker is given.
 */
export type RunSeverity = 'blocker' | 'setup' | 'info'
export type RunKind = 'install' | 'env' | 'db' | 'start'

export interface RunStep {
  kind: RunKind
  severity: RunSeverity
  title: string
  detail: string
  /** A copy-to-run shell command, when there is a concrete one. */
  command?: string
  /** A best-effort GUESS (e.g. an inferred Python start) — never presented as THE command. */
  guess?: boolean
}
export interface Runbook {
  verdict: string
  ready: 'ready' | 'setup-needed' | 'blocked'
  steps: RunStep[]
  partial: boolean
  /** What the checklist was made from (names only), so the window can say it again in another language. */
  source?: RunbookInput
}

export interface RunbookInput {
  packageManager?: string // npm | pnpm | yarn | bun
  hasPackageJson: boolean
  hasLockfile: boolean
  scripts: Record<string, string>
  /** Imported-but-undeclared packages (from Dependency Health) — a fresh install won't fetch them. */
  phantomPackages: string[]
  /** Env var NAMES the code reads but that aren't declared (never values). */
  missingEnv: string[]
  hasEnvFile: boolean
  hasEnvExample: boolean
  dbModels: number
  isStaticHtml: boolean
  partial: boolean
  // Python (optional — a project with no package.json but Python signals). Node stays primary.
  hasRequirementsTxt?: boolean
  hasPyproject?: boolean
  pythonPackageManager?: string // 'pip' | 'poetry'
  pythonEntry?: string // e.g. main.py | app.py | manage.py
  pythonFrameworks?: string[]
  // Other stacks (all optional; only "primary" when there's no package.json and no Python signals).
  // Nothing here says a toolchain is INSTALLED — we never probe for go/cargo/php/ruby/java/dotnet/docker.
  /** go.mod at the root. */
  hasGoMod?: boolean
  /** Folders holding a Go `package main` with a `func main` — '.' for the root, else e.g. 'cmd/server'. */
  goMainDirs?: string[]
  /** Cargo.toml at the root. */
  hasCargoToml?: boolean
  /** True only when plain `cargo run` is unambiguous: a root package with exactly one binary target. */
  cargoHasBin?: boolean
  /** Cargo.toml declares a [workspace] (several crates — `cargo run` may need `-p <name>`). */
  cargoWorkspace?: boolean
  /** composer.json at the root. */
  hasComposerJson?: boolean
  /** Laravel's `artisan` file at the root. */
  hasArtisan?: boolean
  /** A PHP front controller: 'public/index.php' or 'index.php'. */
  phpEntry?: string
  /** Gemfile at the root. */
  hasGemfile?: boolean
  /** Rails' bin/rails launcher exists. */
  hasRails?: boolean
  /** A Rack config.ru exists (Sinatra and friends). */
  hasRackup?: boolean
  /** A Jekyll site: _config.yml beside a Gemfile that names jekyll / github-pages. */
  hasJekyll?: boolean
  /** pom.xml at the root. */
  hasPomXml?: boolean
  /** build.gradle or build.gradle.kts at the root. */
  hasGradle?: boolean
  /** A checked-in wrapper script (./mvnw or ./gradlew) for the build tool in use. */
  javaWrapper?: boolean
  /** How sure we are this is Spring Boot: 'plugin' = its run plugin is declared in the root build
   * file (the run goal exists); 'mentioned' = Spring Boot appears but the plugin wasn't seen (a guess). */
  springBoot?: 'plugin' | 'mentioned'
  /** Gradle `application` plugin declared in the root build file (so the `run` task exists). */
  gradleApplication?: boolean
  /** .NET project files found (root + one folder deep). `runnable` = an app, not a library. */
  dotnetProjects?: { path: string; runnable: boolean }[]
  /** A .sln solution file at the root. */
  hasSln?: boolean
  /** The solution file names at the root (so `dotnet restore` can name one when the folder is ambiguous). */
  dotnetSolutions?: string[]
  /** The compose file name, when one exists at the root (e.g. 'docker-compose.yml'). */
  composeFile?: string
  /** Use Windows wrapper names (mvnw.cmd / gradlew.bat) instead of ./mvnw / ./gradlew. */
  isWindows?: boolean
}

type OtherStack = 'go' | 'rust' | 'php' | 'ruby' | 'java' | 'dotnet'
const STACK_LABEL: Record<OtherStack, string> = { go: 'Go', rust: 'Rust', php: 'PHP', ruby: 'Ruby', java: 'Java', dotnet: '.NET' }

/** Which non-Node, non-Python stacks have a manifest here, in a fixed priority order. */
function detectOtherStacks(input: RunbookInput): OtherStack[] {
  const out: OtherStack[] = []
  if (input.hasGoMod) out.push('go')
  if (input.hasCargoToml) out.push('rust')
  if (input.hasComposerJson) out.push('php')
  if (input.hasGemfile) out.push('ruby')
  if (input.hasPomXml || input.hasGradle) out.push('java')
  if (input.hasSln || (input.dotnetProjects ?? []).length > 0) out.push('dotnet')
  return out
}

/** Quote a path for a copy-to-run command only when it needs it. */
const shellPath = (p: string): string => (/^[A-Za-z0-9_./-]+$/.test(p) ? p : `"${p.replace(/(["\\$`])/g, '\\$1')}"`)

interface StackPlan {
  install?: { title: string; detail: string; command: string }
  /** `sure` = the manifest itself tells us this is the command; otherwise it's a guess. */
  start?: { command: string; sure: boolean; why: string }
  /** Shown when there is no start command at all. */
  noStart: string
}

function planStack(stack: OtherStack, input: RunbookInput, tr: Translator): StackPlan {
  const S = (code: string, vars?: Record<string, SaidVar>): string => say(tr, `run.${stack}.${code}`, vars)
  const install = (id: string, command: string): StackPlan['install'] => ({ title: S(`${id}.title`), detail: S(`${id}.detail`), command })
  if (stack === 'go') {
    const dirs = input.goMainDirs ?? []
    const cmdFor = (d: string): string => (d === '.' ? 'go run .' : `go run ./${shellPath(d)}`)
    const pick = dirs.includes('.') ? '.' : dirs[0]
    return {
      install: install('install', 'go mod download'),
      start:
        pick === undefined
          ? undefined
          : dirs.length === 1
            ? { command: cmdFor(pick), sure: true, why: pick === '.' ? S('mainHere') : S('mainIn', { dir: pick }) }
            : { command: cmdFor(pick), sure: false, why: S('several', { dirs: list(dirs, 5) }) },
      noStart: S('noStart')
    }
  }
  if (stack === 'rust') {
    const sure = !!input.cargoHasBin
    return {
      install: install('install', 'cargo build'),
      start: {
        command: 'cargo run',
        sure,
        why: S(sure ? 'one' : input.cargoWorkspace ? 'workspace' : 'unclear')
      },
      noStart: ''
    }
  }
  if (stack === 'php') {
    const start = input.hasArtisan
      ? { command: 'php artisan serve', sure: true, why: S('laravel') }
      : input.phpEntry === 'public/index.php'
        ? { command: 'php -S localhost:8000 -t public', sure: false, why: S('publicIndex') }
        : input.phpEntry
          ? { command: 'php -S localhost:8000', sure: false, why: S('entry', { file: input.phpEntry }) }
          : undefined
    return {
      install: install('install', 'composer install'),
      start,
      noStart: S('noStart')
    }
  }
  if (stack === 'ruby') {
    const start = input.hasRails
      ? { command: 'bin/rails server', sure: true, why: S('rails') }
      : input.hasJekyll
        ? { command: 'bundle exec jekyll serve', sure: false, why: S('jekyll') }
        : input.hasRackup
          ? { command: 'bundle exec rackup', sure: false, why: S('rackup') }
          : undefined
    return {
      install: install('install', 'bundle install'),
      start,
      noStart: S('noStart')
    }
  }
  if (stack === 'java') {
    // Maven wins when both build files exist (it's the more common "root" of a mixed build).
    const maven = !!input.hasPomXml
    const tool = maven
      ? input.javaWrapper ? (input.isWindows ? 'mvnw.cmd' : './mvnw') : 'mvn'
      : input.javaWrapper ? (input.isWindows ? 'gradlew.bat' : './gradlew') : 'gradle'
    const springGoal = maven ? `${tool} spring-boot:run` : `${tool} bootRun`
    const start =
      input.springBoot === 'plugin'
        ? { command: springGoal, sure: true, why: S('spring') }
        : input.springBoot === 'mentioned'
          ? { command: springGoal, sure: false, why: S('springMaybe') }
          : !maven && input.gradleApplication
            ? { command: `${tool} run`, sure: true, why: S('gradleApp') }
            : undefined
    return {
      install: maven ? install('maven', `${tool} compile`) : install('gradle', `${tool} build`),
      start,
      noStart: S(maven ? 'noStartMaven' : 'noStartGradle')
    }
  }
  // .NET
  const projects = input.dotnetProjects ?? []
  const runnable = projects.filter((p) => p.runnable)
  const atRoot = (p: string): boolean => !/[\\/]/.test(p)
  const cmdFor = (p: string): string => (atRoot(p) && projects.filter((q) => atRoot(q.path)).length === 1 ? 'dotnet run' : `dotnet run --project ${shellPath(p)}`)
  // `dotnet run` needs a project file, so a solution whose projects we couldn't find gets NO start
  // command (a bare `dotnet run` there can only fail) rather than a guess.
  const start =
    runnable.length === 1
      ? { command: cmdFor(runnable[0].path), sure: true, why: S('project', { path: runnable[0].path }) }
      : runnable.length > 1
        ? { command: cmdFor(runnable[0].path), sure: false, why: S('several', { paths: list(runnable.map((p) => p.path), 4) }) }
        : undefined
  // A bare `dotnet restore` only works when the folder holds exactly ONE project-or-solution file.
  // Otherwise name the one to restore; when we can't tell which, say so instead of pretending.
  const slns = input.dotnetSolutions ?? []
  const slnCount = slns.length || (input.hasSln ? 1 : 0)
  const rootFiles = slnCount + projects.filter((q) => atRoot(q.path)).length
  const restoreTarget =
    rootFiles === 1
      ? undefined
      : slns.length === 1
        ? slns[0]
        : slnCount === 0 && runnable.length === 1
          ? runnable[0].path
          : slnCount === 0 && projects.length === 1
            ? projects[0].path
            : undefined
  const restoreUnclear = rootFiles !== 1 && !restoreTarget
  return {
    install: install(restoreUnclear ? 'restoreUnclear' : 'restore', restoreTarget ? `dotnet restore ${shellPath(restoreTarget)}` : 'dotnet restore'),
    start,
    noStart: S(projects.length === 0 ? 'noProjects' : 'noStart')
  }
}

const list = (a: string[], n = 8): string => a.slice(0, n).join(', ') + (a.length > n ? ', …' : '')

export function buildRunbook(input: RunbookInput, tr: Translator = EN): Runbook {
  const S = (code: string, vars?: Record<string, SaidVar>): string => say(tr, `run.${code}`, vars)
  const pm = input.packageManager || 'npm'
  const steps: RunStep[] = []
  // Python is "primary" only when there's no package.json (a JS+Python repo stays Node-driven).
  // A lone Python script (main.py with no requirements/pyproject) does NOT outrank another stack's real
  // manifest sitting beside it (a Go app with a helper main.py is a Go app).
  const otherStacks = detectOtherStacks(input)
  const pythonPrimary = !input.hasPackageJson && !!(input.hasRequirementsTxt || input.hasPyproject || (input.pythonEntry && otherStacks.length === 0))
  // Go / Rust / PHP / Ruby / Java / .NET: primary only when neither Node nor Python claimed the project.
  const otherPrimary: OtherStack | undefined = !input.hasPackageJson && !pythonPrimary ? otherStacks[0] : undefined
  const secondaryStacks = otherStacks.filter((s) => s !== otherPrimary)
  // A compose file with NO other manifest: Docker is the only described way to run it.
  const composeOnly = !!input.composeFile && !input.hasPackageJson && !pythonPrimary && !otherPrimary
  const otherPlan = otherPrimary ? planStack(otherPrimary, input, tr) : undefined

  // A static site with no package.json (and not a Python project): there's nothing to install.
  if (input.isStaticHtml && !input.hasPackageJson && !pythonPrimary && !otherPrimary && !composeOnly) {
    steps.push({
      kind: 'start',
      severity: 'info',
      title: S('static.title'),
      detail: S('static.detail'),
      command: 'npx serve .'
    })
    return { verdict: S('static.verdict'), ready: 'ready', steps, partial: input.partial }
  }

  // 1. Install
  if (input.hasPackageJson) {
    steps.push({
      kind: 'install',
      severity: 'setup',
      title: S('install.title'),
      detail: S(input.hasLockfile ? 'install.locked' : 'install.unlocked'),
      command: `${pm} install`
    })
    if (input.phantomPackages.length)
      steps.push({
        kind: 'install',
        severity: 'blocker',
        title: S('missing.title'),
        detail: S('missing.detail', { names: list(input.phantomPackages, 6) })
      })
  } else if (pythonPrimary) {
    const cmd =
      input.pythonPackageManager === 'poetry' ? 'poetry install' : input.hasRequirementsTxt ? 'pip install -r requirements.txt' : input.hasPyproject ? 'pip install .' : null
    if (cmd) steps.push({ kind: 'install', severity: 'setup', title: S('python.title'), detail: S('python.detail'), command: cmd })
  } else if (otherPlan?.install) {
    steps.push({ kind: 'install', severity: 'setup', ...otherPlan.install })
  } else if (composeOnly) {
    // We don't probe for Docker, so this is a "make sure", never a claim that it's missing or present.
    steps.push({
      kind: 'install',
      severity: 'setup',
      title: S('docker.title'),
      detail: S('docker.detail')
    })
  }

  // 2. Environment variables (NAMES only)
  if (input.missingEnv.length) {
    if (input.hasEnvFile)
      steps.push({ kind: 'env', severity: 'info', title: S('envCheck.title'), detail: S('envCheck.detail', { names: list(input.missingEnv) }) })
    else
      steps.push({
        kind: 'env',
        severity: 'setup',
        title: S('envSet.title'),
        detail: S(input.hasEnvExample ? 'envSet.copy' : 'envSet.create', { names: list(input.missingEnv) }),
        command: input.hasEnvExample ? 'cp .env.example .env' : undefined
      })
  }

  // 3. Database
  if (input.dbModels > 0)
    steps.push({
      kind: 'db',
      severity: 'setup',
      title: S('db.title'),
      detail: S('db.detail', { n: input.dbModels })
    })

  // 4. Start
  const startScript = input.scripts.dev ? 'dev' : input.scripts.start ? 'start' : input.scripts.serve ? 'serve' : null
  if (input.hasPackageJson && startScript) steps.push({ kind: 'start', severity: 'info', title: S('start.title'), detail: S('start.script', { script: startScript }), command: `${pm} run ${startScript}` })
  else if (input.hasPackageJson) steps.push({ kind: 'start', severity: 'info', title: S('start.title'), detail: S('start.noScript') })
  else if (pythonPrimary) {
    const django = (input.pythonFrameworks ?? []).some((f) => /django/i.test(f)) || input.pythonEntry === 'manage.py'
    const guessCmd = django ? 'python manage.py runserver' : input.pythonEntry ? `python ${input.pythonEntry}` : null
    if (guessCmd)
      steps.push({ kind: 'start', severity: 'info', title: S('start.guessTitle'), detail: S('start.guess', { command: guessCmd }), command: guessCmd, guess: true })
    else steps.push({ kind: 'start', severity: 'info', title: S('start.title'), detail: S('start.unknown') })
  } else if (otherPlan) {
    const st = otherPlan.start
    if (st?.sure) steps.push({ kind: 'start', severity: 'info', title: S('start.title'), detail: st.why, command: st.command })
    else if (st)
      steps.push({ kind: 'start', severity: 'info', title: S('start.guessTitle'), detail: S('start.guessWhy', { command: st.command, why: { text: st.why } }), command: st.command, guess: true })
    else steps.push({ kind: 'start', severity: 'info', title: S('start.title'), detail: otherPlan.noStart })
  } else if (composeOnly) {
    steps.push({
      kind: 'start',
      severity: 'info',
      title: S('compose.title'),
      detail: S('compose.detail', { file: input.composeFile as string }),
      command: 'docker compose up'
    })
  }

  // Another stack's manifest sits beside the primary one (e.g. a Laravel app with a package.json for
  // its front-end). The primary steps above stay as they are; this is one calm, command-less note so
  // the other half isn't silently ignored. No command → it can never become "the" start command.
  if (steps.length > 0 && secondaryStacks.length) {
    const names = secondaryStacks.map((s) => STACK_LABEL[s])
    const hints = secondaryStacks
      .map((s) => {
        const p = planStack(s, input, tr)
        const commands = [p.install?.command, p.start?.command].filter((c): c is string => !!c)
        if (!commands.length) return ''
        return commands.length === 2 ? S('also.hintThen', { first: commands[0], second: commands[1] }) : S('also.hint', { first: commands[0] })
      })
      .filter(Boolean)
    steps.push({
      kind: 'start',
      severity: 'info',
      title: S('also.title', { names: list(names) }),
      detail: hints.length ? S('also.detailHints', { names: list(names), hints: { text: hints.join(tr.locale === 'ar' ? '؛ ' : '; ') } }) : S('also.detail', { names: list(names) })
    })
  }

  // Nothing detected (no package.json, not a static site) — a non-JS or unrecognized project. Don't
  // hand back a green "ready"; say honestly we couldn't work out how to run it.
  const noRunnable = steps.length === 0
  if (noRunnable)
    steps.push({
      kind: 'start',
      severity: 'info',
      title: S('undetected.title'),
      detail: S('undetected.detail')
    })

  // A GUESS command never counts as THE start command in the verdict (never say "Looks ready — run <guess>").
  const start = steps.find((s) => s.kind === 'start' && s.command && !s.guess)
  const guessStart = steps.find((s) => s.kind === 'start' && s.command && s.guess)
  // A GUESSED start (e.g. a bare `main.py`) is NOT a confident green. Guess-ness must feed the traffic
  // light too, not just the verdict text — otherwise a script we only *inferred* how to run reads as
  // "Looks ready to run.", the exact false-confidence Run Doctor exists to avoid.
  const guessOnly = !start && !!guessStart
  // A command that already ends in a dot (`go run .`) must not gain a second one — "go run .." is a
  // different (wrong) command to someone copying it out of the sentence.
  const end = (c: string): string => (c.endsWith('.') ? '' : '.')
  const hasSetup = steps.some((s) => s.severity === 'setup')
  const ready = steps.some((s) => s.severity === 'blocker') ? 'blocked' : hasSetup || noRunnable || guessOnly ? 'setup-needed' : 'ready'
  const command = start?.command ?? ''
  const verdict = noRunnable
    ? S('verdict.undetected')
    : ready === 'blocked'
      ? S('verdict.blocked')
      : ready === 'setup-needed'
        ? guessOnly && !hasSetup
          ? S('verdict.guess', { command: guessStart?.command ?? '' })
          : otherPlan && !start && !guessStart
            ? S('verdict.setupUnknown')
            : start
              ? S('verdict.setupThen', { command }) + end(command)
              : S(guessStart ? 'verdict.setupGuess' : 'verdict.setupRun')
        : start
          ? S('verdict.ready', { command }) + end(command)
          : S('verdict.readyPlain')
  return { verdict, ready, steps, partial: input.partial }
}

/** The same checklist in the reader's language. English, or a checklist without its source, is returned as it is. */
export function runbookIn(rb: Runbook, tr: Translator): Runbook {
  return tr.locale === 'en' || !rb.source ? rb : { ...buildRunbook(rb.source, tr), source: rb.source }
}
