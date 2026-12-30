'use client'

import React, { useState } from 'react'

/** The orbits and their button. Each press sends the electrons round once more. */
export default function Card(): React.JSX.Element {
  const [laps, setLaps] = useState(0)

  return (
    <>
      <svg className="orbit" viewBox="0 0 560 560" style={{ '--laps': laps } as React.CSSProperties} aria-hidden="true">
        <path d="M441.4 226.4A243.5 162-80 1 1 112.6 337.6A243.5 162-80 1 1 441.4 226.4Z" />
        <path d="M131.9 386.4A269 116 20 1 1 432.1 275.6A269 116 20 1 1 131.9 386.4Z" />
        <circle className="wide" r="34" />
        <circle className="tall" r="34" />
      </svg>
      <button type="button" onClick={() => setLaps((prev) => prev + 1)}>
        Set it in motion
      </button>
    </>
  )
}
