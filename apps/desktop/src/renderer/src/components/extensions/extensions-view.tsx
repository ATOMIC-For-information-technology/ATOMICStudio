import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Icon } from '../Icon'
import { SidebarSection } from '../SidebarSection'
import { ExtensionRow } from './extension-row'
import { ExtensionDetail } from './extension-detail'
import { initialsFor, type ExtItem } from './types'
import { applyTheme } from '../../theme'
import { useTranslation } from '../../i18n'
import { speak, type Said } from '../../../../shared/say'
import type { ConnectorInfo, ExtensionManifest, RegistryEntry } from '../../../../shared/types'
import type { Theme } from '../../../../shared/theme'

interface Props {
  autocompleteOn: boolean
  onAutocompleteChange: (on: boolean) => void
  autoFixOn: boolean
  onAutoFixChange: (on: boolean) => void
  airGapped: boolean
  onToggleAirGap: () => void
  onMsg: (type: 'ok' | 'err', text: string) => void
  /**
   * Where the detail page goes. The sidebar hands it to the editor area (VS Code's own placement);
   * the Settings modal has no editor area, so it omits this and the view renders detail inline.
   */
  onOpenDetail?: (item: ExtItem | null) => void
  /** The row the editor area is currently showing, so the list can mark it selected. */
  selectedKey?: string | null
}

/**
 * The Extensions view — VS Code's shape over this product's real extension model.
 *
 * The shape is borrowed wholesale: a search field, collapsible sections with count badges, and rows
 * of icon-tile + name + version + description + publisher + action. What is *not* borrowed is the
 * promise. VS Code's list is a marketplace of executable extensions; this list is four honest
 * things — the MCP connectors actually installed, the colour themes actually available, the
 * built-in Studio features that can genuinely be turned on and off, and a short curated registry.
 * Nothing here implies a `.vsix` will install (PRODUCT.md rules that out, and a UI that suggests
 * otherwise would be the exact "claims something the app can't back up" failure this codebase
 * enforces against harder than any other rule).
 *
 * The BUILT-IN section is the one addition VS Code has no equivalent for, and it earns its place:
 * Tab Autocomplete, Self-healing Auto-fix and Air-Gapped Mode were previously three checkboxes in a
 * settings tab, which made Studio's own capabilities look less real than a third-party connector.
 * They are features with an on/off state and a description — which is what a row in this list is.
 */
export function ExtensionsView({
  autocompleteOn,
  onAutocompleteChange,
  autoFixOn,
  onAutoFixChange,
  airGapped,
  onToggleAirGap,
  onMsg,
  onOpenDetail,
  selectedKey
}: Props): React.JSX.Element {
  // `tr` changes only when the language does; its `t`/`tf` are safe in every dependency list below.
  const { tr, codeDir } = useTranslation()
  const { t, tf } = tr
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([])
  const [installed, setInstalled] = useState<ExtensionManifest[]>([])
  const [themes, setThemes] = useState<Theme[]>([])
  const [activeThemeId, setActiveThemeId] = useState('')
  const [registry, setRegistry] = useState<RegistryEntry[] | null>(null)
  const [registryError, setRegistryError] = useState<{ error: string; said?: Said[] } | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [gitUrl, setGitUrl] = useState('')
  const [confirmUrl, setConfirmUrl] = useState('')
  const [showInstall, setShowInstall] = useState(false)
  const [open, setOpen] = useState({ installed: true, themes: true, builtin: true, recommended: true })
  const [inlineKey, setInlineKey] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    const [c, i, th, active] = await Promise.all([
      window.studio.connectorList(),
      window.studio.extensionsList(),
      window.studio.themeList(),
      window.studio.themeGet()
    ])
    setConnectors(c)
    setInstalled(i)
    setThemes(th)
    setActiveThemeId(active.id)
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const toggleSection = (k: keyof typeof open): void => setOpen((s) => ({ ...s, [k]: !s[k] }))

  /* ---- Rows ------------------------------------------------------------------------------ */

  const connectorItems = useMemo<ExtItem[]>(() => {
    // A connector and its manifest are two views of one installed thing; the manifest carries the
    // version and description, the connector carries the live state.
    const byId = new Map(installed.map((m) => [m.id, m]))
    return connectors.map((c) => {
      const m = byId.get(c.id)
      const approved = c.approvedTools.length
      return {
        key: `c:${c.id}`,
        id: c.id,
        name: c.name,
        publisher: m?.id ?? t(`tools.ext.source.${c.source}`),
        version: m?.version ? `v${m.version}` : '',
        description: m?.description ?? tr.ltr(c.command),
        kind: 'connector' as const,
        initials: initialsFor(c.name),
        state: c.blockedByAirGap
          ? t('tools.ext.state.airGap')
          : c.enabled
            ? tf('tools.ext.state.approved', { approved, total: c.tools.length })
            : t('tools.ext.state.disabled'),
        tone: c.blockedByAirGap ? ('warn' as const) : c.enabled ? ('ok' as const) : ('neutral' as const),
        busy: busy === c.id,
        connector: c,
        manifest: m
      }
    })
  }, [connectors, installed, busy, tr])

  const themeItems = useMemo<ExtItem[]>(
    () =>
      themes.map((th) => ({
        key: `t:${th.id}`,
        id: th.id,
        name: th.name,
        publisher: th.publisher,
        version: '',
        description: t(`tools.ext.themeDesc.${th.kind}`),
        kind: 'theme' as const,
        initials: initialsFor(th.name),
        state: t(th.id === activeThemeId ? 'tools.ext.state.active' : th.source === 'built-in' ? 'tools.ext.state.builtIn' : 'tools.ext.state.installed'),
        tone: th.id === activeThemeId ? ('ok' as const) : ('neutral' as const),
        theme: th
      })),
    [themes, activeThemeId, tr]
  )

  const builtinItems = useMemo<ExtItem[]>(
    () => [
      {
        key: 'b:autocomplete',
        id: 'autocomplete',
        name: t('tools.ext.builtin.autocomplete.name'),
        publisher: 'ATOMIC',
        version: '',
        description: t('tools.ext.builtin.autocomplete.desc'),
        kind: 'builtin' as const,
        initials: 'TA',
        state: t(autocompleteOn ? 'tools.ext.state.on' : 'tools.ext.state.off'),
        tone: autocompleteOn ? ('ok' as const) : ('neutral' as const),
        toggle: { on: autocompleteOn, set: onAutocompleteChange }
      },
      {
        key: 'b:autofix',
        id: 'autofix',
        name: t('tools.ext.builtin.autofix.name'),
        publisher: 'ATOMIC',
        version: '',
        description: t('tools.ext.builtin.autofix.desc'),
        kind: 'builtin' as const,
        initials: 'SA',
        state: t(autoFixOn ? 'tools.ext.state.on' : 'tools.ext.state.off'),
        tone: autoFixOn ? ('ok' as const) : ('neutral' as const),
        toggle: { on: autoFixOn, set: onAutoFixChange }
      },
      {
        key: 'b:airgap',
        id: 'airgap',
        name: t('tools.ext.builtin.airgap.name'),
        publisher: 'ATOMIC',
        version: '',
        description: t('tools.ext.builtin.airgap.desc'),
        kind: 'builtin' as const,
        initials: 'AG',
        state: t(airGapped ? 'tools.ext.state.blocking' : 'tools.ext.state.off'),
        tone: airGapped ? ('warn' as const) : ('neutral' as const),
        toggle: { on: airGapped, set: () => onToggleAirGap() }
      },
      {
        key: 'b:index',
        id: 'index',
        name: t('tools.ext.builtin.index.name'),
        publisher: 'ATOMIC',
        version: '',
        description: t('tools.ext.builtin.index.desc'),
        kind: 'builtin' as const,
        initials: 'PI',
        state: t('tools.ext.state.alwaysOn'),
        tone: 'neutral' as const,
        toggle: { on: true, core: true, set: () => {} }
      },
      {
        key: 'b:click',
        id: 'clicktoedit',
        name: t('tools.ext.builtin.clicktoedit.name'),
        publisher: 'ATOMIC',
        version: '',
        description: t('tools.ext.builtin.clicktoedit.desc'),
        kind: 'builtin' as const,
        initials: 'CE',
        state: t('tools.ext.state.alwaysOn'),
        tone: 'neutral' as const,
        toggle: { on: true, core: true, set: () => {} }
      }
    ],
    [autocompleteOn, autoFixOn, airGapped, onAutocompleteChange, onAutoFixChange, onToggleAirGap, tr]
  )

  const registryItems = useMemo<ExtItem[]>(
    () =>
      (registry ?? [])
        .filter((e) => !e.installed)
        .map((e) => ({
          key: `r:${e.id}`,
          id: e.id,
          name: e.name,
          publisher: e.publisher,
          version: '',
          description: e.description,
          kind: 'registry' as const,
          initials: initialsFor(e.name),
          state: t('tools.ext.state.notInstalled'),
          tone: 'neutral' as const,
          registry: e
        })),
    [registry, tr]
  )

  /**
   * Every row, in one list.
   *
   * The detail page is looked up out of this by key rather than being handed a copy of the row that
   * was clicked. That is not tidiness: a snapshot goes stale the moment the thing it describes
   * changes, and the first thing a user does on this page is enable a connector — which is exactly
   * when its tool list arrives. The snapshot version showed an empty Features tab forever.
   */
  const allItems = useMemo(
    () => [...connectorItems, ...themeItems, ...builtinItems, ...registryItems],
    [connectorItems, themeItems, builtinItems, registryItems]
  )
  const inlineDetail = inlineKey ? (allItems.find((i) => i.key === inlineKey) ?? null) : null

  // The editor-area detail lives in App's state, so it is pushed the fresh row for the same reason.
  useEffect(() => {
    if (!onOpenDetail || !selectedKey) return
    const fresh = allItems.find((i) => i.key === selectedKey)
    if (fresh) onOpenDetail(fresh)
  }, [allItems, selectedKey, onOpenDetail])

  const match = useCallback(
    (items: ExtItem[]) => {
      const q = query.trim().toLowerCase()
      if (!q) return items
      return items.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.publisher.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q)
      )
    },
    [query]
  )

  /* ---- Actions ---------------------------------------------------------------------------- */

  const select = useCallback(
    (item: ExtItem) => {
      if (onOpenDetail) onOpenDetail(item)
      else setInlineKey(item.key)
    },
    [onOpenDetail]
  )

  const setEnabled = useCallback(
    async (item: ExtItem, on: boolean) => {
      if (!item.connector) return
      setBusy(item.id)
      const res = await window.studio.connectorSetEnabled(item.id, on)
      setBusy('')
      if (!res.ok) onMsg('err', speak(tr, res.said, res.error ?? tf('tools.ext.startFailed', { name: tr.ltr(item.name) })))
      else if (on) {
        onMsg('ok', tf('tools.ext.started', { name: tr.ltr(item.name), n: res.tools?.length ?? 0 }))
      }
      await refresh()
    },
    [onMsg, refresh, tr]
  )

  const uninstall = useCallback(
    async (item: ExtItem) => {
      setBusy(item.id)
      const res = await window.studio.extensionUninstall(item.id)
      // A connector installed by hand has no extension folder to remove; drop the running server too
      // so "uninstall" never leaves a live process behind a row that no longer exists.
      await window.studio.connectorRemove(item.id)
      setBusy('')
      onMsg(res.ok ? 'ok' : 'err', res.ok ? tf('tools.ext.removed', { name: tr.ltr(item.name) }) : speak(tr, res.said, res.error ?? tf('tools.ext.removed', { name: tr.ltr(item.name) })))
      if (onOpenDetail) onOpenDetail(null)
      setInlineKey(null)
      await refresh()
    },
    [onMsg, onOpenDetail, refresh, tr]
  )

  const approveTool = useCallback(
    async (connectorId: string, tool: string, approved: boolean) => {
      await window.studio.connectorApproveTool(connectorId, tool, approved)
      await refresh()
    },
    [refresh]
  )

  const setThemeById = useCallback(
    async (id: string) => {
      applyTheme(await window.studio.themeSet(id))
      await refresh()
    },
    [refresh]
  )

  const installFolder = useCallback(async () => {
    setBusy('folder')
    const res = await window.studio.extensionInstallFolder()
    setBusy('')
    if (res.ok && res.manifest) onMsg('ok', tf('tools.ext.installedToast', { name: tr.ltr(res.manifest.name) }))
    else if (res.error && res.error !== 'cancelled') onMsg('err', speak(tr, res.said, res.error))
    await refresh()
  }, [onMsg, refresh, tr])

  const installGit = useCallback(async () => {
    const url = confirmUrl
    setConfirmUrl('')
    setBusy('git')
    const res = await window.studio.extensionInstallGit(url)
    setBusy('')
    if (res.ok && res.manifest) {
      setGitUrl('')
      onMsg('ok', tf('tools.ext.installedToast', { name: tr.ltr(res.manifest.name) }))
    } else if (res.error) onMsg('err', speak(tr, res.said, res.error))
    await refresh()
  }, [confirmUrl, onMsg, refresh, tr])

  const installTheme = useCallback(async () => {
    setBusy('theme')
    const res = await window.studio.themeInstallFile()
    setBusy('')
    if (res.ok && res.theme) {
      applyTheme(await window.studio.themeSet(res.theme.id))
      onMsg('ok', tf('tools.ext.themeInstalled', { name: tr.ltr(res.theme.name) }))
    } else if (res.error && res.error !== 'cancelled') onMsg('err', speak(tr, res.said, res.error))
    await refresh()
  }, [onMsg, refresh, tr])

  const loadRegistry = useCallback(async () => {
    setBusy('registry')
    const res = await window.studio.extensionRegistry()
    setBusy('')
    setRegistry(res.entries)
    setRegistryError(res.ok ? null : res.error !== undefined ? { error: res.error, said: res.said } : { error: 'Could not reach the registry.', said: [{ code: '@tools.ext.registryFailed' }] })
  }, [])

  const shownConnectors = match(connectorItems)
  const shownThemes = match(themeItems)
  const shownBuiltins = match(builtinItems)
  const shownRegistry = match(registryItems)
  const nothing =
    shownConnectors.length + shownThemes.length + shownBuiltins.length + shownRegistry.length === 0

  return (
    <div className="ext-view" dir={codeDir ? 'rtl' : undefined}>
      <div className="ext-search">
        <span className="ext-search-icon" aria-hidden="true">
          <Icon name="search" size={13} />
        </span>
        <input
          className="text-input"
          type="search"
          placeholder={t('tools.ext.search')}
          aria-label={t('tools.ext.search')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="button"
          className="ext-more"
          aria-expanded={showInstall}
          onClick={() => setShowInstall((v) => !v)}
          title={t('tools.ext.installFrom')}
          aria-label={t('tools.ext.installOptions')}
        >
          <Icon name="plus" size={13} />
        </button>
      </div>

      {showInstall && (
        <div className="ext-install">
          <button className="btn btn-sm" disabled={busy === 'folder'} onClick={() => void installFolder()}>
            {t(busy === 'folder' ? 'tools.ext.installing' : 'tools.ext.fromFolder')}
          </button>
          <button className="btn btn-sm" disabled={busy === 'theme'} onClick={() => void installTheme()}>
            {t(busy === 'theme' ? 'tools.ext.reading' : 'tools.ext.themeFile')}
          </button>
          <div className="ext-install-git">
            <input
              className="text-input"
              placeholder="https://github.com/owner/repo"
              aria-label={t('tools.ext.gitAria')}
              dir={codeDir}
              value={gitUrl}
              onChange={(e) => setGitUrl(e.target.value)}
            />
            <button
              className="btn btn-sm"
              disabled={!gitUrl.trim() || busy === 'git' || airGapped}
              onClick={() => setConfirmUrl(gitUrl.trim())}
            >
              {t(busy === 'git' ? 'tools.ext.installing' : 'tools.ext.install')}
            </button>
          </div>
          {airGapped && (
            <p className="muted small">
              <Icon name="lock" size={11} /> {t('tools.ext.airGapNote')}
            </p>
          )}
        </div>
      )}

      {confirmUrl && (
        <div className="error-box install-confirm">
          <div className="dp-headline">{t('tools.ext.confirmHead')}</div>
          <div className="dp-line">
            {tf('tools.ext.confirmBody', { url: tr.ltr(confirmUrl) })}
          </div>
          <div className="dp-actions">
            <button className="btn btn-sm btn-danger" onClick={() => void installGit()}>
              {t('tools.ext.confirmYes')}
            </button>
            <button className="btn btn-sm" onClick={() => setConfirmUrl('')}>
              {t('tools.ext.cancel')}
            </button>
          </div>
        </div>
      )}

      <div className="ext-sections" role="listbox" aria-label={t('tools.ext.list')}>
        <SidebarSection
          title={t('tools.ext.sections.installed')}
          open={open.installed}
          onToggle={() => toggleSection('installed')}
          count={shownConnectors.length || undefined}
        >
          {shownConnectors.length === 0 ? (
            <p className="ext-empty muted small">
              {t('tools.ext.noConnectors')}
            </p>
          ) : (
            shownConnectors.map((item) => (
              <ExtensionRow
                key={item.key}
                item={item}
                selected={(selectedKey ?? inlineKey) === item.key}
                onSelect={() => select(item)}
                action={{
                  label: t(item.connector?.enabled ? 'tools.ext.disable' : 'tools.ext.enable'),
                  onRun: () => void setEnabled(item, !item.connector?.enabled),
                  disabled: airGapped
                }}
              />
            ))
          )}
        </SidebarSection>

        <SidebarSection
          title={t('tools.ext.sections.themes')}
          open={open.themes}
          onToggle={() => toggleSection('themes')}
          count={shownThemes.length}
        >
          {shownThemes.map((item) => (
            <ExtensionRow
              key={item.key}
              item={item}
              selected={(selectedKey ?? inlineKey) === item.key}
              onSelect={() => select(item)}
              action={
                item.id === activeThemeId
                  ? undefined
                  : { label: t('tools.ext.apply'), onRun: () => void setThemeById(item.id) }
              }
            />
          ))}
        </SidebarSection>

        <SidebarSection
          title={t('tools.ext.sections.builtin')}
          open={open.builtin}
          onToggle={() => toggleSection('builtin')}
          count={shownBuiltins.length}
        >
          {shownBuiltins.map((item) => (
            <ExtensionRow
              key={item.key}
              item={item}
              selected={(selectedKey ?? inlineKey) === item.key}
              onSelect={() => select(item)}
            />
          ))}
        </SidebarSection>

        <SidebarSection
          title={t('tools.ext.sections.recommended')}
          open={open.recommended}
          onToggle={() => toggleSection('recommended')}
          count={registry ? shownRegistry.length : undefined}
        >
          <p className="ext-empty muted small">
            {t('tools.ext.registryNote')}
          </p>
          {registry === null ? (
            <div className="ext-empty">
              <button className="btn btn-sm" disabled={busy === 'registry' || airGapped} onClick={() => void loadRegistry()}>
                {t(busy === 'registry' ? 'tools.ext.loading' : 'tools.ext.browse')}
              </button>
            </div>
          ) : (
            <>
              {registryError?.error && <p className="ext-empty muted small">{speak(tr, registryError.said, registryError.error)}</p>}
              {shownRegistry.length === 0 && !registryError?.error && (
                <p className="ext-empty muted small">{t('tools.ext.allInstalled')}</p>
              )}
              {shownRegistry.map((item) => (
                <ExtensionRow
                  key={item.key}
                  item={item}
                  selected={(selectedKey ?? inlineKey) === item.key}
                  onSelect={() => select(item)}
                  action={{
                    label: t('tools.ext.install'),
                    onRun: () => setConfirmUrl(item.registry?.repo ?? ''),
                    disabled: airGapped || !item.registry?.repo
                  }}
                />
              ))}
            </>
          )}
        </SidebarSection>

        {nothing && <p className="ext-empty muted small">{tf('tools.ext.noMatch', { query })}</p>}
      </div>

      {inlineDetail && (
        <ExtensionDetail
          item={inlineDetail}
          onClose={() => setInlineKey(null)}
          onEnable={(i, on) => void setEnabled(i, on)}
          onUninstall={(i) => void uninstall(i)}
          onApproveTool={(id, tool, ok) => void approveTool(id, tool, ok)}
          onApplyTheme={(id) => void setThemeById(id)}
          airGapped={airGapped}
          busy={busy === inlineDetail.id}
        />
      )}
    </div>
  )
}
