import React, { useCallback, useEffect, useState } from 'react'
import { Icon } from './Icon'
import { useTranslation } from '../i18n'
import { describeRole } from '../../../shared/roles'
import { speak } from '../../../shared/say'
import type { DeviceLoginPrompt, IdentityStatus } from '../../../shared/types'

/**
 * Company sign-in — the Settings surface for the on-prem identity provider.
 *
 * This whole component is INVISIBLE unless enterprise policy configures an IdP: `App` only renders
 * the Company tab when `identityStatus().required` is true, so a standalone seat never sees a
 * control that could not work. That is the same rule Builder Mode obeys — no dead controls — and
 * the reason the check lives at the tab, not here: a tab that opens an empty panel is itself the
 * dead control.
 *
 * WHY THE CODE IS SHOWN, NOT A LOGIN FORM: Studio never asks for a company password. The user
 * reads a short code, opens their OWN browser, and finishes there — so credentials and MFA only
 * ever meet a window whose address bar they can check. `main/identity.ts` explains the rest.
 */
export function CompanySignIn({ onMsg }: { onMsg: (type: 'ok' | 'err', text: string) => void }): React.JSX.Element {
  const { t, tf, tr, locale, codeDir } = useTranslation()
  const rtl = codeDir ? 'rtl' : undefined
  const [status, setStatus] = useState<IdentityStatus | null>(null)
  const [prompt, setPrompt] = useState<DeviceLoginPrompt | null>(null)
  const [waiting, setWaiting] = useState(false)

  useEffect(() => {
    void window.studio.identityStatus().then(setStatus)
    // Sign-in can also complete from a restored session at launch, so the panel listens rather
    // than assuming it is the only thing that changes identity.
    return window.studio.onIdentityChanged(setStatus)
  }, [])

  const signIn = useCallback(async () => {
    setPrompt(null)
    const p = await window.studio.identityBeginLogin()
    if (!p.ok) {
      onMsg('err', p.error ? speak(tr, p.said, p.error) : tr.t('settings.signin.notStarted'))
      return
    }
    setPrompt(p)
    // Open the browser for them — but the code stays on screen either way, because an
    // openExternal that silently fails would otherwise leave a code with nowhere to type it.
    if (p.verificationUriComplete || p.verificationUri) {
      void window.studio.openExternal(p.verificationUriComplete ?? p.verificationUri!)
    }
    setWaiting(true)
    const res = await window.studio.identityCompleteLogin()
    setWaiting(false)
    setPrompt(null)
    if (res.ok && res.identity) onMsg('ok', tr.tf('settings.signin.signedInAs', { name: tr.ltr(res.identity.display) }))
    else onMsg('err', res.error ? speak(tr, res.said, res.error) : tr.t('settings.signin.notCompleted'))
    setStatus(await window.studio.identityStatus())
  }, [onMsg, tr])

  const signOut = useCallback(async () => {
    setStatus(await window.studio.identityLogout())
    onMsg('ok', tr.t('settings.signin.signedOut'))
  }, [onMsg, tr])

  if (!status) return <div className="settings-section" dir={rtl}><p className="muted small">{t('settings.signin.checking')}</p></div>

  const who = status.identity
  const role = who ? describeRole(who.role, tr) : null

  return (
    <div className="settings-section" dir={rtl}>
      <p className="muted small">{t('settings.signin.intro')}</p>

      {who && role ? (
        <>
          <div className="key-row">
            <span className="key-label">
              {t('settings.signin.signedIn')} <b className="key-ok"><Icon name="check" size={11} /></b>
            </span>
            <span className="signin-who">
              {who.display} <span className="signin-role">{role.title}</span>
            </span>
            <button className="btn btn-sm" onClick={() => void signOut()}>{t('settings.signin.signOut')}</button>
          </div>
          <p className="muted small">{role.tagline}</p>
          <ul className="signin-caps">
            {role.bullets.map((b) => <li key={b}>{b}</li>)}
          </ul>
          <p className="muted small">
            {tf('settings.signin.expires', {
              time: new Date(who.expiresAt).toLocaleTimeString(locale === 'ar' ? 'ar-u-nu-latn' : [], { hour: '2-digit', minute: '2-digit' })
            })}
          </p>
        </>
      ) : prompt?.ok ? (
        <div className="signin-code-box">
          <p className="small">{t('settings.signin.enterCode')}</p>
          <div className="signin-code" dir={codeDir} aria-label={t('settings.signin.codeAria')}>{prompt.userCode}</div>
          <p className="muted small">
            {tr.ltr(prompt.verificationUri ?? '')}
            {waiting && t('settings.signin.waiting')}
          </p>
          <button className="btn btn-sm" onClick={() => void window.studio.openExternal(prompt.verificationUriComplete ?? prompt.verificationUri!)}>
            {t('settings.signin.openAgain')}
          </button>
        </div>
      ) : (
        <div className="key-row">
          <span className="key-label">{t('settings.signin.notSignedIn')}</span>
          <span className="muted small">{t('settings.signin.needed')}</span>
          <button className="btn btn-sm btn-primary" onClick={() => void signIn()} disabled={waiting}>
            {waiting ? t('settings.signin.signingIn') : t('settings.signin.signIn')}
          </button>
        </div>
      )}

      {status.error && <p className="signin-error small">{speak(tr, status.said, status.error)}</p>}
    </div>
  )
}
