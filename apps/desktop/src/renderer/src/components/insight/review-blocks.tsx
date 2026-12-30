import React from 'react'
import type { DependencyReport } from '../../../../shared/types'
import { runbookIn, type Runbook } from '../../../../shared/runbook'
import { EN, speak, type Translator } from '../../../../shared/say'
import { useTranslation } from '../../i18n'

/**
 * The result blocks of two project-review checks — Dependencies and Run Doctor.
 *
 * They live in their own file (no window, no app calls) so the headless suite can render
 * them for real and read the words a person would see, instead of trusting a look at the source.
 */

/**
 * Were package licenses actually read? A plain statement either way.
 *
 * `licensesChecked` is a number only when the packages are installed and their declared licenses
 * were read. Anything else means they were NOT checked — and "no license notes" must never be
 * allowed to read as "all licenses are fine" when nothing was looked at.
 *
 * The reason is given only when it is known: the audit reports `null` when the packages are not
 * installed. When the field is absent altogether (a project with no package.json — there is nothing
 * to install), saying "packages not installed yet" would be a guess, so no reason is claimed.
 */
export function licensesCheckedLine(report: Pick<DependencyReport, 'licensesChecked'>, tr: Translator = EN): string {
  const n = report.licensesChecked
  if (n === undefined) return tr.t('review.licenses.unknown')
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return tr.t('review.licenses.notInstalled')
  return tr.tn('review.licenses.checked', n)
}

export function DependencyFindings({ report }: { report: DependencyReport }): React.JSX.Element {
  const { t, tr, codeDir } = useTranslation()
  const textDir = codeDir ? ('rtl' as const) : undefined
  return (
    <>
      <p className={report.ok ? 'ok-box' : 'error-box'} dir={textDir}>{speak(tr, report.said, report.verdict)}</p>
      <p className="muted small iv-licenses-checked" dir={textDir}>{licensesCheckedLine(report, tr)}</p>
      <ul className="iv-list">
        {report.findings.map((f, i) => (
          <li key={i} className="iv-row">
            <span className={`iv-sev ws-badge iv-sev-tag-${f.severity}`}>{t(`review.severity.${f.severity}`)}</span>
            <span className="iv-row-text debt-detail" title={speak(tr, f.said, f.message)} dir={textDir}>{speak(tr, f.said, f.message)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

export function RunSteps({ runbook: made, onCopy }: { runbook: Runbook; onCopy: (text: string) => void }): React.JSX.Element {
  const { t, tf, tr, codeDir } = useTranslation()
  const textDir = codeDir ? ('rtl' as const) : undefined
  const runbook = React.useMemo(() => runbookIn(made, tr), [made, tr])
  return (
    <>
      <p className={runbook.ready === 'ready' ? 'ok-box' : 'error-box'} dir={textDir}>{runbook.verdict}</p>
      <ul className="iv-list">
        {runbook.steps.map((s, i) => (
          <li key={i} className="iv-row">
            <span className={`iv-sev ws-badge iv-sev-tag-${s.severity}`}>{t(`review.stepKind.${s.kind}`)}</span>
            {/* A guessed step is marked as one, so its command is never read as THE command. */}
            {s.guess && (
              <span className="iv-sev ws-badge iv-sev-tag-medium iv-guess" title={t('review.bestGuessTitle')}>
                {t('review.bestGuess')}
              </span>
            )}
            <span className="iv-row-text debt-detail" title={s.detail} dir={textDir}><b>{s.title}</b> — {s.detail}</span>
            {s.command && (
              <button
                type="button"
                className="btn btn-sm iv-cmd"
                title={tf(s.guess ? 'review.copyGuessTitle' : 'review.copyTitle', { command: tr.ltr(s.command) })}
                onClick={() => onCopy(s.command as string)}
              >
                {t('review.copyCommand')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
