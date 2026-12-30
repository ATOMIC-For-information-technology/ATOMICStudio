import React, { useState } from 'react'
import { Icon } from '../Icon'
import { key } from '../../keys'
import { useTranslation } from '../../i18n'
import { Menu } from './menu'
import type { MenuEntry } from './menu'

interface Props {
  value: string
  onChange: (v: string) => void
  branch: string
  stagedCount: number
  /** Staged rows outside the opened folder — a commit from here includes them. */
  outsideStaged: number
  /** Why Commit is disabled, in words, or null when it is enabled. */
  blocker: string | null
  busy: string | null
  onCommit: () => void
  menu: MenuEntry[]
  onMenu: (id: string) => void
}

/**
 * The commit composer — pinned above the change list, never below it.
 *
 * Its old position, under both file lists, put it below the fold on any working tree of a few
 * dozen files; in a 300px bottom panel with 185 changes it was simply unreachable without
 * scrolling past every row. It is now a fixed band between the header and the list: the list
 * scrolls, the composer does not.
 *
 * ⌘/Ctrl+Enter commits from inside the field. The button says exactly why it is disabled, in
 * words, right beside it — a dead primary button with no explanation is the panel's oldest
 * complaint. "Commit all" is a separate, explicit menu entry, never the default: it runs
 * `git add -A`, which is the very behaviour that was removed from plain Commit on 2026-08-31.
 */
export function Composer(p: Props): React.JSX.Element {
  const { t, tf, tn, tr, codeDir } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)
  const disabled = p.blocker !== null
  const committing = p.busy === 'commit'

  return (
    <div className="scm-composer">
      <textarea
        className="text-input scm-composer-input"
        rows={2}
        dir={codeDir ? 'auto' : undefined}
        placeholder={tf('scm.composer.placeholder', { keys: key('Enter'), branch: tr.ltr(p.branch || 'HEAD') })}
        aria-label={t('scm.composer.label')}
        value={p.value}
        disabled={committing}
        onChange={(e) => p.onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault()
            if (!disabled) p.onCommit()
          }
        }}
      />
      <div className="scm-composer-row">
        <span className="scm-composer-meta" aria-live="polite">
          {tn('scm.composer.staged', p.stagedCount)}
          {p.outsideStaged > 0 && (
            <span className="scm-composer-outside" title={t('scm.composer.outsideTitle')}>
              {' '}{tn('scm.composer.outside', p.outsideStaged)}
            </span>
          )}
        </span>
        {disabled && !committing && <span className="scm-composer-hint muted">{p.blocker}</span>}
        <span className="spacer" />
        <div className="scm-composer-actions">
          <button
            type="button"
            className="btn btn-sm btn-primary scm-commit-btn"
            disabled={disabled}
            title={p.blocker ?? tn('scm.composer.commitTitle', p.stagedCount, { keys: key('Enter') })}
            onClick={p.onCommit}
          >
            {committing ? t('scm.composer.committing') : <><Icon name="check" size={11} /> {t('scm.composer.commit')}</>}
          </button>
          <div className="scm-menu-wrap">
            <button
              type="button"
              className="btn btn-sm scm-commit-more"
              aria-label={t('scm.composer.more')}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              title={t('scm.composer.moreTitle')}
              disabled={committing}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <Icon name="chevron-down" size={11} />
            </button>
            {menuOpen && <Menu entries={p.menu} onPick={p.onMenu} onClose={() => setMenuOpen(false)} ariaLabel={t('scm.composer.menu')} rtl={!!codeDir} />}
          </div>
        </div>
      </div>
    </div>
  )
}
