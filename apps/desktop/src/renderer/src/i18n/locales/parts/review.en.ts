/**
 * The wording of the project review, "Publish my app", "App size" and the safety notes on a change.
 *
 * Most of these sentences are BUILT outside the window (shared/publish.ts, shared/runbook.ts and the
 * scanners in main), which look them up here by name: see shared/say.ts. A group with an `other`
 * entry is a plural group, chosen by the blank called `n`.
 */
export const reviewEn = {
  title: 'Project review',
  introDone: 'Each check reports only what it read. Nothing here is assumed.',
  introNone: 'Nothing has been checked yet — these all start from “not checked”, which is not the same as “passed”.',
  compliance: 'Compliance report',
  complianceTitle: 'Save a shareable report (security + changes + audit)',
  runAll: 'Run project review',
  running: 'Reviewing…',
  openFile: 'Open file',
  generateTests: 'Generate tests',
  fixWithAi: 'Fix with AI',
  cleanUp: 'Clean up {file}',
  noDebt: 'No debt signals in what was read.',
  bestGuess: 'best guess',
  bestGuessTitle: 'Studio worked this out from the files it could see — it is not confirmed. Check the README before relying on it.',
  copyCommand: 'Copy command',
  copyTitle: 'Copy: {command}',
  copyGuessTitle: 'Copy (best guess — check the README first): {command}',
  notChecked: 'Not checked',
  couldNotCheck: 'Could not check',
  checkAgain: 'Check again',
  severity: { critical: 'critical', high: 'high', medium: 'medium', low: 'low' },
  stepKind: { install: 'install', env: 'env', db: 'db', start: 'start' },
  debtKind: { oversized: 'oversized', dead: 'dead', untested: 'untested', todo: 'todo' },
  debt: {
    oversized: { other: '{n} top-level definitions — consider splitting' },
    dead: 'no exports and no imports — possibly unused',
    untested: 'no test files found in the project',
    todo: { one: '{n} TODO/FIXME marker', other: '{n} TODO/FIXME markers' }
  },
  tests: {
    pickSource: 'Pick a source file (not a test) to generate a test for.',
    tooLarge: 'That file is too large to scaffold a test for.',
    unreadable: 'Could not read that source file.',
    exists: 'A test for this file already exists — open it instead of overwriting.'
  },
  licenses: {
    unknown: 'Licenses not checked.',
    notInstalled: 'Licenses not checked (packages not installed yet)',
    checked: { one: 'Licenses checked: {n} package', other: 'Licenses checked: {n} packages' }
  },
  security: {
    rule: {
      'aws-key': 'An AWS access key is written in the code — move it to a secret and rotate this key.',
      'private-key': 'A private key is committed in the project — remove it and generate a new one.',
      'google-key': 'A Google API key is hardcoded — move it to a secret.',
      'openai-key': 'An OpenAI-style API key is hardcoded — move it to a secret and rotate it.',
      'slack-token': 'A Slack token is hardcoded — move it to a secret.',
      'generic-secret': 'A password or secret looks hardcoded here — use a workspace secret instead.',
      jwt: 'A token (JWT) is written into the code — it should not be committed.'
    },
    envFile: 'A .env file with secrets is in the project — make sure it is never uploaded (add it to .gitignore).',
    leak: '{file} would be uploaded to GitHub if you pushed — move it out of the project or add it to .gitignore.',
    junkLibraries: 'The {dir} folder (installed libraries) is not in .gitignore, so it would be uploaded to GitHub if you pushed — add "{line}" to .gitignore.',
    junkCache: 'The {dir} folder (a cache your computer rebuilds) is not in .gitignore, so it would be uploaded to GitHub if you pushed — add "{line}" to .gitignore.',
    junkBuild: 'The {dir} folder (generated build output) is not in .gitignore, so it would be uploaded to GitHub if you pushed — add "{line}" to .gitignore.',
    junkMore: {
      one: '{n} more generated folder like this would also be uploaded — adding the folder names to .gitignore covers them all.',
      other: '{n} more generated folders like this would also be uploaded — adding the folder names to .gitignore covers them all.'
    },
    dsStore: {
      one: '{n} .DS_Store file (Mac folder-view settings) would be uploaded to GitHub if you pushed — add ".DS_Store" to .gitignore.',
      other: '{n} .DS_Store files (Mac folder-view settings) would be uploaded to GitHub if you pushed — add ".DS_Store" to .gitignore.'
    },
    logs: {
      one: '{n} log file (run output, which can contain private details) would be uploaded to GitHub if you pushed — add "*.log" to .gitignore.',
      other: '{n} log files (run output, which can contain private details) would be uploaded to GitHub if you pushed — add "*.log" to .gitignore.'
    },
    verdict: {
      clean: 'Looks safe to ship — no hardcoded secrets or private keys found.',
      cleanPart: 'No hardcoded secrets or private keys found in the part of the project I could read.',
      critical: {
        one: 'Do NOT ship yet — {n} thing to fix, including a critical secret leak.',
        other: 'Do NOT ship yet — {n} things to fix, including a critical secret leak.'
      },
      fix: { one: 'Fix {n} thing before you go live.', other: 'Fix {n} things before you go live.' },
      tidy: {
        one: '{n} tidy-up note below (not a security problem).',
        other: '{n} tidy-up notes below (not a security problem).'
      }
    }
  },
  dependency: {
    noLockfile: 'No lockfile (package-lock.json / yarn.lock / pnpm-lock.yaml) — installs may not be reproducible. Commit a lockfile.',
    anyVersion: '"{name}" can install ANY version ({range}) — pin it to a version so an install can\'t silently change it.',
    noVersion: '"{name}" can install ANY version (no version) — pin it to a version so an install can\'t silently change it.',
    range: '"{name}" uses a range ({range}) and there\'s no lockfile — the installed version can drift. Add a lockfile or pin it.',
    duplicate: '"{name}" is listed in both dependencies and devDependencies — keep it in one place.',
    unused: '"{name}" is installed but never imported in your code — you may not need it.',
    phantom: '"{name}" is imported in your code but not listed in package.json — add it so installs include it.',
    typo: '"{name}" looks like a typo of "{real}" — did you mean "{real}"? Double-check the spelling.',
    heavyMoment: '"{name}" is a large library — if you only need a little of it, dayjs or date-fns is lighter.',
    heavyLodash: '"{name}" is a large library — if you only need a little of it, lodash-es or the specific lodash function you need is lighter.',
    overlapDates: '{names} both do the same job (a date library) — you probably only need one.',
    overlapHttp: '{names} both do the same job (a HTTP client) — you probably only need one.',
    overlapIds: '{names} both do the same job (a unique-id library) — you probably only need one.',
    unlicensed: '"{name}" is marked UNLICENSED — its author has not stated that others may reuse it. Check its terms before you ship it.',
    noLicense: '"{name}" does not state a license — it\'s unclear what you\'re allowed to do with it. Check its terms before you ship it.',
    strongLicense: '"{name}" says its license is {license} — it has sharing conditions (you may be asked to share your own source code); check before selling a closed product.',
    weakLicense: '"{name}" says its license is {license} — it has sharing conditions (usually only for changes made to that package); check before selling a closed product.',
    verdict: {
      noManifest: 'No package.json here — nothing to audit.',
      ok: 'Dependencies look healthy.',
      check: { one: '{n} thing to check.', other: '{n} things to check.' },
      breaking: { one: '{n} thing to check — {high} that could break an install.', other: '{n} things to check — {high} that could break an install.' }
    }
  },
  design: {
    hardcoded: { other: '{n} hardcoded colors' },
    nearPairs: { one: '{n} near-duplicate color pair', other: '{n} near-duplicate color pairs' },
    spacing: { other: '{n} distinct spacing values' },
    verdict: {
      none: 'No style files found to review.',
      ok: 'Consistent — {colors} colors, {tokens} token uses, tidy scale.',
      tighter: 'Design could be tighter: {problems}.'
    },
    tileHardcoded: '{n} hardcoded',
    tileTokens: '{n} token uses',
    tileSpacing: '{n} spacing values',
    tileFonts: '{n} font sizes',
    token: ' · token',
    nearDup: 'near-dup'
  },
  tokens: {
    intro: 'Suggested tokens ({n}) — adopt these to stop hardcoding colors:',
    extract: 'Extract tokens',
    extractTitle: 'Copy the :root tokens block',
    preview: 'Preview apply',
    previewTitle: 'Preview which files would change',
    none: 'No hardcoded hex colors to replace in the stylesheets.',
    previewHead: 'Preview — {files}, {replacements}',
    replacements: { one: '{n} replacement', other: '{n} replacements' },
    diff: 'Diff',
    target: 'Add :root block to:',
    newFile: '{file} (new file)',
    cancel: 'Cancel',
    apply: 'Apply tokens',
    applyTitle: 'Rewrite the opted-in files (one-click undo)',
    applied: { one: 'Applied to {n} file — undo in one click.', other: 'Applied to {n} files — undo in one click.' },
    failed: 'Apply failed: {error}',
    unknownError: 'unknown error'
  },
  crossRepo: {
    intro: 'Owners + churn across your recent projects (not just this one):',
    run: 'Across your projects',
    none: 'No git projects in your recents to aggregate yet.',
    head: 'Across {projects} — {people}',
    projects: { one: '{n} project', other: '{n} projects' },
    people: { one: '{n} person', other: '{n} people' },
    commits: { other: '{n} commits' },
    repos: { one: '{n} repo', other: '{n} repos' },
    lines: { other: '{n} lines churned' },
    hotspots: 'Churn hotspots'
  },
  ready: { notReady: 'Not ready.', retry: 'Retry' },
  blast: {
    unknown: 'New or not-yet-indexed file — blast radius unknown. Nothing depends on it yet.',
    entry: 'This is an entry point — the app starts here, so a break is felt everywhere. Review carefully.',
    high: { other: '{n} parts of your app rely on this file — if it breaks, they break too. Review carefully.' },
    medium: { one: '{n} file import this — a few things depend on it.', other: '{n} files import this — a few things depend on it.' },
    partial: 'This project is large, so its dependency map is incomplete — the true blast radius may be higher. Review carefully.',
    low: 'Few or no other files depend on this — low blast radius.',
    busy: { other: 'It has also been changed {n} times in recent history — relied on AND often edited, so check this change twice.' }
  },
  guard: {
    label: {
      secretsFile: 'secrets file',
      dependencyList: 'dependency list',
      lockfile: 'lockfile',
      ciDeployConfig: 'CI/deploy config',
      containerConfig: 'container config',
      buildConfig: 'build config',
      mobileAppConfig: 'mobile app config',
      webServerConfig: 'web server config',
      infrastructureConfig: 'infrastructure config',
      deploymentConfig: 'deployment config',
      databaseMigration: 'database migration'
    },
    why: {
      env: 'This is where your passwords and API keys live — rewriting it can break logins or leak secrets.',
      packageJson: "This lists the app's libraries and scripts — a wrong edit can stop it installing or starting.",
      jsLock: 'This pins exact library versions — hand-editing it can produce a broken or inconsistent install.',
      ci: 'This controls how your app builds and deploys automatically — a mistake here can break releases.',
      docker: 'This defines how your app is packaged and run in containers — changes can break the running environment.',
      jsBuild: 'This configures how the code is compiled/bundled — a wrong edit can stop the build.',
      otherLock: 'This pins the exact library versions the app was tested with — it is written by a tool, and hand-editing it can leave you with an install that does not match.',
      go: 'This names the Go libraries (and Go version) the app is built from — a wrong edit can stop it building.',
      rust: 'This names the Rust libraries and build settings for the app — a wrong edit can stop it compiling.',
      python: 'This lists the Python libraries the app needs — a wrong edit can stop it installing or make it run with the wrong versions.',
      ruby: 'This lists the Ruby libraries the app needs — a wrong edit can stop it installing or starting.',
      php: 'This lists the PHP libraries the app needs — a wrong edit can stop it installing or loading its code.',
      java: 'This tells the Java/Android build which libraries to fetch and how to assemble the app — a mistake here can stop it building.',
      dotnet: 'This is the .NET project file — it lists the libraries and files that make up the app, so a wrong edit can stop it building or opening.',
      flutter: "This lists the Flutter app's libraries, version and bundled assets — a wrong edit can stop it building.",
      ios: 'This lists the iOS libraries the app links against — a wrong edit can break the iPhone build.',
      mobile: "This holds the app's name, identifier, version and store-build settings — a wrong edit can break the build or get an upload rejected.",
      android: 'This declares what the Android app is allowed to do (permissions) and how it starts — a wrong edit can stop it installing or launching.',
      plist: "This holds the Apple app's identity and permission messages — a wrong edit can crash it on launch or get it rejected by the App Store.",
      webServer: 'This decides how visitors reach the site (addresses, HTTPS, redirects) — a mistake here can take the site offline.',
      terraform: 'This describes real servers, databases and networks — applying a wrong edit can change or delete live infrastructure.',
      kubernetes: 'This tells the cluster how to run the app (copies, memory, addresses) — a wrong edit can stop the live app or expose it.',
      migration: 'This changes your database structure — editing it can corrupt or lose data. Review very carefully.'
    }
  },
  size: {
    title: 'App size',
    scope: 'How big the built app is, and whether it grew since the last check. This only measures the build already on your computer — it does not build anything.',
    check: 'Check app size',
    measuring: 'Measuring…',
    nothingYet: 'Nothing to measure yet',
    inTotal: '{size} in total',
    couldNotRun: 'The size check could not run. Nothing was changed.',
    badRoot: 'That project folder could not be read.',
    notABuild: 'That folder does not hold a finished build right now, so it was not picked.',
    pickNotSaved: 'Your pick could not be saved. Nothing was changed.',
    noOutput: 'No finished build was found in the usual places (dist, build, out, .next, .output), so there is nothing to measure. If this project has a build step, run it, then check again.',
    notMeasured: 'Nothing could be measured.',
    stale: 'The build output looks out of date — run your build first, then check again.',
    bytes: { one: '{n} byte', other: '{n} bytes' },
    underOne: 'less than 1%',
    same: 'No size change',
    bigger: 'Your app got {size} bigger',
    smaller: 'Your app got {size} smaller',
    percent: ' ({percent})',
    total: '{size} total',
    files: { one: '{n} file', other: '{n} files' },
    measuredIn: 'measured in “{dir}”',
    yourPick: ' (your pick)',
    pickEmpty: 'The folder you picked (“{picked}”) has no finished build in it right now, so “{dir}” was measured instead.',
    pickedOne: 'This project has more than one build folder. You picked the one to measure:',
    pickOne: 'This project has more than one build folder. “{dir}” was measured as a best guess — pick the one that is your app:',
    pickLabel: 'Which folder is your app',
    letStudio: 'Let Studio choose',
    compared: 'Compared with the check on {when}: {before} then, {after} now.',
    unknownTime: 'an unknown time',
    firstCheck: 'There is no earlier check of this folder to compare with yet. Check again after your next build to see the difference.',
    maps: {
      one: 'Not counted: {n} debugging file (source maps, {size}) — visitors do not download these.',
      other: 'Not counted: {n} debugging files (source maps, {size}) — visitors do not download these.'
    },
    partial: 'This build has more files than one check reads, so the numbers are a lower bound and the difference may not be exact.',
    changedMost: 'What changed most',
    change: { added: 'new', removed: 'removed', grew: 'bigger', shrank: 'smaller' },
    changeText: { added: 'new file, {after}', removed: 'removed, was {before}', grew: '{delta} bigger (now {after})', shrank: '{delta} smaller (now {after})' }
  },
  run: {
    static: { title: 'Open it in a browser', detail: 'This looks like a static site — open index.html directly, or serve the folder.', verdict: 'Static site — just open index.html.' },
    install: { title: 'Install dependencies', locked: 'Install the exact locked dependencies.', unlocked: 'No lockfile — this fetches the dependencies, but the versions may not be reproducible.' },
    missing: { title: 'Missing packages', detail: "Your code imports {names} but they aren't in package.json — a fresh install won't fetch them, so the app will crash on start. Add them first." },
    python: { title: 'Install Python dependencies', detail: 'Install the packages this project needs.' },
    docker: { title: 'Make sure Docker is running', detail: "This project is set up to run with Docker. Studio hasn't checked whether Docker is installed — open Docker Desktop (or start Docker) first." },
    envCheck: { title: 'Check your .env', detail: 'This app reads {names} — double-check your .env has them.' },
    envSet: { title: 'Set environment variables', copy: 'Copy .env.example to .env and fill in {names}.', create: 'Create a .env file with {names} before running.' },
    db: {
      title: 'Set up the database',
      detail: {
        one: "This app uses a database ({n} model) — make sure it's running and migrated.",
        other: "This app uses a database ({n} models) — make sure it's running and migrated."
      }
    },
    start: {
      title: 'Start the app',
      guessTitle: 'Start the app (best guess)',
      script: 'Run the {script} script.',
      noScript: 'No dev/start/serve script in package.json — check its "scripts" for how to run it.',
      guess: 'Probably `{command}` — but this is a guess; check the README for the exact command.',
      guessWhy: 'Probably `{command}` — but this is a guess. {why} Check the README for the exact command.',
      unknown: "Couldn't tell how to start it — check the README for the run command."
    },
    compose: { title: 'Start it with Docker', detail: 'Runs everything described in {file}. The first run downloads and builds, so it can take a while.' },
    also: {
      title: 'This project also has {names} code',
      detail: 'The steps above cover the main part. The {names} part may need its own setup — this is a guess, so check the README.',
      detailHints: 'The steps above cover the main part. The {names} part may need its own setup (possibly {hints}) — this is a guess, so check the README.',
      hint: '`{first}`',
      hintThen: '`{first}` then `{second}`'
    },
    undetected: { title: "Couldn't detect how to run this", detail: "No package.json or index.html here — check the project's README for how to install and start it." },
    verdict: {
      undetected: "Couldn't work out how to run this — check the project's README.",
      blocked: 'Fix the blocker(s) below before this will run.',
      guess: 'Best guess: run {command} — but check the README to confirm.',
      setupUnknown: "A few setup steps — but Studio couldn't tell how to start it, so check the README for the run command.",
      setupThen: 'A few setup steps, then run {command}',
      setupGuess: 'A few setup steps, then start it (the best-guess command is in the steps below — check the README).',
      setupRun: 'A few setup steps, then run the app.',
      ready: 'Looks ready — run {command}',
      readyPlain: 'Looks ready to run.'
    },
    go: {
      install: { title: 'Download Go dependencies', detail: 'Fetch the modules listed in go.mod.' },
      mainHere: 'The main program is in this folder.',
      mainIn: 'The main program is in {dir}.',
      several: 'This project has several programs ({dirs}), so this may not be the one you want.',
      noStart: "No main program found here — this may be a Go library rather than an app. Check the README for how it's meant to be used."
    },
    rust: {
      install: { title: 'Build the Rust project', detail: 'Download the crates in Cargo.toml and compile. The first build can take a few minutes.' },
      one: 'Cargo.toml describes one program to run.',
      workspace: 'This is a workspace of several crates, so it may need `cargo run -p <name>` instead.',
      unclear: 'No single program was found — this may be a library, or have several programs (`cargo run --bin <name>`).'
    },
    php: {
      install: { title: 'Install PHP dependencies', detail: 'Install the packages listed in composer.json.' },
      laravel: 'This is a Laravel app — artisan starts its development server.',
      publicIndex: "It has public/index.php, so PHP's built-in server pointed at public/ is a reasonable try.",
      entry: "It has {file}, so PHP's built-in server is a reasonable try.",
      noStart: "Couldn't tell how to start it — this may be a PHP library. Check the README for the run command."
    },
    ruby: {
      install: { title: 'Install Ruby gems', detail: 'Install the gems listed in the Gemfile.' },
      rails: 'This is a Rails app — bin/rails starts its development server.',
      jekyll: 'This looks like a Jekyll site (it has a _config.yml), and that is the usual way to preview one.',
      rackup: 'It has a config.ru, so rackup is a reasonable try.',
      noStart: "Couldn't tell how to start it — this may be a Ruby gem or a script. Check the README for the run command."
    },
    java: {
      maven: { title: 'Download dependencies and compile', detail: 'Fetch the libraries listed in pom.xml and compile the code.' },
      gradle: { title: 'Download dependencies and build', detail: 'Fetch the libraries listed in the Gradle build file and build the code.' },
      spring: 'The Spring Boot plugin is set up in the build file, so its run command is available.',
      springMaybe: "Spring Boot is mentioned in the build file, but its run plugin wasn't found there.",
      gradleApp: "The build file uses Gradle's application plugin, which provides `run`.",
      noStartMaven: "Couldn't tell how to start it — the pom.xml doesn't name a run command. Check the README.",
      noStartGradle: "Couldn't tell how to start it — the Gradle build file doesn't name a run command. Check the README."
    },
    dotnet: {
      restore: { title: 'Restore .NET packages', detail: 'Download the packages the project files list.' },
      restoreUnclear: {
        title: 'Restore .NET packages',
        detail: 'Download the packages the project files list. This folder has more than one project or solution file (or none at the top), so if it asks which one to use, add its name after the command.'
      },
      project: '{path} is the app project.',
      several: 'There are several app projects ({paths}), so this may not be the one you want.',
      noProjects: "There's a solution file, but Studio couldn't find the project files it lists. Check the README for how to run it.",
      noStart: 'No app project found — the project files here look like libraries. Check the README for how to run it.'
    }
  },
  publish: {
    title: 'Publish my app',
    show: 'Show me how to publish',
    reading: 'Reading the project…',
    couldNotRun: 'The publishing check could not run. Nothing was changed and nothing was published.',
    status: {
      blocked: 'Fix first — do not publish yet',
      none: 'No publishing setup found',
      clear: 'Steps ready — nothing published',
      unchecked: 'Steps ready — safety not checked yet',
      caution: 'Steps ready — read the to-do list first'
    },
    badge: { configured: 'Set up in this project', suggested: 'Suggestion' },
    blockersLabel: 'Fix these before publishing',
    copyLabel: 'Copy the command: {command}',
    copied: 'Copied — paste it into a terminal when you are ready.',
    copyFailed: 'Copy is unavailable here — select the text and copy it yourself.',
    readNote:
      'What was read: the setup files in the top folder of the project, the folders directly inside it, and the folders inside "apps" and "packages". No command was run and nothing was sent anywhere. Settings are listed by name only.',
    disclaimer:
      'Publishing puts your app on the internet, where anyone with the address can open it. ATOMIC Studio does not publish anything for you: these are steps for you to follow, and the buttons only copy a command.',
    name: {
      container: 'A container (Docker)',
      package: 'Share the code as a package ("{script}" script)',
      toolScript: '{tool} (this project\'s "{script}" script)',
      ownScript: 'This project\'s own "{script}" script',
      serverHost: 'A host that keeps a server running',
      staticHost: 'A website host (for example Cloudflare Pages or Netlify)'
    },
    why: {
      cloudflare: 'This project has a Cloudflare setup file ("{file}"), so it is already set up to publish to Cloudflare.',
      vercel: 'This project has a Vercel setup file ("{file}"), so it is already set up to publish to Vercel.',
      vercelLink: 'This project has a Vercel link folder ("{file}"), which means it was connected to a Vercel account from this computer.',
      netlify: 'This project has a Netlify setup file ("{file}"), so it is already set up to publish to Netlify.',
      firebase: 'This project has a Firebase setup file ("{file}"), so it is already set up to publish to Firebase.',
      fly: 'This project has a Fly.io setup file ("{file}"), so it is already set up to publish to Fly.io.',
      render: 'This project has a Render setup file ("{file}"). Render publishes from a code-hosting account (such as GitHub) rather than from a command on this computer.',
      docker: 'This project has a container recipe ("{file}"). It says how to package the app, but not where the app should run — so the hosting part is a suggestion, not something the project chose.',
      package: 'This project has its own "{script}" script, and it appears to share the code as a package for other developers. That is not the same as putting an app online for visitors.',
      toolScript: 'This project has its own "{script}" script, and it appears to publish with {tool}. It is the route whoever set the project up chose.',
      vagueScript: 'This project has its own "{script}" script. Its name suggests it publishes something, but I have not worked out what — it may share a code package rather than put your app online.',
      ownScript: 'This project has its own "{script}" script. I have not worked out where it publishes to — check with whoever set the project up if you are not sure.',
      ghPages: 'This project lists the "gh-pages" tool, which publishes a finished website to GitHub Pages. I did not find a deploy script that uses it.',
      suggestVercel: 'This project does not say where it should be published. One common way to publish a {framework} app is Vercel — a suggestion, not something the project chose. Other hosts work too.',
      suggestServer: 'This project does not say where it should be published. It uses {framework}, which needs a computer that stays switched on to run it. One common way is a host such as Render, Fly.io or Railway — a suggestion, not something the project chose.',
      suggestPlainSite: 'This project does not say where it should be published. It looks like a plain website, and one common way to publish that is a website host such as Cloudflare Pages, Netlify or GitHub Pages — a suggestion, not something the project chose.',
      suggestStatic: 'This project does not say where it should be published. It looks like a {framework} app, and one common way to publish that is a website host such as Cloudflare Pages, Netlify or GitHub Pages — a suggestion, not something the project chose.'
    },
    env: {
      title: "Give the host your app's settings",
      names: { one: 'This app reads {n} setting: {names}.', other: 'This app reads {n} settings: {names}.' },
      namesMore: { other: 'This app reads {n} settings: {names} and {more} more.' },
      how: "Add each one in the host's own settings page before you publish. Only the names are shown here — never paste the values into a chat, a shared file or a command."
    },
    step: {
      folder: { title: 'Open a terminal in the right folder', detail: 'This setup lives in the "{dir}" folder, not the top of the project. Run the commands below from there.' },
      folderUnnamed: { title: 'Open a terminal in the right folder', detail: 'This setup lives in a sub-folder of the project. Run the commands below from that folder.' },
      build: { title: 'Build the app', detail: 'Makes the finished version that gets published. Wait for it to finish without errors before going on.' },
      own: { title: 'Publish', detail: 'This project has its own "{script}" script for this. It is the route whoever set the project up chose, so prefer it. This is the step that puts the app online.' },
      cfLogin: { title: 'Sign in to Cloudflare', detail: 'Opens your browser so you can sign in to your own Cloudflare account. You only need to do this once on this computer.' },
      cfPagesDir: { title: 'Publish', detail: 'Uploads the "{dir}" folder named in the setup file. This is the step that puts the app online.' },
      cfPages: { title: 'Publish', detail: 'Uploads the build folder named in the setup file. This is the step that puts the app online.' },
      cfWorker: { title: 'Publish', detail: 'Uploads the app using the setup file. This is the step that puts the app online.' },
      vercelPreview: { title: 'Publish a private preview first', detail: 'Asks you to sign in the first time, then gives you a preview address that is not your main site. Open it and check the app works.' },
      vercelPreviewNew: { title: 'Publish a private preview first', detail: 'Asks you to create or sign in to a Vercel account, then gives you a preview address that is not a main site. Open it and check the app works.' },
      forReal: { title: 'Publish for real', detail: 'Makes the app live on your main address. This is the step that puts the app online for everyone.' },
      forRealNew: { title: 'Publish for real', detail: 'Makes the app live on its main address. This is the step that puts the app online for everyone.' },
      netlifyDraft: { title: 'Publish a draft first', detail: 'Asks you to sign in the first time, then gives you a draft address that is not your main site. Open it and check the app works.' },
      firebaseLogin: { title: 'Sign in to Firebase', detail: 'Opens your browser so you can sign in with the Google account that owns the Firebase project.' },
      firebaseHosting: { title: 'Publish the website', detail: 'Uploads only the website part named in the setup file. This is the step that puts the app online.' },
      firebaseAll: { title: 'Publish', detail: 'Publishes everything the setup file lists — that can include database rules and server functions, not only a website. Read the file, or ask whoever set it up, before running this.' },
      flyLogin: { title: 'Sign in to Fly.io', detail: 'Needs the Fly.io command-line tool installed on this computer (I have not checked whether it is). Opens your browser to sign in.' },
      fly: { title: 'Publish', detail: 'Packages the app and starts it on Fly.io using the setup file. This is the step that puts the app online.' },
      renderCode: { title: 'Put the code on your code-hosting account', detail: 'Render reads the project from an online copy of the code (GitHub, GitLab or Bitbucket), so the latest version has to be uploaded there first.' },
      renderConnect: { title: 'Connect it in Render', detail: 'In the Render website, choose "New" then "Blueprint" and pick this project. Render reads the setup file and shows you what it will create, and what it may cost, before anything goes live.' },
      dockerBuild: { title: 'Package the app', detail: 'Builds the container on this computer. Needs Docker installed and running (I have not checked whether it is). This step does not put anything online.' },
      dockerHost: { title: 'Choose where it runs', detail: 'One common way is a host that runs containers, such as Fly.io, Render or Google Cloud Run. Each has its own sign-up and publish steps — ask the AI to walk you through the one you pick.' },
      package: { title: 'Only if you mean to share a package', detail: 'This makes the code available on a public package registry. A published version usually cannot be taken back. Ask whoever set the project up before running it.' },
      toolScript: { title: 'Publish', detail: 'Runs the script the project provides. It may ask you to sign in first. This is the step that puts the app online.' },
      ownScript: { title: "Run the project's own script", detail: 'Runs the script the project provides. I have not worked out what it does or where it publishes to, so read it — or ask whoever set the project up — before you run it.' },
      pickHost: { title: 'Pick a host and create an account', detail: 'Each one has a free or low-cost starting plan; check the price before you add a payment card.' },
      connectHost: { title: 'Connect the project', detail: 'Most of these hosts publish from an online copy of the code (such as GitHub) and ask you two things: the command that builds the app and the command that starts it. The "How do I run this?" checklist lists both.' },
      staticFolder: { title: 'Publish the finished folder', detail: 'One way, using Cloudflare Pages: this signs you in, then uploads the "{dir}" folder. Look inside that folder first — everything in it becomes public. This is the step that puts the app online.' },
      staticUpload: { title: 'Upload the finished folder', detail: "Sign in to the host's website and upload the folder that holds index.html. Everything in that folder becomes public, so take out anything private first." },
      staticBuildFirst: { title: 'Upload the finished folder', detail: 'I did not find a finished build folder, so there is no command to copy yet. Build the app, then upload the folder the build creates (often called "dist" or "build") on the host\'s website.' },
      ghPages: { title: 'Publish', detail: 'Uploads the "{dir}" folder to GitHub Pages. It needs the project to be connected to a GitHub account already. This is the step that puts the app online.' },
      ghPagesBuildFirst: { title: 'Publish', detail: 'I did not find a finished build folder, so there is no command to copy yet. Build the app first, then check again.' }
    },
    note: {
      mobile: 'This looks like a desktop or phone app ({framework}). Those are shared as installers or through the app stores, not published to a web address — this card does not cover that yet.',
      tooMany: { other: 'This project has {n} possible ways to publish; the first {max} are shown.' },
      partial: 'This is a large project and only part of it was read, so the list of settings and the kind of app may be incomplete.',
      several: 'More than one way to publish is set up here. They may be for different parts of the project — ask whoever set it up which one is the live one before you run any of them.'
    },
    blocker: {
      review: 'A problem found by the project review',
      manifest: { title: "The project's package.json file cannot be read", detail: 'It exists but is not valid, so the app cannot be installed or built — and nothing can be published until that is repaired.' },
      privateFile: {
        title: 'A private settings file sits in the folder you would upload',
        detail: 'The website is in the top folder of the project, and so is a ".env" file. Uploading the whole folder would publish it. Move the website files into their own folder first.'
      }
    },
    verdict: {
      fixFirst: 'Fix this first: {title}. Do not publish yet.',
      fixFirstMore: {
        one: 'Fix this first: {title}. Do not publish yet — and {n} more thing needs fixing too.',
        other: 'Fix this first: {title}. Do not publish yet — and {n} more things need fixing too.'
      },
      afterFix: 'The steps below are for after that is fixed.',
      notRun: 'The safety checks have not been run here, so I cannot tell you it is safe to publish — run the project review first.',
      clear: 'The project review found nothing urgent. That is not a guarantee — it only covers what the review reads.',
      incomplete: 'The safety checks are not complete, so I cannot tell you it is safe to publish yet — run the project review first.',
      tidyTop: 'The project review has things to tidy first (top of the list: {title}). None is a known blocker, but read them before you publish.',
      tidy: 'The project review has a few things to tidy first. None is a known blocker, but read them before you publish.'
    },
    headline: {
      unsure: {
        one: 'This project has its own {scripts} script, but I have not worked out what it publishes or where. Read it, or ask whoever set the project up, before you run it. Nothing has been published.',
        other: 'This project has its own {scripts} scripts, but I have not worked out what they publish or where. Read them, or ask whoever set the project up, before you run them. Nothing has been published.'
      },
      one: 'This project is already set up to publish with {name}. Nothing has been published — the steps are for you to follow.',
      many: { other: 'This project is set up to publish in {n} ways. Nothing has been published — the steps are for you to follow.' },
      suggested: 'This project does not say where it should be published. One common way is shown below — it is a suggestion, not something the project chose.',
      packageOnly: 'The only publish script I found shares the code as a package — it does not put an app online.',
      unknown: 'I could not tell how this project is meant to be published. Ask the AI “how should I publish this app?” and it can look more closely.'
    }
  }
} as const
