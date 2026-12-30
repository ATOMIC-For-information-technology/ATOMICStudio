import React, { useMemo, useState } from 'react'
import { Icon } from './Icon'
import { useTranslation, type Translator } from '../i18n'
import type { DesignReview, DiffLine, TokenApplyPlan } from '../../../shared/types'
import { extractTokens } from '../../../shared/design-tokens'

interface Props {
  design: DesignReview
  projectPath: string
  /** Bump the IDE's refresh key + re-run the review after a successful apply. */
  /** The files that were actually rewritten — the caller must re-read any open tab for them, or a
   *  stale buffer would silently write the old content back on the next save. */
  onApplied: (writtenFiles: string[]) => void
}

/**
 * Design tokens: the suggested :root block (copyable) plus a SAFE, preview-first Apply.
 * "Preview apply" plans a per-file hex→var(--token) rewrite (writes nothing); the user
 * unchecks any file, picks where the :root block lands, then Apply writes the opted-in
 * files under one checkpoint (revert in one click via Time-Machine / Undo).
 */
export function ApplyTokensPanel({ design, projectPath, onApplied }: Props): React.JSX.Element | null {
  const { t, tf, tn, tr, codeDir } = useTranslation()
  /* Arabic text gets its own right-to-left direction; in English nothing is added. */
  const textDir = codeDir ? ('rtl' as const) : undefined
  const tok = useMemo(() => extractTokens(design), [design])
  const [plans, setPlans] = useState<TokenApplyPlan[] | null>(null)
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [target, setTarget] = useState('')
  const [openDiff, setOpenDiff] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<((tr: Translator) => string) | null>(null)

  if (!tok.tokens.length) return null

  const preview = async (): Promise<void> => {
    setBusy(true)
    setResult(null)
    try {
      const p = await window.studio.planApplyTokens(projectPath, tok.tokens)
      setPlans(p)
      setChecked(Object.fromEntries(p.map((x) => [x.file, true]))) // all opted-in by default
      // Default the :root block into the file with the most replacements (else a new sheet).
      setTarget(p.length ? [...p].sort((a, b) => b.replacements - a.replacements)[0].file : 'tokens.css')
    } finally {
      setBusy(false) // never leave the button stuck disabled if the IPC ever rejects
    }
  }

  const apply = async (): Promise<void> => {
    const files = Object.keys(checked).filter((f) => checked[f])
    setBusy(true)
    let res: Awaited<ReturnType<typeof window.studio.applyTokens>>
    try {
      res = await window.studio.applyTokens(projectPath, files, tok.tokens, tok.css, target || 'tokens.css')
    } finally {
      setBusy(false)
    }
    if (res.ok) {
      setResult(() => (l: Translator) => l.tn('review.tokens.applied', res.filesWritten))
      setPlans(null)
      onApplied([...files, target || 'tokens.css'])
    } else {
      setResult(() => (l: Translator) => l.tf('review.tokens.failed', { error: res.error ? l.ltr(res.error) : l.t('review.tokens.unknownError') }))
    }
  }

  const totalReplacements = (plans ?? []).filter((p) => checked[p.file]).reduce((n, p) => n + p.replacements, 0)

  return (
    <div className="design-tokens">
      <div className="git-row">
        <span className="muted small" dir={textDir}>{tf('review.tokens.intro', { n: tok.tokens.length })}</span>
        <span className="spacer" />
        <button className="btn btn-sm" title={t('review.tokens.extractTitle')} onClick={() => { const c = navigator.clipboard; if (c) void c.writeText(tok.css).catch(() => {}) }}>{t('review.tokens.extract')}</button>
        <button className="btn btn-sm btn-primary" disabled={busy} title={t('review.tokens.previewTitle')} onClick={() => void preview()}>{t('review.tokens.preview')}</button>
      </div>
      <pre className="token-block" dir={codeDir}>{tok.css}</pre>

      {result && <div className="apply-result muted small" dir={textDir}>{result(tr)}</div>}

      {plans && (
        <div className="apply-preview">
          {plans.length === 0 ? (
            <div className="muted small" dir={textDir}>{t('review.tokens.none')}</div>
          ) : (
            <>
              <div className="settings-subhead" dir={textDir}>{tf('review.tokens.previewHead', { files: tn('count.files', plans.length), replacements: tn('review.tokens.replacements', totalReplacements) })}</div>
              {plans.map((p) => (
                <React.Fragment key={p.file}>
                  <div className="debt-row apply-row">
                    <label className="apply-check">
                      <input type="checkbox" checked={!!checked[p.file]} onChange={(e) => setChecked((c) => ({ ...c, [p.file]: e.target.checked }))} />
                    </label>
                    <span className="debt-detail apply-file"><b dir={codeDir}>{p.file}</b> <span className="muted small" dir={textDir}>— {tn('review.tokens.replacements', p.replacements)}</span></span>
                    <button className="btn btn-sm" onClick={() => setOpenDiff((d) => (d === p.file ? null : p.file))}><Icon name={openDiff === p.file ? 'chevron-down' : 'chevron-right'} size={11} /> {t('review.tokens.diff')}</button>
                  </div>
                  {openDiff === p.file && (
                    <pre className="diff-body" dir={codeDir}>
                      {p.diff.map((l: DiffLine, k) => (
                        <div key={k} className={`dl dl-${l.kind}`}>
                          {l.kind === 'add' ? '+ ' : l.kind === 'del' ? '− ' : '  '}
                          {l.text}
                        </div>
                      ))}
                    </pre>
                  )}
                </React.Fragment>
              ))}
              <div className="git-row apply-actions">
                <label className="muted small" dir={textDir}>{t('review.tokens.target')}
                  <select className="text-input apply-target" value={target} onChange={(e) => setTarget(e.target.value)}>
                    {plans.map((p) => <option key={p.file} value={p.file}>{p.file}</option>)}
                    <option value="tokens.css">{tf('review.tokens.newFile', { file: tr.ltr('tokens.css') })}</option>
                  </select>
                </label>
                <span className="spacer" />
                <button className="btn btn-sm" disabled={busy} onClick={() => { setPlans(null); setOpenDiff(null) }}>{t('review.tokens.cancel')}</button>
                <button className="btn btn-sm btn-primary" disabled={busy || totalReplacements === 0} title={t('review.tokens.applyTitle')} onClick={() => void apply()}>{t('review.tokens.apply')}</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
