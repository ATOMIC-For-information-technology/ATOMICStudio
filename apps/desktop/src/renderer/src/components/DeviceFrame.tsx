import React, { useEffect, useRef } from 'react'
import type { Device } from '../devices'
import { useTranslation } from '../i18n'
import { IPC } from '../../../shared/ipc'
import type { CanvasError, CanvasSelection } from '../../../shared/types'

interface Props {
  device: Device
  url: string | null
  preloadUrl: string
  /** The preview turns React 19 traces into paths inside this folder. */
  projectPath: string
  /**
   * Changes whenever the project's code does; 0 when it does not matter. React 19 notes an element's
   * position once and keeps it through hot updates, so after an edit the positions belong to the old
   * file. Selecting then starts with a reload, which is the only thing that renews them.
   */
  codeVersion: number
  pickMode: boolean
  onSelect: (sel: CanvasSelection) => void
  /** Picking ended without a selection: cancelled, or Studio could not find the code for the item. */
  onPickEnd: (cancelled: boolean) => void
  onError?: (err: CanvasError) => void
  /** Percent scale override (e.g. 75, 100, 150) from the preview toolbar's zoom control.
   *  Undefined/null falls back to the auto-fit scale every frame has always used. */
  zoom?: number | null
}

/** Minimal shape of the <webview> APIs we use (avoids needing Electron types here). */
type WebviewEl = HTMLElement & {
  src: string
  send: (channel: string, ...args: unknown[]) => void
  addEventListener: (type: string, cb: (e: unknown) => void) => void
  removeEventListener: (type: string, cb: (e: unknown) => void) => void
  executeJavaScript: (code: string) => Promise<unknown>
  getWebContentsId: () => number
  isLoading: () => boolean
  reload: () => void
}

/** Every mounted preview frame, so the toolbar's Refresh button can reload all of them (desktop,
 *  and whichever phone/tablet frames are showing in "All") without each DeviceFrame needing its own
 *  ref threaded back up through PreviewPane. */
const liveFrames = new Set<WebviewEl>()
export function reloadAllPreviews(): void {
  for (const wv of liveFrames) {
    try {
      wv.reload()
    } catch {
      /* not attached yet */
    }
  }
}

/**
 * The frame the agent drives when it wants to USE the app it just changed.
 *
 * Only the desktop frame registers: in "All devices" mode three frames show the same page, and
 * clicking a button in all three at once is not what anyone means by "click the button".
 */
let controlTarget: WebviewEl | null = null
export function getPreviewTarget(): WebviewEl | null {
  return controlTarget
}

/**
 * One device-framed live preview. Uses a <webview> with the preview preload so
 * we can pick elements inside the running app. Scaled to fit the canvas while
 * keeping the device's logical resolution.
 */
export function DeviceFrame({ device, url, preloadUrl, projectPath, codeVersion, pickMode, onSelect, onPickEnd, onError, zoom }: Props): React.JSX.Element {
  const { t } = useTranslation()
  const webviewRef = useRef<WebviewEl | null>(null)
  const readyRef = useRef(false)
  const loadedVersion = useRef(codeVersion)
  const changedAt = useRef(0)
  useEffect(() => {
    if (codeVersion) changedAt.current = Date.now()
  }, [codeVersion])
  /* The webview listeners attach once, so they read the CURRENT props here. With the first render's
     values, a page reload re-armed picking after it had been switched off. */
  const live = useRef({ projectPath, codeVersion, pickMode, onSelect, onPickEnd, onError })
  live.current = { projectPath, codeVersion, pickMode, onSelect, onPickEnd, onError }

  useEffect(() => {
    const wv = webviewRef.current
    if (wv && url) {
      try {
        wv.src = url
      } catch {
        /* not attached yet */
      }
    }
  }, [url])

  // Register the desktop frame as the agent's control target for as long as it is mounted.
  useEffect(() => {
    if (device.id !== 'desktop') return
    controlTarget = webviewRef.current
    return () => {
      if (controlTarget === webviewRef.current) controlTarget = null
    }
  }, [device.id])

  // Make this frame reachable from the toolbar's Refresh button for as long as it's mounted.
  useEffect(() => {
    const wv = webviewRef.current
    if (!wv) return
    liveFrames.add(wv)
    return () => {
      liveFrames.delete(wv)
    }
  }, [])

  // Attach webview event listeners once.
  useEffect(() => {
    const wv = webviewRef.current
    if (!wv) return
    const onReady = () => {
      readyRef.current = true
      wv.send(IPC.canvasSetPicker, live.current.pickMode, live.current.projectPath)
    }
    const onIpc = (e: unknown) => {
      const msg = e as { channel: string; args: unknown[] }
      if (msg.channel === IPC.canvasSelect) live.current.onSelect(msg.args[0] as CanvasSelection)
      else if (msg.channel === IPC.canvasPickEnd) live.current.onPickEnd(!!(msg.args[0] as { cancelled?: boolean })?.cancelled)
      else if (msg.channel === IPC.canvasError) live.current.onError?.(msg.args[0] as CanvasError)
    }
    const onNavigate = (): void => {
      loadedVersion.current = live.current.codeVersion
    }
    wv.addEventListener('did-navigate', onNavigate)
    wv.addEventListener('dom-ready', onReady)
    wv.addEventListener('ipc-message', onIpc)
    return () => {
      wv.removeEventListener('did-navigate', onNavigate)
      wv.removeEventListener('dom-ready', onReady)
      wv.removeEventListener('ipc-message', onIpc)
    }
  }, [])

  // Push pick-mode changes into the running app.
  useEffect(() => {
    const wv = webviewRef.current
    if (!wv || !readyRef.current) return
    if (pickMode && loadedVersion.current !== codeVersion) {
      // 'dom-ready' switches selecting on once the page is back. Straight after a save the dev server
      // may not have noticed yet, and would serve the old code once more.
      const wait = setTimeout(() => wv.reload(), Math.max(0, changedAt.current + 1500 - Date.now()))
      return () => clearTimeout(wait)
    }
    wv.send(IPC.canvasSetPicker, pickMode, live.current.projectPath)
  }, [pickMode, codeVersion])

  const maxRenderHeight = 560
  // A zoom override replaces the auto-fit entirely — the canvas already scrolls (.preview-body
  // {overflow:auto}), so there's no ceiling to respect once the user has picked a size themselves.
  const scale = zoom != null ? zoom / 100 : Math.min(1, maxRenderHeight / device.height)

  return (
    <div className="device" data-kind={device.kind} data-pick={pickMode ? 'on' : 'off'}>
      <div className="device-label">
        {device.id === 'desktop' ? t('shell.preview.desktop') : device.label} · {device.width}×{device.height}
      </div>
      <div
        className="device-screen"
        style={{ width: device.width * scale, height: device.height * scale }}
      >
        <div
          className="device-screen-inner"
          style={{ width: device.width, height: device.height, transform: `scale(${scale})` }}
        >
          {url ? (
            <webview
              ref={webviewRef as never}
              src={url}
              preload={preloadUrl}
              style={{ width: device.width, height: device.height, border: '0' }}
              allowpopups="true"
            />
          ) : (
            <div className="device-empty">{t('shell.preview.deviceEmpty')}</div>
          )}
        </div>
      </div>
    </div>
  )
}
