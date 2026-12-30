import React from 'react'
import { MemoryPanel } from '../MemoryPanel'
import { ReplayPanel } from '../ReplayPanel'
import { InsightSection } from './insight-section'
import { InsightEmpty } from './insight-empty-state'
import type { MemoryData } from './types'
import { useTranslation } from '../../i18n'

interface Props {
  projectPath: string
  data: MemoryData
  changeToken: number
  canOpenFiles: boolean
  onOpenFile: (path: string) => void
  onMsg: (type: 'ok' | 'err', text: string) => void
  onReverted: (files: string[]) => void
}

/**
 * What this project knows that reading it could never tell you.
 *
 * That is the whole distinction from Code Map: an architecture graph can be rebuilt by parsing
 * imports, and a goal, a business rule or a forbidden change cannot be recovered from any amount
 * of source. Deleting Code Map would lose nothing; deleting this would lose everything the team
 * decided.
 *
 * Decisions are NOT a separate product here. `main/memory.ts` already folds `listDecisions()` into
 * the memory list as `kind: 'decision'` — deduped by a stable id — so the old "Project decisions"
 * section was the same rows rendered a second time, twenty lines below the first. Old records in
 * `decisions.json` are still read on every list, so nothing was migrated and nothing was dropped;
 * they are simply one filter chip in the single list now.
 *
 * History sits underneath because it is the record of what happened, not the knowledge itself.
 */
export function InsightMemory(props: Props): React.JSX.Element {
  const { t, tr, codeDir } = useTranslation()
  const ledger = props.data.ledger.data ?? []
  return (
    <div className="iv-memory">
      <MemoryPanel projectPath={props.projectPath} onMsg={props.onMsg} showFilter />

      <div className="iv-history">
        <h3 className="iv-h">{t('insight.history.title')}</h3>
        <p className="muted small">{t('insight.history.sub')}</p>

        <InsightSection title={t('insight.history.ai.title')} info={t('insight.history.ai.info')} hint={ledger.length ? String(ledger.length) : undefined}>
          {props.data.ledger.phase === 'error' ? (
            <InsightEmpty icon="ban" title={t('insight.history.ai.error')} detail={props.data.ledger.error} />
          ) : ledger.length === 0 ? (
            <InsightEmpty title={t('insight.history.ai.empty')} />
          ) : (
            <ul className="iv-list">
              {ledger.slice(0, 12).map((e, i) => (
                <li key={i} className="iv-row">
                  <span className="iv-sev ws-badge" dir={codeDir}>{e.model}</span>
                  <span className="iv-row-text debt-detail" title={`${e.file} — ${e.why}`}><b>{tr.ltr(e.file)}</b> — {codeDir ? <bdi>{e.why}</bdi> : e.why}</span>
                  {props.canOpenFiles && <button type="button" className="btn btn-sm" onClick={() => props.onOpenFile(e.file)}>{t('insight.openFile')}</button>}
                </li>
              ))}
            </ul>
          )}
        </InsightSection>

        <InsightSection title={t('insight.history.replay.title')} info={t('insight.history.replay.info')}>
          <ReplayPanel
            projectPath={props.projectPath}
            refreshKey={props.changeToken}
            onOpenFile={props.onOpenFile}
            onReverted={props.onReverted}
          />
        </InsightSection>
      </div>
    </div>
  )
}
