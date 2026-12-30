import React from 'react'
import { Icon } from '../Icon'
import { CheckRow } from './check-row'
import { BundleSizeCard } from './BundleSizeCard'
import { DependencyFindings, RunSteps } from './review-blocks'
import { InsightEmpty } from './insight-empty-state'
import { ApplyTokensPanel } from '../ApplyTokensPanel'
import { coverageNote, moreLine } from '../../../../shared/coverage'
import { speak, type Translator } from '../../../../shared/say'
import { useTranslation } from '../../i18n'
import type { SecurityReport } from '../../../../shared/types'
import type { ActionItem } from '../../../../shared/actionplan'
import type { CheckId, CheckView, ReviewData } from './types'

interface Props {
  projectPath: string
  data: ReviewData
  checks: CheckView[]
  busy: boolean
  hasResults: boolean
  /** Developer Mode only — the design check and its token writer are the engineering half. */
  advanced: boolean
  canOpenFiles: boolean
  onRunAll: () => void
  onRunCheck: (id: CheckId) => void
  onOpenFileAtLine: (file: string, line?: number) => void
  onOpenFile: (path: string) => void
  onFixWithAi: (item: ActionItem) => void
  onGenerateTests: () => void
  onExportCompliance: () => void
  onTokensApplied: (written?: string[]) => void
  onCopy: (text: string) => void
}

/**
 * The security verdict in the reader's language. A clean answer keeps its note about what was NOT read
 * right behind it, exactly as main writes it in English: a partly-read project is never just "clean".
 */
export function securityVerdict(r: SecurityReport, tr: Translator): string {
  if (tr.locale === 'en' || !r.said?.length) return r.verdict
  const [answer, ...rest] = r.said
  const note = r.ok ? coverageNote(r.coverage, 'files', tr) : ''
  return [speak(tr, [answer], ''), note, ...rest.map((s) => speak(tr, [s], ''))].filter(Boolean).join(' ')
}

/**
 * The project review: five checks, one workflow.
 *
 * The panel this replaces gave each check its own heading and its own full-strength primary button,
 * so five equally-loud "Check…" buttons competed down the page and none of them read as the thing
 * to press. There is one primary here — Run project review — and every individual check keeps a
 * quiet "Run again" beside its own result.
 *
 * The checks run in sequence rather than together. They read the same files, and firing five scans
 * at once is what made the old screen stall; results appear as each one lands.
 */
export function InsightReview(props: Props): React.JSX.Element {
  const { data, checks, advanced } = props
  const { t, tf, tr, codeDir } = useTranslation()
  /* Arabic text gets its own right-to-left direction; in English nothing is added. */
  const textDir = codeDir ? ('rtl' as const) : undefined
  const more = data.security.data ? moreLine(data.security.data.findings.length, data.security.data.findingsTotal ?? data.security.data.findings.length, codeDir ? tr : undefined) : ''
  const visible = advanced ? checks : checks.filter((c) => c.id !== 'design')
  const ranAny = props.hasResults

  return (
    <div className="iv-review">
      <div className="iv-review-head">
        <div>
          <h3 className="iv-h" dir={textDir}>{t('review.title')}</h3>
          <p className="muted small" dir={textDir}>
            {t(ranAny ? 'review.introDone' : 'review.introNone')}
          </p>
        </div>
        <span className="spacer" />
        {/* Secondary, and only once there is something to export — a compliance report of an
            unreviewed project would be a document asserting nothing. */}
        {ranAny && (
          <button type="button" className="btn btn-sm" onClick={props.onExportCompliance} title={t('review.complianceTitle')}>
            <Icon name="download" size={11} /> {t('review.compliance')}
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={props.onRunAll} disabled={props.busy}>
          {t(props.busy ? 'review.running' : 'review.runAll')}
        </button>
      </div>

      {visible.map((check) => (
        <CheckRow key={check.id} check={check} onRun={() => props.onRunCheck(check.id)}>
          {check.id === 'security' && data.security.data && (
            <>
              <p className={data.security.data.ok ? 'ok-box' : 'error-box'} dir={textDir}>{securityVerdict(data.security.data, tr)}</p>
              {more && <p className="muted small" dir={textDir}>{more}</p>}
              <ul className="iv-list">
                {data.security.data.findings.map((f, i) => (
                  <li key={i} className="iv-row">
                    <span className={`iv-sev ws-badge iv-sev-tag-${f.severity}`}>{t(`review.severity.${f.severity}`)}</span>
                    <span className="iv-row-text debt-detail" title={speak(tr, f.said, f.message)} dir={textDir}>
                      {speak(tr, f.said, f.message)} <span className="muted small" dir={codeDir}>{f.file}{f.line ? `:${f.line}` : ''}</span>
                    </span>
                    {f.line > 0 && props.canOpenFiles && (
                      <button type="button" className="btn btn-sm" onClick={() => props.onOpenFileAtLine(f.file, f.line)}>{t('review.openFile')}</button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          {check.id === 'dependency' && data.dependency.data && <DependencyFindings report={data.dependency.data} />}

          {check.id === 'runbook' && data.runbook.data && <RunSteps runbook={data.runbook.data} onCopy={props.onCopy} />}

          {check.id === 'design' && data.design.data && (
            <>
              <p className={data.design.data.ok ? 'ok-box' : 'error-box'} dir={textDir}>{speak(tr, data.design.data.said, data.design.data.verdict)}</p>
              <div className="iv-tiles">
                <span className="iv-tile" dir={textDir}>{tf('review.design.tileHardcoded', { n: data.design.data.hardcodedColors })}</span>
                <span className="iv-tile" dir={textDir}>{tf('review.design.tileTokens', { n: data.design.data.tokensUsed })}</span>
                <span className="iv-tile" dir={textDir}>{tf('review.design.tileSpacing', { n: data.design.data.spacingScale.length })}</span>
                <span className="iv-tile" dir={textDir}>{tf('review.design.tileFonts', { n: data.design.data.fontSizeScale.length })}</span>
              </div>
              {data.design.data.palette.length > 0 && (
                <div className="iv-swatches">
                  {data.design.data.palette.slice(0, 16).map((c) => (
                    <span key={c.value} className={`design-swatch${c.isToken ? ' is-token' : ''}`} title={`${c.value} · ${c.count}×${c.isToken ? t('review.design.token') : ''}`}>
                      <span className="swatch-dot" style={{ background: c.value }} />{c.value}
                    </span>
                  ))}
                </div>
              )}
              <ul className="iv-list">
                {data.design.data.nearDuplicates.map((p, i) => (
                  <li key={i} className="iv-row">
                    <span className="iv-sev ws-badge">{t('review.design.nearDup')}</span>
                    <span className="iv-row-text debt-detail">
                      <span className="swatch-dot" style={{ background: p.a }} />{p.a} ≈ <span className="swatch-dot" style={{ background: p.b }} />{p.b} <span className="muted small">(Δ{p.distance})</span>
                    </span>
                  </li>
                ))}
              </ul>
              <ApplyTokensPanel design={data.design.data} projectPath={props.projectPath} onApplied={props.onTokensApplied} />
            </>
          )}

          {check.id === 'debt' && data.debt.data && (
            <>
              {data.debt.data.debt.length === 0 ? (
                <InsightEmpty icon="check" title={t('review.noDebt')} />
              ) : (
                <ul className="iv-list">
                  {data.debt.data.debt.map((d, i) => (
                    <li key={i} className="iv-row">
                      <span className={`iv-sev ws-badge debt-${d.kind}`}>{t(`review.debtKind.${d.kind}`)}</span>
                      <span className="iv-row-text debt-detail" title={speak(tr, d.said, d.detail)} dir={d.path === '(project)' ? textDir : codeDir}>{d.path === '(project)' ? speak(tr, d.said, d.detail) : d.path}</span>
                      {d.path !== '(project)' && props.canOpenFiles && (
                        <button type="button" className="btn btn-sm" onClick={() => props.onOpenFile(d.path)}>{t('review.openFile')}</button>
                      )}
                      {d.kind === 'untested' && props.canOpenFiles && (
                        <button type="button" className="btn btn-sm" onClick={props.onGenerateTests}>{t('review.generateTests')}</button>
                      )}
                      {d.path !== '(project)' && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => props.onFixWithAi({ severity: 'medium', kind: 'debt', title: tf('review.cleanUp', { file: tr.ltr(d.path) }), detail: speak(tr, d.said, d.detail), file: d.path })}
                        >
                          {t('review.fixWithAi')}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </CheckRow>
      ))}
      <BundleSizeCard projectPath={props.projectPath} advanced={advanced} />
    </div>
  )
}
