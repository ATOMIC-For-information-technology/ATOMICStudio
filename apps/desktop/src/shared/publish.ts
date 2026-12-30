import type { ShipReadiness } from './actionplan'
import { EN, say, type SaidVar, type Translator } from './say'

/**
 * "Publish my app" — a guided PLAN, never an action.
 *
 * A PURE fold: the signals main/publish.ts gathers (which hosting config files the project carries,
 * which scripts it names deploy/publish/release, what kind of app it is) become a short list of
 * ways to put the app online, each with plain-English steps and, where one exists, a command the
 * reader can copy. Nothing here runs anything, reads a file or opens a connection.
 *
 * Three rules the wording is built around:
 *   1. 'configured' is reserved for a route THE PROJECT ITSELF declares (a hosting config file, its
 *      own deploy script). Everything else is 'suggested' and says so ("One common way…").
 *   2. The existing Ship-Readiness light is folded in: RED leads the verdict with the blocker and
 *      says fix first. A missing or partial review is never read as "safe".
 *   3. Settings are shown by NAME only. This module is never handed a value — not a .env line, not
 *      a script body — so it has none to print.
 *
 * The wording is in `i18n/locales/parts/review.*.ts` (`publish`), in English and Arabic; the folds
 * take the speaker as their last argument and say it in English when none is given. Nothing here
 * ever decides anything by reading its own sentences back.
 */
export type PublishKind = 'cloudflare' | 'vercel' | 'netlify' | 'firebase' | 'fly' | 'render' | 'docker'
/** What a deploy/publish/release script appears to call. 'package-registry' shares CODE, not an app. */
export type PublishTool = PublishKind | 'github-pages' | 'package-registry'

export interface PublishConfigHit {
  kind: PublishKind
  /** Folder the file sits in, relative to the project ('' = the top folder). */
  dir: string
  /** The file (or folder) that declares it, e.g. "wrangler.toml". */
  file: string
  /** Cloudflare only: a Pages site (has a build-output folder) or a Worker. */
  cloudflareKind?: 'pages' | 'worker'
  /** Cloudflare Pages only: the build-output folder the config names. */
  outputDir?: string
  /** Firebase only: the config has a "hosting" section. */
  firebaseHosting?: boolean
}

export interface PublishInput {
  configs: PublishConfigHit[]
  /** Scripts in the top-level package.json named deploy / publish / release. NAMES only. */
  deployScripts: { name: string; tool?: PublishTool }[]
  hasGhPagesDep: boolean
  hasPackageJson: boolean
  /** package.json exists but could not be read as JSON. */
  packageJsonBroken?: boolean
  hasBuildScript: boolean
  packageManager?: string
  frameworks: string[]
  /** A plain website with no package.json: the folder holding index.html ('.' = the top folder). */
  staticHtmlDir?: string
  /** A finished build folder already on disk (dist, build, out…), when one was found. */
  outputDir?: string
  /** Names of the settings the app reads. NAMES ONLY — never a value. */
  envNames: string[]
  /** A private settings file (.env) sits in the top folder. */
  hasEnvFile: boolean
  /** The project picture is a sample, not the whole project. */
  partial: boolean
  /** The existing Ship-Readiness result; null/undefined = the review has not been folded in. */
  ship?: ShipReadiness | null
}

export interface PublishStep {
  title: string
  detail: string
  /** A command to COPY. The card never runs it. */
  command?: string
}
export interface PublishTarget {
  id: string
  name: string
  why: string
  steps: PublishStep[]
  confidence: 'configured' | 'suggested'
}
export interface PublishBlocker {
  id: 'ship' | 'manifest' | 'private-file'
  title: string
  detail: string
}
export interface AppPublishPlan {
  targets: PublishTarget[]
  blockers: PublishBlocker[]
  /** The one sentence to read first. Leads with the blocker when there is one. */
  verdict: string
  /** What was found about publishing, before the safety picture is folded in. */
  headline: string
  /** blocked = fix first · unchecked = review not run/complete · caution = tidy-ups · clear = nothing urgent found */
  safety: 'blocked' | 'unchecked' | 'caution' | 'clear'
  notes: string[]
  /** Always shown: what publishing means, and that Studio does not do it. */
  disclaimer: string
  /** What the plan was made from (names only), so the window can say it again in another language. */
  source?: PublishInput
}

export const PUBLISH_DISCLAIMER = say(EN, 'publish.disclaimer')

const MAX_TARGETS = 8
const MAX_ENV_NAMES = 12

/** A script name that is safe to paste after "npm run". Anything else is dropped, never quoted. */
const safeScript = (s: unknown): s is string => typeof s === 'string' && s.length <= 40 && /^[A-Za-z0-9][A-Za-z0-9:_.-]*$/.test(s)
/** A relative folder that is safe to paste into a command: no spaces, no shell characters, no "..". */
export function safeDir(s: unknown): s is string {
  if (typeof s !== 'string' || !s || s.length > 120) return false
  if (!/^[A-Za-z0-9_.@/-]+$/.test(s) || s.startsWith('/') || s.startsWith('-')) return false
  return !s.split('/').includes('..')
}
const safeEnvName = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(s)

const KIND_NAME: Record<PublishKind, string> = {
  cloudflare: 'Cloudflare',
  vercel: 'Vercel',
  netlify: 'Netlify',
  firebase: 'Firebase',
  fly: 'Fly.io',
  render: 'Render',
  docker: 'A container (Docker)'
}
const TOOL_NAME: Record<PublishTool, string> = { ...KIND_NAME, docker: 'Docker', 'github-pages': 'GitHub Pages', 'package-registry': 'a package registry' }

const MOBILE_OR_DESKTOP = /^(electron|expo|react native|capacitor)$/i
const NEEDS_SERVER_HOST = /^(express|nestjs|fastify|koa|flask|django|fastapi)$/i
const FULLSTACK_WEB = /^(next\.js|nuxt|sveltekit)$/i
const STATIC_CAPABLE = /^(vite|react|vue|svelte|angular|webpack)$/i

function runScript(pm: string | undefined, name: string): string {
  const m = pm === 'pnpm' || pm === 'yarn' || pm === 'bun' ? pm : 'npm'
  return `${m} run ${name}`
}

/** A step whose title and detail are the wording entry `publish.step.<id>`; the command is never translated. */
function step(tr: Translator, id: string, command?: string, vars?: Record<string, SaidVar>): PublishStep {
  return {
    title: say(tr, `publish.step.${id}.title`),
    detail: say(tr, `publish.step.${id}.detail`, vars),
    ...(command !== undefined ? { command } : {})
  }
}

function envStep(names: string[], tr: Translator): PublishStep | null {
  if (!names.length) return null
  const shown = names.slice(0, MAX_ENV_NAMES)
  const more = names.length - shown.length
  return {
    title: say(tr, 'publish.env.title'),
    detail: [
      more > 0
        ? say(tr, 'publish.env.namesMore', { n: names.length, names: shown.join(', '), more })
        : say(tr, 'publish.env.names', { n: names.length, names: shown.join(', ') }),
      say(tr, 'publish.env.how')
    ].join(' ')
  }
}

function folderStep(dir: string, tr: Translator): PublishStep | null {
  if (!dir) return null
  return safeDir(dir) ? step(tr, 'folder', `cd ${dir}`, { dir }) : step(tr, 'folderUnnamed')
}

function buildStep(i: PublishInput, dir: string, tr: Translator): PublishStep | null {
  // The build script is read from the TOP package.json only, so it is only offered for the top folder.
  if (dir || !i.hasBuildScript) return null
  return step(tr, 'build', runScript(i.packageManager, 'build'))
}

const compact = (steps: (PublishStep | null)[]): PublishStep[] => steps.filter((s): s is PublishStep => !!s)
const where = (h: PublishConfigHit): string => (h.dir ? `${h.dir}/${h.file}` : h.file)

function configTarget(h: PublishConfigHit, i: PublishInput, ownScript: string | null, tr: Translator): PublishTarget {
  const env = envStep(i.envNames, tr)
  const folder = folderStep(h.dir, tr)
  const build = buildStep(i, h.dir, tr)
  const id = h.dir ? `${h.kind}:${h.dir}` : h.kind
  const why = (code: string): string => say(tr, `publish.why.${code}`, { file: where(h) })
  // When the project's own deploy script calls this same tool, that script IS the publish step.
  const own: PublishStep | null = ownScript ? step(tr, 'own', runScript(i.packageManager, ownScript), { script: ownScript }) : null
  const base = { id, confidence: 'configured' as const }

  switch (h.kind) {
    case 'cloudflare': {
      const pages = h.cloudflareKind === 'pages'
      const out = pages && safeDir(h.outputDir) ? h.outputDir : null
      return {
        ...base,
        name: pages ? 'Cloudflare Pages' : 'Cloudflare Workers',
        why: why('cloudflare'),
        steps: compact([
          folder,
          step(tr, 'cfLogin', 'npx wrangler login'),
          env,
          build,
          own ??
            (pages
              ? out
                ? step(tr, 'cfPagesDir', `npx wrangler pages deploy ${out}`, { dir: out })
                : step(tr, 'cfPages', 'npx wrangler pages deploy')
              : step(tr, 'cfWorker', 'npx wrangler deploy'))
        ])
      }
    }
    case 'vercel':
      return {
        ...base,
        name: 'Vercel',
        why: why(h.file === '.vercel' ? 'vercelLink' : 'vercel'),
        steps: compact([folder, env, step(tr, 'vercelPreview', 'npx vercel'), own ?? step(tr, 'forReal', 'npx vercel --prod')])
      }
    case 'netlify':
      return {
        ...base,
        name: 'Netlify',
        why: why('netlify'),
        steps: compact([folder, env, build, step(tr, 'netlifyDraft', 'npx netlify deploy'), own ?? step(tr, 'forReal', 'npx netlify deploy --prod')])
      }
    case 'firebase':
      return {
        ...base,
        name: h.firebaseHosting ? 'Firebase Hosting' : 'Firebase',
        why: why('firebase'),
        steps: compact([
          folder,
          step(tr, 'firebaseLogin', 'npx firebase-tools login'),
          env,
          build,
          own ?? (h.firebaseHosting ? step(tr, 'firebaseHosting', 'npx firebase-tools deploy --only hosting') : step(tr, 'firebaseAll', 'npx firebase-tools deploy'))
        ])
      }
    case 'fly':
      return {
        ...base,
        name: 'Fly.io',
        why: why('fly'),
        steps: compact([folder, step(tr, 'flyLogin', 'fly auth login'), env, own ?? step(tr, 'fly', 'fly deploy')])
      }
    case 'render':
      return {
        ...base,
        name: 'Render',
        why: why('render'),
        steps: compact([step(tr, 'renderCode'), step(tr, 'renderConnect'), env])
      }
    case 'docker':
    default:
      return {
        id,
        confidence: 'suggested',
        name: say(tr, 'publish.name.container'),
        why: why('docker'),
        steps: compact([folder, step(tr, 'dockerBuild', 'docker build -t my-app .'), step(tr, 'dockerHost'), env])
      }
  }
}

function scriptTarget(s: { name: string; tool?: PublishTool }, i: PublishInput, tr: Translator): PublishTarget {
  const cmd = runScript(i.packageManager, s.name)
  const env = envStep(i.envNames, tr)
  const script = s.name
  if (s.tool === 'package-registry') {
    return {
      id: `script:${s.name}`,
      confidence: 'configured',
      name: say(tr, 'publish.name.package', { script }),
      why: say(tr, 'publish.why.package', { script }),
      steps: [step(tr, 'package', cmd)]
    }
  }
  const tool = s.tool ? TOOL_NAME[s.tool] : null
  const vague = !tool && !/^deploy/i.test(s.name)
  return {
    id: `script:${s.name}`,
    confidence: 'configured',
    name: tool ? say(tr, 'publish.name.toolScript', { tool, script }) : say(tr, 'publish.name.ownScript', { script }),
    why: tool ? say(tr, 'publish.why.toolScript', { tool, script }) : say(tr, vague ? 'publish.why.vagueScript' : 'publish.why.ownScript', { script }),
    steps: compact([
      env,
      // An unknown tool means what the script does is unknown too — say so instead of promising it publishes the app.
      tool ? step(tr, 'toolScript', cmd) : step(tr, 'ownScript', cmd)
    ])
  }
}

function suggestions(i: PublishInput, tr: Translator): { targets: PublishTarget[]; notes: string[] } {
  const env = envStep(i.envNames, tr)
  const fw = i.frameworks
  const notes: string[] = []
  const mobile = fw.find((f) => MOBILE_OR_DESKTOP.test(f))
  const fullstack = fw.find((f) => FULLSTACK_WEB.test(f))
  const server = fw.find((f) => NEEDS_SERVER_HOST.test(f))
  const staticFw = fw.find((f) => STATIC_CAPABLE.test(f))

  if (mobile && !fullstack && !server) {
    notes.push(say(tr, 'publish.note.mobile', { framework: mobile }))
    return { targets: [], notes }
  }
  if (fullstack) {
    return {
      notes,
      targets: [
        {
          id: 'suggest:vercel',
          confidence: 'suggested',
          name: 'Vercel',
          why: say(tr, 'publish.why.suggestVercel', { framework: fullstack }),
          steps: compact([env, step(tr, 'vercelPreviewNew', 'npx vercel'), step(tr, 'forRealNew', 'npx vercel --prod')])
        }
      ]
    }
  }
  if (server) {
    return {
      notes,
      targets: [
        {
          id: 'suggest:server-host',
          confidence: 'suggested',
          name: say(tr, 'publish.name.serverHost'),
          why: say(tr, 'publish.why.suggestServer', { framework: server }),
          steps: compact([step(tr, 'pickHost'), step(tr, 'connectHost'), env])
        }
      ]
    }
  }
  const staticDir = i.staticHtmlDir ?? (staticFw ? i.outputDir : undefined)
  if (i.staticHtmlDir || staticFw) {
    const cmdDir = staticDir && staticDir !== '.' && safeDir(staticDir) ? staticDir : null
    return {
      notes,
      targets: [
        {
          id: 'suggest:static-host',
          confidence: 'suggested',
          name: say(tr, 'publish.name.staticHost'),
          why: i.staticHtmlDir ? say(tr, 'publish.why.suggestPlainSite') : say(tr, 'publish.why.suggestStatic', { framework: staticFw as string }),
          steps: compact([
            i.staticHtmlDir ? null : buildStep(i, '', tr),
            env,
            cmdDir
              ? step(tr, 'staticFolder', `npx wrangler pages deploy ${cmdDir}`, { dir: cmdDir })
              : step(tr, i.staticHtmlDir ? 'staticUpload' : 'staticBuildFirst')
          ])
        }
      ]
    }
  }
  return { targets: [], notes }
}

/** Fold the Ship-Readiness light into a plan. Idempotent: re-folding replaces the previous result. */
export function withShipReadiness(plan: AppPublishPlan, ship?: ShipReadiness | null, tr: Translator = EN): AppPublishPlan {
  const own = plan.blockers.filter((b) => b.id !== 'ship')
  const blockers: PublishBlocker[] = []
  if (ship?.band === 'red') {
    blockers.push({
      id: 'ship',
      title: ship.topBlocker?.title ?? say(tr, 'publish.blocker.review'),
      detail: ship.topBlocker?.detail ? `${ship.verdict} ${ship.topBlocker.detail}` : ship.verdict
    })
  }
  blockers.push(...own)

  if (blockers.length) {
    const rest = blockers.length - 1
    const title = { text: blockers[0].title }
    const first = rest > 0 ? say(tr, 'publish.verdict.fixFirstMore', { n: rest, title }) : say(tr, 'publish.verdict.fixFirst', { title })
    return {
      ...plan,
      blockers,
      safety: 'blocked',
      verdict: plan.targets.length ? `${first} ${say(tr, 'publish.verdict.afterFix')}` : first
    }
  }
  let safety: AppPublishPlan['safety']
  let tail: string
  if (!ship) {
    safety = 'unchecked'
    tail = say(tr, 'publish.verdict.notRun')
  } else if (ship.band === 'green' && !ship.incomplete) {
    safety = 'clear'
    tail = say(tr, 'publish.verdict.clear')
  } else if (ship.incomplete) {
    safety = 'unchecked'
    tail = say(tr, 'publish.verdict.incomplete')
  } else {
    safety = 'caution'
    tail = ship.topBlocker
      ? say(tr, 'publish.verdict.tidyTop', { title: { text: tr.locale === 'en' ? ship.topBlocker.title.toLowerCase() : ship.topBlocker.title } })
      : say(tr, 'publish.verdict.tidy')
  }
  return { ...plan, blockers, safety, verdict: `${plan.headline} ${tail}` }
}

export function buildPublishPlan(input: PublishInput, tr: Translator = EN): AppPublishPlan {
  const i: PublishInput = {
    ...input,
    configs: (Array.isArray(input.configs) ? input.configs : []).filter((h) => !!h && typeof h === 'object' && Object.prototype.hasOwnProperty.call(KIND_NAME, h.kind) && typeof h.file === 'string' && typeof h.dir === 'string'),
    deployScripts: (Array.isArray(input.deployScripts) ? input.deployScripts : []).filter((s) => s && safeScript(s.name)),
    frameworks: Array.isArray(input.frameworks) ? input.frameworks.filter((f) => typeof f === 'string') : [],
    envNames: [...new Set((Array.isArray(input.envNames) ? input.envNames : []).filter(safeEnvName))]
  }
  const notes: string[] = []
  const targets: PublishTarget[] = []

  // A deploy script that calls the same tool as a top-folder setup file is that target's publish
  // step, not a second competing route.
  const usedScripts = new Set<string>()
  const scriptFor = (h: PublishConfigHit): string | null => {
    // A container recipe and a Render file have no publish step to replace: swallowing the script
    // there would make the project's own deploy script vanish from the plan.
    if (h.dir || h.kind === 'docker' || h.kind === 'render') return null
    const s = i.deployScripts.find((d) => d.tool === h.kind && /^deploy/i.test(d.name))
    if (!s) return null
    usedScripts.add(s.name)
    return s.name
  }
  const configTargets = i.configs.map((h) => configTarget(h, i, scriptFor(h), tr))
  for (const s of i.deployScripts) if (!usedScripts.has(s.name)) targets.push(scriptTarget(s, i, tr))
  targets.push(...configTargets)

  if (i.hasGhPagesDep && !i.deployScripts.some((s) => s.tool === 'github-pages')) {
    const out = safeDir(i.outputDir) ? i.outputDir : null
    targets.push({
      id: 'github-pages',
      confidence: 'configured',
      name: 'GitHub Pages',
      why: say(tr, 'publish.why.ghPages'),
      steps: compact([buildStep(i, '', tr), out ? step(tr, 'ghPages', `npx gh-pages -d ${out}`, { dir: out }) : step(tr, 'ghPagesBuildFirst')])
    })
  }

  // Order: what the project declares first, in a stable order; suggestions only when nothing is declared.
  const configured = targets.filter((t) => t.confidence === 'configured')
  let ordered = [...configured, ...targets.filter((t) => t.confidence !== 'configured')]
  if (!configured.length) {
    const s = suggestions(i, tr)
    notes.push(...s.notes)
    ordered = [...ordered, ...s.targets]
  }
  const seen = new Set<string>()
  ordered = ordered.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
  if (ordered.length > MAX_TARGETS) {
    notes.push(say(tr, 'publish.note.tooMany', { n: ordered.length, max: MAX_TARGETS }))
    ordered = ordered.slice(0, MAX_TARGETS)
  }

  const blockers: PublishBlocker[] = []
  if (i.packageJsonBroken)
    blockers.push({ id: 'manifest', title: say(tr, 'publish.blocker.manifest.title'), detail: say(tr, 'publish.blocker.manifest.detail') })
  // The same hazard when the project's own Cloudflare Pages setup names the top folder as the one to upload.
  const uploadsTopFolder = i.configs.some((h) => h.kind === 'cloudflare' && !h.dir && h.cloudflareKind === 'pages' && h.outputDir === '.')
  if (i.hasEnvFile && ((i.staticHtmlDir === '.' && ordered.some((t) => t.id === 'suggest:static-host')) || uploadsTopFolder))
    blockers.push({ id: 'private-file', title: say(tr, 'publish.blocker.privateFile.title'), detail: say(tr, 'publish.blocker.privateFile.detail') })

  if (i.partial) notes.push(say(tr, 'publish.note.partial'))
  if (configured.length > 1) notes.push(say(tr, 'publish.note.several'))

  const packageIds = new Set(i.deployScripts.filter((s) => s.tool === 'package-registry').map((s) => `script:${s.name}`))
  const real = configured.filter((t) => !packageIds.has(t.id))
  // A deploy/publish/release script whose tool I could not identify is listed, but it is not proof
  // the project is "set up to publish" an app — a "release" script can just as well build an installer.
  const unsureNames = i.deployScripts.filter((s) => !s.tool && !usedScripts.has(s.name)).map((s) => s.name)
  const unsureIds = new Set(unsureNames.map((n) => `script:${n}`))
  const sure = real.filter((t) => !unsureIds.has(t.id))
  if (!sure.length && configured.length) notes.push(...suggestions(i, tr).notes)
  let headline: string
  if (!sure.length && real.length)
    headline = say(tr, 'publish.headline.unsure', { n: unsureNames.length, scripts: unsureNames.map((n) => `"${n}"`).join(', ') })
  // The target's name can be a sentence of its own in the reader's language, so it is passed as text.
  else if (sure.length === 1) headline = say(tr, 'publish.headline.one', { name: { text: sure[0].name } })
  else if (sure.length > 1) headline = say(tr, 'publish.headline.many', { n: sure.length })
  else if (ordered.some((t) => t.confidence === 'suggested')) headline = say(tr, 'publish.headline.suggested')
  else if (configured.length) headline = say(tr, 'publish.headline.packageOnly')
  else headline = say(tr, 'publish.headline.unknown')

  const base: AppPublishPlan = { targets: ordered, blockers, verdict: headline, headline, safety: 'unchecked', notes, disclaimer: say(tr, 'publish.disclaimer') }
  return withShipReadiness(base, i.ship, tr)
}
