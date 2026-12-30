import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '../Icon'
import type { IconName } from '../Icon'
import { buildPublishPlan, PUBLISH_DISCLAIMER, withShipReadiness } from '../../../../shared/publish'
import type { AppPublishPlan } from '../../../../shared/publish'
import type { ShipReadiness } from '../../../../shared/actionplan'
import { useTranslation } from '../../i18n'

interface Props {
  projectPath: string
  /** The Ship-Readiness light Insight already computed. Folded in here, never recomputed. */
  ship: ShipReadiness | null
}

/**
 * "Publish my app" — a plan to read, never a button that publishes.
 *
 * The card asks the main process what the project itself says about publishing (a read of a few
 * known file names — no command is run, nothing leaves the computer) and lays the answer out as
 * steps. Every command has a Copy button and nothing else: there is deliberately no way to run one
 * from here, because putting an app on the public internet is the reader's decision to make in
 * their own terminal, with their own account.
 *
 * The safety picture comes from the Ship-Readiness light the Overview already shows, so the two can
 * never disagree: when that light is red, this card leads with the same blocker and says fix first.
 */
export function PublishCard({ projectPath, ship }: Props): React.JSX.Element {
  const { t, tf, tr, locale, codeDir } = useTranslation()
  /* Arabic text gets its own right-to-left direction; in English nothing is added. */
  const textDir = codeDir ? ('rtl' as const) : undefined
  const [busy, setBusy] = useState(false)
  const [raw, setRaw] = useState<AppPublishPlan | null>(null)
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState<{ key: string; ok: boolean } | null>(null)
  // A plan belongs to the project it was read from — never show one project's plan on another.
  const forProject = useRef(projectPath)
  useEffect(() => {
    forProject.current = projectPath
    setRaw(null)
    setFailed(false)
    setBusy(false)
    setCopied(null)
  }, [projectPath])

  // The plan arrives in English. In another language it is built again from the same facts (names only),
  // so switching language re-words what is on screen without reading the project a second time.
  const plan = useMemo(() => {
    if (!raw) return null
    if (locale === 'en' || !raw.source) return withShipReadiness(raw, ship)
    return withShipReadiness(buildPublishPlan(raw.source, tr), ship, tr)
  }, [raw, ship, locale, tr])

  const load = async (): Promise<void> => {
    if (!projectPath || busy) return
    const asked = projectPath
    setBusy(true)
    setFailed(false)
    try {
      const r = await window.studio.publishPlan(asked)
      if (forProject.current === asked) setRaw(r)
    } catch {
      if (forProject.current === asked) setFailed(true)
    } finally {
      if (forProject.current === asked) setBusy(false)
    }
  }

  /** Copy only. "Copied" is shown after the clipboard accepts the text, never before. */
  const copy = async (key: string, command: string): Promise<void> => {
    let ok = false
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(command)
        ok = true
      }
    } catch {
      ok = false
    }
    setCopied({ key, ok })
  }

  let mark: { icon: IconName; cls: string } = { icon: 'circle-dashed', cls: 'iv-check-idle' }
  let status = t('review.notChecked')
  if (busy) {
    mark = { icon: 'dot', cls: 'iv-check-busy' }
    status = t('review.publish.reading')
  } else if (failed) {
    mark = { icon: 'ban', cls: 'iv-check-error' }
    status = t('review.couldNotCheck')
  } else if (plan) {
    if (plan.safety === 'blocked') {
      mark = { icon: 'ban', cls: 'iv-check-error' }
      status = t('review.publish.status.blocked')
    } else if (!plan.targets.length) {
      mark = { icon: 'circle-dashed', cls: 'iv-check-idle' }
      status = t('review.publish.status.none')
    } else if (plan.safety === 'clear') {
      mark = { icon: 'check', cls: 'iv-check-ok' }
      status = t('review.publish.status.clear')
    } else {
      mark = { icon: 'alert', cls: 'iv-check-warn' }
      status = t(plan.safety === 'unchecked' ? 'review.publish.status.unchecked' : 'review.publish.status.caution')
    }
  }

  return (
    <section className={`iv-check iv-publish ${mark.cls}`} aria-label={t('review.publish.title')}>
      <div className="iv-check-head">
        <span className="iv-check-mark" aria-hidden="true"><Icon name={mark.icon} size={13} /></span>
        <span className="iv-check-name" dir={textDir}>{t('review.publish.title')}</span>
        <span className="iv-check-status" role="status" dir={textDir}>{status}</span>
        <span className="spacer" />
        <button type="button" className="btn btn-sm" onClick={() => void load()} disabled={busy || !projectPath}>
          {raw || failed ? t('review.checkAgain') : t('review.publish.show')}
        </button>
      </div>
      <div className="iv-check-scope muted small" dir={textDir}>{locale === 'en' ? PUBLISH_DISCLAIMER : t('review.publish.disclaimer')}</div>

      {failed && <div className="iv-caveat iv-caveat-error small" dir={textDir}>{t('review.publish.couldNotRun')}</div>}

      {plan && (
        <div className="iv-check-body">
          <p className="iv-publish-verdict" dir={textDir}>{plan.verdict}</p>

          {plan.blockers.length > 0 && (
            <ul className="iv-publish-blockers" aria-label={t('review.publish.blockersLabel')} dir={textDir}>
              {plan.blockers.map((b) => (
                <li key={b.id}>
                  <b>{b.title}.</b> {b.detail}
                </li>
              ))}
            </ul>
          )}

          {plan.targets.map((target) => (
            <div key={target.id} className="iv-publish-target">
              <div className="iv-publish-target-head">
                <span className="iv-publish-target-name" dir={textDir}>{target.name}</span>
                <span className={`iv-sev ws-badge ${target.confidence === 'configured' ? 'ws-badge-cloud' : 'ws-badge-server'}`}>{t(`review.publish.badge.${target.confidence}`)}</span>
              </div>
              <p className="muted small iv-publish-note" dir={textDir}>{target.why}</p>
              <ol className="iv-publish-steps" dir={textDir}>
                {target.steps.map((s, n) => {
                  const key = `${target.id}#${n}`
                  return (
                    <li key={key}>
                      <b>{s.title}.</b> {s.detail}
                      {s.command && (
                        <div className="iv-publish-cmd">
                          <code dir={codeDir}>{s.command}</code>
                          <button type="button" className="btn btn-sm" onClick={() => void copy(key, s.command as string)} aria-label={tf('review.publish.copyLabel', { command: tr.ltr(s.command) })}>
                            {/* Copy command: it never runs one. */}
                            {t('review.copyCommand')}
                          </button>
                          {copied?.key === key && (
                            <span className="muted small" role="status">
                              {t(copied.ok ? 'review.publish.copied' : 'review.publish.copyFailed')}
                            </span>
                          )}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ol>
            </div>
          ))}

          {plan.notes.map((n) => (
            <p key={n} className="iv-caveat muted small" dir={textDir}>
              <Icon name="alert" size={10} /> {n}
            </p>
          ))}
          <p className="muted small iv-publish-note" dir={textDir}>{t('review.publish.readNote')}</p>
        </div>
      )}
    </section>
  )
}
