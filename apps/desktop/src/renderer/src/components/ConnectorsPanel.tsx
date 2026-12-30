import React, { useCallback, useEffect, useState } from 'react'
import { Icon } from './Icon'
import { useTranslation } from '../i18n'
import { speak, type Said } from '../../../shared/say'
import type { ConnectorInfo, ExtensionManifest, RegistryEntry } from '../../../shared/types'

interface Props {
  /** Air-Gapped Mode overrides everything here; the panel has to say so rather than look broken. */
  airGapped: boolean
  onMsg: (type: 'ok' | 'err', text: string) => void
}

/**
 * Connectors + installable extensions.
 *
 * This replaces the "coming soon" placeholder. Two honesty rules drive the whole layout:
 *
 *  1. **Nothing runs until the user says so.** An installed connector arrives disabled; enabling it
 *     starts the server and lists its tools; each tool is approved individually. The agent can only
 *     call approved tools, so "the model decided to" is never the reason something happened.
 *  2. **Installing is running someone else's code.** The GitHub path says that in those words before
 *     it clones anything. A soft, reassuring dialog there would be worse than having no feature.
 */
export function ConnectorsPanel({ airGapped, onMsg }: Props): React.JSX.Element {
  const { t, tf, tr, codeDir } = useTranslation()
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([])
  const [installed, setInstalled] = useState<ExtensionManifest[]>([])
  const [registry, setRegistry] = useState<RegistryEntry[] | null>(null)
  // `null` = no problem; an object without `error` = failed with nothing more to say.
  const [registryError, setRegistryError] = useState<{ error?: string; said?: Said[] } | null>(null)
  const [busy, setBusy] = useState('')
  const [gitUrl, setGitUrl] = useState('')
  const [confirmUrl, setConfirmUrl] = useState('')

  const refresh = useCallback(async () => {
    setConnectors(await window.studio.connectorList())
    setInstalled(await window.studio.extensionsList())
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const toggle = useCallback(
    async (c: ConnectorInfo) => {
      setBusy(c.id)
      const res = await window.studio.connectorSetEnabled(c.id, !c.enabled)
      setBusy('')
      if (!res.ok) onMsg('err', res.error ? speak(tr, res.said, res.error) : tr.tf('settings.connectors.notStarted', { name: tr.ltr(c.name) }))
      else if (!c.enabled) onMsg('ok', tr.tn('settings.connectors.started', res.tools?.length ?? 0, { name: tr.ltr(c.name) }))
      void refresh()
    },
    [onMsg, refresh, tr]
  )

  const installFolder = useCallback(async () => {
    setBusy('folder')
    const res = await window.studio.extensionInstallFolder()
    setBusy('')
    if (res.ok && res.manifest) onMsg('ok', tr.tf('settings.connectors.installedNamed', { name: tr.ltr(res.manifest.name) }))
    else if (res.error && res.error !== 'cancelled') onMsg('err', speak(tr, res.said, res.error))
    void refresh()
  }, [onMsg, refresh, tr])

  const installGit = useCallback(async () => {
    const url = confirmUrl
    setConfirmUrl('')
    setBusy('git')
    const res = await window.studio.extensionInstallGit(url)
    setBusy('')
    if (res.ok && res.manifest) {
      setGitUrl('')
      onMsg('ok', tr.tf('settings.connectors.installedNamed', { name: tr.ltr(res.manifest.name) }))
    } else if (res.error) onMsg('err', speak(tr, res.said, res.error))
    void refresh()
  }, [confirmUrl, onMsg, refresh, tr])

  const loadRegistry = useCallback(async () => {
    setBusy('registry')
    const res = await window.studio.extensionRegistry()
    setBusy('')
    setRegistry(res.entries)
    setRegistryError(res.ok ? null : { error: res.error, said: res.said })
  }, [])

  return (
    <div className="settings-section connectors-panel" dir={codeDir ? 'rtl' : undefined}>
      {airGapped && (
        <div className="warn-box">
          <Icon name="lock" size={11} /> {t('settings.connectors.airGapped')}
        </div>
      )}

      <div className="settings-subhead">{t('settings.connectors.heading')}</div>
      <p className="muted small">
        {t('settings.connectors.intro')}
      </p>
      {connectors.length === 0 && <p className="muted small">{t('settings.connectors.empty')}</p>}
      {connectors.map((c) => (
        <div key={c.id} className="connector-card">
          <div className="connector-head">
            <span className={`ws-badge ${c.running ? 'ws-badge-server' : ''}`}>
              {c.running ? <><Icon name="check" size={10} /> {t('settings.connectors.running')}</> : t('settings.connectors.stopped')}
            </span>
            <b className="connector-name">{c.name}</b>
            <code className="run-cmd" dir={codeDir} title={c.command}>{c.command}</code>
            <span className="spacer" />
            <button className="btn btn-sm" disabled={busy === c.id || airGapped} onClick={() => void toggle(c)}>
              {busy === c.id ? '…' : c.enabled ? t('settings.connectors.disable') : t('settings.connectors.enable')}
            </button>
            <button
              className="btn btn-sm btn-danger"
              title={tf('settings.connectors.removeNamed', { name: tr.ltr(c.name) })}
              onClick={async () => {
                await window.studio.connectorRemove(c.id)
                onMsg('ok', tf('settings.connectors.removed', { name: tr.ltr(c.name) }))
                void refresh()
              }}
            >
              {t('settings.connectors.remove')}
            </button>
          </div>
          {c.blockedByAirGap && <p className="muted small">{t('settings.connectors.heldBack')}</p>}
          {c.running && c.tools.length > 0 && (
            <div className="connector-tools">
              {c.tools.map((tool) => (
                <label key={tool.name} className="settings-toggle connector-tool">
                  <input
                    type="checkbox"
                    checked={tool.approved}
                    onChange={async (e) => {
                      await window.studio.connectorApproveTool(c.id, tool.name, e.target.checked)
                      void refresh()
                    }}
                  />
                  <span>
                    <b>{tr.ltr(tool.name)}</b> <span className="muted small">— {tool.description || t('settings.connectors.noToolDescription')}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
          {c.enabled && c.running && c.tools.length === 0 && (
            <p className="muted small">{t('settings.connectors.noTools')}</p>
          )}
        </div>
      ))}

      <div className="settings-subhead">{t('settings.connectors.install')}</div>
      <div className="git-row">
        <button className="btn btn-sm" disabled={busy === 'folder'} onClick={() => void installFolder()}>
          {busy === 'folder' ? t('settings.connectors.installing') : t('settings.connectors.fromFolder')}
        </button>
      </div>
      <div className="git-row">
        <input
          className="text-input"
          dir={codeDir}
          placeholder="https://github.com/owner/repo"
          value={gitUrl}
          onChange={(e) => setGitUrl(e.target.value)}
        />
        <button
          className="btn btn-sm"
          disabled={!gitUrl.trim() || busy === 'git' || airGapped}
          onClick={() => setConfirmUrl(gitUrl.trim())}
        >
          {busy === 'git' ? t('settings.connectors.installing') : t('settings.connectors.fromGithub')}
        </button>
      </div>
      {confirmUrl && (
        <div className="error-box install-confirm">
          <div className="dp-headline">{t('settings.connectors.confirmTitle')}</div>
          <div className="dp-line">
            {tf('settings.connectors.confirmBody', { url: tr.ltr(confirmUrl) })}
          </div>
          <div className="dp-actions">
            <button className="btn btn-sm btn-danger" onClick={() => void installGit()}>
              {t('settings.connectors.confirmYes')}
            </button>
            <button className="btn btn-sm" onClick={() => setConfirmUrl('')}>
              {t('settings.cancel')}
            </button>
          </div>
        </div>
      )}

      <div className="settings-subhead">{t('settings.connectors.marketplace')}</div>
      <p className="muted small">
        {t('settings.connectors.marketplaceNote')}
      </p>
      <div className="git-row">
        <button className="btn btn-sm" disabled={busy === 'registry' || airGapped} onClick={() => void loadRegistry()}>
          {busy === 'registry' ? t('settings.connectors.loading') : registry ? t('settings.connectors.refresh') : t('settings.connectors.browse')}
        </button>
      </div>
      {registryError && <p className="muted small">{registryError.error ? speak(tr, registryError.said, registryError.error) : t('settings.connectors.noRegistry')}</p>}
      {registry?.length === 0 && !registryError && <p className="muted small">{t('settings.connectors.listEmpty')}</p>}
      {registry?.map((e) => (
        <div key={e.id} className="debt-row">
          <span className={`ws-badge ${e.installed ? 'ws-badge-server' : ''}`}>{e.installed ? t('settings.connectors.installedBadge') : e.publisher}</span>
          <span className="debt-detail">
            <b>{e.name}</b> <span className="muted small">— {e.description}</span>
          </span>
          {!e.installed && e.repo && (
            <button className="btn btn-sm" onClick={() => setConfirmUrl(e.repo)}>
              {t('settings.connectors.install')}
            </button>
          )}
        </div>
      ))}

      {installed.length > 0 && (
        <>
          <div className="settings-subhead">{t('settings.connectors.installedHeading')}</div>
          {installed.map((m) => (
            <div key={m.id} className="debt-row">
              <span className="ws-badge">{t(`settings.connectors.kind.${m.kind}`)}</span>
              <span className="debt-detail">
                <b>{m.name}</b> <span className="muted small">{tr.ltr(`v${m.version}`)} — {m.description || t('settings.connectors.noDescription')}</span>
              </span>
              <button
                className="btn btn-sm"
                onClick={async () => {
                  const res = await window.studio.extensionUninstall(m.id)
                  if (res.ok) onMsg('ok', tf('settings.connectors.removed', { name: tr.ltr(m.name) }))
                  else onMsg('err', res.error ? speak(tr, res.said, res.error) : t('settings.connectors.notRemoved'))
                  void refresh()
                }}
              >
                {t('settings.connectors.uninstall')}
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
