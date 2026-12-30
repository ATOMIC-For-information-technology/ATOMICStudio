import React, { useEffect, useRef, useState } from 'react'
import { Icon } from '../Icon'
import type { IconName } from '../Icon'
import type { BundleDelta, BundleFileChange, BundleMeasure } from '../../../../shared/types'
import { formatBytes } from '../../../../shared/sizefmt'
import { formatPercent } from '../../../../shared/sizefmt'
import { speak } from '../../../../shared/say'
import { useTranslation, type Translator } from '../../i18n'

interface Props {
  projectPath: string
  /** Developer Mode shows which files changed; Builder Mode gets the sentence and the totals. */
  advanced: boolean
}

/** The one byte formatter (shared with the main process) — a magnitude only; the words carry the direction. */
export function sizeText(n: number, tr: Translator): string {
  const v = Math.round(Math.abs(Number.isFinite(n) ? n : 0))
  return v < 1024 ? tr.tn('review.size.bytes', v) : tr.ltr(formatBytes(n))
}

/** "Your app got 12 KB bigger (3%)", the same sentence main writes, from the same two totals. */
export function sizeHeadline(d: Pick<BundleDelta, 'totalBefore' | 'delta'>, tr: Translator): string {
  if (d.delta === 0) return tr.t('review.size.same')
  const words = tr.tf(d.delta > 0 ? 'review.size.bigger' : 'review.size.smaller', { size: sizeText(d.delta, tr) })
  if (!(d.totalBefore > 0)) return words
  const share = (Math.abs(d.delta) / d.totalBefore) * 100
  return words + tr.tf('review.size.percent', { percent: share < 1 ? tr.t('review.size.underOne') : formatPercent(share) })
}

function changeText(c: BundleFileChange, tr: Translator): string {
  return tr.tf(`review.size.changeText.${c.kind}`, { before: sizeText(c.before, tr), after: sizeText(c.after, tr), delta: sizeText(c.delta, tr) })
}

/**
 * "Check app size" — an opt-in measurement of the build that is already on disk.
 *
 * Nothing here runs on its own and nothing here builds the project: the button measures the
 * output folder as it stands and compares it with the last time the button was pressed. Because
 * it can only describe the last build somebody ran, an out-of-date build is called out in words
 * above the numbers rather than letting a stale figure read as the current one.
 *
 * It reuses the review-check row's look on purpose, including its "Not checked" resting state: a
 * size that has never been measured must not look like a size that did not change.
 */
export function BundleSizeCard({ projectPath, advanced }: Props): React.JSX.Element {
  const { t, tf, tn, tr, locale, codeDir } = useTranslation()
  /* Arabic text gets its own right-to-left direction; in English nothing is added. */
  const textDir = codeDir ? ('rtl' as const) : undefined
  const size = (n: number): string => sizeText(n, tr)
  const when = (ts: number | null): string => (ts ? tr.ltr(new Date(ts).toLocaleString()) : t('review.size.unknownTime'))
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<BundleMeasure | null>(null)
  /** A function, so a failure already on screen follows a language switch. */
  const [failed, setFailed] = useState<((tr: Translator) => string) | null>(null)
  // A result belongs to the project it was measured in — never show one project's size on another.
  const forProject = useRef(projectPath)
  useEffect(() => {
    forProject.current = projectPath
    setResult(null)
    setFailed(null)
    setBusy(false)
  }, [projectPath])

  /* `pick` is only passed by the folder buttons: a folder name remembers that folder as "the app"
     for this project, null hands the choice back to Studio. Either way the SAME measurement runs
     afterwards, so there is still exactly one place a size is measured from. */
  const run = async (pick?: string | null): Promise<void> => {
    if (!projectPath || busy) return
    const asked = projectPath
    setBusy(true)
    setFailed(null)
    try {
      if (pick !== undefined) {
        const saved = await window.studio.setBundleOutput(asked, pick)
        if (!saved.ok) {
          if (forProject.current === asked) setFailed(() => (l: Translator) => speak(l, saved.said, saved.error ?? l.t('review.size.pickNotSaved')))
          return
        }
      }
      const r = await window.studio.measureBundle(asked)
      if (forProject.current === asked) setResult(r)
    } catch {
      if (forProject.current === asked) setFailed(() => (l: Translator) => l.t('review.size.couldNotRun'))
    } finally {
      if (forProject.current === asked) setBusy(false)
    }
  }

  const snap = result?.snapshot ?? null
  const delta = result?.delta ?? null
  const noOutput = !!result && !snap
  // More than one folder holds a build: which one is "the app" is the person's call, not a guess.
  const candidates = result?.candidates ?? []
  const chosenDir = result?.chosenDir ?? null
  const usingPick = !!snap && !!chosenDir && snap.outputDir === chosenDir

  let mark: { icon: IconName; cls: string } = { icon: 'circle-dashed', cls: 'iv-check-idle' }
  let status = t('review.notChecked')
  if (busy) {
    mark = { icon: 'dot', cls: 'iv-check-busy' }
    status = t('review.size.measuring')
  } else if (failed) {
    mark = { icon: 'ban', cls: 'iv-check-error' }
    status = t('review.couldNotCheck')
  } else if (noOutput) {
    mark = { icon: 'circle-dashed', cls: 'iv-check-idle' }
    status = t('review.size.nothingYet')
  } else if (snap) {
    // Out of date or incomplete is a warning; otherwise the measurement simply happened — growth
    // is information, not a failure, so it is never painted red.
    const caution = snap.stale || result?.partial
    mark = caution ? { icon: 'alert', cls: 'iv-check-warn' } : { icon: 'check', cls: 'iv-check-ok' }
    status = delta ? sizeHeadline(delta, tr) : tf('review.size.inTotal', { size: size(snap.total) })
  }

  return (
    <div className={`iv-check iv-bundle ${mark.cls}`}>
      <div className="iv-check-head">
        <span className="iv-check-mark" aria-hidden="true"><Icon name={mark.icon} size={13} /></span>
        <span className="iv-check-name" dir={textDir}>{t('review.size.title')}</span>
        <span className="iv-check-status" role="status" dir={textDir}>{status}</span>
        <span className="spacer" />
        <button type="button" className="btn btn-sm" onClick={() => void run()} disabled={busy || !projectPath}>
          {result || failed ? t('review.checkAgain') : t('review.size.check')}
        </button>
      </div>
      <div className="iv-check-scope muted small" dir={textDir}>{t('review.size.scope')}</div>

      {failed && <div className="iv-caveat iv-caveat-error small" dir={textDir}>{failed(tr)}</div>}

      {noOutput && (
        <div className="iv-check-body">
          <p className="muted small iv-bundle-line" dir={textDir}>
            {/* "No finished build was found in the usual places" — never "this was not built": only the usual folders were looked in. */}
            {result?.error === 'no build output yet' ? t('review.size.noOutput') : speak(tr, result?.said, result?.error ?? t('review.size.notMeasured'))}
          </p>
        </div>
      )}

      {snap && (
        <div className="iv-check-body">
          {snap.stale && (
            <p className="warn-box small iv-bundle-line" dir={textDir}>
              <Icon name="alert" size={11} /> {locale === 'en' && snap.staleNote ? snap.staleNote : t('review.size.stale')}
            </p>
          )}
          <div className="iv-tiles">
            <span className="iv-tile" dir={textDir}>{tf('review.size.total', { size: size(snap.total) })}</span>
            <span className="iv-tile" dir={textDir}>{tn('review.size.files', snap.fileCount)}</span>
            <span className="iv-tile" dir={textDir}>{tf('review.size.measuredIn', { dir: tr.ltr(snap.outputDir) })}{usingPick ? t('review.size.yourPick') : ''}</span>
          </div>
          {chosenDir && !usingPick && (
            <p className="muted small iv-bundle-line" dir={textDir}>
              {tf('review.size.pickEmpty', { picked: tr.ltr(chosenDir), dir: tr.ltr(snap.outputDir) })}
            </p>
          )}
          {candidates.length > 1 && (
            <div className="iv-bundle-pick">
              <p className="muted small iv-bundle-line" dir={textDir}>
                {usingPick
                  ? t('review.size.pickedOne')
                  : tf('review.size.pickOne', { dir: tr.ltr(snap.outputDir) })}
              </p>
              <div className="iv-tiles" style={{ marginTop: 6 }} role="group" aria-label={t('review.size.pickLabel')}>
                {candidates.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="btn btn-sm"
                    aria-pressed={c === snap.outputDir}
                    disabled={busy || (usingPick && c === chosenDir)}
                    onClick={() => void run(c)}
                  >
                    {tr.ltr(c)}{c === snap.outputDir ? ' ✓' : ''}
                  </button>
                ))}
                {chosenDir && (
                  <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void run(null)}>
                    {/* "Let Studio choose" */}
                    {t('review.size.letStudio')}
                  </button>
                )}
              </div>
            </div>
          )}
          <p className="muted small iv-bundle-line" dir={textDir}>
            {delta
              ? tf('review.size.compared', { when: when(result?.previousAt ?? null), before: size(delta.totalBefore), after: size(delta.totalAfter) })
              : t('review.size.firstCheck')}
          </p>
          {snap.sourceMapCount > 0 && (
            <p className="muted small iv-bundle-line" dir={textDir}>
              {tn('review.size.maps', snap.sourceMapCount, { size: size(snap.sourceMapBytes) })}
            </p>
          )}
          {result?.partial && (
            <p className="iv-caveat muted small" dir={textDir}>
              <Icon name="alert" size={10} /> {t('review.size.partial')}
            </p>
          )}
          {advanced && delta && delta.top.length > 0 && (
            <>
              <div className="iv-bundle-sub muted small" dir={textDir}>{t('review.size.changedMost')}</div>
              <ul className="iv-list">
                {delta.top.map((c) => (
                  <li key={`${c.kind}:${c.path}`} className="iv-row">
                    <span className="iv-sev ws-badge">{t(`review.size.change.${c.kind}`)}</span>
                    <span className="iv-row-text debt-detail" title={c.path}>
                      {tr.ltr(c.path)} <span className="muted small" dir={textDir}>{changeText(c, tr)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  )
}
