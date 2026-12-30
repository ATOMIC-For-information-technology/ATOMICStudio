import React, { useState } from 'react'
import type { TimelineStep } from './types'
import { Icon, type IconName } from '../Icon'
import { useTranslation, type Translator } from '../../i18n'

// One mark per tool. This column exists to tell tools apart at a glance, so no two share a mark —
// run_command and run_preview once both rendered ▶ and were indistinguishable here.
const TOOL_ICON: Record<string, IconName> = {
  list_files: 'list',
  read_file: 'file-text',
  search_files: 'search',
  run_command: 'play',
  write_file: 'pencil',
  apply_staged: 'upload',
  run_preview: 'monitor'
}

/** The tools the dictionaries have a sentence for (`agent.timeline.step.*` / `.repeated.*`). */
const KNOWN_TOOLS = new Set(['list_files', 'read_file', 'search_files', 'run_command', 'write_file', 'apply_staged', 'run_preview'])

/**
 * A pretty, human label for a tool step — "Read src/app.js", or "Read 4 times" when several identical
 * calls were grouped into one row. The wording comes from the dictionaries; the file or command is
 * kept left-to-right so it reads correctly inside an Arabic sentence. A tool the dictionaries do not
 * know is shown by its own name rather than guessed at.
 */
export const stepLabel = (step: TimelineStep, tr: Translator): string => {
  const n = step.count ?? 1
  const known = KNOWN_TOOLS.has(step.tool)
  if (n > 1) {
    if (step.tool === 'list_files') return tr.t('agent.timeline.step.list_files')
    return known ? tr.tn(`agent.timeline.repeated.${step.tool}`, n) : tr.tn('agent.timeline.repeated.unknown', n, { tool: step.tool })
  }
  return known ? tr.tf(`agent.timeline.step.${step.tool}`, { target: tr.ltr(step.detail) }) : step.tool
}

/** "0:41" while a run's start time is known, else a plain local clock time. */
function formatStepTime(ts: number, startedAt: number | null): string {
  if (startedAt !== null) {
    const total = Math.max(0, Math.floor((ts - startedAt) / 1000))
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
  }
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/**
 * One expandable step in the live execution timeline. Collapsed it shows a
 * status icon, a one-line summary, and a relative timestamp; expanding
 * reveals the step's detail, the files it touched, and its outcome.
 */
export function TimelineItem({ step, startedAt = null }: { step: TimelineStep; startedAt?: number | null }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  // The filled dot means "in flight" here, in Workspace Health and on the teammate board — one
  // concept, one mark. It used to be ▶, which collided with the run_command/run_preview ▶ in the
  // tool column of this same row: an active command rendered "▶ Ran npm test ▶ 0:12 ▸".
  const icon: IconName = step.active ? 'dot' : step.ok ? 'check' : 'close'
  const cls = step.active ? 'running' : step.ok ? 'ok' : 'error'
  const grouped = (step.count ?? 1) > 1
  const { t, tr, codeDir } = useTranslation()
  const label = stepLabel(step, tr)

  return (
    // tool-chip (+bad) is a legacy DOM hook the UI tests count — ap-tl-item rules
    // in styles.css neutralize the pill styling so the timeline look is unchanged.
    <div className={`ap-tl-item tool-chip ${step.ok ? '' : 'bad'} ${cls} ${step.active ? 'active' : ''}`}>
      <button type="button" className="ap-tl-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className={`ap-tl-icon ${step.active ? 'pulse' : ''}`}><Icon name={icon} size={step.active ? 9 : 12} /></span>
        <span className="ap-tl-label" title={label}>{label}</span>
        {grouped && <span className="ap-tl-count">×{step.count}</span>}
        <span className="ap-tl-tool">
          {TOOL_ICON[step.tool] ? <Icon name={TOOL_ICON[step.tool]} size={12} /> : '•'}
        </span>
        <span className="ap-tl-time">{formatStepTime(step.ts, startedAt)}</span>
        <span className={`ap-tl-caret ${open ? 'open' : ''}`}><Icon name="chevron-right" size={11} /></span>
      </button>
      {open && (
        <div className="ap-tl-detail">
          <div className="ap-tl-detail-row"><span className="ap-tl-k">{t('agent.timeline.tool')}</span><span className="ap-tl-v">{step.tool}</span></div>
          {step.detail && <div className="ap-tl-detail-row"><span className="ap-tl-k">{t('agent.timeline.target')}</span><span className="ap-tl-v mono" dir={codeDir}>{step.detail}</span></div>}
          <div className="ap-tl-detail-row">
            <span className="ap-tl-k">{t('agent.timeline.result')}</span>
            <span className={`ap-tl-v ${step.ok ? 'ok' : 'error'}`}>{step.active ? t('agent.timeline.running') : step.ok ? t('agent.timeline.succeeded') : t('agent.timeline.failed')}</span>
          </div>
        </div>
      )}
    </div>
  )
}