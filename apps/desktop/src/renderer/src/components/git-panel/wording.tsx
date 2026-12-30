import React from 'react'
import { speak, type Said, type Translator } from '../../../../shared/say'
import { LOCAL_HOST } from './derive'

/** A sentence with elements (a bold name, a `code`) in its `{blanks}`, wherever the language puts them. */
export function fill(template: string, parts: Record<string, React.ReactNode>): React.ReactNode[] {
  return template
    .split(/(\{\w+\})/)
    .filter(Boolean)
    .map((piece, i) => {
      const name = /^\{(\w+)\}$/.exec(piece)?.[1]
      return <React.Fragment key={i}>{name && name in parts ? parts[name] : piece}</React.Fragment>
    })
}

/** A server's name as it reads inside a sentence. */
export const hostLabel = (tr: Translator, host: string): string => (host === LOCAL_HOST ? tr.t('scm.thisMachine') : tr.ltr(host))

/**
 * Why something failed. The app's own sentence is spoken in the reader's language; git's (or ssh's)
 * own output has no note and is shown exactly as it came.
 */
export function reason(tr: Translator, res: { error?: string; said?: Said[] }, fallback: string): string {
  return res.error === undefined ? tr.t(fallback) : speak(tr, res.said, res.error)
}
