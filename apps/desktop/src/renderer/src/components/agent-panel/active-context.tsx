import React from 'react'
import type { ContextData } from './types'
import { EmptyState } from './empty-state'
import { useTranslation } from '../../i18n'

/**
 * Section 3b — Active Context. Where the agent currently lives in the
 * project: workspace, current folder, current file, and how many files
 * depend on it (a count straight off the real blast-radius graph — never
 * invented file names). Replaces the old flat Active Files chip list, which
 * had no "where am I" signal at all.
 */
export function ActiveContext({ context }: { context: ContextData }): React.JSX.Element {
  const { t, tn, codeDir } = useTranslation()
  if (!context.currentFile) {
    return <EmptyState icon="compass" text={t('agent.context.empty')} />
  }
  return (
    <div className="ap-context">
      <div className="ap-context-row">
        <span className="ap-context-k">{t('agent.context.workspace')}</span>
        <span className="ap-context-v">{context.workspace}</span>
      </div>
      {context.folder && (
        <div className="ap-context-row">
          <span className="ap-context-k">{t('agent.context.folder')}</span>
          <span className="ap-context-v mono" dir={codeDir}>{context.folder}</span>
        </div>
      )}
      <div className="ap-context-row">
        <span className="ap-context-k">{t('agent.context.file')}</span>
        <span className="ap-context-v mono current" dir={codeDir}>{context.currentFile}</span>
      </div>
      {context.dependents !== null && context.dependents > 0 && (
        <div className="ap-context-row">
          <span className="ap-context-k">{t('agent.context.dependedOnBy')}</span>
          <span className="ap-context-v">
            {tn('count.files', context.dependents)}
          </span>
        </div>
      )}
    </div>
  )
}
