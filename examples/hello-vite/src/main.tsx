import React from 'react'
import ReactDOM from 'react-dom/client'

function App(): React.JSX.Element {
  return (
    <main className="welcome">
      <h1>Welcome to ATOMIC Studio</h1>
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
