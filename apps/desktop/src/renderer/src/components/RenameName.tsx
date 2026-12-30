import React, { useEffect, useRef, useState } from 'react'
import { useTranslation } from '../i18n'

interface Props {
  name: string
  /** True when this item is already the one in front: a click on its name then means "rename". */
  current: boolean
  className: string
  /** An empty name puts the original back. */
  onRename: (name: string) => void
}

/**
 * A name you change where it stands, as in Finder: the first click selects the item, a click on the
 * name of the selected one edits it. Enter or clicking away keeps the new name, Escape drops it.
 */
export function RenameName({ name, current, className, onRename }: Props): React.JSX.Element {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const editing = draft !== null
  useEffect(() => {
    if (editing) input.current?.select()
  }, [editing])

  if (draft === null) {
    return (
      <span
        className={className}
        title={current ? t('shell.tabs.rename') : undefined}
        onClick={(e) => {
          if (!current) return
          e.stopPropagation()
          setDraft(name)
        }}
      >
        {name}
      </span>
    )
  }
  const finish = (keep: boolean): void => {
    setDraft(null)
    if (keep && draft.trim() !== name) onRename(draft.trim())
  }
  return (
    <input
      ref={input}
      className="rename-input"
      dir="auto"
      autoFocus
      maxLength={60}
      value={draft}
      size={Math.max(6, Math.min(24, draft.length + 1))}
      aria-label={t('shell.tabs.renameLabel')}
      onChange={(e) => setDraft(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        // The strip's own arrow/Enter/Space handling must not see the typing.
        e.stopPropagation()
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter') finish(true)
        else if (e.key === 'Escape') finish(false)
      }}
    />
  )
}
