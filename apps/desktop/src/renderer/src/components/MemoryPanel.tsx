import React, { useCallback, useEffect, useState } from 'react'
import { Icon } from './Icon'
import { useTranslation } from '../i18n'
import type { MemoryEntry, MemoryKind, MemoryStats } from '../../../shared/types'

interface Props {
  projectPath: string
  onMsg: (type: 'ok' | 'err', text: string) => void
  /** Show the kind filter row. Insight's Memory view uses it; other hosts get the plain list. */
  showFilter?: boolean
}

/** The kinds a person adds by hand, in the order they tend to think of them. */
const KINDS: { id: MemoryKind }[] = [
  { id: 'goal' },
  { id: 'forbidden' },
  { id: 'business-rule' },
  { id: 'decision' },
  { id: 'convention' },
  { id: 'design-rule' },
  { id: 'file' },
  { id: 'bug' },
  { id: 'debt' },
  { id: 'pending' },
  { id: 'preference' },
  { id: 'idea' }
]

/** Kinds that are always sent to the AI, whatever the task — worth showing, so the list isn't a guess. */
const ALWAYS: MemoryKind[] = ['forbidden', 'business-rule']

/**
 * Project Memory — what this project knows, and what the AI is told before every task.
 *
 * Two things this panel deliberately makes visible, because memory that works invisibly is memory
 * nobody can correct: **who wrote each item** (you or the AI), and **exactly what a given task would
 * load**, via the preview box — the same retrieval the agent runs, not an approximation of it.
 */
export function MemoryPanel({ projectPath, onMsg, showFilter = false }: Props): React.JSX.Element {
  const { t, tf, tn, tr, codeDir } = useTranslation()
  const kindName = (k: MemoryKind): string => t(`insight.memory.kind.${k}`)
  const [entries, setEntries] = useState<MemoryEntry[]>([])
  const [stats, setStats] = useState<MemoryStats | null>(null)
  const [kind, setKind] = useState<MemoryKind>('goal')
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<{ entries: MemoryEntry[]; omitted: number } | null>(null)
  const [task, setTask] = useState('')
  /* Filter, not a second list. "Decisions" used to be its own product beside Memory — but
     `main/memory.ts` already folds `listDecisions()` in as `kind: 'decision'`, so the two lists were
     the same rows twice. One list, filtered by kind, is the same feature without the duplicate. */
  const [only, setOnly] = useState<MemoryKind | 'all'>('all')

  const refresh = useCallback(async () => {
    if (!projectPath) return
    setEntries(await window.studio.memoryList(projectPath))
    setStats(await window.studio.memoryStats(projectPath))
  }, [projectPath])

  useEffect(() => {
    void refresh()
  }, [refresh])

  /* The agent writes memory while it works, so this list has to follow it. Without this the panel
     shows what memory looked like when it mounted — and the user, who has just watched the agent
     say "Remembered", sees no sign of it. Same pattern the Replay panel uses. */
  useEffect(() => {
    return window.studio.onAgentEvent((ev) => {
      if (ev.type === 'done' || ev.type === 'error') void refresh()
      else if (ev.type === 'tool' && ev.tool === 'remember') void refresh()
    })
  }, [refresh])

  const add = useCallback(async () => {
    const typed = text.trim()
    if (!typed) return
    const saved = await window.studio.memoryAdd(projectPath, { kind, text: typed })
    setText('')
    if (!saved) onMsg('err', t('insight.memory.wasEmpty'))
    void refresh()
  }, [projectPath, kind, text, onMsg, refresh, tr])

  return (
    <div className="memory-panel">
      <div className="settings-subhead">
        {t('insight.memory.title')}
        {stats && <span className="muted small"> · {tn('insight.memory.items', stats.total)}{stats.stale ? ` · ${tn('insight.memory.staleCount', stats.stale)}` : ''}</span>}
      </div>
      <p className="muted small">
        {t('insight.memory.about')}
      </p>

      <div className="mem-add">
        <select className="text-input mem-kind" value={kind} onChange={(e) => setKind(e.target.value as MemoryKind)}>
          {KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {kindName(k.id)}
            </option>
          ))}
        </select>
        <input
          className="text-input"
          placeholder={t('insight.memory.placeholder')}
          dir={codeDir ? 'auto' : undefined}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void add()}
        />
        <button className="btn btn-sm btn-primary" onClick={() => void add()} disabled={!text.trim()}>
          {t('insight.memory.remember')}
        </button>
      </div>

      {stats && (
        <label className="settings-toggle" title={tf('insight.memory.syncTitle', { path: tr.ltr(projectPath) })}>
          <input
            type="checkbox"
            checked={stats.syncToProject}
            onChange={async (e) => {
              await window.studio.memorySetSync(projectPath, e.target.checked)
              onMsg(
                'ok',
                e.target.checked
                  ? t('insight.memory.syncOn')
                  : t('insight.memory.syncOff')
              )
              void refresh()
            }}
          />
          <span>
            {t('insight.memory.syncBefore')}<code dir={codeDir}>ATOMIC-MEMORY.md</code>{t('insight.memory.syncAfter')}
          </span>
        </label>
      )}

      {showFilter && entries.length > 0 && (
        <div className="mem-filters" role="group" aria-label={t('insight.memory.filter')}>
          <button type="button" className={`btn btn-sm ${only === 'all' ? 'toggled' : ''}`} aria-pressed={only === 'all'} onClick={() => setOnly('all')}>
            {t('insight.memory.all')} ({entries.length})
          </button>
          {KINDS.filter((k) => entries.some((e) => e.kind === k.id)).map((k) => (
            <button
              key={k.id}
              type="button"
              className={`btn btn-sm ${only === k.id ? 'toggled' : ''}`}
              aria-pressed={only === k.id}
              onClick={() => setOnly(only === k.id ? 'all' : k.id)}
            >
              {kindName(k.id)} ({entries.filter((e) => e.kind === k.id).length})
            </button>
          ))}
        </div>
      )}
      {entries.length === 0 && <p className="muted small">{t('insight.memory.empty')}</p>}
      {entries.length > 0 && entries.filter((e) => only === 'all' || e.kind === only).length === 0 && (
        <p className="muted small">{t('insight.memory.emptyKind')}</p>
      )}
      {entries.filter((e) => only === 'all' || e.kind === only).map((e) => (
        <div key={e.id} className={`debt-row mem-row ${e.stale ? 'mem-stale' : ''}`}>
          <span className={`ws-badge mem-${e.kind}`}>{kindName(e.kind)}</span>
          <span className="debt-detail" title={e.text}>
            {codeDir ? <bdi>{e.text}</bdi> : e.text}
            {e.source === 'agent' && (
              <span className="ws-badge mem-by-ai" title={t('insight.memory.byAiTitle')}>
                <Icon name="robot" size={10} /> {t('insight.memory.byAi')}
              </span>
            )}
            {ALWAYS.includes(e.kind) && <span className="muted small mem-always"> · {t('insight.memory.always')}</span>}
            {e.stale && <span className="muted small"> · {t('insight.memory.gone')}</span>}
          </span>
          <button
            className="btn btn-sm"
            title={e.pinned ? t('insight.memory.unpinTitle') : t('insight.memory.pinTitle')}
            onClick={async () => {
              await window.studio.memoryPin(projectPath, e.id, !e.pinned)
              void refresh()
            }}
          >
            {e.pinned ? t('insight.memory.unpin') : t('insight.memory.pin')}
          </button>
          <button
            className="btn btn-sm"
            title={t('insight.memory.forgetTitle')}
            onClick={async () => {
              await window.studio.memoryForget(projectPath, e.id)
              void refresh()
            }}
          >
            {t('insight.memory.forget')}
          </button>
        </div>
      ))}

      {/* The honest version of "trust me, it's using your memory": run the real retrieval. */}
      <div className="settings-subhead">{t('insight.memory.whatLoads')}</div>
      <div className="mem-add">
        <input
          className="text-input"
          placeholder={t('insight.memory.taskPlaceholder')}
          dir={codeDir ? 'auto' : undefined}
          value={task}
          onChange={(e) => setTask(e.target.value)}
          onKeyDown={async (e) => {
            if (e.key === 'Enter' && task.trim()) setPreview(await window.studio.memoryPreview(projectPath, task))
          }}
        />
        <button
          className="btn btn-sm"
          disabled={!task.trim()}
          onClick={async () => setPreview(await window.studio.memoryPreview(projectPath, task))}
        >
          {t('insight.memory.preview')}
        </button>
      </div>
      {preview && (
        <div className="mem-preview">
          {preview.entries.length === 0 && <p className="muted small">{t('insight.memory.previewEmpty')}</p>}
          {preview.entries.map((e) => (
            <div key={e.id} className="mem-preview-row">
              <span className={`ws-badge mem-${e.kind}`}>{kindName(e.kind)}</span>
              <span className="debt-detail" dir={codeDir ? 'auto' : undefined}>{e.text}</span>
            </div>
          ))}
          {preview.omitted > 0 && (
            <p className="muted small">
              {tn('insight.memory.omitted', preview.omitted)}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
