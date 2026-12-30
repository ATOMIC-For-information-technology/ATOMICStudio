import { shellEn } from './parts/shell.en'
import { insightEn } from './parts/insight.en'
import { reviewEn } from './parts/review.en'
import { settingsEn } from './parts/settings.en'
import { scmEn } from './parts/scm.en'
import { toolsEn } from './parts/tools.en'
import { menuEn } from './parts/menu.en'

export const en = {
  common: {
    language: 'Language',
    english: 'English',
    arabic: 'العربية',
    today: 'Today',
    yesterday: 'Yesterday'
  },
  welcome: {
    title: 'ATOMIC Studio',
    subtitle: 'An IDE where the agent can read, run and edit your project — and undo the whole run in one click.',
    cards: {
      openProject: {
        title: 'Open a project',
        desc: 'Point Studio at a folder already on this computer.'
      },
      newProject: {
        title: 'Start something new',
        desc: 'Scaffold an empty project, then describe what you want built.'
      },
      connectWorkspace: {
        title: 'Connect to a workspace',
        desc: 'Edit a folder on a server over SSH, or an ATOMIC workspace.'
      }
    },
    clone: {
      prompt: 'Have a repository URL?',
      action: 'Clone a repository…'
    },
    recent: {
      title: 'Recent',
      emptyTitle: 'Nothing here yet',
      emptySub: 'Folders you open appear here, most recent first.'
    },
    footer: {
      commandPalette: 'Everything else lives in the command palette.'
    }
  },
  /* The editor area with a project open and no file in it (EditorEmptyState.tsx). */
  editorEmpty: {
    regionLabel: 'Editor',
    openAgent: 'Open Agent Chat',
    showCommands: 'Show All Commands',
    toggleTerminal: 'Toggle Terminal',
    terminalNeedsProject: 'Open a project first — a terminal needs a folder to run in'
  },
  /*
   * Counted nouns. A group with an `other` entry is a PLURAL group: the screens ask for it with a
   * number (`tn('count.files', 3)`) and the right form is chosen for the language — English has two
   * forms, Arabic has up to six, so the Arabic dictionary may carry `two`, `few` and `many` as well.
   */
  count: {
    files: { one: '{n} file', other: '{n} files' }
  },
  /* The title bar (App.tsx). `labels` mirrors shared/mode.ts, which the menu also reads. */
  topBar: {
    noProject: 'No project open',
    openProject: 'Open project…',
    startPreviewTitle: 'Start the live preview',
    stopPreviewTitle: 'Stop the live preview',
    nothingToUndo: 'Nothing to undo yet',
    showSidebar: 'Show the sidebar',
    hideSidebar: 'Hide the sidebar',
    withShortcut: '{label} ({keys})',
    builderToolsTitle: 'Health and history for this project',
    showNamed: 'Show {name}',
    hideNamed: 'Hide {name}',
    settings: 'Settings',
    labels: {
      builder: { tools: 'Project', runPreview: 'Preview my app', stopPreview: 'Stop preview', undo: 'Undo last change' },
      developer: { tools: 'Tools', runPreview: 'Run preview', stopPreview: 'Stop preview', undo: 'Undo' }
    }
  },
  /* The strip along the bottom of the window (App.tsx). */
  statusBar: {
    preview: {
      running: 'Preview: Running · {url}',
      starting: 'Preview: Starting…',
      errorDetails: 'Preview: Error — click for details',
      error: 'Preview: Error',
      stopped: 'Preview: Stopped',
      title: 'Open the activity log'
    },
    ai: {
      label: 'AI: {name}',
      title: 'Change the AI model'
    },
    agent: {
      working: 'Agent: working…',
      queued: ' (+{n} queued)',
      title: 'The agent keeps working even with its panel closed'
    },
    spend: {
      label: 'AI spend: {requests} req · ~{tokens}k tok',
      cap: ' / {cap}k',
      titleRequests: '{n} AI requests this session',
      titleCap: ' · cap ~{n} tokens',
      titleNoCap: ' · no cap set',
      titleLast: ' · last: {model}'
    },
    mode: {
      builder: 'Builder mode',
      developer: 'Developer mode',
      builderTitle: 'Builder mode — no code on screen. Click for Developer mode (editor, files, terminal, git).',
      developerTitle: 'Developer mode — the full IDE. Click for Builder mode (chat and preview only).'
    },
    companyConnected: 'Company server: Connected',
    companyTitle: 'Company server connection',
    managed: 'Managed by your company',
    managedTitle: 'An enterprise policy file controls AI providers and export rules on this machine',
    airGapped: 'Air-gapped',
    onlineAi: 'Online AI',
    airGappedTitle: 'Air-Gapped: only the local model runs; outbound AI is blocked. Click to turn off.',
    onlineAiTitle: 'Click to air-gap: block all outbound AI and use the local model only.'
  },
  /* The one-time "which mode?" line, and the note shown right after a switch (mirrors shared/mode.ts). */
  modeInvite: {
    newHere: 'New here?',
    builderTagline: 'Describe what you want and watch it happen. You never have to look at code.',
    switchBack: 'You can switch back any time.',
    tryBuilder: 'Try Builder mode',
    keepDeveloper: 'Keep Developer mode'
  },
  toasts: {
    modeBuilder: 'Builder mode: the code editor, files and terminal are hidden. Your work is untouched — switch back any time.',
    modeDeveloper: 'Developer mode: the editor, files, terminal and git tools are back.',
    unsavedCarryOver: {
      one: '1 file with unsaved typing stayed open — switch back to Developer mode to save it.',
      other: '{n} files with unsaved typing stayed open — switch back to Developer mode to save them.'
    },
    reverted: 'Reverted the last change.'
  },
  /* The agent dock (AgentPanel.tsx and components/agent-panel). */
  agent: {
    title: 'Agent',
    untitled: 'Untitled',
    status: {
      running: 'Running',
      ready: 'Ready',
      title: 'Agent status: {status}'
    },
    mode: {
      plan: {
        label: 'plan mode on',
        hint: 'Reads, searches and proposes. Cannot write files, and cannot spend on image generation.'
      },
      build: {
        label: 'accept edits on',
        hint: 'Edits are written to disk as the agent works. A restore point is taken before the run, so the whole run undoes in one click.'
      },
      switchTitle: '{hint}\n\nClick to switch to: {next}',
      aria: 'Mode: {current}. Activate to switch to {next}.'
    },
    newChat: '＋ New',
    newChatTitle: 'Start a new chat',
    relay: {
      label: 'Relay',
      title: 'When this run finishes, hand its result to a second provider as context — not simultaneous, one after the other',
      providerTitle: 'Hand off using this provider',
      handedOff: 'Handed off to {provider}…'
    },
    input: {
      placeholder: 'Describe what to build…',
      start: 'Start',
      queue: 'Queue',
      stop: 'Stop',
      stopTitle: 'Stop the current run'
    },
    toast: {
      queued: 'Queued — this runs when the current task finishes',
      couldNotStart: 'Could not start the agent',
      applyFailed: 'Apply failed',
      syntaxFailed: 'Syntax check failed',
      rolledBack: 'Rolled the run back — {n} file(s) restored.'
    },
    compact: {
      tasks: { one: '{n} task', other: '{n} tasks' },
      filesToReview: { one: '{n} file to review', other: '{n} files to review' },
      steps: { one: '{n} step', other: '{n} steps' },
      artifacts: { one: '{n} artifact', other: '{n} artifacts' },
      nothing: 'Nothing to review yet',
      show: 'Show'
    },
    sections: {
      timeline: {
        title: 'Execution Timeline',
        info: 'Every tool call this run made, in order. Repeats collapse, so four reads read as one row with a count.'
      },
      activity: {
        title: 'Activity',
        info: 'What actually landed on disk: one row per edit, plus the syntax check that ran after it.'
      },
      context: {
        title: 'Context',
        info: 'Where the agent is working right now — the folder, the current file, and how many files depend on it.'
      },
      artifacts: {
        title: 'Artifacts',
        info: 'Long explanations lifted out of the chat as cards, plus a summary of the files changed this session.'
      },
      chat: {
        title: 'Chat',
        info: 'The conversation itself — what you asked, and what it said back.'
      },
      diff: {
        title: 'Diff Preview',
        info: 'The code changes, with Apply and Reject. The chips on each row are the guardrails: confidence, blast radius, blind edit, and any secret held back.',
        stagedHint: '{n} staged'
      },
      health: {
        title: 'Workspace Health',
        info: 'Live status of the checks, the agent, the preview server and git — what to know before you ship.'
      }
    },
    hero: {
      idle: 'No active mission — describe what you want built below.',
      kicker: 'Mission',
      filesTitle: 'Files changed this session (staged + applied)',
      confidence: 'conf {n}%',
      confidenceTitle: 'Mean confidence across staged + applied edits',
      progressUnknown: 'Working — time remaining unknown'
    },
    phase: {
      Idle: 'Idle',
      Planning: 'Planning',
      Working: 'Working',
      Building: 'Building',
      Verifying: 'Verifying',
      Done: 'Done'
    },
    attention: {
      review: { one: '{n} change awaiting review', other: '{n} changes awaiting review' },
      secret: 'Secret held back',
      blocked: 'Command blocked',
      failed: 'Check failed',
      action: 'Review'
    },
    context: {
      empty: 'Working context appears here once a file is touched.',
      workspace: 'Workspace',
      folder: 'Folder',
      file: 'File',
      dependedOnBy: 'Depended on by'
    },
    receipt: {
      artifactTitle: 'Build receipt',
      artifactSummary: '{files} · {passed}/{ran} checks · ~{tokens} tokens',
      checksFailed: 'Checks failed',
      checksPassed: 'Checks passed',
      done: 'Done',
      shotAlt: 'The preview after the agent used the app',
      filesTitle: 'Files this run changed on disk',
      bytesTitle: 'Total size change of those files',
      checksTitle: 'Syntax checks that ran after each edit',
      checks: '{passed}/{ran} checks',
      noChecks: 'no checks',
      durationTitle: 'Wall-clock time from start to done',
      requests: { one: '{n} model request', other: '{n} model requests' },
      tokens: '~{n} tokens',
      readFirst: '{n}% read-first',
      readFirstTitle: 'How many of the files it changed it had actually read first',
      undoTitle: 'Put every file back to how it was before this run',
      rollingBack: 'Rolling back…',
      undo: 'Undo this whole run',
      nothingToUndo: 'Nothing to undo — this run only proposed changes.'
    },
    artifacts: {
      empty: 'Reports and plans the agent produces will appear here as cards.',
      close: 'Close',
      openTitle: 'Open {title}',
      open: 'Open ›',
      filesChanged: 'Files changed',
      filesApplied: { one: '{n} file applied this session', other: '{n} files applied this session' },
      verified: 'verified',
      checkFailed: 'check failed: {error}',
      syntaxFailed: 'syntax check failed',
      unchecked: 'unchecked'
    },
    timeline: {
      empty: 'Execution steps will appear here as the agent works.',
      earlier: '{n} earlier steps',
      hideEarlier: 'Hide {n} earlier steps',
      step: {
        list_files: 'Indexed repository',
        read_file: 'Read {target}',
        search_files: 'Searched “{target}”',
        run_command: 'Ran {target}',
        write_file: 'Wrote {target}',
        apply_staged: 'Applied {target}',
        run_preview: 'Started preview'
      },
      repeated: {
        read_file: { other: 'Read {n} times' },
        search_files: { other: 'Searched {n} times' },
        run_command: { other: 'Ran {n} times' },
        write_file: { other: 'Wrote {n} times' },
        apply_staged: { other: 'Applied {n} times' },
        run_preview: { other: 'Started preview {n} times' },
        unknown: { other: '{tool} {n} times' }
      },
      tool: 'Tool',
      target: 'Target',
      result: 'Result',
      running: 'Running…',
      succeeded: 'Succeeded',
      failed: 'Failed'
    },
    chat: {
      empty: "Ask for a change and the assistant's explanation will appear here.",
      blocked: " — blocked: the agent can't run shell commands here."
    },
    activity: {
      empty: 'Achievements will appear here as changes land.',
      added: 'Added {path}',
      updated: 'Updated {path}',
      verifyPassed: 'Verify passed',
      verifyFailed: 'Verify failed — {error}',
      checkFailed: 'check failed'
    },
    health: {
      verify: 'Verify',
      agent: 'Agent',
      queue: 'Queue',
      preview: 'Preview',
      git: 'Git',
      warnings: 'Warnings',
      noChecks: 'No checks yet',
      passed: 'Passed',
      failed: 'Failed',
      running: 'Running',
      idle: 'Idle',
      waiting: '{n} waiting',
      unknown: 'Unknown',
      starting: 'Starting',
      error: 'Error',
      stopped: 'Stopped',
      gitChanged: '{branch} · {n} changed',
      toReview: '{n} to review'
    },
    diff: {
      empty: 'No changes yet — diffs will appear here once the agent edits files.',
      proposed: 'Proposed changes ({n})',
      applyAll: 'Apply all',
      rejectAll: 'Reject all',
      apply: 'Apply',
      reject: 'Reject',
      recentlyApplied: 'Recently applied ({n})',
      verified: '{n}% verified',
      checkFailed: '{n}% check failed',
      unchecked: '{n}% unchecked'
    },
    /* The guardrail chips on each change. */
    safety: {
      blind: "didn't read first",
      secret: 'possible secret — held for review',
      secretAria: 'possible secret — held for review — {message}',
      entryPoint: 'entry point',
      relyOnIt: '{n} rely on it',
      dependents: { one: '1 file depends on it', other: '{n} files depend on it' },
      lowImpact: 'low impact',
      newFile: 'new file',
      readFirst: 'read first',
      surgical: 'surgical change',
      sweeping: 'sweeping change',
      existingFile: 'existing file'
    }
  },
  /* Sidebar, tabs, preview, History — parts/shell.en.ts */
  shell: shellEn,
  /* Insight: overview, code map, memory — parts/insight.en.ts */
  insight: insightEn,
  /* Insight: checks, publish, app size — parts/review.en.ts */
  review: reviewEn,
  settings: settingsEn,
  scm: scmEn,
  tools: toolsEn,
  menu: menuEn
} as const

export type TranslationSchema = typeof en
export type Locale = 'en' | 'ar'
export type Direction = 'ltr' | 'rtl'
