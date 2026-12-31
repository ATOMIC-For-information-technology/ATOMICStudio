import React, { useEffect, useState, useCallback } from 'react'
import { Icon } from './Icon'
import { speak } from '../../../shared/say'
import { useTranslation } from '../i18n'
import { DEVICES } from '../devices'
import { DeviceFrame, reloadAllPreviews } from './DeviceFrame'
import type { CanvasError, CanvasSelection, SimulatorDevice } from '../../../shared/types'

const ZOOM_STEPS = [50, 75, 100, 125, 150]

interface Props {
  projectPath: string
  codeVersion: number
  url: string | null
  /** Idle/starting/running/error/stopped — so the empty state can say something honest, not just "no preview running". */
  status?: 'idle' | 'starting' | 'running' | 'error' | 'stopped'
  /** Start the dev server. Real bug this fixes: the empty state used to just be TEXT telling the user
   *  to press a different, easy-to-miss button elsewhere — now it's an actual button that does it. */
  onStart?: () => void
  /** Wording for that button — it follows the top bar's, which changes with the mode. */
  startLabel?: string
  preloadUrl: string
  pickMode: boolean
  onTogglePick: () => void
  onSelect: (sel: CanvasSelection) => void
  onPickEnd: (cancelled: boolean) => void
  onError: (err: CanvasError) => void
}

type DeviceMode = 'desktop' | 'iphone' | 'ipad' | 'all'

/**
 * Tabbed/toolbar preview: pick a single device (Desktop/iPhone/iPad) or show all
 * at once, and open the live URL in a REAL iOS Simulator on macOS. Click-to-edit
 * still works via the DeviceFrame webview.
 */
export function PreviewPane({ projectPath, codeVersion, url, status, onStart,
  startLabel, preloadUrl, pickMode, onTogglePick, onSelect, onPickEnd, onError }: Props): React.JSX.Element {
  const { t, tr, codeDir } = useTranslation()
  /* Set on each Arabic sentence, never on the toolbar: the window keeps its left-to-right layout. */
  const sayDir = codeDir ? ('rtl' as const) : undefined
  const [mode, setMode] = useState<DeviceMode>('desktop')
  const [sims, setSims] = useState<SimulatorDevice[]>([])
  const [simOpen, setSimOpen] = useState(false)
  const [simMsg, setSimMsg] = useState<string | null>(null)
  const [simBusy, setSimBusy] = useState(false)
  /** null = "Fit" — the auto-fit scale every frame already computes. A number is an explicit
   *  percent the user picked, which overrides that per-device auto-fit uniformly across frames. */
  const [zoom, setZoom] = useState<number | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    window.studio.listSimulators().then(setSims).catch(() => setSims([]))
  }, [])

  const openInSim = useCallback(
    async (udid: string, name: string) => {
      if (!url) return
      setSimOpen(false)
      setSimBusy(true)
      setSimMsg(tr.tf('shell.preview.simBooting', { name: tr.ltr(name) }))
      const res = await window.studio.openInSimulator(udid, url)
      setSimBusy(false)
      setSimMsg(res.ok ? tr.tf('shell.preview.simOpened', { name: tr.ltr(name) }) : speak(tr, res.said, res.error ?? tr.t('shell.preview.simFailed')))
      setTimeout(() => setSimMsg(null), 6000)
    },
    [url, tr]
  )

  const shown = mode === 'all' ? DEVICES : DEVICES.filter((d) => d.id === mode)

  const zoomIndex = zoom == null ? -1 : ZOOM_STEPS.indexOf(zoom)
  const zoomOut = useCallback(
    () => setZoom(ZOOM_STEPS[Math.max(0, (zoomIndex === -1 ? ZOOM_STEPS.indexOf(100) : zoomIndex) - 1)]),
    [zoomIndex]
  )
  const zoomIn = useCallback(
    () => setZoom(ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, (zoomIndex === -1 ? ZOOM_STEPS.indexOf(100) : zoomIndex) + 1)]),
    [zoomIndex]
  )
  const refresh = useCallback(() => {
    reloadAllPreviews()
    setRefreshing(true)
    setTimeout(() => setRefreshing(false), 500)
  }, [])

  return (
    <div className="preview-pane">
      <div className="preview-toolbar">
        {url && (
          <button
            className={`btn btn-sm ${pickMode ? 'toggled' : ''}`}
            onClick={onTogglePick}
            dir={sayDir}
            title={t('shell.preview.pickTitle')}
          >
            {pickMode ? t('shell.preview.picking') : t('shell.preview.pick')}
          </button>
        )}
        <div className="seg">
          {(['desktop', 'iphone', 'ipad', 'all'] as DeviceMode[]).map((m) => (
            <button
              key={m}
              className={`seg-btn ${mode === m ? 'active' : ''}`}
              onClick={() => setMode(m)}
            >
              {m === 'desktop' ? <><Icon name="monitor" size={12} /> {t('shell.preview.desktop')}</>
                : m === 'iphone' ? <><Icon name="phone" size={12} /> iPhone</>
                : m === 'ipad' ? <><Icon name="tablet" size={12} /> iPad</>
                : <><Icon name="devices" size={12} /> {t('shell.preview.all')}</>}
            </button>
          ))}
        </div>
        <div className="preview-url" dir={url ? undefined : sayDir}>{url ?? t('shell.preview.noUrl')}</div>
        <div className="preview-actions">
          <button
            className={`preview-action-btn ${refreshing ? 'spinning' : ''}`}
            onClick={refresh}
            disabled={!url}
            title={t('shell.preview.refresh')}
            aria-label={t('shell.preview.refresh')}
          >
            <Icon name="refresh" size={13} />
          </button>
          <button
            className="preview-action-btn"
            onClick={() => url && void window.studio.openExternal(url)}
            disabled={!url}
            title={t('shell.preview.openExternal')}
            aria-label={t('shell.preview.openExternal')}
          >
            <Icon name="external-link" size={13} />
          </button>
          <div className="zoom-group" role="group" aria-label={t('shell.preview.zoomGroup')}>
            <button className="zoom-btn" onClick={zoomOut} disabled={zoomIndex === 0} title={t('shell.preview.zoomOut')} aria-label={t('shell.preview.zoomOut')}>
              <Icon name="minus" size={11} />
            </button>
            <span className="zoom-label">{zoom == null ? t('shell.preview.fit') : `${zoom}%`}</span>
            <button
              className="zoom-btn"
              onClick={zoomIn}
              disabled={zoomIndex === ZOOM_STEPS.length - 1}
              title={t('shell.preview.zoomIn')}
              aria-label={t('shell.preview.zoomIn')}
            >
              <Icon name="plus" size={11} />
            </button>
            <button
              className={`zoom-btn zoom-fit ${zoom == null ? 'active' : ''}`}
              onClick={() => setZoom(null)}
              title={t('shell.preview.fitTitle')}
            >
              {t('shell.preview.fit')}
            </button>
          </div>
        </div>
        <div className="sim-menu">
          <button
            className="btn btn-sm"
            disabled={!url || simBusy}
            onClick={() => setSimOpen((v) => !v)}
            dir={sayDir}
            title={t('shell.preview.simTitle')}
          >
            {simBusy ? t('shell.preview.simOpening') : <><Icon name="phone" size={12} /> {t('shell.preview.sim')} <Icon name="chevron-down" size={11} /></>}
          </button>
          {simOpen && (
            <div className="sim-dropdown">
              {sims.length === 0 ? (
                <div className="sim-empty" dir={sayDir}>
                  {t('shell.preview.simNone')}
                  <br />
                  {t('shell.preview.simInstall')}
                </div>
              ) : (
                sims.map((s) => (
                  <button
                    type="button"
                    key={s.udid}
                    className="sim-item"
                    onClick={() => openInSim(s.udid, s.name)}
                  >
                    <span className={`sim-dot ${s.state === 'Booted' ? 'on' : ''}`} />
                    {/* The dot's colour is the whole difference between a booted simulator and a
                        cold one — say it, don't only paint it. */}
                    <span className="sr-only">{s.state === 'Booted' ? t('shell.preview.simRunning') : t('shell.preview.simNotRunning')}</span>
                    {s.name} <span className="sim-runtime">{s.runtime}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {simMsg && <div className="sim-msg" dir={sayDir ? 'auto' : undefined}>{simMsg}</div>}

      <div className={`preview-body ${mode === 'all' ? 'row' : 'single'}`}>
        {url ? (
          shown.map((d) => (
            <DeviceFrame
              projectPath={projectPath}
              codeVersion={codeVersion}
              key={d.id}
              device={d}
              url={url}
              preloadUrl={preloadUrl}
              pickMode={pickMode}
              onSelect={onSelect}
              onPickEnd={onPickEnd}
              onError={d.id === 'desktop' || mode !== 'all' ? onError : undefined}
              zoom={zoom}
            />
          ))
        ) : (
          <div className="canvas-empty">
            <div className="canvas-empty-card" dir={sayDir}>
              <h2>{t('shell.preview.title')}</h2>
              <p>
                {status === 'starting'
                  ? t('shell.preview.starting')
                  : status === 'error'
                    ? t('shell.preview.failed')
                    : t('shell.preview.idle')}
              </p>
              {onStart && status !== 'starting' && (
                <button className="btn btn-primary" onClick={onStart}>
                  {startLabel ?? t('shell.preview.run')}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
