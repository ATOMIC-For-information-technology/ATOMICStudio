const { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } = require('node:fs')
const { join, resolve } = require('node:path')

const desktopRoot = resolve(__dirname, '..')
const source = join(desktopRoot, 'src', 'renderer', 'out')
const target = join(desktopRoot, 'out', 'renderer')

/* ---------------------------------------------------------------------------------------------
   Background-worker asset paths (GitHub issue #15)

   The built app opens index.html straight from disk (file://). Next's bundler starts a background
   worker — the editor's language helpers — in two steps, and BOTH steps resolve their addresses
   against `location.origin`:

     1. the page:   new Worker(new URL('./_next/static/chunks/turbopack-worker-….js', location.origin))
     2. the worker: importScripts(new URL('./_next/static/chunks/….js', location.origin))

   On a web server that is harmless. On file:// the origin is just "file://", so './_next/…' lands
   on the ROOT of the disk (file:///_next/…) instead of the app's own folder, and the worker never
   loads. The editor still opens, but its language features quietly degrade.

   The fix is applied to the exported files, by two small text rewrites that do not depend on the
   bundler's shortened variable names:

     1. page side   — resolve the worker address against the page (document.baseURI).
     2. worker side — turn the relative chunk list and chunk base it is handed into full addresses
                      inside the app's own folder before it uses them.

   Both rewrites do nothing different on http(s), stay fully offline, and need no change to the
   Content-Security-Policy (the worker is still a same-folder file). If a future Next release changes
   the shape of this code the build FAILS here with a clear message, rather than shipping an app
   whose editor is silently broken.
   --------------------------------------------------------------------------------------------- */

const WORKER_PARAMS_SHIM_NAME = '__studioWorkerParams'

/* Prepended to the worker entry file. `location.href` inside the worker is the worker file itself,
   which always sits in <app>/_next/static/chunks/ — three folders below the page. Only addresses
   that start with './' are touched, so an absolute asset prefix passes through unchanged. A bare '%'
   in the install folder's name (".../100% Apps/...") is written as %25: the bundler decodes these
   addresses, and a bare '%' makes that decode throw. */
const WORKER_PARAMS_SHIM =
  `var ${WORKER_PARAMS_SHIM_NAME}=function(t){var p=JSON.parse(t);` +
  `try{var b=new URL("../../../",location.href).href.replace(/%(?![0-9A-Fa-f]{2})/g,"%25"),` +
  `a=function(u){return"string"==typeof u&&0===u.indexOf("./")?b+u.slice(2):u};` +
  `if(Array.isArray(p)){if(Array.isArray(p[0]))p[0]=p[0].map(a);p[2]=a(p[2])}}catch(e){}` +
  `return p};`

const LAUNCHER_MARKER = '"#params="'
const LAUNCHER_ORIGIN = ',location.origin)'
const LAUNCHER_PAGE_BASE = ',document.baseURI)'

function count(text, needle) {
  return text.split(needle).length - 1
}

/** True for a chunk that contains the page-side code that starts a background worker. */
function isWorkerLauncher(code) {
  return code.includes(LAUNCHER_MARKER) && (code.includes(LAUNCHER_ORIGIN) || code.includes(LAUNCHER_PAGE_BASE))
}

/** Page side: make the worker address relative to the page instead of the disk root. */
function patchWorkerLauncher(code) {
  if (!code.includes(LAUNCHER_MARKER)) throw new Error('this file does not start a background worker')
  if (code.includes(LAUNCHER_PAGE_BASE) && !code.includes(LAUNCHER_ORIGIN)) return code // already done
  const found = count(code, LAUNCHER_ORIGIN)
  if (found !== 1) {
    throw new Error(
      `expected exactly one "new URL(…, location.origin)" in the code that starts a background worker, found ${found}. ` +
        'The bundler output has changed shape — update scripts/copy-next-renderer.cjs.'
    )
  }
  return code.replace(LAUNCHER_ORIGIN, LAUNCHER_PAGE_BASE)
}

/** Worker side: resolve the chunk list and chunk base it is handed into the app's own folder. */
function patchWorkerBootstrap(code) {
  if (code.includes(WORKER_PARAMS_SHIM_NAME)) return code // already done
  const found = count(code, 'JSON.parse(')
  if (found !== 1 || !code.includes('importScripts')) {
    throw new Error(
      `the background-worker entry file is not in the expected shape (JSON.parse × ${found}). ` +
        'The bundler output has changed shape — update scripts/copy-next-renderer.cjs.'
    )
  }
  return WORKER_PARAMS_SHIM + code.replace('JSON.parse(', `${WORKER_PARAMS_SHIM_NAME}(`)
}

/**
 * Apply both rewrites to an exported renderer folder. Returns what was changed. Throws if the
 * renderer has a worker entry file but no page-side launcher (or the reverse), or has neither —
 * ATOMIC Studio always ships the editor, so "nothing to fix" means the fix silently stopped applying.
 */
function rewriteWorkerAssetPaths(rendererDir) {
  const chunksDir = join(rendererDir, '_next', 'static', 'chunks')
  if (!existsSync(chunksDir)) throw new Error(`Next.js chunks folder is missing: ${chunksDir}`)
  const bootstraps = []
  const launchers = []
  for (const name of readdirSync(chunksDir)) {
    if (!name.endsWith('.js')) continue
    const file = join(chunksDir, name)
    const code = readFileSync(file, 'utf8')
    if (/^turbopack-worker-/.test(name)) {
      const next = patchWorkerBootstrap(code)
      if (next !== code) writeFileSync(file, next)
      bootstraps.push(name)
    } else if (isWorkerLauncher(code)) {
      const next = patchWorkerLauncher(code)
      if (next !== code) writeFileSync(file, next)
      launchers.push(name)
    }
  }
  if (bootstraps.length === 0 || launchers.length === 0) {
    throw new Error(
      `could not find the editor's background-worker files to fix (entry files: ${bootstraps.length}, launchers: ${launchers.length}). ` +
        'The bundler output has changed shape — update scripts/copy-next-renderer.cjs.'
    )
  }
  return { bootstraps, launchers }
}

function copyRenderer() {
  if (!existsSync(join(source, 'index.html'))) {
    throw new Error(`Next.js export is missing: ${join(source, 'index.html')}`)
  }

  rmSync(target, { recursive: true, force: true })
  mkdirSync(target, { recursive: true })
  cpSync(source, target, { recursive: true })

  const { bootstraps, launchers } = rewriteWorkerAssetPaths(target)
  console.log(
    `copy-next-renderer: background-worker paths fixed for file:// (${bootstraps.length} worker entry, ${launchers.length} launcher)`
  )
}

if (require.main === module) copyRenderer()

module.exports = { patchWorkerLauncher, patchWorkerBootstrap, isWorkerLauncher, rewriteWorkerAssetPaths, WORKER_PARAMS_SHIM_NAME }
