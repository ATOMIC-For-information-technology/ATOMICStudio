/**
 * Comprehensive Automated Tests for Angular Click-to-Edit Support in ATOMIC Studio
 *
 * Verifies:
 * 1. External Angular template stamping (.component.html)
 * 2. Accurate line numbers for selected template elements
 * 3. Multi-line tags, void tags, self-closing tags
 * 4. Nested HTML elements and nested Angular components
 * 5. Structural directives (*ngIf, *ngFor) and event bindings ((click))
 * 6. Expressions containing > and < inside attribute quotes
 * 7. Preservation of HTML comments, script/style tags, and interpolations
 * 8. Inline templates in TypeScript (.component.ts) with correct source line offset
 * 9. transformAngular entry point and path normalisation
 * 10. Vite plugin integration (Angular + React JSX regression)
 * 11. Runtime angularSource resolution & safe fallback (no fabricated locations)
 * 12. Code that is not an Angular template is left alone, and stamped code still parses
 * 13. The hello-angular example served by a real Vite dev server
 *
 * Framework detection is covered by apps/desktop/scripts/test-agent.cjs.
 */
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {
  stampTemplateHtml,
  stampInlineComponentTemplates,
  transformAngular,
  normaliseFilePath,
  getLineNumber,
  ATTR_FILE,
  ATTR_LINE,
  ATTR_NAME
} = require('../angular-template-plugin.cjs')
const inspectorVitePlugin = require('../vite-plugin.cjs')

let passed = 0
let failed = 0

function test(name, fn) {
  try {
    fn()
    passed++
    console.log(`  PASS: ${name}`)
  } catch (err) {
    failed++
    console.error(`  FAIL: ${name}`)
    console.error(err)
  }
}

async function testAsync(name, fn) {
  try {
    await fn()
    passed++
    console.log(`  PASS: ${name}`)
  } catch (err) {
    failed++
    console.error(`  FAIL: ${name}`)
    console.error(err)
  }
}

/** A throwaway project folder whose package.json has the given dependencies. */
const tempRoots = []
function projectWith(dependencies) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'inspector-test-')))
  tempRoots.push(root)
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ dependencies }))
  return root
}
const angularRoot = () => projectWith({ '@angular/core': '^18.0.0' })

const parseTs = (code) =>
  require('@babel/core').parseSync(code, {
    babelrc: false,
    configFile: false,
    parserOpts: { plugins: ['typescript', 'decorators-legacy'] }
  })

async function main() {
  console.log('\n--- Running Angular Click-to-Edit Test Suite ---')

// 1. External template stamping (.component.html)
test('1. External template: stamps file, line, and tag name onto elements', () => {
  const html = `<div class="hero">
  <h1>Title</h1>
  <button (click)="onClick()">Click</button>
</div>`
  const result = stampTemplateHtml(html, 'src/app/app.component.html', 0)

  assert(result.includes('data-canvas-file="src/app/app.component.html"'))
  assert(result.includes('data-canvas-line="1" data-canvas-name="div"'))
  assert(result.includes('data-canvas-line="2" data-canvas-name="h1"'))
  assert(result.includes('data-canvas-line="3" data-canvas-name="button"'))
})

// 2. Exact line numbers for elements
test('2. Exact line numbers: matches start line of opening tags', () => {
  const html = `
<!-- Header line 2 -->
<header>
  <nav>
    <a href="/">Home</a>
  </nav>
</header>
<main>
  <section>
    <p>Paragraph</p>
  </section>
</main>`
  const result = stampTemplateHtml(html, 'src/app/page.component.html', 0)

  assert(result.includes('<header data-canvas-file="src/app/page.component.html" data-canvas-line="3" data-canvas-name="header">'))
  assert(result.includes('<nav data-canvas-file="src/app/page.component.html" data-canvas-line="4" data-canvas-name="nav">'))
  assert(result.includes('<a href="/" data-canvas-file="src/app/page.component.html" data-canvas-line="5" data-canvas-name="a">'))
  assert(result.includes('<main data-canvas-file="src/app/page.component.html" data-canvas-line="8" data-canvas-name="main">'))
  assert(result.includes('<section data-canvas-file="src/app/page.component.html" data-canvas-line="9" data-canvas-name="section">'))
  assert(result.includes('<p data-canvas-file="src/app/page.component.html" data-canvas-line="10" data-canvas-name="p">'))
})

// 3. Multi-line opening tags and self-closing tags
test('3. Multi-line tags and self-closing tags', () => {
  const html = `<button
  type="button"
  (click)="handleClick()"
  class="btn btn-primary"
>
  Save
</button>
<input type="text" placeholder="Name" />
<img src="avatar.png" alt="User">`

  const result = stampTemplateHtml(html, 'src/app/form.component.html', 0)

  // Multi-line tag starts on line 1
  assert(result.includes('data-canvas-file="src/app/form.component.html" data-canvas-line="1" data-canvas-name="button"'))
  // Self-closing input on line 8
  assert(result.includes('data-canvas-file="src/app/form.component.html" data-canvas-line="8" data-canvas-name="input" />'))
  // Void tag img on line 9
  assert(result.includes('data-canvas-file="src/app/form.component.html" data-canvas-line="9" data-canvas-name="img">'))
})

// 4. Nested HTML elements and nested Angular custom components
test('4. Nested elements and custom Angular components', () => {
  const html = `<div class="wrapper">
  <app-header title="Dashboard"></app-header>
  <div class="card">
    <app-user-profile [userId]="user.id"></app-user-profile>
  </div>
</div>`
  const result = stampTemplateHtml(html, 'src/app/dashboard.component.html', 0)

  assert(result.includes('data-canvas-name="div"'))
  assert(result.includes('data-canvas-name="app-header"'))
  assert(result.includes('data-canvas-name="app-user-profile"'))
})

// 5. Structural directives (*ngIf, *ngFor) and event bindings
test('5. Structural directives and event bindings', () => {
  const html = `<ul class="list">
  <li *ngFor="let item of items; let i = index" (click)="selectItem(item)">
    <span *ngIf="item.active" class="badge">Active</span>
    {{ item.name }}
  </li>
</ul>`
  const result = stampTemplateHtml(html, 'src/app/list.component.html', 0)

  assert(result.includes('<ul class="list" data-canvas-file="src/app/list.component.html" data-canvas-line="1" data-canvas-name="ul">'))
  assert(result.includes('<li *ngFor="let item of items; let i = index" (click)="selectItem(item)" data-canvas-file="src/app/list.component.html" data-canvas-line="2" data-canvas-name="li">'))
  assert(result.includes('<span *ngIf="item.active" class="badge" data-canvas-file="src/app/list.component.html" data-canvas-line="3" data-canvas-name="span">'))
})

// 6. Expressions containing > or < inside attribute values
test('6. Attribute expressions containing > or < in quotes', () => {
  const html = `<div *ngIf="items.length > 0" [class.highlight]="count < 10">
  <p>Has items</p>
</div>`
  const result = stampTemplateHtml(html, 'src/app/test.component.html', 0)

  // Should correctly parse the opening tag despite > inside *ngIf="..."
  assert(result.includes('*ngIf="items.length > 0"'))
  assert(result.includes('[class.highlight]="count < 10"'))
  assert(result.includes('data-canvas-file="src/app/test.component.html" data-canvas-line="1" data-canvas-name="div"'))
  assert(result.includes('data-canvas-file="src/app/test.component.html" data-canvas-line="2" data-canvas-name="p"'))
})

// 7. Preservation of comments, script/style tags, and interpolations
test('7. Preservation of comments, style tags, and interpolations with comparisons', () => {
  const html = `<!-- <div>This is commented out</div> -->
<style>.btn { color: red; }</style>
<div class="content">
  <span>{{ score > 50 ? 'Pass' : 'Fail' }}</span>
</div>`
  const result = stampTemplateHtml(html, 'src/app/comments.component.html', 0)

  // Commented div must NOT be stamped
  assert(result.includes('<!-- <div>This is commented out</div> -->'))
  // Style tag must NOT be stamped
  assert(!result.includes('data-canvas-name="style"'))
  // Real div on line 3 must be stamped
  assert(result.includes('data-canvas-line="3" data-canvas-name="div"'))
  // Span on line 4 must be stamped
  assert(result.includes('data-canvas-line="4" data-canvas-name="span"'))
})

// 8. Idempotency: skip elements already stamped
test('8. Idempotency: does not double-stamp already stamped elements', () => {
  const html = `<button data-canvas-file="src/app/btn.html" data-canvas-line="5" data-canvas-name="button">Click</button>`
  const result = stampTemplateHtml(html, 'src/app/btn.html', 0)

  assert.strictEqual(result, html)
})

// 9. Inline templates in TypeScript (.component.ts)
test('9. Inline templates in .component.ts: stamps correct TS file and line numbers', () => {
  const tsCode = `import { Component } from '@angular/core';

@Component({
  selector: 'app-inline-card',
  standalone: true,
  template: \`
    <div class="card">
      <h2>Title</h2>
      <button (click)="action()">Button</button>
    </div>
  \`
})
export class InlineCardComponent {}`

  const result = stampInlineComponentTemplates(tsCode, 'src/app/inline-card.component.ts')

  assert(result.includes('data-canvas-file="src/app/inline-card.component.ts"'))
  // <div class="card"> is on line 7 of the TS file
  assert(result.includes('data-canvas-line="7" data-canvas-name="div"'))
  // <h2> is on line 8 of the TS file
  assert(result.includes('data-canvas-line="8" data-canvas-name="h2"'))
  // <button> is on line 9 of the TS file
  assert(result.includes('data-canvas-line="9" data-canvas-name="button"'))
})

// 10. Inline templates with single or double quotes
test('10. Inline templates with single quotes', () => {
  const tsCode = `import { Component } from '@angular/core'; @Component({
  selector: 'app-mini',
  template: '<div class="mini"><span>Hi</span></div>'
})
export class MiniComponent {}`

  const result = stampInlineComponentTemplates(tsCode, 'src/app/mini.component.ts')

  assert(result.includes('data-canvas-file="src/app/mini.component.ts"'))
  assert(result.includes('data-canvas-line="3" data-canvas-name="div"'))
  assert(result.includes('data-canvas-line="3" data-canvas-name="span"'))
})

// 11. transformAngular entry point and path normalisation
test('11. transformAngular: handles external html and ts files, ignores node_modules and d.ts', () => {
  const htmlCode = `<h1>Title</h1>`
  const root = angularRoot()
  const htmlRes = transformAngular(htmlCode, path.join(root, 'src', 'app', 'app.component.html'), root)
  assert(htmlRes !== null)
  assert(htmlRes.includes('data-canvas-file="src/app/app.component.html"'))

  const nodeModulesRes = transformAngular(htmlCode, 'node_modules/some-pkg/template.html')
  assert.strictEqual(nodeModulesRes, null)

  const dtsRes = transformAngular(`export declare class X {}`, 'src/types.d.ts')
  assert.strictEqual(dtsRes, null)

  // Windows separators become forward slashes on every platform.
  assert.strictEqual(normaliseFilePath('src\\app\\app.component.html?raw', ''), 'src/app/app.component.html')
})

// 12. Vite plugin integration: Angular templates + React JSX regression
  await testAsync('12. Vite plugin: transforms Angular templates and preserves React JSX stamping', async () => {
    const projectRoot = angularRoot()
    const plugin = inspectorVitePlugin({ projectRoot })

    // 1. Angular HTML
    const angularHtml = await plugin.transform(
      `<div><h1>Angular</h1></div>`,
      path.resolve(projectRoot, 'src/app/app.component.html')
    )
    assert(angularHtml !== null)
    assert(angularHtml.code.includes('data-canvas-file="src/app/app.component.html"'))
    assert(angularHtml.code.includes('data-canvas-name="h1"'))

    // 2. Angular TS with inline template
    const angularTs = await plugin.transform(
      `import { Component } from '@angular/core'; @Component({ template: '<p>Inline</p>' }) export class X {}`,
      path.resolve(projectRoot, 'src/app/x.component.ts')
    )
    assert(angularTs !== null)
    assert(angularTs.code.includes('data-canvas-file="src/app/x.component.ts"'))
    assert(angularTs.code.includes('data-canvas-name="p"'))

    // 3. React JSX regression guard
    const reactJsx = await plugin.transform(
      `export function App() { return <button>Click</button> }`,
      path.resolve(projectRoot, 'src/App.tsx')
    )
    assert(reactJsx !== null)
    assert(reactJsx.code.includes('data-canvas-file="src/App.tsx"'))
    assert(reactJsx.code.includes('data-canvas-name="button"'))

    // 4. Plain JS without JSX or Angular
    const plainJs = await plugin.transform(
      `export const x = 1`,
      path.resolve(projectRoot, 'src/util.js')
    )
    assert.strictEqual(plainJs, null)
  })

// 13. Runtime angularSource simulation matching preview.ts PAGE_WORLD_PICKER
test('13. Runtime angularSource: resolves component metadata and safely falls back', () => {
  // Run the REAL function: it lives inside a script string in preview.ts, so cut it out of there.
  const previewSource = fs.readFileSync(path.resolve(__dirname, '../../../apps/desktop/src/preload/preview.ts'), 'utf8')
  const fnText = /  function angularSource\(el\) \{[\s\S]*?\n  \}\n/.exec(previewSource)
  assert(fnText, 'angularSource not found in preview.ts')
  const angularSource = (el, mockWindow) => new Function('window', `${fnText[0]}; return angularSource`)(mockWindow)(el)

  // A. Component with debugInfo (Angular 17/18+)
  class TestAppComponent {}
  TestAppComponent.ɵcmp = {
    type: TestAppComponent,
    debugInfo: { filePath: 'src/app/app.component.ts', lineNumber: 15 }
  }
  const compInstance = new TestAppComponent()
  const elWithNg = { tagName: 'BUTTON' }
  const mockWinWithNg = {
    ng: {
      getOwningComponent: (node) => (node === elWithNg ? compInstance : null)
    }
  }

  const resA = angularSource(elWithNg, mockWinWithNg)
  assert.deepStrictEqual(resA, {
    file: 'src/app/app.component.ts',
    line: 15,
    name: 'TestAppComponent'
  })

  // B. Component via __ngContext__ array (Ivy LView)
  const elWithContext = {
    tagName: 'H1',
    __ngContext__: [null, null, null, null, null, null, null, null, compInstance]
  }
  const resB = angularSource(elWithContext, {})
  assert.deepStrictEqual(resB, {
    file: 'src/app/app.component.ts',
    line: 15,
    name: 'TestAppComponent'
  })

  // C. Component without file metadata -> returns null (safe fallback, no fabricated locations)
  class PlainComp {}
  PlainComp.ɵcmp = { type: PlainComp }
  const unmappedEl = {
    tagName: 'DIV',
    __ngContext__: [null, null, null, null, null, null, null, null, new PlainComp()]
  }
  const resC = angularSource(unmappedEl, {})
  assert.strictEqual(resC, null)

  // D. Plain non-Angular DOM element -> returns null
  const plainEl = { tagName: 'P' }
  const resD = angularSource(plainEl, {})
  assert.strictEqual(resD, null)
})

const COMPONENT = `import { Component } from '@angular/core'\n`

test('14. Double-quoted templates: the stamp is escaped and the file still parses', () => {
  const code = `${COMPONENT}@Component({ template: "<p class=\\"a\\">Hello</p>" })\nexport class X {}`
  const out = stampInlineComponentTemplates(code, 'src/x.component.ts')
  const value = parseTs(out).program.body[1].declaration.decorators[0].expression.arguments[0].properties[0].value.value
  assert.strictEqual(value, '<p class="a" data-canvas-file="src/x.component.ts" data-canvas-line="2" data-canvas-name="p">Hello</p>')
})

test('15. Awkward file names cannot break out of the attribute or the literal', () => {
  for (const q of ['"', "'", '`']) {
    const code = `${COMPONENT}@Component({ template: ${q}<p>Hi</p>${q} })\nexport class X {}`
    const out = stampInlineComponentTemplates(code, 'src/it\'s "a" `b` ${c} {{d}} & <e>.ts')
    const node = parseTs(out).program.body[1].declaration.decorators[0].expression.arguments[0].properties[0].value
    const value = node.type === 'StringLiteral' ? node.value : node.quasis[0].value.cooked
    if (node.type === 'TemplateLiteral') assert.strictEqual(node.expressions.length, 0)
    assert(value.includes('data-canvas-file="src/it\'s &quot;a&quot; `b` $&#123;c} &#123;&#123;d}} &amp; &lt;e>.ts"'), value)
  }
})

test('16. Only a real Angular @Component is touched', () => {
  const same = (code) => assert.strictEqual(stampInlineComponentTemplates(code, 'src/a.ts'), code)
  same(`// works like @Component\nexport const mail = { template: "<p>Hello</p>" }`)
  same(`${COMPONENT}export const mail = { template: "<p>Hello</p>" }`)
  same(`${COMPONENT}// @Component({ template: "<p>Hello</p>" })\nexport const s = '@Component({ template: \`<p></p>\` })'`)
  same(`import { Component } from './mine'\n// not @angular/core\n@Component({ template: '<p>Hello</p>' })\nexport class X {}`)
  same(`${COMPONENT}@Component({ templateUrl: './x.component.html' })\nexport class X {}`)
  same(`${COMPONENT}@Component({ selector: 'x', data: { template: '<p>Hello</p>' } })\nexport class X {}`)
  // ...under any local name.
  assert(stampInlineComponentTemplates(`import { Component as C } from '@angular/core'\n@C({ template: '<p>a</p>' }) class X {}`, 'a.ts').includes(ATTR_FILE))
  assert(stampInlineComponentTemplates(`import * as ng from '@angular/core'\n@ng.Component({ template: '<p>a</p>' }) class X {}`, 'a.ts').includes(ATTR_FILE))
})

test('17. "${...}" inside a template is left exactly as written', () => {
  const code = COMPONENT + 'const n = 1\n@Component({ template: `<b>${n <max ? "<i>" : ">"}</b><p class="${n}">x</p>` })\nexport class X {}'
  const out = stampInlineComponentTemplates(code, 'a.ts')
  assert(out.includes('${n <max ? "<i>" : ">"}</b><p class="${n}" data-canvas-file="a.ts"'), out)
  assert.strictEqual(out.split(ATTR_FILE).length - 1, 2)
  parseTs(out)
})

test('18. Angular control flow and unquoted attributes', () => {
  const html = '@if (a<b && f(")")) {<p>x</p>} @else if (c<d) {<br/>}\n@let y = a<b;\n<a href=/docs/>me@example.com (a)</a>'
  const out = stampTemplateHtml(html, 'a.html')
  assert(out.startsWith('@if (a<b && f(")")) {<p data-canvas-file='))
  assert(out.includes('@else if (c<d) {<br data-canvas-file="a.html" data-canvas-line="1" data-canvas-name="br"/>}'))
  assert(out.includes('@let y = a<b;'))
  assert(out.includes('<a href=/docs/ data-canvas-file="a.html" data-canvas-line="3" data-canvas-name="a">me@example.com'))
})

test('19. "?raw" and other imports: valid modules, and only in Angular projects', () => {
  const root = angularRoot()
  const other = projectWith({ react: '^18.0.0' })
  const raw = `export default ${JSON.stringify('<p class="a">Hi</p>\n<b>x</b>')}`
  const at = (r, name) => path.join(r, 'src', name)

  const out = transformAngular(raw, at(root, 'a.component.html?raw'), root)
  assert.strictEqual(
    JSON.parse(out.replace('export default ', '')),
    '<p class="a" data-canvas-file="src/a.component.html" data-canvas-line="1" data-canvas-name="p">Hi</p>\n' +
      '<b data-canvas-file="src/a.component.html" data-canvas-line="2" data-canvas-name="b">x</b>'
  )
  assert.strictEqual(transformAngular(raw, at(root, 'snippet.html?raw'), root), null)
  assert.strictEqual(transformAngular(raw, at(root, 'x.component.ts?raw'), root), null)
  assert.strictEqual(transformAngular('export default "/src/a.component.html"', at(root, 'a.component.html?url'), root), null)
  assert.strictEqual(transformAngular(raw, at(other, 'a.component.html?raw'), other), null)
  assert.strictEqual(transformAngular('<p>Hi</p>', at(other, 'a.component.html'), other), null)
  assert.strictEqual(transformAngular('<p>Hi</p>', at(root, 'page.html'), root), null)
})

test('20. Stamping only adds attributes: without them the template is byte-identical', () => {
  const example = path.resolve(__dirname, '../../../examples/hello-angular/src/app/app.component.html')
  const html = fs.readFileSync(example, 'utf8')
  const out = stampTemplateHtml(html, 'src/app/app.component.html')
  assert.strictEqual(out.replace(/ data-canvas-(?:file|line|name)="[^"]*"/g, ''), html)
})

await testAsync('21. Real Vite dev server: hello-angular is stamped, compiles, and other files are untouched', async () => {
  const { pathToFileURL } = require('node:url')
  const exampleRoot = path.resolve(__dirname, '../../../examples/hello-angular')
  const fromExample = require('node:module').createRequire(path.join(exampleRoot, 'package.json'))
  const vite = await import(pathToFileURL(path.join(path.dirname(fromExample.resolve('vite/package.json')), 'dist/node/index.js')).href)
  const compiler = await import(pathToFileURL(path.join(path.dirname(fromExample.resolve('@angular/compiler/package.json')), 'fesm2022/compiler.mjs')).href)
  const server = await vite.createServer({
    root: exampleRoot,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    plugins: [inspectorVitePlugin({ projectRoot: exampleRoot })]
  })
  try {
    const external = (await server.transformRequest('/src/app/app.component.html?raw')).code
    const html = JSON.parse(/export default (".*?[^\\]")/s.exec(external)[1])
    assert(html.includes('data-canvas-file="src/app/app.component.html" data-canvas-line="2" data-canvas-name="h1"'))
    const parsed = compiler.parseTemplate(html, 'app.component.html')
    assert.deepStrictEqual(parsed.errors || [], [])

    const inline = (await server.transformRequest('/src/app/inline-card.component.ts')).code
    assert(/data-canvas-file=\\?"src\/app\/inline-card\.component\.ts/.test(inline))
    assert((await server.transformRequest('/src/main.ts')).code.includes('bootstrapApplication'))
  } finally {
    await server.close()
  }
})

await testAsync("22. Real Vite dev server: React stamps carry the source file's own line numbers", async () => {
  const { pathToFileURL } = require('node:url')
  const exampleRoot = path.resolve(__dirname, '../../../examples/hello-vite')
  const fromExample = require('node:module').createRequire(path.join(exampleRoot, 'package.json'))
  const vite = await import(pathToFileURL(path.join(path.dirname(fromExample.resolve('vite/package.json')), 'dist/node/index.js')).href)
  const server = await vite.createServer({
    root: exampleRoot,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    plugins: [inspectorVitePlugin({ projectRoot: exampleRoot })]
  })
  try {
    const code = (await server.transformRequest('/src/main.tsx')).code
    const source = fs.readFileSync(path.join(exampleRoot, 'src/main.tsx'), 'utf8').split('\n')
    const stamps = [...code.matchAll(/"data-canvas-line": "(\d+)",\s*"data-canvas-name": "(\w+)"/g)]
    assert(stamps.length >= 6, `only ${stamps.length} stamps found`)
    for (const [, line, tag] of stamps) assert(source[line - 1].includes(`<${tag}`), `${tag} is not on line ${line}`)
  } finally {
    await server.close()
  }
})

  for (const root of tempRoots) fs.rmSync(root, { recursive: true, force: true })
  console.log(`\nTests finished: ${passed} passed, ${failed} failed.\n`)
  if (failed > 0) {
    process.exit(1)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
