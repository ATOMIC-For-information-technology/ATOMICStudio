/**
 * Angular template stamping for the ATOMIC Studio inspector.
 *
 * Adds source-location attributes to the elements of an Angular template:
 *   data-canvas-file="<path relative to project root>"
 *   data-canvas-line="<line>"
 *   data-canvas-name="<tag>"
 *
 * Two places a template can live:
 *   1. External files, *.component.html (also when imported with Vite's ?raw).
 *   2. Inline, in the `template` of a real Angular @Component({...}) in a .ts file.
 *
 * This runs on every module of every previewed project, so the rule is: when in doubt, leave the
 * code alone. External files are only touched in projects that depend on @angular/core, and .ts
 * files are PARSED, so a comment, a string or somebody else's `template:` is never rewritten.
 * Dev-only; never enable in production.
 */
const { relative, isAbsolute, join } = require('node:path')
const { readFileSync } = require('node:fs')

const ATTR_FILE = 'data-canvas-file'
const ATTR_LINE = 'data-canvas-line'
const ATTR_NAME = 'data-canvas-name'

/** 1-based line number of a character index. */
function getLineNumber(text, index, lineOffset = 0) {
  let line = 1 + lineOffset
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++
  }
  return line
}

/** Path relative to the project root, with forward slashes and without Vite's ?query. */
function normaliseFilePath(file, projectRoot) {
  if (!file) return ''
  let p = file.split('?')[0]
  if (isAbsolute(p) && projectRoot) p = relative(projectRoot, p)
  return p.replace(/\\/g, '/')
}

/** Make a value safe inside a double-quoted attribute of an Angular template. */
function escapeAttribute(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/\{/g, '&#123;') // "{{" would start an interpolation
}

/** Make text safe inside a JavaScript literal that is delimited by `quote`. */
function escapeForLiteral(text, quote) {
  let out = text.replace(/\\/g, '\\\\').split(quote).join('\\' + quote)
  if (quote === '`') out = out.replace(/\$\{/g, '\\${')
  return out
}

/** End index (exclusive) of a "(...)" group starting at `open`, ignoring brackets in strings. */
function endOfParens(text, open) {
  let depth = 0
  let quote = null
  for (let i = open; i < text.length; i++) {
    const c = text[i]
    if (quote) {
      if (c === quote) quote = null
    } else if (c === '"' || c === "'") quote = c
    else if (c === '(') depth++
    else if (c === ')' && --depth === 0) return i + 1
  }
  return -1
}

/**
 * Find where each opening tag should receive its stamp.
 * @returns {{ at: number, tagStart: number, name: string }[]}
 */
function findStampPoints(html) {
  const points = []
  const len = html.length
  let i = 0
  /** Jump past the next `token`, or to the end if it never comes. */
  const skipPast = (token, from) => {
    const end = html.indexOf(token, from)
    return end === -1 ? len : end + token.length
  }

  while (i < len) {
    if (html.startsWith('<!--', i)) { i = skipPast('-->', i + 4); continue }
    if (html.startsWith('{{', i)) { i = skipPast('}}', i + 2); continue }
    if (html.startsWith('</', i)) { i = skipPast('>', i + 2); continue }

    // Angular control flow: the "<" in `@if (a<b)` or `@let x = a<b;` is not a tag.
    if (html[i] === '@') {
      const rest = html.slice(i, i + 200)
      const block = /^@(?:if|else\s+if|for|switch|case|defer|placeholder|loading)\s*\(/.exec(rest)
      if (block) {
        const end = endOfParens(html, i + block[0].length - 1)
        i = end === -1 ? len : end
        continue
      }
      if (/^@let\s/.test(rest)) { i = skipPast(';', i); continue }
    }

    const tag = html[i] === '<' ? /^<([a-zA-Z][a-zA-Z0-9_:-]*)/.exec(html.slice(i, i + 200)) : null
    if (!tag) { i++; continue }

    const name = tag[1].toLowerCase()
    const nameEnd = i + tag[0].length
    if (name === 'script' || name === 'style') {
      const close = html.toLowerCase().indexOf(`</${name}>`, nameEnd)
      i = close === -1 ? len : close + name.length + 3
      continue
    }

    // Walk the attributes to the real end of the tag; a ">" inside quotes does not count.
    let quote = null
    let tagEnd = nameEnd
    for (; tagEnd < len; tagEnd++) {
      const c = html[tagEnd]
      if (quote) {
        if (c === quote) quote = null
      } else if (c === '"' || c === "'") quote = c
      else if (c === '>') break
    }
    if (tagEnd >= len) { i = nameEnd; continue } // never closed: not a tag we understand

    if (!html.slice(i, tagEnd).includes(ATTR_FILE)) {
      // "<br/>" and "<x a="b" />" self-close; in "<a href=/docs/>" the slash belongs to the value.
      const selfClosing = html[tagEnd - 1] === '/' && (tagEnd - 1 === nameEnd || /[\s"']/.test(html[tagEnd - 2]))
      let at = selfClosing ? tagEnd - 1 : tagEnd
      while (at > nameEnd && /\s/.test(html[at - 1])) at--
      points.push({ at, tagStart: i, name })
    }
    i = tagEnd + 1
  }
  return points
}

/**
 * Stamp template text.
 * @param {string} html
 * @param {string} filePath - Path to write into the stamps.
 * @param {number} [lineOffset=0] - Lines that come before the template in its file.
 * @param {{ quote?: string, masked?: string }} [literal] - For text taken raw from a JavaScript
 *   literal: its delimiter, and a same-length copy with the `${...}` parts blanked out.
 */
function stampTemplateHtml(html, filePath, lineOffset = 0, literal = {}) {
  if (!html || typeof html !== 'string') return html
  const file = escapeAttribute(filePath)
  let out = ''
  let last = 0
  for (const { at, tagStart, name } of findStampPoints(literal.masked || html)) {
    const stamp = ` ${ATTR_FILE}="${file}" ${ATTR_LINE}="${getLineNumber(html, tagStart, lineOffset)}" ${ATTR_NAME}="${name}"`
    out += html.slice(last, at) + (literal.quote ? escapeForLiteral(stamp, literal.quote) : stamp)
    last = at
  }
  return out + html.slice(last)
}

/** Every inline template literal that belongs to @Component from '@angular/core'. */
function findInlineTemplates(code) {
  const babel = require('@babel/core')
  const ast = babel.parseSync(code, {
    babelrc: false,
    configFile: false,
    sourceType: 'module',
    parserOpts: { plugins: ['typescript', 'decorators-legacy'] }
  })
  if (!ast) return []

  const direct = new Set() // import { Component } / import { Component as C }
  const namespaces = new Set() // import * as ng
  for (const node of ast.program.body) {
    if (node.type !== 'ImportDeclaration' || node.source.value !== '@angular/core') continue
    for (const s of node.specifiers) {
      if (s.type === 'ImportNamespaceSpecifier') namespaces.add(s.local.name)
      else if (s.type === 'ImportSpecifier' && (s.imported.name || s.imported.value) === 'Component') direct.add(s.local.name)
    }
  }
  if (!direct.size && !namespaces.size) return []

  const isComponent = (callee) =>
    (callee.type === 'Identifier' && direct.has(callee.name)) ||
    (callee.type === 'MemberExpression' && !callee.computed && callee.object.type === 'Identifier' &&
      namespaces.has(callee.object.name) && callee.property.name === 'Component')

  const found = []
  babel.traverse(ast, {
    Decorator({ node }) {
      const call = node.expression
      if (call.type !== 'CallExpression' || !isComponent(call.callee)) return
      const options = call.arguments[0]
      if (!options || options.type !== 'ObjectExpression') return
      for (const prop of options.properties) {
        if (prop.type !== 'ObjectProperty' || prop.computed) continue
        if ((prop.key.name || prop.key.value) !== 'template') continue
        if (prop.value.type === 'StringLiteral' || prop.value.type === 'TemplateLiteral') found.push(prop.value)
      }
    }
  })
  return found.sort((a, b) => a.start - b.start)
}

/** Stamp the inline templates of the Angular components in a TypeScript file. */
function stampInlineComponentTemplates(code, filePath) {
  if (!code || typeof code !== 'string') return code
  if (!code.includes('@angular/core') || !code.includes('template')) return code

  let out = ''
  let last = 0
  for (const node of findInlineTemplates(code)) {
    const start = node.start + 1
    const end = node.end - 1
    const raw = code.slice(start, end)
    let masked = raw
    for (const expr of node.expressions || []) {
      // Blank "${...}" so a "<" in the expression is not read as a tag. Same length on purpose.
      const from = code.lastIndexOf('${', expr.start) - start
      const to = code.indexOf('}', expr.end) + 1 - start
      masked = masked.slice(0, from) + ' '.repeat(to - from) + masked.slice(to)
    }
    out += code.slice(last, start)
    out += stampTemplateHtml(raw, filePath, getLineNumber(code, node.start) - 1, { quote: code[node.start], masked })
    last = end
  }
  return out + code.slice(last)
}

/** Does this project depend on Angular itself? */
function isAngularProject(projectRoot) {
  try {
    const pkg = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf8'))
    return Boolean({ ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies }['@angular/core'])
  } catch {
    return false
  }
}

/**
 * Entry point for the Vite plugin.
 * @returns {string|null} The stamped code, or null to leave the module untouched.
 */
function transformAngular(code, id, projectRoot = process.cwd(), angular = isAngularProject(projectRoot)) {
  const [clean, query = ''] = (id || '').split('?')
  if (clean.includes('node_modules')) return null
  const file = normaliseFilePath(clean, projectRoot)

  if (/\.component\.html$/i.test(clean)) {
    if (!angular) return null
    // By now Vite has turned a "?raw" import into a module, `export default "<the file>"`, so the
    // HTML has to be unpacked and packed again. Any other query (?url, ?inline...) is not a template.
    if (query) {
      const packed = query.split('&').includes('raw') && /^\s*export default (".*");?\s*$/s.exec(code)
      if (!packed) return null
      const html = JSON.parse(packed[1])
      const stamped = stampTemplateHtml(html, file)
      return stamped === html ? null : `export default ${JSON.stringify(stamped)}`
    }
    if (!code.trimStart().startsWith('<') && /^\s*(?:export|import)\b/.test(code)) return null
    const stamped = stampTemplateHtml(code, file)
    return stamped === code ? null : stamped
  }

  if (/\.ts$/i.test(clean) && !/\.d\.ts$/i.test(clean) && !query) {
    const stamped = stampInlineComponentTemplates(code, file)
    return stamped === code ? null : stamped
  }
  return null
}

module.exports = {
  ATTR_FILE,
  ATTR_LINE,
  ATTR_NAME,
  getLineNumber,
  normaliseFilePath,
  isAngularProject,
  stampTemplateHtml,
  stampInlineComponentTemplates,
  transformAngular
}
