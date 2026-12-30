import React from 'react'
import Card from '../components/Card'

export default function Page(): React.JSX.Element {
  return (
    <main className="welcome">
      <h1>Welcome to ATOMIC Studio</h1>
      <p>This page runs on Next.js. Click anything on this page, then say what you want to change.</p>
      <Card />
    </main>
  )
}
