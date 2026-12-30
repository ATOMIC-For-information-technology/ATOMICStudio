/* Settings, sign-in, connectors, themes. A group with an `other` entry is a plural group (see en.ts). */
export const settingsEn = {
  title: 'Settings',
  tabs: {
    mode: 'Mode',
    ai: 'AI',
    keys: 'API Keys',
    company: 'Company',
    git: 'Git server',
    editor: 'Editor',
    extensions: 'Extensions',
    about: 'About'
  },
  save: 'Save',
  cancel: 'Cancel',
  copy: 'Copy',

  /* Builder / Developer (shared/mode.ts keeps the same English for callers that pass no language). */
  mode: {
    intro:
      'Two ways to use Studio, same engine underneath. Everything you build is saved, undoable and recoverable in both — only what is on screen changes.',
    current: 'Current',
    builder: {
      title: 'Builder',
      tagline: 'Describe what you want and watch it happen. You never have to look at code.',
      b1: 'Chat with the AI, live preview, and one-click undo',
      b2: 'No code editor, file tree, terminal or git',
      b3: 'Everything you build is still saved and still recoverable'
    },
    developer: {
      title: 'Developer',
      tagline: 'The full IDE: editor, files, terminal, git and every shortcut.',
      b1: 'Code editor, file tree, search, terminal, GitHub and workspaces',
      b2: 'The complete Insight report, including architecture and design',
      b3: 'Everything Builder Mode has, plus the machinery'
    }
  },

  /* Only the providers whose name carries a word to translate; the rest are brand names. */
  providers: {
    atomic: 'ATOMIC AI Hub (free Groq)',
    groq: 'Groq (fast)',
    ollama: 'Local (Ollama)',
    opencode: 'OpenCode Zen (free)'
  },

  ai: {
    model: 'AI model',
    override: 'Model override',
    reachZen: 'Reach OpenCode Zen',
    defaultOption: 'Default ({model})',
    free: 'Free',
    paid: 'Paid — needs a key',
    otherModel: 'Other… (type a model id)',
    defaultHint: 'default: {model}',
    backToList: 'Back to list',
    keyPlaceholder: '{provider} API key',
    saveKey: 'Save key',
    keySaved: 'Key saved — manage all keys in the API Keys tab.',
    local: 'Local model — no key needed, and nothing leaves this machine.',
    autocomplete: 'Autocomplete while typing (press Tab to accept)',
    cap: 'AI budget cap (thousands of tokens per session — blank = no cap)',
    example: 'e.g. {n}',
    capNote:
      "Zero-Surprise Billing: the AI pauses at your cap instead of running past it. On ATOMIC Cloud everything is $9/mo flat — the AI's own retries never cost extra.",
    mediaCap: 'Image & video budget (US$ per session — blank = no cap)',
    mediaNote:
      'Photos and video are generated on your own OpenAI / Google / Replicate / fal.ai / Stability account and billed there — ATOMIC Studio adds nothing to the price. Add those keys under “API keys”.'
  },

  /* Ollama and the models on this machine. */
  local: {
    stopped: 'Ollama is installed but not running.',
    stoppedNote: 'On-device models need its server up. Studio can start it for you.',
    didNotStart: 'Ollama did not come up. Try running "ollama serve" in the Terminal tab.',
    starting: 'Starting…',
    start: 'Start Ollama',
    missing: "Ollama isn't installed yet.",
    missingNote:
      "It's the free program that runs AI models on your own machine — Studio never installs it for you. Paste this in a terminal, then reopen this tab:",
    downloadPage: 'Download page',
    heading: 'On-device models',
    ram: ' · this machine has {n} GB RAM',
    installed: 'installed',
    cancelled: 'cancelled',
    tight: 'tight on RAM',
    tightTitle: 'Wants about {needs} GB; this machine has {has} GB',
    pullTitle: 'Download this model now',
    notDetected: 'Ollama not detected',
    pulling: 'Pulling…',
    pull: 'Pull',
    stopTitle: 'Stop this download',
    copyPull: 'Copy pull',
    also: 'Also installed on this machine',
    use: 'Use',
    useTitle: 'Use this model',
    /* What each suggested model is good for (main/models.ts). */
    purpose: {
      qwen: 'Coding — the default local model',
      llama: 'General-purpose assistant',
      deepseek: 'Larger coding model',
      phi: 'Small & fast, low-RAM machines',
      mistral: 'Balanced general model',
      nomic: 'Embeddings / local search'
    }
  },

  keys: {
    intro: "All keys are stored encrypted in your Mac's keychain — never in files, never synced.",
    replace: 'saved — paste to replace',
    placeholder: 'API key',
    services: 'Services',
    notSaved: 'Studio could not save that key.',
    hint: {
      github: 'personal access token (repo scope) — only for the GitHub forge; a self-hosted ATOMIC server uses your SSH key instead',
      atomicCloud: 'workspace access key from your subscription',
      media: 'API key for image/video generation — billed to your own {name} account'
    }
  },

  git: {
    /* introBefore + bold introName + introAfter = one sentence. */
    introBefore: 'Where ',
    introName: 'Publish this folder',
    introAfter: ' puts new repositories. Your SSH key is the only credential — Studio never reads or sends it.',
    managed: 'Your organisation manages this setting.',
    host: 'Server address',
    user: 'SSH user',
    root: 'Repository folder',
    port: 'Port',
    testing: 'Testing…',
    test: 'Test connection',
    saved: 'Git server saved.',
    notSaved: 'Could not save.'
  },

  editor: {
    fontSize: 'Font size',
    tabSize: 'Tab size',
    wrap: 'Wrap long lines',
    minimap: 'Show code minimap',
    editWithAi: 'Edit with AI…'
  },

  about: {
    blurb:
      'The AI IDE for non-coders — click-to-edit live previews, a diff-approved AI agent, session-wide undo, and two-tier Workspaces (your server free · ATOMIC Cloud $9/mo flat).',
    shortcuts: 'Shortcuts: {edit} edit selection · Tab accept suggestion · {save} save · {commands} commands · {window} new window'
  },

  signin: {
    checking: 'Checking…',
    intro:
      'Your company runs its own sign-in. Studio never sees your password — you finish in your own browser, and this machine keeps a pass that expires.',
    signedIn: 'Signed in',
    signedInAs: 'Signed in as {name}.',
    signedOut: 'Signed out of the company server.',
    signOut: 'Sign out',
    expires: 'Your access pass expires at {time}. Studio renews it quietly while you work.',
    enterCode: 'Enter this code in the browser window that just opened:',
    codeAria: 'Your sign-in code',
    waiting: ' — waiting for you to finish…',
    openAgain: 'Open the page again',
    notSignedIn: 'Not signed in',
    needed: 'You need to sign in to open company projects.',
    signingIn: 'Signing in…',
    signIn: 'Sign in',
    notStarted: 'Sign-in could not be started.',
    notCompleted: 'Sign-in did not complete.'
  },

  /* Company roles (shared/roles.ts keeps the same English for callers that pass no language). */
  roles: {
    admin: {
      title: 'Admin',
      tagline: 'Manages people, repositories and company policy.',
      b1: 'Adds and removes team members',
      b2: 'Reads the audit trail',
      b3: 'Sets company policy'
    },
    manager: {
      title: 'Manager',
      tagline: 'Sees every project and its reports, and does not push code.',
      b1: 'Sees all repositories',
      b2: 'Reads reports and the audit trail',
      b3: 'Cannot push code'
    },
    lead: {
      title: 'Lead',
      tagline: 'Approves merges, protects branches and releases to production.',
      b1: 'Approves merges into main',
      b2: 'Manages members on their own projects',
      b3: 'Triggers deployments'
    },
    dev: {
      title: 'Developer',
      tagline: 'Writes code in the projects they are a member of.',
      b1: 'Creates and pushes their own repositories',
      b2: 'Cannot push straight to main',
      b3: 'Uses the AI agent'
    }
  },

  connectors: {
    airGapped: 'Air-Gapped Mode is on, so connectors are disabled and nothing is downloaded. Turn it off to use them.',
    heading: 'Connectors',
    intro:
      'A connector gives the AI extra tools — your database, GitHub, a design file. Each tool is approved by you one at a time, and the AI can only use the ones you approved.',
    empty: 'Nothing installed yet.',
    running: 'running',
    stopped: 'stopped',
    enable: 'Enable',
    disable: 'Disable',
    remove: 'Remove',
    removeNamed: 'Remove {name}',
    removed: 'Removed {name}.',
    notRemoved: 'Could not remove it.',
    heldBack: 'On, but held back by Air-Gapped Mode.',
    noToolDescription: 'no description provided',
    noTools: 'This connector started but offered no tools.',
    notStarted: 'Could not start {name}.',
    started: {
      one: '{name} started — {n} tools found. Approve the ones you want the AI to use.',
      other: '{name} started — {n} tools found. Approve the ones you want the AI to use.'
    },
    install: 'Install',
    installing: 'Installing…',
    fromFolder: 'Install from folder…',
    fromGithub: 'Install from GitHub',
    installedNamed: 'Installed {name}. It stays off until you turn it on.',
    confirmTitle: "This runs someone else's code on your computer.",
    confirmBody:
      '{url} will be downloaded and can read and change your files, exactly like any program you install. Only continue if you trust whoever wrote it.',
    confirmYes: 'I trust it — install',
    marketplace: 'Marketplace',
    marketplaceNote:
      'A short list ATOMIC checks and publishes — not an open store. Anything else you install comes from a folder or a GitHub link above.',
    loading: 'Loading…',
    refresh: 'Refresh list',
    browse: 'Browse',
    noRegistry: 'Could not reach the registry.',
    listEmpty: 'The list is empty right now.',
    installedBadge: 'installed',
    installedHeading: 'Installed',
    noDescription: 'no description',
    uninstall: 'Uninstall',
    kind: { mcp: 'mcp', addon: 'addon' }
  },

  theme: {
    aria: 'Colour theme',
    title: 'Colour Theme',
    placeholder: 'Select colour theme (Up/Down to preview)',
    listAria: 'Colour themes',
    kind: { dark: 'Dark', light: 'Light', hcDark: 'High Contrast Dark', hcLight: 'High Contrast Light' },
    install: 'Install a colour theme from a file…',
    installNote: 'VS Code .json colour themes — colours only, nothing in one runs',
    choosing: 'Choosing a file…',
    current: 'current',
    remove: 'Remove {name}',
    noMatch: 'No theme matches “{query}”.',
    preview: 'preview',
    apply: 'apply',
    keep: 'keep {name}',
    installed: 'Installed and applied "{name}".',
    removed: 'Removed "{name}".',
    notRemoved: 'Could not remove that theme.'
  },

  /* The main process's own sentences for these screens (it sends the English and one of these codes). */
  err: {
    vaultLocked:
      'Your saved keys exist but this Mac will not unlock them, so saving now would erase the others. This usually means the app was moved or renamed, or the login keychain is locked. Unlock your keychain and restart Studio — or delete atomic-studio-keys.bin from the app data folder to start the key list fresh.',
    keyNotSaved: 'Studio could not save the key: {reason}',
    zen: 'OpenCode Zen returned {status}',
    airGap: 'Air-Gapped Mode is on — connectors are disabled.',
    noConnector: 'No connector "{id}".',
    noConnectors: 'Connectors unavailable: {reason}',
    notSetUp: 'This copy of Studio is not set up to sign in to a company server.',
    noSignInService: 'Studio could not reach the company sign-in service: {reason}',
    noSignInServicePlain: 'Studio could not reach the company sign-in service.',
    lostSignInService: 'Studio lost contact with the company sign-in service: {reason}',
    startFirst: 'Start the sign-in first.',
    signInCancelled: 'Sign-in was cancelled.',
    codeExpired: 'The sign-in code expired. Start again.',
    signInRefused: 'Sign-in was refused. Check with your administrator that you have access.',
    serviceRefused: 'The company sign-in service refused: {reason}',
    noIdentity: 'The company sign-in service did not return an identity.',
    noTeam: 'You signed in, but your account is not assigned to a team in Studio. Ask your administrator to add you.',
    notRemembered: 'Signed in, but Studio could not remember it for next time.',
    noCertificate: 'Signed in, but no access certificate was issued: {reason}',
    idpAnswered: 'the identity provider answered {status}',
    idpDiscovery: 'the identity provider answered {status} to a discovery request',
    idpIncomplete: 'the identity provider returned an incomplete sign-in request',
    idpNoDevice: 'the identity provider does not advertise device-code sign-in',
    noServer: 'No company server is configured.',
    notSignedIn: 'You are not signed in to the company server.',
    noPublicKey: 'Studio could not find your SSH public key at {path}. Create one with: ssh-keygen -t ed25519',
    certRefused: 'The company server refused to issue a certificate ({status}).',
    certEmpty: 'The company server returned an empty certificate.',
    noCompanyServer: 'Studio could not reach the company server: {reason}',
    themeNotJson: 'That file is not valid JSON: {reason}',
    themeNotObject: 'That file is not a JSON object.',
    themeInclude:
      'That theme file only points at another theme (an "include" chain), which this cannot follow. Import the file it points to instead.',
    themeNoColours: 'That JSON has no "colors" or "tokenColors" — it does not look like a VS Code colour theme.',
    themeNot: 'That file is not a colour theme.',
    themeSameId: '"{name}" has the same id as a built-in theme. Rename it and try again.',
    themeNotSaved: 'Could not save the theme: {reason}',
    themeBuiltIn: 'Built-in themes cannot be removed.',
    themeFromExtension: 'That theme came from an extension — uninstall the extension to remove it.',
    themeNotRemoved: 'Could not remove the theme: {reason}'
  }
}
