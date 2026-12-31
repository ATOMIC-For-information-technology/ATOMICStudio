/**
 * React 19 (Next.js 15 and later) no longer tells an element which file and line it came from. In
 * development it keeps a stack trace of the place that created it instead, pointing into COMPILED code.
 * This turns such traces back into a file and line of the user's project.
 *
 * Two translators, both local to the running preview:
 *   - Next.js's own dev-server endpoint, for server components and its webpack mode;
 *   - the script's source map, for browser code (Turbopack and other bundlers).
 *
 * Only preview.ts may import this: the preview preload is sandboxed and must stay a single file.
 */
export interface Trace {
  /** What the trace created: a tag or a component name. */
  name: string
  stack: string
}
interface Frame {
  fn: string
  file: string
  line: number
  col: number
}
export interface Source {
  file: string
  line: number
  name: string
}
type Get = (url: string, init?: RequestInit) => Promise<Response>

/** The frames of the code that wrote the element: React's own first and last frames are left out. */
export function framesOf(stack: string): Frame[] {
  const out: Frame[] = []
  const lines = stack.split('\n').filter((l) => /^\s*at /.test(l))
  for (const l of lines.slice(1)) {
    if (/react[-_]stack[-_]bottom[-_]frame/.test(l)) break
    const m = /^\s*at (?:async )?(?:(.*?) \()?(\S.*?):(\d+):(\d+)\)?$/.exec(l)
    if (m) out.push({ fn: m[1] ?? '', file: m[2], line: Number(m[3]), col: Number(m[4]) })
    if (out.length === 6) break
  }
  return out
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

interface RawMap {
  sources?: string[]
  sourceRoot?: string
  mappings?: string
  sections?: { offset: { line: number; column: number }; map: RawMap }[]
}

/** The original source and line for a position in compiled code (line and col both count from 1). */
export function lookup(map: RawMap, line: number, col: number): { source: string; line: number } | null {
  if (map.sections) {
    const at = map.sections.filter(({ offset: o }) => o.line < line - 1 || (o.line === line - 1 && o.column <= col - 1)).pop()
    if (!at) return null
    return lookup(at.map, line - at.offset.line, at.offset.line === line - 1 ? col - at.offset.column : col)
  }
  let source = 0
  let srcLine = 0
  let hit: { source: number; line: number } | null = null
  const rows = (map.mappings ?? '').split(';')
  for (let row = 0; row < rows.length && row < line; row++) {
    let genCol = 0
    for (const seg of rows[row].split(',')) {
      if (!seg) continue
      const n: number[] = []
      let value = 0
      let shift = 0
      for (const ch of seg) {
        const d = B64.indexOf(ch)
        value += (d & 31) << shift
        if (d & 32) shift += 5
        else {
          n.push(value & 1 ? -(value >> 1) : value >> 1)
          value = shift = 0
        }
      }
      genCol += n[0]
      if (n.length < 4) continue
      source += n[1]
      srcLine += n[2]
      if (row === line - 1 && genCol <= col - 1) hit = { source, line: srcLine + 1 }
    }
  }
  const name = hit && map.sources?.[hit.source]
  return hit && name ? { source: (map.sourceRoot ?? '') + name, line: hit.line } : null
}

/** A path inside the project, or null for a library, a package elsewhere, or something unreadable. */
export function inProject(source: string, root: string, base?: string): string | null {
  let p = source.replace(/\\/g, '/')
  const top = root.replace(/\\/g, '/').replace(/\/+$/, '')
  try {
    if (/^webpack:\/\//.test(p)) p = p.replace(/^webpack:\/\/[^/]*\//, '')
    else if (/^file:/.test(p)) p = decodeURIComponent(new URL(p).pathname).replace(/^\/(?=[A-Za-z]:\/)/, '')
    else if (base && !/^(?:\/|[A-Za-z]:\/)/.test(p)) {
      const u = new URL(p, base)
      if (u.origin !== new URL(base).origin) return null
      p = decodeURIComponent(u.pathname).replace(/^\/@fs(?=\/)/, '')
      if (!p.startsWith(top + '/')) p = p.slice(1)
    }
  } catch {
    return null
  }
  if (p.startsWith(top + '/')) p = p.slice(top.length + 1)
  p = p.replace(/^(?:\.\/)+/, '')
  if (!p || /^(?:\/|[A-Za-z][\w+.-]*:|\.\.\/|<)/.test(p) || /(?:^|\/)(?:node_modules|\.next)\//.test(p)) return null
  return p
}

export async function resolveTraces(traces: Trace[], root: string, origin: string, get: Get = (u, i) => fetch(u, i)): Promise<Source | null> {
  const maps = new Map<string, Promise<{ map: RawMap; url: string } | null>>()
  const mapOf = (script: string): Promise<{ map: RawMap; url: string } | null> => {
    let m = maps.get(script)
    if (!m) {
      m = (async () => {
        const code = await (await get(script)).text()
        const ref = [...code.matchAll(/\/\/[#@] sourceMappingURL=(\S+)/g)].pop()?.[1]
        if (!ref) return null
        const url = ref.startsWith('data:') ? ref : new URL(ref, script).href
        // The page chose this address, so it may only lead back to the page's own server.
        if (!ref.startsWith('data:') && new URL(url).origin !== origin) return null
        const map = ref.startsWith('data:') ? decodeData(ref) : await (await get(url)).text()
        return { map: JSON.parse(map) as RawMap, url: script }
      })().catch(() => null)
      maps.set(script, m)
    }
    return m
  }

  const viaMap = async (f: Frame): Promise<{ file: string; line: number } | null> => {
    if (new URL(f.file).origin !== origin) return null
    const m = await mapOf(f.file)
    const at = m && lookup(m.map, f.line, f.col)
    const file = at && inProject(at.source, root, m.url)
    return at && file ? { file, line: at.line } : null
  }

  let nextServer = true
  const viaNext = async (f: Frame): Promise<{ file: string; line: number } | null> => {
    if (!nextServer) return null
    const res = await get(origin + '/__nextjs_original-stack-frames', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        // Next.js renamed these fields between versions; each reads its own pair.
        frames: [{ file: f.file, methodName: f.fn, arguments: [], line1: f.line, column1: f.col, lineNumber: f.line, column: f.col }],
        isServer: f.file.startsWith('about:'),
        isEdgeServer: false,
        isAppDirectory: true
      })
    })
    if (!res.ok) {
      nextServer = false // not a Next.js dev server
      return null
    }
    const [r] = (await res.json()) as { value?: { originalStackFrame?: { file?: string | null; line1?: number; lineNumber?: number; ignored?: boolean } } }[]
    const at = r?.value?.originalStackFrame
    const file = at?.file && !at.ignored ? inProject(at.file, root) : null
    const line = at?.line1 ?? at?.lineNumber
    return file && line ? { file, line } : null
  }

  for (const t of traces) {
    for (const f of framesOf(t.stack)) {
      const at = await (/^https?:/.test(f.file) ? viaMap(f) : viaNext(f)).catch(() => null)
      if (at) return { ...at, name: t.name }
    }
  }
  return null
}

function decodeData(uri: string): string {
  const comma = uri.indexOf(',')
  const body = uri.slice(comma + 1)
  if (!/;base64$/.test(uri.slice(0, comma))) return decodeURIComponent(body)
  return new TextDecoder().decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0)))
}
