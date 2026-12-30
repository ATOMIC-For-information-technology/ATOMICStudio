import React, { useCallback, useEffect, useState } from 'react'
import { Icon } from './Icon'
import { undoLabel } from './undo-label'
import { useTranslation } from '../i18n'
import type { UndoHistoryEntry } from '../../../shared/types'

interface Props {
  /** Called with the restored files after a revert so the IDE can refresh. */
  onReverted: (files: string[]) => void
}

/**
 * P11 — the undo timeline. Every change Studio made this session (manual saves,
 * AI edits, agent applies, auto-fixes) in one list, newest first, with
 * "Revert to before this" at any point. The stack never touches the user's own
 * git history.
 */
export function HistoryPanel({ onReverted }: Props): React.JSX.Element {
  const { t, tr, locale, codeDir } = useTranslation()
  const [entries, setEntries] = useState<UndoHistoryEntry[]>([])
  const [marks, setMarks] = useState<{ id: string; label: string; ts: number }[]>([])
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(() => {
    void window.studio.getUndoHistory().then(setEntries)
    void window.studio.undoCheckpoints().then(setMarks)
  }, [])

  useEffect(refresh, [refresh])

  const restoreMark = useCallback(
    async (id: string) => {
      setBusy(true)
      let res: Awaited<ReturnType<typeof window.studio.restoreCheckpoint>>
      try {
        res = await window.studio.restoreCheckpoint(id)
      } finally {
        setBusy(false) // never leave the button stuck disabled if the IPC ever rejects
      }
      refresh()
      if (res.restored.length) onReverted(res.restored)
    },
    [refresh, onReverted]
  )

  const revertTo = useCallback(
    async (stackIndex: number) => {
      setBusy(true)
      let res: Awaited<ReturnType<typeof window.studio.undoTo>>
      try {
        res = await window.studio.undoTo(stackIndex)
      } finally {
        setBusy(false)
      }
      refresh()
      if (res.restored.length) onReverted(res.restored)
    },
    [refresh, onReverted]
  )

  const time = (ts: number): string =>
    new Date(ts).toLocaleTimeString(locale === 'ar' ? 'ar-u-nu-latn' : undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  const fileName = (p: string): string => p.split('/').pop() ?? p

  return (
    <div className="history-drawer panel-pane" dir={codeDir ? 'rtl' : undefined}>
      <div className="logs-body history-body">
        {marks.length > 0 && (
          <>
            <div className="settings-subhead">{t('shell.history.checkpoints')}</div>
            {marks.slice().reverse().map((m) => (
              <div key={m.id} className="hist-row hist-mark">
                <span className="hist-time"><Icon name="clock" size={11} /> {time(m.ts)}</span>
                <span className="hist-label" title={undoLabel(m.label, tr)}>{undoLabel(m.label, tr)}</span>
                <button className="btn btn-sm" disabled={busy} title={t('shell.history.restoreTitle')} onClick={() => void restoreMark(m.id)}>
                  <Icon name="undo" size={11} /> {t('shell.history.restore')}
                </button>
              </div>
            ))}
            <div className="settings-subhead">{t('shell.history.every')}</div>
          </>
        )}
        {entries.length === 0 && (
          <div className="muted">{t('shell.history.empty')}</div>
        )}
        {entries
          .map((e, stackIndex) => ({ ...e, stackIndex }))
          .reverse()
          .map((e) => (
            <div key={e.stackIndex} className="hist-row">
              <span className="hist-time">{time(e.ts)}</span>
              <span className="hist-label" title={`${undoLabel(e.label, tr)} — ${tr.ltr(e.file)}`}>
                {undoLabel(e.label, tr)} <span className="hist-file" dir={codeDir}>({fileName(e.file)})</span>
              </span>
              <button
                className="btn btn-sm"
                disabled={busy}
                title={t('shell.history.revertTitle')}
                onClick={() => revertTo(e.stackIndex)}
              >
                <Icon name="undo" size={11} /> {t('shell.history.revert')}
              </button>
            </div>
          ))}
      </div>
    </div>
  )
}
