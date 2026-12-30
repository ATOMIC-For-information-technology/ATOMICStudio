import React from 'react'
import { useTranslation } from '../i18n'
import { Icon } from './Icon'
import type { ProjectTab } from '../../../shared/types'

interface Props {
  tabs: ProjectTab[]
  self: number
  /** This project's own tab (Preview, or "New tab" on the start screen). */
  children: React.ReactNode
}

/** The projects open in this window, in a fixed order, with this one's own tab in its place. */
export function ProjectTabs({ tabs, self, children }: Props): React.JSX.Element {
  const { t, tr } = useTranslation()
  const at = tabs.findIndex((p) => p.id === self)
  const other = (p: ProjectTab): React.JSX.Element => {
    const name = p.name ?? t('shell.tabs.newTab')
    const open = (): void => void window.studio.tabActivate(p.id)
    return (
      <div
        key={p.id}
        className="tab tab-project"
        role="tab"
        aria-selected={false}
        tabIndex={0}
        title={p.path ?? undefined}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            open()
          }
        }}
      >
        <span className={`badge badge-${p.status}`} aria-hidden="true" />
        <span className="tab-name">{name}</span>
        <CloseProjectTab id={p.id} label={tr.tf('shell.tabs.close', { name: tr.ltr(name) })} />
      </div>
    )
  }
  return (
    <>
      {tabs.slice(0, Math.max(0, at)).map(other)}
      {children}
      {tabs.slice(at + 1).map(other)}
      <button
        type="button"
        className="tab-add"
        onClick={() => void window.studio.tabNew()}
        title={t('shell.tabs.addTitle')}
        aria-label={t('shell.tabs.add')}
      >
        <Icon name="plus" size={13} />
      </button>
    </>
  )
}

export function CloseProjectTab({ id, label }: { id: number; label: string }): React.JSX.Element {
  return (
    <button
      type="button"
      className="tab-close"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        void window.studio.tabClose(id)
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <span aria-hidden="true">×</span>
    </button>
  )
}
