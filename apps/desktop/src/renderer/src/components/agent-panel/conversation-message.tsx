import React from 'react'
import type { Msg } from './types'
import { useTranslation } from '../../i18n'

/**
 * A single conversational bubble. The chat stream holds only prose — user
 * requests, assistant explanations, summaries, errors, and blocked-command
 * warnings — never raw execution logs (those live in the timeline above).
 * Keeps the legacy msg-* classes the UI tests query.
 */
export function ConversationMessage({ msg }: { msg: Msg }): React.JSX.Element {
  const { t, codeDir } = useTranslation()
  /* On the Arabic screen each message takes its direction from its own first letter, so an English
     answer still reads left-to-right and an Arabic one right-to-left. In English nothing is added. */
  const textDir = codeDir ? 'auto' : undefined
  switch (msg.role) {
    case 'user':
      return <div className="msg msg-user" dir={textDir}>{msg.text}</div>
    case 'assistant':
      return <div className="msg msg-ai" dir={textDir}>{msg.text}</div>
    case 'done':
      return <div className="msg msg-done" dir={textDir}>{msg.text}</div>
    case 'error':
      return <div className="msg msg-err" dir={textDir}>{msg.text}</div>
    case 'blocked':
      return (
        <div className="msg msg-warn">
          <code dir={codeDir}>{msg.command}</code>{t('agent.chat.blocked')}
        </div>
      )
  }
}
