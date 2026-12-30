import React, { useEffect, useRef, useState } from 'react'
import { Icon } from '../Icon'
import type { BlastRadius, ConfigAdvisory, StagedSecretGuard } from '../../../../shared/types'
import type { AppliedFile, DiffFile } from './types'
import { EmptyState } from './empty-state'
import { DiffLines } from '../DiffLines'
import { useTranslation, type Translator } from '../../i18n'
import { speak } from '../../../../shared/say'

/** Animates a number toward `target` over `duration`ms — used to count diff stats up/down on change. */
function useCountUp(target: number, duration = 350): number {
  const [display, setDisplay] = useState(target)
  const prevRef = useRef(target)

  useEffect(() => {
    const from = prevRef.current
    const to = target
    prevRef.current = target
    if (from === to) return
    let raf = 0
    const start = performance.now()
    const tick = (t: number): void => {
      const p = Math.min(1, (t - start) / duration)
      setDisplay(Math.round(from + (to - from) * p))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])

  return display
}

/** The +added / −removed line-count pair, counting up from its previous value on change. */
function DiffStats({ added, removed }: { added: number; removed: number }): React.JSX.Element {
  const a = useCountUp(added)
  const r = useCountUp(removed)
  /* "+3 −1" is a figure, not a sentence: inside right-to-left text the signs jump to the other side
     of their digits ("3+ 1−") unless the pair is pinned left-to-right. Nothing is added in English. */
  const { codeDir } = useTranslation()
  return (
    <span className="diff-stats" dir={codeDir}>
      <span className="add">+{a}</span> <span className="del">−{r}</span>
    </span>
  )
}

interface Props {
  files: DiffFile[]
  applied: AppliedFile[]
  /** Blast Radius per path, async-enriched by the container from the import graph. */
  blast: Record<string, BlastRadius>
  /** Wiring/Config advisory per path (package.json, .env, CI…). */
  config: Record<string, ConfigAdvisory>
  /** Secret Leak Guard hits per path — staged edits only, never carries the value. */
  secrets: Record<string, StagedSecretGuard>
  onApply: (ids: string[] | 'all') => void
  onReject: (ids: string[] | 'all') => void
}

/** Short blast-radius chip text; the full plain-English summary lives in the title. */
export function blastText(b: BlastRadius, tr: Translator): string {
  if (b.isEntry) return tr.t('agent.safety.entryPoint')
  if (b.band === 'high') return tr.tf('agent.safety.relyOnIt', { n: b.reach })
  if (b.band === 'medium') return tr.tn('agent.safety.dependents', b.dependents)
  return tr.t('agent.safety.lowImpact')
}

/** Blast Radius chip — shared by staged and applied cards. The full explanation
 *  is duplicated onto aria-label so it reaches screen readers, not just mouse hover. */
function BlastChip({ blast }: { blast: BlastRadius }): React.JSX.Element {
  const { tr } = useTranslation()
  const summary = speak(tr, blast.said, blast.summary)
  return (
    <span className={`blast-chip blast-${blast.band}`} title={summary} aria-label={summary}>
      {blastText(blast, tr)}
    </span>
  )
}

/** Wiring/Config chip — only on well-known plumbing files, never ordinary code. */
function WiringChip({ advisory }: { advisory: ConfigAdvisory }): React.JSX.Element | null {
  const { tr } = useTranslation()
  if (!advisory.sensitive) return null
  const label = speak(tr, advisory.saidLabel, advisory.label)
  const why = speak(tr, advisory.saidWhy, advisory.why)
  return (
    <span className="wiring-chip" title={why} aria-label={`${label} — ${why}`}>
      <Icon name="settings" size={11} /> {label}
    </span>
  )
}

/**
 * Section 6 — Diff Preview. Pending staged edits live in `.staged` (Apply /
 * Reject per file and for all — the existing staged-edit workflow); applied
 * edits move to `.staged.applied` with their verify badge. Both card kinds
 * carry the guardrail chips: confidence, blind-edit, blast radius, wiring —
 * and staged cards additionally show the Secret Leak Guard.
 */
export function DiffPreview({ files, applied, blast, config, secrets, onApply, onReject }: Props): React.JSX.Element {
  const [openId, setOpenId] = useState<string | null>(null)
  const { t, tf, tr, codeDir } = useTranslation()

  if (files.length === 0 && applied.length === 0) {
    return <EmptyState icon="pencil" text={t('agent.diff.empty')} />
  }

  return (
    <div className="ap-diff">
      {files.length > 0 && (
        <div className="staged">
          <div className="staged-head">
            {tf('agent.diff.proposed', { n: files.length })}
            <span className="spacer" />
            <button type="button" className="btn btn-sm" onClick={() => onApply('all')}>
              {t('agent.diff.applyAll')}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onReject('all')}>
              {t('agent.diff.rejectAll')}
            </button>
          </div>
          {files.map((f) => {
            const open = openId === f.id
            const b = blast[f.path]
            const cfg = config[f.path]
            const secret = secrets[f.path]
            return (
              <div key={f.id} className="diff-card">
                <button
                  type="button"
                  className="diff-title"
                  onClick={() => setOpenId(open ? null : f.id)}
                  aria-expanded={open}
                >
                  <span className="diff-caret"><Icon name={open ? 'chevron-down' : 'chevron-right'} size={11} /></span>
                  <span className="diff-file" title={f.path} dir={codeDir}>{f.path}</span>
                  <span className={`conf-meter ${f.confidenceClass}`}>
                    {f.confidence}% <span className="conf-basis">{f.confidenceBasis}</span>
                  </span>
                  {f.blind && <span className="blindedit-chip"><Icon name="alert" size={10} /> {t('agent.safety.blind')}</span>}
                  {b && <BlastChip blast={b} />}
                  {cfg && <WiringChip advisory={cfg} />}
                  {secret && (
                    <span className="secret-chip" title={speak(tr, secret.said, secret.message)} aria-label={tf('agent.safety.secretAria', { message: speak(tr, secret.said, secret.message) })}>
                      <Icon name="lock" size={10} /> {t('agent.safety.secret')}
                    </span>
                  )}
                  <DiffStats added={f.added} removed={f.removed} />
                </button>
                {/* Code is always left-to-right. On the Arabic screen it gets its own left-to-right box; in
                    English nothing is wrapped, so the page is exactly as it was. */}
                {open && (codeDir ? <div dir={codeDir}><DiffLines lines={f.diff} /></div> : <DiffLines lines={f.diff} />)}
                <div className="diff-actions">
                  <button type="button" className="btn btn-sm" onClick={() => onApply([f.id])}>
                    {t('agent.diff.apply')}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onReject([f.id])}>
                    {t('agent.diff.reject')}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {applied.length > 0 && (
        <div className="staged applied">
          <div className="staged-head">{tf('agent.diff.recentlyApplied', { n: applied.length })}</div>
          {applied.map((a) => {
            const b = blast[a.path]
            const cfg = config[a.path]
            return (
              <div className="diff-card applied-card" key={a.key}>
                <div className="diff-title">
                  <span className="diff-file" title={a.path} dir={codeDir}>{a.path}</span>
                  {a.verify === 'verified' ? (
                    <span className="conf-meter conf-high"><Icon name="check" size={11} /> {tf('agent.diff.verified', { n: a.confidence })}</span>
                  ) : a.verify === 'failed' ? (
                    <span className="conf-meter conf-low">{tf('agent.diff.checkFailed', { n: a.confidence })}</span>
                  ) : (
                    <span className="conf-meter conf-mid">{tf('agent.diff.unchecked', { n: a.confidence })}</span>
                  )}
                  {a.blind && <span className="blindedit-chip"><Icon name="alert" size={10} /> {t('agent.safety.blind')}</span>}
                  {b && <BlastChip blast={b} />}
                  {cfg && <WiringChip advisory={cfg} />}
                  <DiffStats added={a.added} removed={a.removed} />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
