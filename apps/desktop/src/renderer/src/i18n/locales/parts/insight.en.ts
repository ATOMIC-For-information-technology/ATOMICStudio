/*
 * The Insight view: overview, code map, memory, history — and the sentences the shared folds build for
 * it (actionplan, worksafety, passport, coverage, replay). The folds also carry this English inline so
 * they stay usable on their own; the two must stay word for word the same.
 */
export const insightEn = {
  title: 'Insight',
  comma: ', ',
  fixWithAi: 'Fix with AI',
  openFile: 'Open file',
  dest: { overview: 'Overview', review: 'Review', codemap: 'Code Map', memory: 'Memory' },
  severity: { critical: 'critical', high: 'high', medium: 'medium', low: 'low' },
  ago: {
    now: 'just now',
    minutes: { one: '{n} minute ago', other: '{n} minutes ago' },
    hours: { one: '{n} hour ago', other: '{n} hours ago' },
    days: { one: '{n} day ago', other: '{n} days ago' }
  },
  header: {
    analysing: 'Analysing…',
    last: 'Last analysed {when}',
    never: 'Not analysed yet',
    minutes: { other: '{n}m ago' },
    hours: { other: '{n}h ago' },
    days: { other: '{n}d ago' },
    refreshTitle: 'Re-read this project',
    refresh: 'Refresh Insight',
    close: 'Close Insight',
    views: 'Insight views'
  },
  copy: {
    handoff: 'Copied the handoff summary — paste it anywhere.',
    done: 'Copied.',
    unavailable: 'Copy is unavailable here — select the text manually.'
  },
  /* shared/coverage.ts — how much of the project was read. */
  coverage: {
    'file-cap': { other: "I read the first {n} {unit} — that's part of this project, not all of it." },
    'entry-cap': { other: "I stopped after {n} {unit} — that's part of this project, not all of it." },
    'finding-cap': { other: 'I stopped after the first 100 problems — there are more than I can list.' },
    'too-big': { other: 'Some files were too large to read.' },
    unreadable: { other: "Some files couldn't be opened." },
    'output-truncated': { other: 'The full answer was too long to read to the end.' },
    more: { other: '…and {n} more' }
  },
  caveat: {
    gitFloor: 'Git reported more changed files than it listed, so the count is a floor.',
    arch: 'The graph exceeded the analysis limit, so parts of this project are missing from it.',
    drift: 'This project exceeds the analysis limits, so some differences may be ranking artifacts rather than real drift.',
    dependency: 'Checks your manifest and lockfile for consistency — it does not contact the npm registry, so it cannot tell you a package is out of date.',
    runbook: 'This is a big project, so the picture may be incomplete.'
  },
  /* shared/worksafety.ts — "is my work saved?" */
  safety: {
    noRepo: "Backups aren't set up yet (this isn't a git project).",
    ignored: 'This folder is excluded from backups, so nothing here is being saved.',
    changed: { one: '{n} changed file not backed up yet.', other: '{n} changed files not backed up yet.' },
    changedAtLeast: { one: 'At least {n} changed file not backed up yet.', other: 'At least {n} changed files not backed up yet.' },
    allSaved: 'All your work is backed up.',
    lastBackup: 'Last backup {when}.',
    nested: 'This project lives inside a bigger project — back it up from that project’s main folder.',
    aiEdits: { one: '{n} AI edit', other: '{n} AI edits' },
    restorePoints: { one: '{n} restore point', other: '{n} restore points' },
    sessionOnly: '{edits} and {points} can only be undone this session — back up to keep a permanent record.',
    sessionOnlyIgnored:
      '{edits} and {points} can only be undone this session. Nothing in this folder can be backed up here — copy anything you need to keep somewhere outside it.'
  },
  changed: { new: 'Brand-new', deleted: 'Deleted', modified: 'Modified' },
  /* shared/actionplan.ts — the "do these next" list. */
  plan: {
    clear: 'All clear — nothing urgent to fix right now.',
    summary: { one: '{n} thing to do.', other: '{n} things to do.' },
    summaryCritical: { one: '{n} thing to do — including something critical.', other: '{n} things to do — including something critical.' },
    security: {
      title: { one: 'Fix {n} security issue before shipping', other: 'Fix {n} security issues before shipping' },
      critical: { other: '{n} critical (a hardcoded secret/key). Open the Security Gate.' },
      review: 'Open the Security Gate to review.'
    },
    packages: {
      title: 'Fix missing or loose packages',
      detail: {
        one: '{n} package could stop a clean install (missing, or unpinned to any version).',
        other: '{n} packages could stop a clean install (missing, or unpinned to any version).'
      }
    },
    lockfile: { title: 'Add a lockfile', detail: 'No lockfile — the installed versions can drift over time.' },
    licenses: {
      title: 'Check package licenses',
      detail: {
        one: '{n} package with license terms worth reading before you sell a closed product.',
        other: '{n} packages with license terms worth reading before you sell a closed product.'
      }
    },
    tidy: {
      title: 'Tidy the dependencies',
      detail: { one: '{n} dependency note (unused, heavyweight, or duplicate).', other: '{n} dependency notes (unused, heavyweight, or duplicate).' }
    },
    testsUnknown: {
      title: 'Check whether this project has tests',
      detail: { other: "I only read {n} files and didn't see any tests — I can't be sure there are none." }
    },
    tests: {
      title: 'Add tests',
      none: 'This project has no tests yet.',
      files: { one: '{n} file without a test.', other: '{n} files without a test.' }
    },
    drift: {
      title: 'Review architecture drift',
      detail: { one: '{n} thing removed since your baseline.', other: '{n} things removed since your baseline.' },
      detailPartial: { one: '{n} thing removed since your baseline (may be partial).', other: '{n} things removed since your baseline (may be partial).' }
    },
    debt: {
      title: 'Clean up code debt',
      oversized: { one: '{n} oversized file', other: '{n} oversized files' },
      dead: { one: '{n} unused file', other: '{n} unused files' }
    },
    todos: { title: 'Resolve TODOs', detail: { one: '{n} TODO left in the code.', other: '{n} TODOs left in the code.' } },
    design: {
      title: 'Tidy the design system',
      hardcoded: { one: '{n} hardcoded color', other: '{n} hardcoded colors' },
      similar: { one: '{n} near-duplicate', other: '{n} near-duplicates' }
    }
  },
  ship: {
    redFirst: 'Not safe to ship yet — first: {first}.',
    red: 'Not safe to ship yet — a blocker needs fixing.',
    green: 'Looks safe to ship — nothing urgent to fix.',
    almost: 'Almost — run the pre-ship checks (Security Gate + dependencies) to be sure.',
    amberFirst: 'A few tidy-ups first — top of the list: {first}.',
    amber: 'A few tidy-ups before you ship.'
  },
  /* Did the fix work? */
  verify: {
    noun: {
      security: 'security issues',
      design: 'design nits',
      debt: 'debt items',
      tests: 'missing tests',
      drift: 'removed things',
      deps: 'package problems',
      issues: 'issues'
    },
    fixed: 'Fixed — {before} {noun} → 0.',
    fixedPartial: 'Looks fixed — {before} {noun} → 0 (large project, partial view).',
    improved: 'Better — {before} → {after} {noun}.',
    worse: 'Careful — went {before} → {after} {noun}. Undo and try again.',
    unchanged: 'No change — still {after} {noun}.'
  },
  /* What "Fix with AI" types into the agent's box. */
  fix: {
    security:
      'Fix the security issues the Pre-Ship Security Gate flagged{where}: move any hardcoded secret, key or token out of the source and load it from an environment variable instead. Do not print the secret value.',
    securityWhere: ' (e.g. {list})',
    debtFile:
      'Clean up the single file {file} ({detail}) — tidy it in place: split it up if it is too long and resolve its TODOs, keeping behavior identical. Do not change or delete any other file.',
    debt: "Reduce the project's code debt ({detail}) — split oversized files into smaller modules and remove unused/dead files, keeping behavior identical.",
    design: "Improve the design-system consistency ({detail}) — replace hardcoded colors with the project's design tokens and merge near-duplicate colors.",
    tests: "Add unit tests for the project's main modules using its existing test runner.",
    lockfile:
      "Generate a lockfile: run the project's package manager install once (e.g. npm install) and commit the resulting lockfile so the installed versions stay consistent.",
    licenses:
      'Review the package licenses flagged in Dependency Health: for each one, explain in plain English what its license asks for, and suggest a similar package with a permissive license (such as MIT) where one exists. Do not remove or swap any package without asking first.',
    tidy: 'Tidy the dependencies: remove packages that are installed but never imported, replace any heavyweight library with a lighter alternative, and de-duplicate.',
    packages:
      "Fix the dependency problems: add any packages the code imports that are missing from package.json, and pin any wildcard (*) versions to a specific version so an install can't silently change them."
  },
  handoff: { title: 'Project handoff', builtWith: 'Built with', startsAt: 'Starts at', stores: 'Stores', next: 'Do these next' },
  verdict: {
    yourWork: 'Your work',
    notCheckedYet: 'Not checked yet',
    readyToShip: 'Ready to ship',
    projectReview: 'Project review',
    notRunYet: 'Not run yet',
    allRun: 'All checks run',
    someRun: '{ran} of {total} checks run',
    backup: 'Back up now',
    backupWhy: 'Saves a local snapshot you can come back to. Nothing is uploaded.',
    blocked: 'Not safe to ship yet — {title}.',
    reviewBlocker: 'Review blocker',
    neverReviewed: 'This project has not been reviewed yet.',
    check: 'Check before shipping',
    checkWhy: 'Runs the security, dependency, run, design and debt checks.'
  },
  check: {
    notChecked: 'Not checked',
    checking: 'Checking…',
    failed: 'Failed to run',
    partial: 'Partial result',
    passed: 'Passed',
    nothingYet: 'Nothing found so far',
    attention: { one: '{n} needs attention', other: '{n} need attention' },
    stale: 'stale',
    staleTitle: 'The project changed after this ran',
    run: 'Run',
    runAgain: 'Run again',
    couldNotRun: 'Could not run: {error}',
    meta: {
      security: { label: 'Security', scope: 'Secrets, unsafe patterns and risky configuration in your source files.' },
      dependency: { label: 'Dependencies', scope: 'Your package manifest and lockfile — consistency, not the npm registry.' },
      runbook: { label: 'Run Doctor', scope: 'Whether someone else could start this project from a clean checkout.' },
      design: { label: 'Design consistency', scope: 'Hardcoded colours, near-duplicate palette entries, spacing and font scales.' },
      debt: { label: 'Tests and debt', scope: 'Debt signals from the project index, and whether tests were found at all.' }
    }
  },
  overview: {
    backingUp: 'Backing up…',
    nothingWaiting: 'Nothing is waiting on you.',
    runReview: 'Run a project review to be sure.',
    allHandled: 'Everything found so far is handled.',
    go: 'Go',
    goTitle: 'Show me what this is about',
    fixTitle: 'Opens the agent with a ready-to-run instruction. You still press Send.',
    genTests: 'Generate tests',
    genTestsTitle: 'Creates a test file for the file open in the editor',
    moreInReview: { other: '{n} more in Review.' },
    thisProject: 'This project',
    notRead: 'Not read yet.',
    indexBuilding: 'The project index is still building.',
    sparkTitle: { other: 'Health across {n} snapshots' },
    sparkDays: { other: 'health over {n} days' },
    explaining: 'Reading your project…',
    explain: 'Explain this project',
    copyHandoff: 'Copy handoff summary',
    copyHandoffTitle: 'Copy a plain-text brief to paste to a developer or another AI',
    sinceBackup: 'Since your last backup',
    gitError: "Could not read this project's git state.",
    noChanges: 'Nothing has changed since your last backup.',
    compare: 'Compare',
    compareTitle: 'A read-only before/after against your last backup'
  },
  tile: {
    files: { other: '{n} files' },
    definitions: { other: '{n} definitions' },
    debt: { other: '{n} debt signals' },
    deps: { other: '{n} dependencies' },
    tests: { yes: 'tests: found', no: 'tests: none found', unknown: 'tests: not sure' },
    secretsUnknown: 'secrets: not checked',
    secrets: { one: '{n} secret', other: '{n} secrets' },
    health: 'health {n}/100',
    healthTitle: 'A rough score over the signals gathered so far. It cannot see what has not been checked, so it never outranks a real finding.'
  },
  checkup: { title: 'Settings checkup', needs: 'needs', unused: 'unused', hint: ' — possible match: {name}' },
  restore: {
    title: '{file} — now vs last backup',
    close: 'Close',
    restore: 'Restore to last backup',
    restoreTitle: 'Overwrite the current file with its last-backup version. This is undoable.',
    confirm: 'Replace the current file? (you can Undo it)',
    yes: 'Yes, restore',
    cancel: 'Cancel',
    notInBackup: "This file wasn't in your last backup, so there's nothing to restore it to."
  },
  map: {
    reading: "Reading this project's imports…",
    error: "Could not read this project's structure.",
    stale: 'This project changed after these were read — refresh to see them as they are now.',
    starts: 'Where this project starts',
    noEntry: 'No entry point identified.',
    noEntryDetail: 'Nothing here looked like a main, index or app entry file.',
    modules: 'Core modules',
    links: { other: '{n} links' },
    defs: { other: '{n} defs' },
    refs: { other: '{n} refs' },
    noGraph: 'No module graph yet.',
    dependsOn: 'Depends on',
    imports: { one: '{n} import', other: '{n} imports' },
    find: 'Find related files',
    findPlaceholder: 'A file (src/App.tsx) or a topic (auth)…',
    findAria: 'File or topic to find related files for',
    findButton: 'Find related',
    searching: 'Searching…',
    relevant: { one: '{n} file relevant to “{seed}” ({kind})', other: '{n} files relevant to “{seed}” ({kind})' },
    seedKind: { file: 'file', query: 'query' },
    reason: { seed: 'seed', import: 'import', importer: 'importer', symbol: 'symbol' }
  },
  drift: {
    title: 'Architecture drift',
    info: 'How the dependency graph has moved since you froze a baseline. Without a baseline there is nothing to compare against — that is not the same as no drift.',
    noBaselineHint: 'no baseline',
    setTitle: 'Freeze the current architecture as the reference point',
    set: 'Set baseline',
    reset: 'Reset baseline to now',
    none: 'No baseline yet.',
    noneDetail: 'Set one and future changes are measured from it.',
    clean: 'No drift — the architecture matches its baseline.',
    moduleAdded: '+module',
    moduleRemoved: '−module',
    depAdded: '+dep',
    depRemoved: '−dep',
    linkAdded: '+link',
    linkRemoved: '−link'
  },
  fragile: {
    title: 'Handle with care',
    info: 'Files that change often AND carry debt signals — the ones most likely to break when touched.',
    needsGit: 'Connect git history for the full picture.',
    noOverlap: 'None of your busiest files carry debt — showing the messiest instead.',
    clean: 'Your busiest files look clean.',
    tag: 'fragile',
    changes: { other: '{n} changes' },
    debt: { oversized: 'oversized', dead: 'dead', untested: 'untested', todo: 'todo' },
    fixTitle: 'Clean up {path}',
    churny: 'churny file'
  },
  tangle: {
    title: 'Tangled files',
    info: 'Files that import each other in a circle. A truncated graph can hide loops, so this says when it could not see everything.',
    none: 'No loops — nothing depends on itself in a circle.',
    nonePartial: 'No loops in the part we could read.',
    partialDetail: 'Some of this project was too large to check fully.',
    tag: 'loop'
  },
  unused: {
    title: 'Possibly unused',
    info: 'Files nothing appears to import. Read-only — this never deletes anything, and a partial graph can be wrong about it.',
    partial: 'Partial view — some of these ARE used. Always check before deleting.',
    none: 'Nothing looks obviously unused.',
    cannotJudge: 'Not enough of this project could be read to judge.',
    tag: 'review',
    nobody: 'nobody imports it',
    noImporter: 'no importer found (project too big to check fully)'
  },
  owners: {
    title: 'Who knows this code',
    info: 'Who has committed to each file, by commit count. Needs git history.',
    none: 'No authorship to show.',
    noneDetail: 'This project has no git history to read.'
  },
  across: { title: 'Across your projects', info: 'Shared dependencies and patterns across the projects you have opened recently.' },
  history: {
    title: 'History',
    sub: 'What has already happened to this project — as opposed to what it knows.',
    ai: {
      title: 'What the AI changed',
      info: 'Every file the agent wrote, with the reason it gave at the time.',
      error: 'Could not read the change ledger.',
      empty: 'The AI has not changed anything in this project yet.'
    },
    replay: {
      title: 'Development replay',
      info: "The project's story as a timeline — edits, checkpoints and agent runs, with the ones that can be rolled back marked."
    }
  },
  replay: {
    story: 'Project story ({n})',
    kind: { 'ai-edit': 'ai-edit', change: 'change', checkpoint: 'checkpoint', 'agent-run': 'agent-run' },
    status: { running: 'running', queued: 'queued', done: 'done', error: 'error', cancelled: 'cancelled', stopped: 'stopped' },
    turns: { one: '{n} turn', other: '{n} turns' },
    diff: 'Diff',
    diffTitle: 'See what this change did',
    revert: 'Revert',
    revertTitle: 'Undo this change and everything after it',
    open: 'Open',
    noText: '(no textual change)'
  },
  memory: {
    title: 'Project memory',
    items: { other: '{n} items' },
    staleCount: { other: '{n} stale' },
    about:
      "What this project knows — goals, rules, decisions, things never to do. The AI loads the relevant parts before every task, so you don't have to explain them again.",
    placeholder: 'e.g. Never change prices without an approval record',
    remember: 'Remember',
    wasEmpty: 'That memory was empty.',
    syncTitle: 'Writes ATOMIC-MEMORY.md into {path}',
    syncOn: 'ATOMIC-MEMORY.md now lives in your project — commit it and your team shares this memory.',
    syncOff: 'Studio will stop writing ATOMIC-MEMORY.md. The file already there is left alone.',
    syncBefore: 'Keep a copy in the project (',
    syncAfter: ') so it travels with your code',
    filter: 'Filter memory by kind',
    all: 'All',
    empty: 'Nothing remembered yet.',
    emptyKind: 'Nothing of that kind yet.',
    byAi: 'AI',
    byAiTitle: 'Written by the AI while it worked',
    always: 'always sent',
    gone: 'a file this mentions is gone',
    pin: 'Pin',
    pinTitle: 'Always send this to the AI',
    unpin: 'Unpin',
    unpinTitle: 'Stop always sending this',
    forget: 'Forget',
    forgetTitle: 'Forget this',
    whatLoads: 'What would the AI load?',
    taskPlaceholder: 'Type a task, e.g. add a discount field to checkout',
    preview: 'Preview',
    previewEmpty: 'Nothing would be loaded for that task.',
    omitted: { other: "{n} more didn't fit — memory is capped on purpose so it can never bloat the AI's context." },
    kind: {
      goal: 'Goal',
      forbidden: 'Never do this',
      'business-rule': 'Business rule',
      decision: 'Decision',
      convention: 'Convention',
      'design-rule': 'Design rule',
      file: 'Important file',
      bug: 'Known bug',
      debt: 'Tech debt',
      pending: 'Pending work',
      preference: 'Preference',
      idea: 'Idea',
      'ai-decision': 'AI decision'
    }
  }
} as const
