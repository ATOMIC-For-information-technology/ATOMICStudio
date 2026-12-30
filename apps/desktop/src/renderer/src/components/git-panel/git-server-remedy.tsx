import React from 'react'
import type { RemedyKind } from '../../../../shared/types'
import { useTranslation } from '../../i18n'
import { fill } from './wording'

interface Props {
  remedy: { kind: RemedyKind; publicKey?: string; command?: string }
  /** The address the failed preflight tried — 'unreachable' is the one kind with nothing else to show. */
  host: string
  /** Creates (or, if one already exists, just returns) Studio's dedicated automation key. */
  onCreateKey: () => void | Promise<void>
}

const copy = (text: string): void => {
  const c = navigator.clipboard
  if (c) void c.writeText(text).catch(() => {})
}

/** The public key plus the one line to install it, shared by 'no-key' and 'key-refused' — they
 *  differ only in whether a "Create key" button is offered (see the doc comment below). */
function KeyBlock({
  publicKey,
  offerCreate,
  onCreateKey
}: {
  publicKey: string | undefined
  offerCreate: boolean
  onCreateKey: () => void | Promise<void>
}): React.JSX.Element {
  const { t, codeDir } = useTranslation()
  return (
    <>
      <p>{t('scm.remedy.noPassphrase')}</p>
      {offerCreate && (
        <button type="button" className="btn btn-sm" onClick={() => void onCreateKey()}>
          {t('scm.remedy.createKey')}
        </button>
      )}
      {publicKey && (
        <>
          <div className="git-row">
            <code className="run-cmd gs-key" dir={codeDir}>{publicKey}</code>
            <button type="button" className="btn btn-sm" onClick={() => copy(publicKey)}>
              {t('scm.remedy.copy')}
            </button>
          </div>
          <p>
            {fill(t('scm.remedy.addLine'), { file: <code dir={codeDir}>~/.ssh/authorized_keys</code> })}
          </p>
        </>
      )}
    </>
  )
}

/**
 * One branch per `RemedyKind` — eight distinct situations, eight distinct pieces of advice. The
 * preflight steps above this already say WHAT failed; this says what to do about it.
 *
 * Two rules that matter more than anything else here (see git-provision.ts's `preflight()`):
 *  - `host-key-changed` never suggests touching `known_hosts`. The server's identity changing can
 *    mean it was rebuilt, or that the connection is being intercepted — the honest answer is "find
 *    out which before proceeding," not a command that makes the warning go away.
 *  - `no-key` offers to create a key; `key-refused` does not. If the server already has Studio's
 *    key and is still refusing it, a second key would not help — it would just be confusing.
 */
export function GitServerRemedy({ remedy, host, onCreateKey }: Props): React.JSX.Element {
  const { t, codeDir } = useTranslation()
  const textDir = codeDir ? ('rtl' as const) : undefined
  switch (remedy.kind) {
    case 'unreachable':
      return (
        <div className="warn-box gs-remedy" dir={textDir}>
          <p>
            {fill(t('scm.remedy.unreachable'), { host: <b dir={codeDir}>{host}</b> })}
          </p>
        </div>
      )
    case 'no-key':
      return (
        <div className="warn-box gs-remedy" dir={textDir}>
          <KeyBlock publicKey={remedy.publicKey} offerCreate onCreateKey={onCreateKey} />
        </div>
      )
    case 'key-refused':
      return (
        <div className="warn-box gs-remedy" dir={textDir}>
          <p>
            {fill(t('scm.remedy.keyRefused'), { file: <code dir={codeDir}>~/.ssh/authorized_keys</code> })}
          </p>
          <KeyBlock publicKey={remedy.publicKey} offerCreate={false} onCreateKey={onCreateKey} />
        </div>
      )
    case 'host-key-changed':
      return (
        <div className="warn-box gs-remedy" dir={textDir}>
          <p>
            {t('scm.remedy.hostChanged')}
          </p>
        </div>
      )
    case 'not-writable':
      return (
        <div className="warn-box gs-remedy" dir={textDir}>
          <p>{t('scm.remedy.notWritable')}</p>
          <div className="git-row">
            <code className="run-cmd gs-key" dir={codeDir}>{remedy.command}</code>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => remedy.command && copy(remedy.command)}
            >
              {t('scm.remedy.copy')}
            </button>
          </div>
        </div>
      )
    case 'no-git':
      return (
        <div className="warn-box gs-remedy" dir={textDir}>
          <p>{t('scm.remedy.noGit')}</p>
        </div>
      )
    // The two MANAGED-seat outcomes. Neither offers a key or a command: on a managed server the
    // developer has no shell to run one in, and the fix is a person rather than a terminal.
    case 'not-signed-in':
      return (
        <div className="warn-box gs-remedy" dir={textDir}>
          <p>
            {fill(t('scm.remedy.notSignedIn'), { host: <b dir={codeDir}>{host}</b> })}
          </p>
        </div>
      )
    case 'not-permitted':
      return (
        <div className="warn-box gs-remedy" dir={textDir}>
          <p>
            {t('scm.remedy.notPermitted')}
          </p>
        </div>
      )
  }
}
