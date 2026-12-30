import React from 'react'
import { Icon } from '../Icon'
import { key } from '../../keys'
import { splitRow } from './derive'
import { FileIcon } from '../FileIcon'
import type { ScmItem, ScmList } from './derive'
import { useTranslation } from '../../i18n'
import type { Translator } from '../../i18n'

const ago = (ts: number, tr: Translator): string => {
  const m = Math.round((Date.now() - ts) / 60000)
  if (m < 2) return tr.t('scm.ago.now')
  if (m < 60) return tr.tn('scm.ago.minutes', m)
  const h = Math.round(m / 60)
  return h < 48 ? tr.tn('scm.ago.hours', h) : tr.tn('scm.ago.days', Math.round(h / 24))
}

export interface RowHandlers {
  onClick: (index: number, e: React.MouseEvent) => void
  onContextMenu: (index: number, e: React.MouseEvent) => void
  onToggleSection: (id: string) => void
  onSectionAction: (id: string) => void
  onOpen: (file: string) => void
  onDiscard: (file: string) => void
  onAct: (list: ScmList, file: string) => void
  onToggleCommit: (hash: string) => void
  onLoadMore: () => void
}

interface Props {
  item: ScmItem
  index: number
  focused: boolean
  selected: boolean
  pending: boolean
  busy: boolean
  h: RowHandlers
}

/**
 * One 22px row of the Source Control list, whatever it is: a section header with its count and
 * bulk action, a changed file, a commit, a commit's file, or a note.
 *
 * Hover actions are IN the layout at all times (opacity 0 → 1), so nothing reflows under the
 * pointer and the status letter never shifts. Every icon-only button has an accessible name and
 * a tooltip. Rows are `role="option"`, focusable by key from the windowed list, and carry
 * `aria-selected` so a screen reader hears the multi-selection as it grows.
 */
export function ScmRow({ item, index, focused, selected, pending, busy, h }: Props): React.JSX.Element {
  const { t, tf, tr, codeDir } = useTranslation()
  const common = { 'data-key': item.key, 'data-index': index, tabIndex: -1 as const }

  if (item.kind === 'section') {
    const bulk = item.id === 'unstaged' ? t('scm.list.stageAll') : item.id === 'staged' ? t('scm.list.unstageAll') : null
    return (
      <div
        {...common}
        role="option"
        aria-selected={false}
        aria-expanded={!item.collapsed}
        className={`scm-row scm-section${focused ? ' scm-focus' : ''}`}
        onClick={(e) => { h.onClick(index, e); h.onToggleSection(item.id) }}
      >
        <Icon name={item.collapsed ? (codeDir ? 'chevron-left' : 'chevron-right') : 'chevron-down'} size={11} />
        <span className="scm-section-title">{item.title}</span>
        <span className="scm-count" dir={codeDir} title={item.countExact ? `${item.count}` : tf('scm.list.atLeast', { n: item.count })}>
          {item.count}{item.countExact ? '' : '+'}
        </span>
        <span className="spacer" />
        {bulk && item.count > 0 && (
          <span className="scm-acts">
            <button
              type="button"
              className="scm-act"
              aria-label={tf('scm.menu.counted', { action: bulk, n: item.count })}
              title={bulk}
              disabled={busy}
              onClick={(e) => { e.stopPropagation(); h.onSectionAction(item.id) }}
            >
              <Icon name={item.id === 'unstaged' ? 'plus' : 'minus'} size={11} />
            </button>
          </span>
        )}
      </div>
    )
  }

  if (item.kind === 'row') {
    const { name, dir } = splitRow(item.row.file)
    const r = item.row
    const list = item.list
    const untracked = r.code === '?'
    const canDiscard = list === 'unstaged' && !untracked
    const file = tr.ltr(r.file)
    const kind = t(`scm.kind.${r.kind}`)
    const actLabel = tf(list === 'staged' ? 'scm.row.unstage' : list === 'unstaged' ? 'scm.row.stage' : 'scm.row.resolve', { file })
    // The English half is spelled out because scripts/test-agent.cjs reads this file for it.
    const openHint = codeDir ? tf('scm.row.openHint', { keys: key('Enter') }) : `${key('Enter')}: open`
    return (
      <div
        {...common}
        role="option"
        aria-selected={selected}
        className={`scm-row scm-file${selected ? ' scm-sel' : ''}${focused ? ' scm-focus' : ''}${pending ? ' scm-pending' : ''}`}
        title={tf('scm.row.title', {
          file: r.orig ? tf('scm.row.was', { file, orig: tr.ltr(r.orig) }) : file,
          kind,
          action: t(`scm.row.act.${list}`),
          open: openHint
        })}
        onClick={(e) => h.onClick(index, e)}
        onContextMenu={(e) => h.onContextMenu(index, e)}
      >
        {/* Same theme as the Explorer and the tabs — a file that is `.ts` in the tree is `.ts` here. */}
        <FileIcon name={splitRow(r.file).name} className="scm-file-icon" />
        <span className="scm-leaf" dir={codeDir}>{name}</span>
        {dir && <span className="scm-dir" dir={codeDir}>{dir}</span>}
        {r.orig && <span className="scm-dir" dir={codeDir} title={tf('scm.row.renamedFrom', { file: tr.ltr(r.orig) })}>← {r.orig}</span>}
        <span className="spacer" />
        <span className="scm-acts">
          <button
            type="button"
            className="scm-act"
            aria-label={tf('scm.row.openAria', { file })}
            title={t('scm.menu.open')}
            onClick={(e) => { e.stopPropagation(); h.onOpen(r.file) }}
          >
            <Icon name="external-link" size={11} />
          </button>
          {canDiscard && (
            <button
              type="button"
              className="scm-act scm-act-danger"
              aria-label={tf('scm.row.discardAria', { file })}
              title={t('scm.row.discardTitle')}
              disabled={busy || pending}
              onClick={(e) => { e.stopPropagation(); h.onDiscard(r.file) }}
            >
              <Icon name="undo" size={11} />
            </button>
          )}
          <button
            type="button"
            className="scm-act"
            aria-label={actLabel}
            title={actLabel}
            disabled={busy || pending}
            onClick={(e) => { e.stopPropagation(); h.onAct(list, r.file) }}
          >
            <Icon name={list === 'staged' ? 'minus' : list === 'unstaged' ? 'plus' : 'check'} size={11} />
          </button>
        </span>
        <span className={`scm-status scm-kind-${r.kind}`} title={kind} aria-label={kind}>
          {r.code}
        </span>
      </div>
    )
  }

  if (item.kind === 'commit') {
    const c = item.commit
    return (
      <div
        {...common}
        role="option"
        aria-selected={false}
        aria-expanded={item.open}
        className={`scm-row scm-commit${focused ? ' scm-focus' : ''}`}
        title={`${c.hash} — ${c.subject}`}
        onClick={(e) => { h.onClick(index, e); h.onToggleCommit(c.hash) }}
      >
        <Icon name={item.open ? 'chevron-down' : codeDir ? 'chevron-left' : 'chevron-right'} size={11} />
        {/* The ABBREVIATION is shown and the full hash is what we hold: `title` carries the id a
            user would copy, and every action addresses `c.hash`, never these seven characters. */}
        <code className="scm-hash" dir={codeDir}>{c.short}</code>
        {/* A commit message is the author's own words, in whatever language they wrote it. */}
        <span className="scm-subject">{codeDir ? <bdi>{c.subject}</bdi> : c.subject}</span>
        <span className="scm-dir">{codeDir ? <bdi>{c.author}</bdi> : c.author} · {ago(c.ts, tr)}</span>
      </div>
    )
  }

  if (item.kind === 'more') {
    return (
      <div
        {...common}
        role="option"
        aria-selected={false}
        className={`scm-row scm-more${focused ? ' scm-focus' : ''}`}
        onClick={(e) => { h.onClick(index, e); if (!item.loading) h.onLoadMore() }}
      >
        <span className="scm-more-label">{item.loading ? t('scm.loading') : t('scm.list.loadMore')}</span>
      </div>
    )
  }

  if (item.kind === 'commit-file') {
    return (
      <div {...common} role="option" aria-selected={false} className={`scm-row scm-commit-file${focused ? ' scm-focus' : ''}`} onClick={(e) => h.onClick(index, e)}>
        <code className="scm-commit-file-text" dir={item.loading ? undefined : codeDir}>{item.text}</code>
      </div>
    )
  }

  return (
    <div {...common} role="option" aria-selected={false} className={`scm-row scm-note scm-note-${item.tone}${focused ? ' scm-focus' : ''}`} onClick={(e) => h.onClick(index, e)}>
      {item.tone === 'warn' && <Icon name="alert" size={11} />}
      <span>{item.text}</span>
    </div>
  )
}
