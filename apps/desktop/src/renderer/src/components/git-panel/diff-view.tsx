import React from 'react'
import { Icon } from '../Icon'
import { DiffLines } from '../DiffLines'
import { useTranslation } from '../../i18n'
import { speak } from '../../../../shared/say'
import type { GitDiffMode, GitFileDiff } from '../../../../shared/types'

interface Props {
  file: string
  mode: GitDiffMode
  loading: boolean
  diff: GitFileDiff | null
  onOpen: () => void
  onClose: () => void
}

/**
 * The diff for one row, in the mode its list implies.
 *
 * The header names the comparison in words, because the whole point of the 2026-09-02 change is
 * that a staged row and an unstaged row of the same `MM` file show DIFFERENT things — and a
 * reader has to be able to tell which one they are looking at. Binary, oversized and conflicted
 * files each get a sentence instead of an empty box: an empty pane reads as a bug, not an answer.
 */
export function DiffView({ file, mode, loading, diff, onOpen, onClose }: Props): React.JSX.Element {
  const { t, tf, tn, tr, codeDir } = useTranslation()
  const stats = diff && !diff.binary && mode !== 'conflict' && (
    <span className="diff-stats" dir={codeDir}>
      <span className="add">+{diff.added}</span> <span className="del">−{diff.removed}</span>
    </span>
  )
  return (
    <div className="scm-detail" role="region" aria-label={tf('scm.diff.label', { file: tr.ltr(file) })}>
      <div className="scm-detail-head">
        <span className="scm-detail-file" title={file} dir={codeDir}>{file}</span>
        <span className="scm-detail-mode" title={t('scm.diff.comparing')}>{t(`scm.diff.${mode}`)}</span>
        {!loading && stats}
        <span className="spacer" />
        <button type="button" className="btn btn-sm" onClick={onOpen} title={t('scm.diff.openTitle')}>
          <Icon name="external-link" size={11} /> {t('scm.diff.open')}
        </button>
        <button type="button" className="scm-icon-btn" onClick={onClose} aria-label={t('scm.diff.close')} title={t('scm.diff.closeTitle')}>
          <Icon name="close" size={12} />
        </button>
      </div>
      <div className="scm-detail-body">
        {loading ? (
          <div className="muted small scm-detail-note">{t('scm.diff.reading')}</div>
        ) : !diff || diff.error ? (
          <div className="muted small scm-detail-note">{diff?.error === undefined ? t('scm.diff.none') : speak(tr, diff.said, diff.error)}</div>
        ) : mode === 'conflict' ? (
          <div className="small scm-detail-note">
            {diff.conflictHunks === 0
              ? t('scm.diff.noMarkers')
              : tn('scm.diff.hunks', diff.conflictHunks ?? 0)}
          </div>
        ) : diff.binary ? (
          <div className="muted small scm-detail-note">{t('scm.diff.binary')}</div>
        ) : diff.lines.length === 0 ? (
          <div className="muted small scm-detail-note">
            {mode === 'untracked' ? t('scm.diff.emptyFile') : mode === 'staged' ? t('scm.diff.sameStaged') : t('scm.diff.sameUnstaged')}
          </div>
        ) : (
          <>
            <DiffLines lines={diff.lines} className="diff-body scm-detail-lines" />
            {diff.truncated && (
              <div className="muted small scm-detail-note">{t('scm.diff.truncated')}</div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
