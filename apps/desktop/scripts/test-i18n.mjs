#!/usr/bin/env node
/**
 * Headless unit test for ATOMIC Studio i18n translation engine.
 * Tests:
 *  1. Canonical English dictionary completeness.
 *  2. Arabic translation dictionary completeness for Welcome screen.
 *  3. Fallback to English when Arabic key is missing or empty.
 *  4. Fallback to raw key string when key does not exist.
 *  5. RTL / LTR direction mapping.
 *  6. Safe locale parsing on invalid or missing stored values.
 *  7. Language switching, subscriber notifications, and storage persistence.
 *  8. Locale parity: every English key exists in Arabic (and no stray Arabic key), none empty.
 *  9. Empty editor screen (EditorEmptyState) is translated and actually RENDERS in Arabic, RTL.
 * 10. Shortcut labels from keys.ts are pinned left-to-right so they cannot flip inside Arabic text.
 * 11. Counted wording uses the right Arabic plural form (ملف واحد / ملفان / 3 ملفات / 11 ملفاً / 100 ملف).
 * 12. The agent dock (Builder Mode's main surface) RENDERS in Arabic and is untouched in English.
 * 13. Sidebar, preview, History and Insight: rendered in Arabic, same facts and decisions in both languages.
 *
 * Can be run with:
 *   node apps/desktop/scripts/test-i18n.mjs
 *   npx tsx apps/desktop/scripts/test-i18n.mjs
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

// Re-exec via tsx if not already running under tsx
if (!process.env.__TSX_ACTIVE && !process.execArgv.some((a) => a.includes('tsx') || a.includes('strip-types'))) {
  const isWin = process.platform === 'win32'
  const npxCmd = isWin ? 'npx.cmd' : 'npx'
  const result = spawnSync(npxCmd, ['tsx', fileURLToPath(import.meta.url)], {
    stdio: 'inherit',
    shell: isWin,
    env: { ...process.env, __TSX_ACTIVE: '1' }
  })
  process.exit(result.status ?? 1)
}

const {
  en,
  ar,
  t,
  getLocale,
  setLocale,
  subscribeLocale,
  getDirection,
  isValidLocale,
  parseLocale,
  resolveTranslation,
  setStorageAdapter
} = await import('../src/renderer/src/i18n/index.js')

let passed = 0
let failed = 0

function assert(condition, message) {
  if (!condition) {
    failed++
    console.error(`  \x1b[31mFAIL\x1b[0m ${message}`)
    throw new Error(message)
  }
}

function test(name, fn) {
  try {
    fn()
    passed++
    console.log(`  \x1b[32mPASS\x1b[0m ${name}`)
  } catch (err) {
    // Already logged in assert
  }
}

console.log('\n--- ATOMIC Studio i18n Test Suite ---\n')

// 1. Locale validation & parsing
test('Safe locale parsing defaults to "en"', () => {
  assert(isValidLocale('en') === true, 'en is valid')
  assert(isValidLocale('ar') === true, 'ar is valid')
  assert(isValidLocale('fr') === false, 'fr is not supported')
  assert(isValidLocale(null) === false, 'null is not valid')
  assert(isValidLocale(undefined) === false, 'undefined is not valid')

  assert(parseLocale('en') === 'en', 'parseLocale("en") === "en"')
  assert(parseLocale('ar') === 'ar', 'parseLocale("ar") === "ar"')
  assert(parseLocale('invalid') === 'en', 'parseLocale("invalid") defaults to "en"')
  assert(parseLocale(null) === 'en', 'parseLocale(null) defaults to "en"')
  assert(parseLocale(undefined) === 'en', 'parseLocale(undefined) defaults to "en"')
})

// 2. Direction mapping
test('Direction mapping correctly associates locale with RTL / LTR', () => {
  assert(getDirection('en') === 'ltr', 'English direction is LTR')
  assert(getDirection('ar') === 'rtl', 'Arabic direction is RTL')
})

// 3. Canonical English dictionary
test('Canonical English dictionary has all required Welcome screen keys', () => {
  assert(en.welcome.title === 'ATOMIC Studio', 'en title exists')
  assert(en.welcome.subtitle.includes('An IDE where the agent'), 'en subtitle exists')
  assert(en.welcome.cards.openProject.title === 'Open a project', 'en openProject card exists')
  assert(en.welcome.cards.newProject.title === 'Start something new', 'en newProject card exists')
  assert(en.welcome.cards.connectWorkspace.title === 'Connect to a workspace', 'en connectWorkspace card exists')
  assert(en.welcome.clone.prompt === 'Have a repository URL?', 'en clone prompt exists')
  assert(en.welcome.clone.action === 'Clone a repository…', 'en clone action exists')
  assert(en.welcome.recent.title === 'Recent', 'en recent title exists')
  assert(en.welcome.recent.emptyTitle === 'Nothing here yet', 'en empty title exists')
  assert(en.welcome.recent.emptySub === 'Folders you open appear here, most recent first.', 'en empty sub exists')
  assert(en.welcome.footer.commandPalette.includes('command palette'), 'en footer exists')
  assert(en.common.today === 'Today', 'en relative today exists')
  assert(en.common.yesterday === 'Yesterday', 'en relative yesterday exists')
})

// 4. Arabic translation dictionary
test('Arabic dictionary has translations for Welcome screen', () => {
  assert(ar.welcome?.title === 'ATOMIC Studio', 'ar title exists')
  assert(ar.welcome?.subtitle?.includes('بيئة تطوير'), 'ar subtitle translated')
  assert(ar.welcome?.cards?.openProject?.title === 'فتح مشروع', 'ar openProject title translated')
  assert(ar.welcome?.cards?.newProject?.title === 'بدء مشروع جديد', 'ar newProject title translated')
  assert(ar.welcome?.cards?.connectWorkspace?.title === 'الاتصال ببيئة عمل', 'ar connectWorkspace title translated')
  assert(ar.welcome?.clone?.prompt === 'هل لديك رابط مستودع؟', 'ar clone prompt translated')
  assert(ar.welcome?.clone?.action === 'استنساخ مستودع…', 'ar clone action translated')
  assert(ar.welcome?.recent?.title === 'الأحدث', 'ar recent title translated')
  assert(ar.welcome?.recent?.emptyTitle === 'لا يوجد شيء هنا بعد', 'ar empty title translated')
  assert(ar.welcome?.footer?.commandPalette?.includes('لوحة الأوامر'), 'ar footer translated')
  assert(ar.common?.today === 'اليوم', 'ar today translated')
  assert(ar.common?.yesterday === 'أمس', 'ar yesterday translated')
})

// 5. Missing translation fallback to English
test('Missing key in Arabic falls back gracefully to English', () => {
  const mockDicts = {
    en: { greeting: 'Hello', nested: { label: 'Click me' } },
    ar: { greeting: 'مرحبا' } // nested.label is omitted in Arabic
  }

  const existingAr = resolveTranslation('ar', 'greeting', mockDicts)
  assert(existingAr === 'مرحبا', 'Existing Arabic key resolves in Arabic')

  const fallback = resolveTranslation('ar', 'nested.label', mockDicts)
  assert(fallback === 'Click me', 'Missing Arabic key falls back to English value')
})

// 6. Empty string in Arabic fallback to English
test('Empty string in Arabic falls back gracefully to English', () => {
  const mockDicts = {
    en: { welcome: 'Welcome' },
    ar: { welcome: '   ' } // Empty / whitespace string
  }

  const fallback = resolveTranslation('ar', 'welcome', mockDicts)
  assert(fallback === 'Welcome', 'Empty Arabic key falls back to English')
})

// 7. Non-existent key safety
test('Non-existent key in both languages returns raw key path without throwing', () => {
  const result = resolveTranslation('ar', 'completely.missing.key')
  assert(result === 'completely.missing.key', 'Non-existent key safely returns key path')
  assert(result !== undefined, 'Result is never undefined')
})

// 8. Storage persistence, language switching, and subscription
test('Language switching updates state, notifies subscribers, and persists to storage', () => {
  const mockStorage = {}
  const adapter = {
    getItem: (k) => mockStorage[k] ?? null,
    setItem: (k, v) => {
      mockStorage[k] = v
    }
  }

  setStorageAdapter(adapter)
  assert(getLocale() === 'en', 'Initial locale is "en"')

  let notified = 0
  const unsubscribe = subscribeLocale(() => {
    notified++
  })

  // Switch to Arabic
  setLocale('ar')
  assert(getLocale() === 'ar', 'Locale changed to "ar"')
  assert(getDirection(getLocale()) === 'rtl', 'Direction for "ar" is "rtl"')
  assert(mockStorage['studio.language'] === 'ar', 'Saved to storage as "ar"')
  assert(notified === 1, 'Subscriber notified once on change')

  // Setting the same locale should not re-trigger
  setLocale('ar')
  assert(notified === 1, 'Same locale does not trigger subscriber')

  // Setting invalid locale should be ignored
  setLocale('invalid')
  assert(getLocale() === 'ar', 'Invalid locale ignored')
  assert(notified === 1, 'Invalid locale does not trigger subscriber')

  // Switch back to English
  setLocale('en')
  assert(getLocale() === 'en', 'Locale changed back to "en"')
  assert(getDirection(getLocale()) === 'ltr', 'Direction for "en" is "ltr"')
  assert(mockStorage['studio.language'] === 'en', 'Saved to storage as "en"')
  assert(notified === 2, 'Subscriber notified on switch to "en"')

  unsubscribe()
  setLocale('ar')
  assert(notified === 2, 'Unsubscribed listener is no longer called')
})

// 9. Startup restoration from storage
test('Initial load restores saved locale from storage', () => {
  const mockStorage = { 'studio.language': 'ar' }
  const adapter = {
    getItem: (k) => mockStorage[k] ?? null,
    setItem: (k, v) => {
      mockStorage[k] = v
    }
  }

  setStorageAdapter(adapter)
  assert(getLocale() === 'ar', 'Restored "ar" from storage')
  assert(getDirection(getLocale()) === 'rtl', 'Direction restored as "rtl"')

  // Reset back to English for cleanliness
  setLocale('en')
})

// ---------------------------------------------------------------------------------------------
// 10. Locale parity — a key added to one dictionary and forgotten in the other must fail here.
// ---------------------------------------------------------------------------------------------

/** Flatten a nested dictionary into { 'a.b.c': 'text' }. */
function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj ?? {})) {
    const path = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object') flatten(v, path, out)
    else out[path] = v
  }
  return out
}

/** The parity rule, as a pure function so it can be proven against a broken fixture below. */
function parityProblems(enDict, arDict, sameOnPurpose = new Set()) {
  const e = flatten(enDict)
  const a = flatten(arDict)
  const problems = []
  // A group with an `other` entry is a counted sentence. English has `one`/`other`; Arabic may add
  // `zero`/`two`/`few`/`many` inside such a group (and nowhere else), and may leave out any form but
  // `other` — a missing form falls back to the group's own `other`.
  const groups = new Set(Object.keys(e).filter((k) => k.endsWith('.other')).map((k) => k.slice(0, -'.other'.length)))
  const pluralForm = (k) => {
    const m = /^(.*)\.(zero|one|two|few|many|other)$/.exec(k)
    return m && groups.has(m[1]) ? m[2] : null
  }
  for (const k of Object.keys(e)) {
    const form = pluralForm(k)
    if (form && form !== 'other' && !(k in a)) continue
    if (!(k in a)) problems.push(`missing in ar: ${k}`)
    else if (typeof a[k] !== 'string' || a[k].trim() === '') problems.push(`empty in ar: ${k}`)
    else if (!sameOnPurpose.has(k) && !/[\u0600-\u06FF]/.test(a[k])) problems.push(`not Arabic in ar: ${k}`)
    if (typeof e[k] !== 'string' || e[k].trim() === '') problems.push(`empty in en: ${k}`)
  }
  for (const k of Object.keys(a)) {
    if (k in e) continue
    if (!pluralForm(k)) problems.push(`in ar but not in en: ${k}`)
    else if (typeof a[k] !== 'string' || !/[\u0600-\u06FF]/.test(a[k])) problems.push(`not Arabic in ar: ${k}`)
  }
  return problems
}

// Brand and language names that are deliberately not Arabic words in the Arabic dictionary.
const SAME_ON_PURPOSE = new Set(['welcome.title', 'common.english', 'topBar.withShortcut', 'agent.health.git'])

test('Locale parity: every English key has a real Arabic translation, and Arabic has no stray keys', () => {
  const problems = parityProblems(en, ar, SAME_ON_PURPOSE)
  assert(problems.length === 0, `locales out of step — ${problems.join('; ')}`)
  assert(Object.keys(flatten(en)).length >= 22, 'the English dictionary was not flattened (parity would be vacuous)')
})

test('Locale parity check itself catches a missing, empty, untranslated and stray key', () => {
  const brokenEn = { a: { one: 'One', two: 'Two', three: 'Three' } }
  const brokenAr = { a: { one: '  ', three: 'Three', extra: 'زائد' } }
  const problems = parityProblems(brokenEn, brokenAr)
  assert(problems.includes('missing in ar: a.two'), 'a missing Arabic key must be reported')
  assert(problems.includes('empty in ar: a.one'), 'an empty Arabic value must be reported')
  assert(problems.includes('not Arabic in ar: a.three'), 'English text left in the Arabic dictionary must be reported')
  assert(problems.includes('in ar but not in en: a.extra'), 'a stray Arabic key must be reported')
})

test('Locale parity allows Arabic plural forms inside a counted group, and only there', () => {
  const enDict = { files: { one: '1 file', other: '{n} files' }, plain: { label: 'Label' } }
  const ok = parityProblems(enDict, { files: { two: 'ملفان', few: '{n} ملفات', other: '{n} ملف' }, plain: { label: 'عنوان' } })
  assert(ok.length === 0, `legitimate Arabic plural forms were rejected — ${ok.join('; ')}`)
  const broken = parityProblems(enDict, { files: { two: 'ملفان', few: 'few' }, plain: { label: 'عنوان', two: 'اثنان' } })
  assert(broken.includes('missing in ar: files.other'), 'a counted group with no Arabic "other" form must be reported')
  assert(broken.includes('not Arabic in ar: files.few'), 'an untranslated plural form must be reported')
  assert(broken.includes('in ar but not in en: plain.two'), 'a plural-looking key outside a counted group is still a stray key')
})

// ---------------------------------------------------------------------------------------------
// Counted wording (plural forms) and {blanks}
// ---------------------------------------------------------------------------------------------

const { tn, tf, format, makeTranslator } = await import('../src/renderer/src/i18n/index.js')

test('Counted wording picks the right plural form in English and in Arabic', () => {
  assert(tn('count.files', 1, undefined, 'en') === '1 file', 'en: 1 file')
  assert(tn('count.files', 4, undefined, 'en') === '4 files', 'en: 4 files')
  const want = { 1: 'ملف واحد', 2: 'ملفان', 3: '3 ملفات', 10: '10 ملفات', 11: '11 ملفاً', 100: '100 ملف' }
  for (const [n, text] of Object.entries(want)) {
    assert(tn('count.files', Number(n), undefined, 'ar') === text, `ar: ${n} → "${text}", got "${tn('count.files', Number(n), undefined, 'ar')}"`)
  }
  const mock = { en: { g: { one: 'one', other: '{n} many' } }, ar: { g: { other: '{n} كثير' } } }
  assert(makeTranslator('ar', mock).tn('g', 2) === '2 كثير', 'a missing Arabic form falls back to the Arabic "other", not to English')
  assert(makeTranslator('ar', { en: mock.en, ar: {} }).tn('g', 1) === 'one', 'a group missing in Arabic falls back to English')
  assert(makeTranslator('ar', mock).tn('nope', 1) === 'nope', 'an unknown group returns its key')
})

test('Blanks are filled once, and a missing value stays visible', () => {
  assert(format('Added {path} ({n})', { path: '{n}.tsx', n: 2 }) === 'Added {n}.tsx (2)', 'a value containing braces is not substituted again')
  assert(format('{missing} stays', {}) === '{missing} stays', 'an unfilled blank is left in place')
  assert(tf('agent.diff.proposed', { n: 3 }, 'en') === 'Proposed changes (3)', 'en sentence with a blank')
  assert(tf('agent.diff.proposed', { n: 3 }, 'ar') === 'تغييرات مقترحة (3)', 'ar sentence with a blank')
})

// ---------------------------------------------------------------------------------------------
// 11. Empty editor screen (issue #11)
// ---------------------------------------------------------------------------------------------

test('Empty editor screen has English and Arabic wording for every row', () => {
  assert(en.editorEmpty.openAgent === 'Open Agent Chat', 'en openAgent exists')
  assert(en.editorEmpty.showCommands === 'Show All Commands', 'en showCommands exists')
  assert(en.editorEmpty.toggleTerminal === 'Toggle Terminal', 'en toggleTerminal exists')
  assert(t('editorEmpty.openAgent', 'ar') === 'فتح محادثة الوكيل', 'ar openAgent translated')
  assert(t('editorEmpty.showCommands', 'ar') === 'عرض كل الأوامر', 'ar showCommands translated')
  assert(t('editorEmpty.toggleTerminal', 'ar') === 'إظهار الطرفية أو إخفاؤها', 'ar toggleTerminal translated')
  assert(t('editorEmpty.terminalNeedsProject', 'ar').includes('افتح مشروعاً أولاً'), 'ar terminal reason translated')
  assert(t('editorEmpty.regionLabel', 'ar') === 'المحرر', 'ar region label translated')
})

const { LRI, PDI, ltr, key } = await import('../src/renderer/src/keys.js')
const React = (await import('react')).default
const { renderToStaticMarkup } = await import('react-dom/server')
const { EditorEmptyState } = await import('../src/renderer/src/components/EditorEmptyState.js')

const renderEmpty = (props = {}) =>
  renderToStaticMarkup(
    React.createElement(EditorEmptyState, {
      onOpenAgent() {},
      onShowCommands() {},
      onToggleTerminal() {},
      hasProject: true,
      showTerminal: true,
      ...props
    })
  )

test('Empty editor screen RENDERS in Arabic, right-to-left, with no English labels left behind', () => {
  setLocale('ar')
  let html
  try {
    html = renderEmpty({ hasProject: false })
  } finally {
    setLocale('en')
  }
  assert(/class="ees"[^>]*dir="rtl"/.test(html), 'the screen is marked right-to-left in Arabic')
  assert(/class="ees"[^>]*lang="ar"/.test(html), 'the screen is marked lang="ar"')
  assert(html.includes('aria-label="المحرر"'), 'the region name is Arabic')
  for (const text of ['فتح محادثة الوكيل', 'عرض كل الأوامر', 'إظهار الطرفية أو إخفاؤها', 'افتح مشروعاً أولاً']) {
    assert(html.includes(text), `rendered Arabic screen shows "${text}"`)
  }
  for (const text of ['Open Agent Chat', 'Show All Commands', 'Toggle Terminal', 'Open a project first']) {
    assert(!html.includes(text), `rendered Arabic screen still shows English "${text}"`)
  }
  const caps = html.match(/<span class="ees-keys"[^>]*>/g) ?? []
  assert(caps.length === 3, 'three key caps rendered')
  assert(caps.every((c) => c.includes('dir="ltr"')), 'every key cap is pinned left-to-right inside the Arabic screen')
})

test('Empty editor screen still renders in English, left-to-right', () => {
  setLocale('en')
  const html = renderEmpty()
  assert(/class="ees"[^>]*dir="ltr"/.test(html), 'the screen is left-to-right in English')
  assert(html.includes('Open Agent Chat') && html.includes('Show All Commands') && html.includes('Toggle Terminal'), 'English labels shown')
  assert(!/[\u0600-\u06FF]/.test(html), 'no Arabic leaks into the English screen')
})

// ---------------------------------------------------------------------------------------------
// The agent dock — Builder Mode's main surface
// ---------------------------------------------------------------------------------------------

const { AgentInput } = await import('../src/renderer/src/components/agent-panel/agent-input.js')
const { AgentHeader } = await import('../src/renderer/src/components/agent-panel/agent-header.js')
const { MissionHero } = await import('../src/renderer/src/components/agent-panel/mission-hero.js')
const { DiffPreview } = await import('../src/renderer/src/components/agent-panel/diff-preview.js')
const { deriveDiffFiles, deriveAttention } = await import('../src/renderer/src/components/agent-panel/derive.js')

const renderDock = (lang) => {
  setLocale(lang)
  try {
    const noop = () => {}
    const tr = makeTranslator(lang)
    const staged = [{ id: 'e1', path: '.env', isNew: false, added: 1, removed: 0, diff: [], confidence: 40, readBeforeWrite: false, sizeRatio: 0.1 }]
    return [
      renderToStaticMarkup(React.createElement(AgentInput, { value: '', busy: false, onChange: noop, onSend: noop, onStop: noop })),
      renderToStaticMarkup(React.createElement(AgentHeader, { busy: false, title: tr.t('agent.title'), mode: 'plan', startedAt: null, onModeChange: noop, onNewChat: noop })),
      renderToStaticMarkup(React.createElement(MissionHero, { objective: '', phase: 'Idle', progress: null, running: false, currentTask: null, currentFile: null, filesChanged: 0, confidence: null })),
      renderToStaticMarkup(
        React.createElement(DiffPreview, {
          files: deriveDiffFiles(staged, tr),
          applied: [],
          blast: { '.env': { band: 'low', reach: 0, dependents: 0, isEntry: false, summary: 's' } },
          config: {},
          secrets: { '.env': { count: 1, severity: 'high', message: 'm' } },
          onApply: noop,
          onReject: noop
        })
      ),
      deriveAttention({ stagedCount: 2, secrets: {}, hasBlockedCommand: false, latestVerify: null }, tr)[0].text
    ].join('\n')
  } finally {
    setLocale('en')
  }
}

const DOCK_WORDING = [
  ['Describe what to build…', 'صِف ما تريد بناءه…'],
  ['>Start<', '>ابدأ<'],
  ['>Stop<', '>إيقاف<'],
  ['plan mode on', 'وضع التخطيط مفعّل'],
  ['＋ New', '＋ جديد'],
  ['No active mission', 'لا توجد مهمة جارية'],
  ['>Apply<', '>تطبيق<'],
  ['>Reject<', '>رفض<'],
  ['Apply all', 'تطبيق الكل'],
  ['low impact', 'تأثير محدود'],
  ['possible secret — held for review', 'سرّ محتمل — محجوز للمراجعة'],
  ['2 changes awaiting review', 'تغييران بانتظار المراجعة']
]

test('Agent dock RENDERS in Arabic: input, plan mode, Apply/Reject, empty state and safety chips', () => {
  const html = renderDock('ar')
  for (const [english, arabic] of DOCK_WORDING) {
    assert(html.includes(arabic), `the Arabic dock shows "${arabic}"`)
    assert(!html.includes(english), `the Arabic dock still shows English "${english}"`)
  }
  assert(/class="diff-file"[^>]*dir="ltr"/.test(html), 'a file name stays left-to-right inside the Arabic dock')
})

test('Agent dock still renders in English, with no Arabic and no extra direction attributes', () => {
  const html = renderDock('en')
  for (const [english] of DOCK_WORDING) assert(html.includes(english), `the English dock shows "${english}"`)
  assert(!/[\u0600-\u06FF]/.test(html), 'no Arabic leaks into the English dock')
  assert(!/class="diff-file"[^>]*dir=/.test(html), 'the English file name gained no direction attribute')
})

// ---------------------------------------------------------------------------------------------
// 12. Shortcut labels cannot flip inside right-to-left text (issue #10)
// ---------------------------------------------------------------------------------------------

test('Shortcut labels are wrapped in a left-to-right isolate at the source', () => {
  assert(LRI === '\u2066' && PDI === '\u2069', 'the isolate marks are U+2066 / U+2069')
  for (const label of [key('O'), key('P', { shift: true }), key('J'), key('K', { alt: true })]) {
    assert(label.startsWith(LRI) && label.endsWith(PDI), `"${label}" is isolated`)
    const visible = label.slice(1, -1)
    assert(!visible.includes(LRI) && !visible.includes(PDI), 'exactly one isolate, not nested')
    assert(/^(⌘|Ctrl\+)/.test(visible), `the visible text still starts with the modifier: "${visible}"`)
  }
  const visibleO = key('O').slice(1, -1)
  assert(visibleO === '⌘O' || visibleO === 'Ctrl+O', `key('O') reads ⌘O or Ctrl+O, got "${visibleO}"`)
  assert(ltr(key('O')) === key('O'), 'wrapping twice does not nest')
  const chord = ltr(`${key('K')} ${key('T')}`)
  assert(chord.startsWith(LRI + LRI) && chord.endsWith(PDI + PDI), 'a two-step chord can be isolated as a whole')
  assert(ltr('') === '', 'an empty label stays empty')
})

// ---------------------------------------------------------------------------------------------
// 13. Sidebar, preview, History and Insight
// ---------------------------------------------------------------------------------------------

const { readdirSync, readFileSync } = await import('node:fs')
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src')
const leavesOf = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? leavesOf(v, `${at}${k}.`) : [[`${at}${k}`, v]]))
const at = (o, path) => path.split('.').reduce((c, k) => (c == null ? c : c[k]), o)

test('No Arabic sentence invents a {blank} the English one does not have, or drops one', () => {
  const blanks = (v) => [...new Set([...String(v).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))]
  const problems = []
  for (const [path, value] of leavesOf(ar)) {
    const form = path.split('.').pop()
    const counted = ['zero', 'one', 'two', 'few', 'many', 'other'].includes(form)
    const english = at(en, path) ?? (counted ? at(en, path.replace(/\.\w+$/, '.other')) : undefined)
    if (typeof english !== 'string') continue
    const have = blanks(value)
    // A plural form may leave the number out ("ملفان" already says two).
    for (const b of have) if (b !== 'n' && !blanks(english).includes(b)) problems.push(`${path} invents {${b}}`)
    // {unit} is an English noun ("files"); Arabic writes the noun in, because it changes with the number.
    for (const b of blanks(english)) if (!have.includes(b) && b !== 'unit' && !(counted && (b === 'n' || form === 'one'))) problems.push(`${path} drops {${b}}`)
  }
  assert(problems.length === 0, problems.join('; '))
})

test('Every wording key written in the screens exists in the English dictionary', () => {
  const files = readdirSync(SRC, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f) && !/node_modules|\.next|[\\/]out[\\/]|i18n[\\/]|theme-vscode/.test(f))
  const missing = []
  let seen = 0
  for (const f of files)
    for (const m of readFileSync(resolve(SRC, f), 'utf8').matchAll(/['"]((?:shell|insight|review|agent|topBar|statusBar)\.[A-Za-z0-9_.-]*[A-Za-z0-9_-])['"]/g)) {
      seen++
      if (at(en, m[1]) === undefined) missing.push(`${f}: ${m[1]}`)
    }
  assert(seen > 300, `the scan found the screens' keys (${seen})`)
  assert(missing.length === 0, missing.join('; '))
})

const { HistoryPanel } = await import('../src/renderer/src/components/HistoryPanel.js')
const { AccountPanel } = await import('../src/renderer/src/components/AccountPanel.js')
const { ActivityBar } = await import('../src/renderer/src/components/ActivityBar.js')
const { PreviewPane } = await import('../src/renderer/src/components/PreviewPane.js')
const { modeSurface } = await import('../src/shared/mode.js')
const nothing = () => {}
const renderShell = (lang) => {
  setLocale(lang)
  try {
    const draw = (C, props) => renderToStaticMarkup(React.createElement(C, props))
    return [
      draw(HistoryPanel, { onReverted: nothing }),
      draw(AccountPanel, { providers: [], onConnectGitHub: nothing, onManageKeys: nothing }),
      draw(ActivityBar, { surface: modeSurface('developer'), sidebarView: null, hasProject: false, terminalOpen: false, onSidebarViewChange: nothing, onToggleTerminal: nothing, onOpenSearch: nothing, onOpenSettings: nothing }),
      draw(PreviewPane, { url: null, status: 'stopped', preloadUrl: '', pickMode: false, onStart: nothing, onTogglePick: nothing, onSelect: nothing, onError: nothing })
    ].join('\n')
  } finally {
    setLocale('en')
  }
}
const SHELL_WORDING = [
  ['No changes yet', 'لا توجد تغييرات بعد'],
  ['Manage keys…', 'إدارة المفاتيح…'],
  ['Terminal — open a project first', 'الطرفية — افتح مشروعاً أولاً'],
  ['Live preview', 'المعاينة المباشرة']
]

test('Sidebar, account, History and preview RENDER in Arabic, and unchanged in English', () => {
  const arabic = renderShell('ar')
  const english = renderShell('en')
  for (const [e, a] of SHELL_WORDING) {
    assert(arabic.includes(a) && !arabic.includes(e), `Arabic shows "${a}" and not "${e}"`)
    assert(english.includes(e), `English shows "${e}"`)
  }
  assert(!/[\u0600-\u06FF]/.test(english), 'no Arabic leaks into the English screens')
})

const plan = await import('../src/shared/actionplan.js')
const { unsavedGuard } = await import('../src/shared/worksafety.js')
const { configAdvisory } = await import('../src/main/impact.js')
const { speak } = await import('../src/shared/say.js')

test('Insight sentences are spoken in Arabic, and stay English when no language is given', () => {
  const tr = makeTranslator('ar')
  assert(plan.verifyFix('deps', 3, 0).headline === 'Fixed — 3 package problems → 0.', 'English verdict unchanged')
  assert(plan.verifyFix('deps', 3, 0, false, tr).headline === 'تم الإصلاح — مشكلات الحزم: من 3 إلى 0.', 'Arabic verdict')
  assert(plan.buildActionPlan({}).summary.includes('All clear'), 'English all-clear unchanged')
  assert(plan.buildActionPlan({}, tr).summary.includes('كل شيء على ما يرام'), 'Arabic all-clear')
  const guard = { reason: 'close-tab', dirtyPaths: ['a.ts'], targetPath: 'a.ts' }
  assert(unsavedGuard(guard, tr).headline.includes('دون حفظ؟'), 'Arabic unsaved warning')
  assert(JSON.stringify(unsavedGuard(guard, tr).choices) === JSON.stringify(unsavedGuard(guard).choices), 'the same choices in both languages')
  const env = configAdvisory(['.env'])['.env']
  assert(env.label === 'secrets file' && speak(tr, env.saidLabel, env.label) === 'ملف أسرار', 'config guard label')
})

test('What to do next is the same in both languages: same items, same order, same severity', () => {
  const tr = makeTranslator('ar')
  const signals = {
    security: { findings: [{ severity: 'critical', file: 'a.js', line: 1, message: 'm', kind: 'secret' }], scannedFiles: 1 },
    deps: { findings: [{ kind: 'license-copyleft', severity: 'low', name: 'x', message: 'm' }], hasLockfile: true }
  }
  const e = plan.buildActionPlan(signals)
  const a = plan.buildActionPlan(signals, tr)
  assert(e.items.length > 0, 'the plan is not empty')
  assert(JSON.stringify(e.items.map((i) => [i.kind, i.severity])) === JSON.stringify(a.items.map((i) => [i.kind, i.severity])), 'same plan')
  assert(plan.buildShipReadiness(e, signals).band === plan.buildShipReadiness(a, signals, tr).band, 'same traffic light')
  e.items.forEach((item, i) => assert(plan.isLicenseItem(item) === plan.isLicenseItem(a.items[i]), 'licence rows are recognised in both languages'))
  a.items.forEach((item) => assert(!/[\u2066\u2069]/.test(plan.fixInstruction(item, signals, tr)), 'no invisible marks are typed into the agent box'))
})

console.log(`\nResults: ${passed} passed, ${failed} failed\n`)
if (failed > 0) {
  process.exit(1)
} else {
  console.log('All i18n tests passed successfully!\n')
  process.exit(0)
}
