import { closeSync, openSync, readSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { projectBrain } from './index-service'
import { audit } from './audit'
import { buildPublishPlan, safeDir, type PublishConfigHit, type PublishInput, type AppPublishPlan, type PublishTool } from '../shared/publish'

/**
 * Gather what the project says about publishing, then fold it to a plan.
 *
 * READ-ONLY and bounded: a fixed list of file names, in the top folder and one level of sub-folders
 * (plus apps/* and packages/*), each read to a small byte cap. No command is run, nothing is sent
 * anywhere, and no .env file is ever opened — only whether one exists. Script BODIES are inspected
 * here to guess the tool they call and are then dropped: only the script's NAME leaves this file,
 * because a body can carry a token typed inline.
 */
const MAX_DIRS = 120
const MAX_HITS = 12
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'out', 'vendor', 'target', 'coverage', 'tmp', 'temp', '__pycache__'])

function readHead(file: string, max = 64 * 1024): string {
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
const isDir = (p: string): boolean => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}
function subdirs(dir: string, cap: number): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !SKIP_DIRS.has(e.name))
      .map((e) => e.name)
      .sort()
      .slice(0, cap)
  } catch {
    return []
  }
}

/** The folders to look in: '' (top), each direct sub-folder, and apps/* + packages/*. */
function candidateDirs(root: string): string[] {
  const out = ['']
  const top = subdirs(root, 60)
  for (const d of top) out.push(d)
  for (const group of ['apps', 'packages'])
    if (top.includes(group)) for (const d of subdirs(join(root, group), 40)) out.push(`${group}/${d}`)
  // A folder with an awkward name (a space, say) is still LOOKED IN — skipping it would make the plan
  // say "this project does not say where it should be published" about a project that does. The fold
  // never pastes such a name into a command (shared/publish.ts#safeDir); it only shows it as text.
  return out.filter((d) => d.length <= 120 && !/[\u0000-\u001f]/.test(d)).slice(0, MAX_DIRS)
}

function detectIn(root: string, dir: string): PublishConfigHit[] {
  const at = (f: string): string => join(root, dir, f)
  const hits: PublishConfigHit[] = []

  const wrangler = ['wrangler.toml', 'wrangler.jsonc', 'wrangler.json'].find((f) => isFile(at(f)))
  if (wrangler) {
    const raw = readHead(at(wrangler))
    const text = wrangler.endsWith('.toml') ? raw.replace(/^\s*#.*$/gm, '') : raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const m = /["']?pages_build_output_dir["']?\s*[=:]\s*["']([^"'\r\n]+)["']/.exec(text)
    const outputDir = m ? m[1].replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '') : undefined
    hits.push({ kind: 'cloudflare', dir, file: wrangler, cloudflareKind: m ? 'pages' : 'worker', ...(outputDir && safeDir(outputDir) ? { outputDir } : {}) })
  }
  if (isFile(at('vercel.json'))) hits.push({ kind: 'vercel', dir, file: 'vercel.json' })
  else if (isDir(at('.vercel'))) hits.push({ kind: 'vercel', dir, file: '.vercel' })
  if (isFile(at('netlify.toml'))) hits.push({ kind: 'netlify', dir, file: 'netlify.toml' })
  if (isFile(at('firebase.json'))) {
    let firebaseHosting = false
    try {
      const j = JSON.parse(readHead(at('firebase.json'))) as { hosting?: unknown }
      firebaseHosting = !!j && typeof j === 'object' && j.hosting != null
    } catch {
      /* unreadable → treated as "not only hosting", which gets the more careful wording */
    }
    hits.push({ kind: 'firebase', dir, file: 'firebase.json', firebaseHosting })
  }
  if (isFile(at('fly.toml'))) hits.push({ kind: 'fly', dir, file: 'fly.toml' })
  const render = ['render.yaml', 'render.yml'].find((f) => isFile(at(f)))
  if (render) hits.push({ kind: 'render', dir, file: render })
  if (isFile(at('Dockerfile'))) hits.push({ kind: 'docker', dir, file: 'Dockerfile' })
  return hits
}

/** Which tool a script body appears to call. The body itself is never returned. */
function toolOf(body: string): PublishTool | undefined {
  const b = body.toLowerCase()
  const has = (re: RegExp): boolean => re.test(b)
  if (has(/\bwrangler\b/)) return 'cloudflare'
  if (has(/\bvercel\b/)) return 'vercel'
  if (has(/\bnetlify\b/)) return 'netlify'
  if (has(/\bfirebase(-tools)?\b/)) return 'firebase'
  if (has(/\b(flyctl|fly\s+deploy)\b/)) return 'fly'
  if (has(/\bgh-pages\b/)) return 'github-pages'
  if (has(/\b(npm|pnpm|yarn|bun)\s+publish\b/) || has(/\b(semantic-release|changeset\s+publish|release-it|lerna\s+publish)\b/) || has(/(^|[\s&;])np(\s|$)/)) return 'package-registry'
  if (has(/\bdocker\s+(build|push)\b/)) return 'docker'
  return undefined
}

const SCRIPT_NAME = /^(deploy|publish|release)([:_-][A-Za-z0-9:_.-]+)?$/

/** Collect the publish signals for a project folder. Never throws; never runs anything. */
export async function publishSignals(root: string): Promise<PublishInput> {
  const configs: PublishConfigHit[] = []
  for (const dir of candidateDirs(root)) {
    if (configs.length >= MAX_HITS) break
    for (const h of detectIn(root, dir)) if (configs.length < MAX_HITS) configs.push(h)
  }

  const pkgPath = join(root, 'package.json')
  const hasPackageJson = isFile(pkgPath)
  let packageJsonBroken = false
  let hasBuildScript = false
  let hasGhPagesDep = false
  const deployScripts: PublishInput['deployScripts'] = []
  if (hasPackageJson) {
    try {
      const pkg = JSON.parse(readHead(pkgPath, 512 * 1024).replace(/^\uFEFF/, '')) as { scripts?: unknown; dependencies?: unknown; devDependencies?: unknown }
      const scripts = pkg.scripts && typeof pkg.scripts === 'object' ? (pkg.scripts as Record<string, unknown>) : {}
      hasBuildScript = typeof scripts.build === 'string' && scripts.build.trim() !== ''
      for (const [name, body] of Object.entries(scripts)) {
        if (deployScripts.length >= 6) break
        if (typeof body !== 'string' || !body.trim() || !SCRIPT_NAME.test(name)) continue
        const tool = toolOf(body)
        deployScripts.push(tool ? { name, tool } : { name })
      }
      const deps = { ...(pkg.dependencies && typeof pkg.dependencies === 'object' ? pkg.dependencies : {}), ...(pkg.devDependencies && typeof pkg.devDependencies === 'object' ? pkg.devDependencies : {}) }
      hasGhPagesDep = Object.prototype.hasOwnProperty.call(deps, 'gh-pages')
    } catch {
      packageJsonBroken = true
    }
  }

  let frameworks: string[] = []
  let packageManager: string | undefined
  let envNames: string[] = []
  let partial = false
  try {
    const brain = await projectBrain(root)
    frameworks = brain.stack.frameworks
    packageManager = brain.stack.packageManagers.find((p) => p === 'npm' || p === 'pnpm' || p === 'yarn' || p === 'bun')
    envNames = brain.envVars.filter((v) => v.referenced).map((v) => v.name) // NAMES only
    partial = brain.partial
  } catch {
    partial = true // the project picture could not be built — say the plan may be incomplete
  }

  const hasIndex = (d: string): boolean => isFile(join(root, d, 'index.html'))
  const staticHtmlDir = hasPackageJson ? undefined : hasIndex('') ? '.' : ['public', 'site', 'www', 'docs'].find(hasIndex)
  // NOT "public": in a project with a package.json that is where the SOURCE page template lives
  // (Vite, Create React App), so offering to upload it would publish an app that was never built.
  const outputDir = ['dist', 'build', 'out', '_site'].find(hasIndex)
  const hasEnvFile = ['.env', '.env.local', '.env.production'].some((f) => isFile(join(root, f)))

  return { configs, deployScripts, hasGhPagesDep, hasPackageJson, packageJsonBroken, hasBuildScript, packageManager, frameworks, staticHtmlDir, outputDir, envNames, hasEnvFile, partial, ship: null }
}

/** The IPC entry point: gather, fold, return. The renderer folds its own Ship-Readiness in on top. */
export async function publishPlan(root: string): Promise<AppPublishPlan> {
  const source = await publishSignals(root)
  const plan: AppPublishPlan = { ...buildPublishPlan(source), source }
  audit('publish-plan', root)
  return plan
}
