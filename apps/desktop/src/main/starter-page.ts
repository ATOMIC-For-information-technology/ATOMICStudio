/**
 * The first page people see in anything they start from Studio: the "Simple website" and "React app"
 * templates, and a new workspace. The same design is in examples/, and server/atomic-workspaced.mjs
 * carries its own copy because that file is deployed alone.
 */
export const WELCOME_CSS = `/* The welcome page. Change these four colours and the whole page follows. */
:root {
  --paper: #f3f7fc;
  --ink: #0a1a33;
  --soft: #51617a;
  --electron: #01a1fa;
}

body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  line-height: 1.5;
}

/* Phone first: the orbits fill the space above, the words sit below. */
.welcome {
  box-sizing: border-box;
  min-height: 100vh;
  display: grid;
  grid-template-rows: minmax(12rem, 1fr);
  align-content: end;
  justify-items: start;
  padding: clamp(1.5rem, 6vw, 5rem);
}

.welcome h1 {
  margin: 2rem 0 0;
  max-width: 9em;
  font-size: clamp(2.75rem, 7.2vw, 6rem);
  font-weight: 650;
  line-height: 1;
  letter-spacing: -0.045em;
  text-wrap: balance;
}

.welcome p {
  margin: 1.25rem 0 0;
  max-width: 30rem;
  color: var(--soft);
  font-size: 1.125rem;
  text-wrap: pretty;
}

.welcome button {
  margin-top: 2rem;
  padding: 0.9rem 1.5rem;
  border: 0;
  border-radius: 0.75rem;
  background: var(--ink);
  color: var(--paper);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.welcome button:active {
  transform: translateY(1px);
}

.welcome button:focus-visible {
  outline: 3px solid var(--electron);
  outline-offset: 3px;
}

/* The two orbits from the ATOMIC logo. Each press of the button adds one lap. */
.orbit {
  grid-row: 1;
  align-self: stretch;
  width: 100%;
  height: 100%;
  min-height: 0;
  max-height: 24rem;
  overflow: visible;
}

.orbit path {
  fill: none;
  stroke: var(--ink);
  stroke-width: 15;
}

.orbit circle {
  fill: var(--ink);
  stroke: var(--paper);
  stroke-width: 14;
}

.orbit .tall {
  fill: var(--electron);
  offset-path: path('M441.4 226.4A243.5 162-80 1 1 112.6 337.6A243.5 162-80 1 1 441.4 226.4Z');
  offset-distance: calc(var(--laps, 0) * 100%);
}

.orbit .wide {
  offset-path: path('M131.9 386.4A269 116 20 1 1 432.1 275.6A269 116 20 1 1 131.9 386.4Z');
  offset-distance: calc(var(--laps, 0) * -100%);
}

@media (min-width: 50rem) {
  .welcome {
    position: relative;
    grid-template-columns: 1.1fr 1fr;
    grid-template-rows: none;
    align-content: center;
    column-gap: 4rem;
  }

  .welcome > * {
    grid-column: 1;
  }

  .welcome > h1 {
    margin-top: 0;
  }

  .welcome > .orbit {
    position: absolute;
    grid-area: auto;
    inset: 0 clamp(1.5rem, 6vw, 5rem) 0 auto;
    margin: auto 0;
    width: 40%;
    height: 80%;
    max-height: 38rem;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .orbit circle {
    transition: offset-distance 1.8s cubic-bezier(0.3, 0, 0.1, 1);
    animation: first-lap 2.2s cubic-bezier(0.3, 0, 0.1, 1);
  }

  @keyframes first-lap {
    from {
      offset-distance: calc(var(--laps, 0) * 100% - 100%);
    }
  }
}
`

const indent = (text: string): string => text.trimEnd().replace(/^(?=.)/gm, '    ')

export const welcomeHtml = (title: string, heading: string, text: string): string => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
${indent(WELCOME_CSS)}
  </style>
</head>
<body>
  <main class="welcome">
    <h1>${heading}</h1>
    <p>${text}</p>
    <svg class="orbit" viewBox="0 0 560 560" aria-hidden="true">
      <path d="M441.4 226.4A243.5 162-80 1 1 112.6 337.6A243.5 162-80 1 1 441.4 226.4Z" />
      <path d="M131.9 386.4A269 116 20 1 1 432.1 275.6A269 116 20 1 1 131.9 386.4Z" />
      <circle class="wide" r="34" />
      <circle class="tall" r="34" />
    </svg>
    <button>Set it in motion</button>
  </main>
  <script>
    let laps = 0
    document.querySelector('button').onclick = () => {
      laps += 1
      document.querySelector('.orbit').style.setProperty('--laps', laps)
    }
  </script>
</body>
</html>
`

export const WELCOME_TSX = `import React from 'react'
import ReactDOM from 'react-dom/client'

function App(): React.JSX.Element {
  return (
    <main className="welcome">
      <h1>Welcome to your new app</h1>
      <p>Click anything on this page, then say what you want to change.</p>
      <Orbit />
    </main>
  )
}

function Orbit(): React.JSX.Element {
  const [laps, setLaps] = React.useState(0)
  return (
    <>
      <svg className="orbit" viewBox="0 0 560 560" style={{ '--laps': laps } as React.CSSProperties} aria-hidden="true">
        <path d="M441.4 226.4A243.5 162-80 1 1 112.6 337.6A243.5 162-80 1 1 441.4 226.4Z" />
        <path d="M131.9 386.4A269 116 20 1 1 432.1 275.6A269 116 20 1 1 131.9 386.4Z" />
        <circle className="wide" r="34" />
        <circle className="tall" r="34" />
      </svg>
      <button onClick={() => setLaps(laps + 1)}>Set it in motion</button>
    </>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(<App />)
`
