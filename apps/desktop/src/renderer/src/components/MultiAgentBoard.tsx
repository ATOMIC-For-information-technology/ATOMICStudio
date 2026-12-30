import React, { useEffect, useState } from 'react'
import { Icon, type IconName } from './Icon'
import type { AgentState, AgentTask } from '../../../shared/types'
import { EN, type Translator } from '../../../shared/say'
import { useTranslation } from '../i18n'

// `running` is the filled dot (not an hourglass) for two reasons: it matches the running mark the
// Workspace Health strip and the Execution Timeline use, so one concept reads the same
// across all three surfaces of this panel; and the dot is monochrome, so the
// `.task-running .task-icon { color: var(--amber) }` rule actually applies to it — a
// colour emoji ignores CSS `color` outright, so the amber never rendered.
const statusIcon = (s: AgentTask['status']): IconName =>
  s === 'running' ? 'dot' : s === 'done' ? 'check' : s === 'error' ? 'close' : s === 'cancelled' ? 'ban' : s === 'queued' ? 'circle-dashed' : 'stop'

/** "just now" / "3m ago" / "2h ago" — a relative read on when a run last moved, never a raw timestamp. */
function relativeTime(ts: number, now: number, tr: Translator = EN): string {
  const s = Math.max(0, Math.floor((now - ts) / 1000))
  if (s < 5) return tr.t('tools.board.justNow')
  if (s < 60) return tr.tn('tools.board.seconds', s)
  const m = Math.floor(s / 60)
  if (m < 60) return tr.tn('tools.board.minutes', m)
  return tr.tn('tools.board.hours', Math.floor(m / 60))
}

/**
 * One teammate card: status verb, the task itself, an indeterminate
 * progress bar while running, and turns/staged facts plus a relative "last
 * activity" — turning a flat task list into a roster. Every field comes
 * straight off AgentTask; nothing here is invented.
 */
function TeammateCard({
  task,
  now
}: {
  task: AgentTask
  now: number
}): React.JSX.Element {
  const { t, tf, tr } = useTranslation()
  const lastActivity = task.endedAt ?? task.startedAt

  return (
    <div className={`agent-task task-${task.status}`}>
      <span className="task-icon">
        <Icon name={statusIcon(task.status)} size={task.status === 'running' ? 9 : 12} />
      </span>
      <div className="task-body">
        <div className="task-top">
          <span className="task-verb">{t(`tools.board.status.${task.status}`)}</span>
          <span className="task-time">{relativeTime(lastActivity, now, tr)}</span>
        </div>
        <span className="task-instruction" title={task.summary || task.error || task.instruction}>
          {task.instruction}
        </span>
        {task.status === 'running' && (
          <div className="task-bar">
            <div className="task-bar-fill indeterminate" />
          </div>
        )}
        {task.status !== 'queued' && (
          <span className="task-meta">
            {tf('tools.board.turn', { n: task.turns })}
            {task.stagedCount > 0 ? tf('tools.board.staged', { n: task.stagedCount }) : ''}
          </span>
        )}
      </div>
    </div>
  )
}

/**
 * Multi-Agent Board — a compact, collapsible roster of agent runs: the live
 * one (with a ticking turn count), anything queued behind it, and a bounded
 * history of recently-finished runs with their outcome.
 *
 * `state` is passed down from AgentPanel (which already holds it as `snap`)
 * rather than fetched here via a second onAgentEvent subscription + its own
 * agentState() poll — two independent components deciding when to refetch
 * the same snapshot, on different event-type filters, was a duplication that
 * would silently drift the moment either filter was updated without the other.
 */
export function MultiAgentBoard({
  state
}: {
  state: AgentState | null
}): React.JSX.Element | null {
  const { t, tf } = useTranslation()
  const [open, setOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  // Relative "last activity" labels stay fresh while the roster is visible.
  useEffect(() => {
    if (!open) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [open])

  if (!state) return null
  const active = state.active && state.active.status === 'running' ? state.active : null
  const queued = state.queuedTasks ?? []
  const finished = state.finished ?? []
  if (!active && queued.length === 0 && finished.length === 0) return null

  return (
    <div className="agent-board">
      <button
        className="agent-board-head"
        onClick={() => setOpen((o) => !o)}
        title={t('tools.board.headTitle')}
        aria-expanded={open}
      >
        <span className="agent-board-caret"><Icon name={open ? 'chevron-down' : 'chevron-right'} size={11} /></span>
        {t('tools.board.head')}
        <span className="agent-board-count">{active ? t('tools.board.oneRunning') : ''}{tf('tools.board.recent', { n: finished.length })}</span>
      </button>
      {open && (
        <div className="agent-board-list">
          {active && <TeammateCard task={active} now={now} />}
          {/* queued tasks have no real runId yet (backend stamps a shared -1 sentinel
              until they're promoted), so the array index is the only key available. */}
          {queued.map((q, i) => (
            <TeammateCard key={`q${i}`} task={q} now={now} />
          ))}
          {finished.map((f, i) => (
            <TeammateCard key={`f${f.runId}-${i}`} task={f} now={now} />
          ))}
        </div>
      )}
    </div>
  )
}
