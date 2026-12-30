import React, { useCallback, useEffect, useState } from 'react'
import { Icon } from './Icon'
import type {
  TeamMember,
  RemoteConfig,
  RemoteDirEntry,
  RemotePolicy,
  RemoteState,
  TunnelInfo,
  Workspace,
  WorkspaceManifest,
  WsSnapshotInfo
} from '../../../shared/types'
import { speak } from '../../../shared/say'
import { useTranslation } from '../i18n'

interface Props {
  onStateChange: (state: RemoteState) => void
  /** Open a server file in an editor tab (path is the absolute remote path). */
  onOpenRemoteFile: (absPath: string) => void
  onMsg: (type: 'ok' | 'err', text: string) => void
}

const CFG_KEY = 'studio.remote.cfg'

/**
 * Company-server workspace: the code stays on the company's own server (AWS,
 * Hetzner, anything with SSH) — Studio edits it in place, never cloning it to
 * the laptop. With Confidential mode on, server code may only be sent to the
 * AI providers the company allows; with export blocked, copying code out of
 * Studio is refused and audited, and violations can be reported.
 */
export function RemotePanel({ onStateChange, onOpenRemoteFile, onMsg }: Props): React.JSX.Element {
  const saved = ((): Partial<RemoteConfig & RemotePolicy & { webhook: string }> => {
    try {
      return JSON.parse(localStorage.getItem(CFG_KEY) || '{}')
    } catch {
      return {}
    }
  })()

  const { tr, codeDir } = useTranslation()
  const { t, tf, tn } = tr
  /** A box holding an address or a path reads left-to-right once something is in it; its Arabic hint does not. */
  const boxDir = (value: string): 'ltr' | undefined => (value ? codeDir : undefined)

  const [host, setHost] = useState(saved.host ?? '')
  const [user, setUser] = useState(saved.user ?? 'root')
  const [port, setPort] = useState(String(saved.port ?? 22))
  const [keyPath, setKeyPath] = useState(saved.keyPath ?? '~/.ssh/id_rsa')
  const [root, setRoot] = useState(saved.root ?? '')
  const [confidential, setConfidential] = useState(saved.confidential ?? true)
  const [allowExport, setAllowExport] = useState(saved.allowExport ?? false)
  const [webhook, setWebhook] = useState(saved.webhook ?? '')

  const [connected, setConnected] = useState(false)
  const [busy, setBusy] = useState(false)
  /**
   * Runs one remote action with the busy flag held, and — the part that matters — always releases it.
   *
   * Every action in this panel is an IPC round-trip to a machine that may have gone away mid-session.
   * The shape here used to be `setBusy(true)` → `await` → `setBusy(false)`, so a *rejected* invoke
   * skipped the third line and left all twelve `disabled={busy}` controls dead, with nothing on
   * screen to say why. `finally` is the whole fix; the `catch` is what turns a silently dead panel
   * into a message the user can act on. `CrossRepoPanel` already documents this same rule.
   */
  const withBusy = useCallback(
    async <T,>(work: () => Promise<T>): Promise<T | null> => {
      setBusy(true)
      try {
        return await work()
      } catch (e) {
        onMsg('err', e instanceof Error ? e.message : t('tools.remote.actionFailed'))
        return null
      } finally {
        setBusy(false)
      }
    },
    [onMsg, tr]
  )
  const [cwd, setCwd] = useState('')
  const [entries, setEntries] = useState<RemoteDirEntry[]>([])
  const [cmd, setCmd] = useState('')
  const [cmdOut, setCmdOut] = useState('')

  // --- ATOMIC Workspaces (two-tier codespaces) ---
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])
  const [wsView, setWsView] = useState<'list' | 'choose' | 'newCompany' | 'newCloud'>('list')
  const [wsSearch, setWsSearch] = useState('')
  const [wsName, setWsName] = useState('')
  const [wsRepo, setWsRepo] = useState('')
  const [wsTemplate, setWsTemplate] = useState('static-html')
  const [wsAllowNonEmpty, setWsAllowNonEmpty] = useState(false)
  const [cloudUrl, setCloudUrl] = useState('')
  const [cloudKey, setCloudKey] = useState('')
  const [cloudHasKey, setCloudHasKey] = useState(false)
  const [armedDelete, setArmedDelete] = useState<string | null>(null)
  const [activeWs, setActiveWs] = useState<{ id: string; manifest: WorkspaceManifest | null } | null>(null)
  const [snaps, setSnaps] = useState<WsSnapshotInfo[]>([])
  const [snapName, setSnapName] = useState('')
  const [tunnels, setTunnels] = useState<TunnelInfo[]>([])
  const [fwdPort, setFwdPort] = useState('')
  const [cloudRole, setCloudRole] = useState<string | null>(null)
  const [team, setTeam] = useState<TeamMember[]>([])
  const [inviteName, setInviteName] = useState('')
  const [inviteRole, setInviteRole] = useState<'editor' | 'viewer'>('editor')
  const [inviteToken, setInviteToken] = useState<string | null>(null)
  const [subscribe, setSubscribe] = useState<{ link: string | null; price: string } | null>(null)

  const refreshTeam = useCallback(async () => {
    setCloudRole(await window.studio.wsCloudRole())
    setTeam(await window.studio.wsTeamList())
    setSubscribe(await window.studio.wsSubscribeInfo())
  }, [])

  const invite = useCallback(async () => {
    if (!inviteName.trim()) return
    const res = await window.studio.wsTeamInvite(inviteName.trim(), inviteRole)
    if (res.ok && res.token) {
      setInviteToken(res.token)
      setInviteName('')
      void refreshTeam()
    } else onMsg('err', speak(tr, res.said, res.error ?? t('tools.remote.inviteFailed')))
  }, [inviteName, inviteRole, onMsg, refreshTeam, tr])

  const refreshSnaps = useCallback(async (wsId: string) => {
    setSnaps(await window.studio.wsSnapshots(wsId))
  }, [])

  const takeSnapshot = useCallback(async () => {
    if (!activeWs) return
    const res = await withBusy(() =>
      window.studio.wsSnapshot(activeWs.id, snapName.trim() || new Date().toLocaleString())
    )
    if (!res) return
    onMsg(res.ok ? 'ok' : 'err', res.ok ? t('tools.remote.snapSaved') : speak(tr, res.said, res.error ?? t('tools.remote.snapFailed')))
    setSnapName('')
    if (res.ok) void refreshSnaps(activeWs.id)
  }, [activeWs, snapName, onMsg, refreshSnaps, withBusy, tr])

  const restoreSnapshot = useCallback(
    async (snapId: string) => {
      if (!activeWs) return
      const res = await withBusy(() => window.studio.wsRestore(activeWs.id, snapId))
      if (!res) return
      onMsg(res.ok ? 'ok' : 'err', res.ok ? t('tools.remote.restored') : speak(tr, res.said, res.error ?? t('tools.remote.restoreFailed')))
    },
    [activeWs, onMsg, withBusy, tr]
  )

  const forwardPort = useCallback(async () => {
    const port = parseInt(fwdPort, 10)
    if (!port) return
    const res = await withBusy(() => window.studio.tunnelOpen(port))
    if (!res) return
    if (res.ok && res.tunnel) {
      onMsg('ok', tf('tools.remote.portReady', { port, url: tr.ltr(`http://localhost:${res.tunnel.localPort}`) }))
      setFwdPort('')
      setTunnels(await window.studio.tunnelList())
    } else onMsg('err', speak(tr, res.said, res.error ?? t('tools.remote.portFailed')))
  }, [fwdPort, onMsg, withBusy, tr])

  const closeTunnel = useCallback(async (id: number) => {
    await window.studio.tunnelClose(id)
    setTunnels(await window.studio.tunnelList())
  }, [])

  const refreshWs = useCallback(async () => {
    setWorkspaces(await window.studio.wsList())
    const cc = await window.studio.wsCloudConfig()
    setCloudUrl((cur) => cur || cc.baseUrl || '')
    setCloudHasKey(cc.hasKey)
  }, [])

  useEffect(() => {
    void refreshWs()
    void refreshTeam()
  }, [refreshWs, refreshTeam])

  const deleteWs = useCallback(
    async (w: Workspace) => {
      if (armedDelete !== w.id) {
        setArmedDelete(w.id)
        return
      }
      setArmedDelete(null)
      const res = await window.studio.wsDelete(w.id, w.kind === 'cloud')
      onMsg(res.ok ? 'ok' : 'err', res.ok
        ? w.kind === 'cloud'
          ? tf('tools.remote.deletedCloud', { name: tr.ltr(w.name) })
          : tf('tools.remote.removedServer', { name: tr.ltr(w.name) })
        : speak(tr, res.said, res.error ?? t('tools.remote.deleteFailed')))
      void refreshWs()
    },
    [armedDelete, onMsg, refreshWs, tr]
  )

  const createCompanyWs = useCallback(async () => {
    const cfg: RemoteConfig = {
      host: host.trim(),
      user: user.trim(),
      port: parseInt(port, 10) || 22,
      keyPath: keyPath.trim().replace(/^~(?=\/)/, ''),
      root: root.trim().replace(/\/$/, '')
    }
    const policy: RemotePolicy = {
      confidential,
      allowExport,
      allowedProviders: ['ollama', 'atomic'],
      fraudWebhook: webhook.trim() || undefined
    }
    const res = await withBusy(() =>
      window.studio.wsCreateCompany({
        name: wsName.trim() || cfg.root.split('/').pop() || 'workspace',
        cfg,
        policy,
        repo: wsRepo.trim() || undefined,
        template: wsRepo.trim() ? undefined : wsTemplate,
        allowNonEmpty: wsAllowNonEmpty
      })
    )
    if (!res) return
    if (!res.ok) {
      onMsg('err', speak(tr, res.said, res.error ?? t('tools.remote.provisionFailed')))
      return
    }
    onMsg('ok', tf('tools.remote.readyServer', { name: tr.ltr(String(res.workspace?.name)) }))
    setWsView('list')
    setWsName('')
    setWsRepo('')
    void refreshWs()
  }, [host, user, port, keyPath, root, confidential, allowExport, webhook, wsName, wsRepo, wsTemplate, wsAllowNonEmpty, onMsg, refreshWs, withBusy, tr])

  const createCloudWs = useCallback(async () => {
    const res = await withBusy(async () => {
      if (cloudUrl.trim()) await window.studio.wsCloudSetup(cloudUrl.trim())
      if (cloudKey.trim()) {
        await window.studio.setApiKey('atomic-cloud', cloudKey.trim())
        setCloudKey('')
        setCloudHasKey(true)
      }
      return window.studio.wsCreateCloud({ name: wsName.trim() || 'my-workspace', template: wsTemplate })
    })
    if (!res) return
    if (!res.ok) {
      onMsg('err', speak(tr, res.said, res.error ?? t('tools.remote.cloudFailed')))
      return
    }
    onMsg('ok', tf('tools.remote.readyCloud', { name: tr.ltr(String(res.workspace?.name)) }))
    setWsView('list')
    setWsName('')
    void refreshWs()
  }, [cloudUrl, cloudKey, wsName, wsTemplate, onMsg, refreshWs, withBusy, tr])

  const startApp = useCallback(async () => {
    if (!activeWs?.manifest?.startup) return
    const res = await withBusy(() => window.studio.wsExec(activeWs.id, activeWs.manifest!.startup!))
    if (!res) return
    setCmdOut(speak(tr, res.said, res.output || t(res.ok ? 'tools.remote.noOutput' : 'tools.remote.runFailed')))
  }, [activeWs, withBusy, tr])

  const shownWs = workspaces.filter(
    (w) => !wsSearch.trim() || w.name.toLowerCase().includes(wsSearch.trim().toLowerCase())
  )

  const ago = (ts: number | null): string => {
    if (!ts) return t('tools.remote.neverOpened')
    const m = Math.round((Date.now() - ts) / 60000)
    if (m < 2) return t('tools.remote.justNow')
    if (m < 60) return tn('tools.remote.minutes', m)
    const h = Math.round(m / 60)
    return h < 48 ? tn('tools.remote.hours', h) : tn('tools.remote.days', Math.round(h / 24))
  }

  useEffect(() => {
    void window.studio.remoteState().then((s) => {
      setConnected(s.connected)
      if (s.connected && s.cfg) {
        setCwd(s.cfg.root)
        void list(s.cfg.root)
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const list = useCallback(async (path: string) => {
    setEntries(await window.studio.remoteList(path))
    setCwd(path)
  }, [])

  const openWs = useCallback(
    async (id: string) => {
      const res = await withBusy(() => window.studio.wsOpen(id))
      if (!res) return
      if (!res.ok || !res.remote?.cfg) {
        onMsg('err', speak(tr, res.said, res.error ?? t('tools.remote.openFailed')))
        return
      }
      if (res.woke) onMsg('ok', t('tools.remote.waking'))
      else onMsg('ok', t('tools.remote.opened'))
      setActiveWs({ id, manifest: res.manifest ?? null })
      void refreshSnaps(id)
      setConnected(true)
      onStateChange(await window.studio.remoteState())
      void list(res.remote.cfg.root)
      void refreshWs()
    },
    [onMsg, onStateChange, list, refreshWs, refreshSnaps, withBusy, tr]
  )

  const connect = useCallback(async () => {
    const cfg: RemoteConfig = {
      host: host.trim(),
      user: user.trim(),
      port: parseInt(port, 10) || 22,
      keyPath: keyPath.trim().replace(/^~(?=\/)/, ''),
      root: root.trim().replace(/\/$/, '') || '/'
    }
    const policy: RemotePolicy = {
      confidential,
      allowExport,
      allowedProviders: ['ollama', 'atomic'],
      fraudWebhook: webhook.trim() || undefined
    }
    const res = await withBusy(() => window.studio.remoteConnect(cfg, policy))
    if (!res) return
    if (!res.ok) {
      onMsg('err', speak(tr, res.said, res.error ?? t('tools.remote.connectFailed')))
      return
    }
    localStorage.setItem(CFG_KEY, JSON.stringify({ ...cfg, confidential, allowExport, webhook }))
    setConnected(true)
    onMsg('ok', tf('tools.remote.connectedTo', { who: tr.ltr(`${cfg.user}@${cfg.host}`) }))
    onStateChange(await window.studio.remoteState())
    void list(cfg.root)
  }, [host, user, port, keyPath, root, confidential, allowExport, webhook, onMsg, onStateChange, list, withBusy, tr])

  const disconnect = useCallback(async () => {
    await window.studio.remoteDisconnect()
    setConnected(false)
    setEntries([])
    setActiveWs(null)
    onStateChange({ connected: false })
  }, [onStateChange])

  const runCmd = useCallback(async () => {
    if (!cmd.trim()) return
    // Workspace sessions run through wsExec so workspace secrets are injected.
    const res = await withBusy(() =>
      activeWs ? window.studio.wsExec(activeWs.id, cmd.trim()) : window.studio.remoteExec(cmd.trim())
    )
    if (!res) return
    setCmdOut(speak(tr, res.said, res.output || t(res.ok ? 'tools.remote.noOutput' : 'tools.remote.runFailed')))
  }, [cmd, activeWs, withBusy, tr])

  /* One entry point for both mouse and keyboard. The rows used to be `<div onClick>` with no role,
     no tabIndex and no key handler — mouse-only, which `.tree-row`'s own `:focus-visible` rule in
     styles.css could never fire against. The local FileTree has always done this correctly; this is
     the same shape. */
  const open = (e: RemoteDirEntry): void => {
    if (e.isDir) void list(`${cwd}/${e.name}`)
    else onOpenRemoteFile(`${cwd}/${e.name}`)
  }

  /** The server names the role; one we have no word for is shown as it came. */
  const roleName = (role: string): string => (['owner', 'editor', 'viewer'].includes(role) ? t(`tools.remote.role.${role}`) : role)

  const parent = (p: string): string => p.split('/').slice(0, -1).join('/') || '/'

  return (
    <div className="remote-drawer panel-pane" dir={codeDir ? 'rtl' : undefined}>
      <div className="logs-body remote-body">
        {/* ===== ATOMIC Workspaces home ===== */}
        {!connected && (
          <div className="ws-home">
            <div className="git-heading">
              {t('tools.remote.home')}
              <input
                className="text-input ws-search"
                placeholder={t('tools.remote.search')}
                value={wsSearch}
                onChange={(e) => setWsSearch(e.target.value)}
              />
              <span className="spacer" />
              <button className="btn btn-sm btn-primary" onClick={() => setWsView(wsView === 'choose' ? 'list' : 'choose')}>
                {t('tools.remote.newWorkspace')}
              </button>
            </div>

            {wsView === 'choose' && (
              <div className="ws-cards">
                {/* The card stays a plain container and the button inside it is the real control —
                    a whole card as one giant <button> can't legally hold the button it displays. */}
                <div className="ws-card" onClick={() => setWsView('newCompany')}>
                  <div className="ws-card-title">{t('tools.remote.ownTitle')}</div>
                  <div className="ws-price">{t('tools.remote.ownPrice')}</div>
                  <p className="muted small">
                    {t('tools.remote.ownBody')}
                  </p>
                  <button type="button" className="btn btn-block" onClick={() => setWsView('newCompany')}>
                    {t('tools.remote.ownUse')}
                  </button>
                </div>
                <div className="ws-card ws-card-cloud" onClick={() => setWsView('newCloud')}>
                  <div className="ws-card-title">ATOMIC Cloud</div>
                  <div className="ws-price">{t('tools.remote.cloudPrice')}</div>
                  <p className="muted small">
                    {t('tools.remote.cloudBody')}
                  </p>
                  <button type="button" className="btn btn-primary btn-block" onClick={() => setWsView('newCloud')}>
                    {t('tools.remote.cloudCreate')}
                  </button>
                </div>
              </div>
            )}

            {wsView === 'newCompany' && (
              <div className="remote-form ws-newform">
                <div className="git-heading">{t('tools.remote.newOnServer')}</div>
                <div className="remote-grid">
                  <input className="text-input" placeholder={t('tools.remote.name')} value={wsName} onChange={(e) => setWsName(e.target.value)} />
                  <input className="text-input" placeholder={t('tools.remote.user')} dir={boxDir(user)} value={user} onChange={(e) => setUser(e.target.value)} />
                  <input className="text-input" placeholder={t('tools.remote.port')} dir={boxDir(port)} value={port} onChange={(e) => setPort(e.target.value)} />
                  <input className="text-input" placeholder={t('tools.remote.keyPath')} dir={boxDir(keyPath)} value={keyPath} onChange={(e) => setKeyPath(e.target.value)} />
                  <input className="text-input remote-wide" placeholder={t('tools.remote.host')} dir={boxDir(host)} value={host} onChange={(e) => setHost(e.target.value)} />
                  <input className="text-input remote-wide" placeholder={t('tools.remote.newFolder')} dir={boxDir(root)} value={root} onChange={(e) => setRoot(e.target.value)} />
                  <input className="text-input remote-wide" placeholder={t('tools.remote.repo')} dir={boxDir(wsRepo)} value={wsRepo} onChange={(e) => setWsRepo(e.target.value)} />
                </div>
                {!wsRepo.trim() && (
                  <label className="settings-toggle">
                    {t('tools.remote.template')}
                    <select className="text-input ws-template" value={wsTemplate} onChange={(e) => setWsTemplate(e.target.value)}>
                      <option value="static-html">{t('tools.remote.templateHtml')}</option>
                      <option value="">{t('tools.remote.templateEmpty')}</option>
                    </select>
                  </label>
                )}
                <label className="settings-toggle">
                  <input type="checkbox" checked={confidential} onChange={(e) => setConfidential(e.target.checked)} />
                  {t('tools.remote.confidential')}
                </label>
                <label className="settings-toggle">
                  <input type="checkbox" checked={!allowExport} onChange={(e) => setAllowExport(!e.target.checked)} />
                  {t('tools.remote.blockExport')}
                </label>
                <label className="settings-toggle">
                  <input type="checkbox" checked={wsAllowNonEmpty} onChange={(e) => setWsAllowNonEmpty(e.target.checked)} />
                  {t('tools.remote.allowNonEmpty')}
                </label>
                <div className="git-row">
                  <button className="btn btn-primary" onClick={createCompanyWs} disabled={busy || !host.trim() || !root.trim()}>
                    {t(busy ? 'tools.remote.provisioning' : 'tools.remote.create')}
                  </button>
                  <button className="btn" onClick={() => setWsView('choose')} disabled={busy}>{t('tools.remote.back')}</button>
                </div>
              </div>
            )}

            {wsView === 'newCloud' && (
              <div className="remote-form ws-newform">
                <div className="git-heading">{t('tools.remote.newCloud')}</div>
                <p className="muted small">
                  {t('tools.remote.newCloudNote')}
                </p>
                <div className="remote-grid">
                  <input className="text-input remote-wide" placeholder={t('tools.remote.name')} value={wsName} onChange={(e) => setWsName(e.target.value)} />
                  <input className="text-input remote-wide" placeholder={t('tools.remote.cloudServer')} dir={boxDir(cloudUrl)} value={cloudUrl} onChange={(e) => setCloudUrl(e.target.value)} />
                  <input
                    className="text-input remote-wide"
                    type="password"
                    placeholder={t(cloudHasKey ? 'tools.remote.accessKeySaved' : 'tools.remote.accessKey')}
                    dir={boxDir(cloudKey)}
                    value={cloudKey}
                    onChange={(e) => setCloudKey(e.target.value)}
                  />
                </div>
                <div className="git-row">
                  <button className="btn btn-primary" onClick={createCloudWs} disabled={busy || !wsName.trim() || !cloudUrl.trim() || (!cloudHasKey && !cloudKey.trim())}>
                    {/* This button doesn't charge anything — the subscription is bought separately
                        and its key is pasted above. A price on the button implied a purchase that
                        isn't happening here. */}
                    {t(busy ? 'tools.remote.creating' : 'tools.remote.create')}
                  </button>
                  <button className="btn" onClick={() => setWsView('choose')} disabled={busy}>{t('tools.remote.back')}</button>
                </div>
              </div>
            )}

            {wsView === 'list' && cloudRole === 'owner' && (
              <div className="team-section">
                <div className="git-heading">
                  {t('tools.remote.team')}
                  <span className="muted small">{t('tools.remote.teamNote')}</span>
                </div>
                {team.map((m) => (
                  <div key={m.name} className="snap-row">
                    <span className="snap-name">{m.name}</span>
                    <span className={`ws-badge ${m.role === 'viewer' ? 'ws-badge-server' : 'ws-badge-cloud'}`}>{roleName(m.role)}</span>
                    <button className="btn btn-sm" onClick={() => void window.studio.wsTeamRevoke(m.name).then(refreshTeam)}>
                      {t('tools.remote.revoke')}
                    </button>
                  </div>
                ))}
                <div className="git-row">
                  <input className="text-input" placeholder={t('tools.remote.teammate')} value={inviteName} onChange={(e) => setInviteName(e.target.value)} />
                  <select className="text-input ws-template" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as 'editor' | 'viewer')}>
                    <option value="editor">{t('tools.remote.canEdit')}</option>
                    <option value="viewer">{t('tools.remote.viewOnly')}</option>
                  </select>
                  <button className="btn btn-sm btn-primary" onClick={invite} disabled={!inviteName.trim()}>
                    {t('tools.remote.invite')}
                  </button>
                </div>
                {inviteToken && (
                  <div className="ok-box invite-token">
                    {t('tools.remote.tokenOnce')}<code dir={codeDir}>{inviteToken}</code>
                    <button className="btn btn-sm" onClick={() => setInviteToken(null)}>{t('tools.remote.done')}</button>
                  </div>
                )}
              </div>
            )}
            {wsView === 'list' && cloudRole && cloudRole !== 'owner' && (
              <div className="muted small">{t('tools.remote.signedInAs')}<b>{roleName(cloudRole)}</b>{cloudRole === 'viewer' ? t('tools.remote.viewOnlyAccess') : '.'}</div>
            )}
            {wsView === 'list' && subscribe?.link && (
              <div className="git-row">
                <button className="btn btn-sm btn-primary" onClick={() => void window.studio.openExternal(subscribe.link!)}>
                  {tf('tools.remote.subscribe', { price: tr.ltr(subscribe.price) })}
                </button>
              </div>
            )}
            {wsView === 'list' && (
              <div className="muted small private-server-note">
                {t('tools.remote.privateAsk')}<b>Private ATOMIC Server</b>{t('tools.remote.privateBody')}
              </div>
            )}
            {wsView === 'list' && (
              <div className="ws-list">
                {shownWs.length === 0 && (
                  <div className="muted small">
                    {t('tools.remote.emptyA')}<b>{t('tools.remote.newWorkspace')}</b>{t('tools.remote.emptyB')}
                  </div>
                )}
                {shownWs.map((w) => (
                  <div key={w.id} className="ws-row">
                    <span className={`ws-badge ${w.kind === 'cloud' ? 'ws-badge-cloud' : 'ws-badge-server'}`}>
                      {w.kind === 'cloud' ? 'ATOMIC Cloud' : t('tools.remote.yourServer')}
                    </span>
                    <span className="ws-name" title={`${w.cfg.user}@${w.cfg.host}:${w.cfg.root}`}>{w.name}</span>
                    <span className={`ws-state ws-state-${w.state}`}>{t(`tools.remote.state.${w.state}`)}</span>
                    <span className="muted small ws-ago">{ago(w.lastOpened)}</span>
                    <span className="spacer" />
                    <button className="btn btn-sm btn-primary" onClick={() => void openWs(w.id)} disabled={busy}>
                      {t('tools.remote.open')}
                    </button>
                    <button className="btn btn-sm" onClick={() => void deleteWs(w)} disabled={busy}>
                      {t(armedDelete === w.id ? 'tools.remote.confirmDelete' : 'tools.remote.delete')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {!connected ? (
          <div className="remote-form">
            <div className="git-heading">{t('tools.remote.advanced')}</div>
            <div className="remote-grid">
              <input className="text-input" placeholder={t('tools.remote.host')} dir={boxDir(host)} value={host} onChange={(e) => setHost(e.target.value)} />
              <input className="text-input" placeholder={t('tools.remote.user')} dir={boxDir(user)} value={user} onChange={(e) => setUser(e.target.value)} />
              <input className="text-input" placeholder={t('tools.remote.port')} dir={boxDir(port)} value={port} onChange={(e) => setPort(e.target.value)} />
              <input className="text-input" placeholder={t('tools.remote.keyPath')} dir={boxDir(keyPath)} value={keyPath} onChange={(e) => setKeyPath(e.target.value)} />
              <input className="text-input remote-wide" placeholder={t('tools.remote.folder')} dir={boxDir(root)} value={root} onChange={(e) => setRoot(e.target.value)} />
              <input className="text-input remote-wide" placeholder={t('tools.remote.webhook')} dir={boxDir(webhook)} value={webhook} onChange={(e) => setWebhook(e.target.value)} />
            </div>
            <label className="settings-toggle">
              <input type="checkbox" checked={confidential} onChange={(e) => setConfidential(e.target.checked)} />
              {t('tools.remote.confidentialLocal')}
            </label>
            <label className="settings-toggle">
              <input type="checkbox" checked={!allowExport} onChange={(e) => setAllowExport(!e.target.checked)} />
              {t('tools.remote.blockExport')}
            </label>
            <button className="btn btn-primary" onClick={connect} disabled={busy || !host.trim() || !root.trim()}>
              {t(busy ? 'tools.remote.connecting' : 'tools.remote.connect')}
            </button>
          </div>
        ) : (
          <div className="remote-connected">
            <div className="remote-files">
              <div className="git-heading">
                <button className="btn btn-sm" onClick={() => void list(parent(cwd))} disabled={cwd === '/' || busy}><Icon name="arrow-up" size={11} /> {t('tools.remote.up')}</button>
                <span className="remote-cwd" dir={codeDir}>{cwd}</span>
                <span className="spacer" />
                <button className="btn btn-sm" onClick={() => void window.studio.reportFraud('Manual report from Studio').then((r) => onMsg(r.ok ? 'ok' : 'err', r.delivered ? t('tools.remote.reportSent') : r.error ?? t('tools.remote.reportLogged')))}>
                  <Icon name="flag" size={11} /> {t('tools.remote.report')}
                </button>
                <button className="btn btn-sm" onClick={disconnect}>{t('tools.remote.disconnect')}</button>
              </div>
              {entries.map((e) => (
                <div
                  key={e.name}
                  className="tree-row"
                  role="treeitem"
                  tabIndex={0}
                  aria-level={1}
                  title={e.name}
                  onClick={() => open(e)}
                  onKeyDown={(ev) => {
                    if (ev.key !== 'Enter' && ev.key !== ' ') return
                    ev.preventDefault()
                    open(e)
                  }}
                >
                  <span className="tree-icon" aria-hidden="true">
                    <Icon name={e.isDir ? 'folder' : 'file'} size={14} />
                  </span>
                  <span className="tree-name" dir={codeDir}>{e.name}</span>
                </div>
              ))}
              {entries.length === 0 && <div className="muted small">{t('tools.remote.emptyFolder')}</div>}
            </div>
            <div className="remote-exec">
              {activeWs && (
                <div className="ws-tools">
                  <div className="git-row">
                    <input
                      className="text-input"
                      placeholder={t('tools.remote.snapName')}
                      value={snapName}
                      onChange={(e) => setSnapName(e.target.value)}
                    />
                    <button className="btn btn-sm" onClick={takeSnapshot} disabled={busy} title={t('tools.remote.snapTitle')}>
                      {t('tools.remote.snapshot')}
                    </button>
                  </div>
                  {snaps.length > 0 && (
                    <div className="snap-list">
                      {snaps.slice(0, 5).map((sn) => (
                        <div key={sn.id} className="snap-row">
                          <span className="snap-name" title={sn.description}>{sn.name}</span>
                          <span className="muted small">{new Date(sn.ts).toLocaleString(tr.locale === 'ar' ? 'ar-u-nu-latn' : undefined)}</span>
                          <button className="btn btn-sm" onClick={() => void restoreSnapshot(sn.id)} disabled={busy}>
                            {t('tools.remote.restore')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="git-row">
                    <input
                      className="text-input"
                      placeholder={t('tools.remote.forwardHint')}
                      value={fwdPort}
                      onChange={(e) => setFwdPort(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && void forwardPort()}
                    />
                    <button className="btn btn-sm" onClick={forwardPort} disabled={busy || !fwdPort.trim()}>
                      {t('tools.remote.forward')}
                    </button>
                  </div>
                  {tunnels.map((tunnel) => (
                    <div key={tunnel.id} className="snap-row">
                      <span className="snap-name">{tf('tools.remote.tunnel', { local: tr.ltr(`localhost:${tunnel.localPort}`), port: tunnel.remotePort })}</span>
                      <button className="btn btn-sm" onClick={() => void closeTunnel(tunnel.id)}>{t('tools.remote.close')}</button>
                    </div>
                  ))}
                </div>
              )}
              {activeWs?.manifest?.startup && (
                <div className="git-row">
                  <button className="btn btn-sm btn-primary" onClick={startApp} disabled={busy} title={activeWs.manifest.startup}>
                    <Icon name="play" size={11} /> {t('tools.remote.startApp')}
                  </button>
                  <span className="muted small" dir={codeDir}>{activeWs.manifest.framework ?? ''} · {activeWs.manifest.startup}</span>
                </div>
              )}
              <div className="git-row">
                <input
                  className="text-input"
                  placeholder={t('tools.remote.command')} dir={boxDir(cmd)}
                  value={cmd}
                  onChange={(e) => setCmd(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void runCmd()}
                />
                <button className="btn btn-sm" onClick={runCmd} disabled={busy || !cmd.trim()}>{t('tools.remote.run')}</button>
              </div>
              {cmdOut && <pre className="remote-out" dir={codeDir}>{cmdOut}</pre>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
