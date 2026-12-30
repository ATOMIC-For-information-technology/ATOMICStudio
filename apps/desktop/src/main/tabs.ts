import { BrowserWindow, WebContentsView, type WebContents } from 'electron'
import { IPC } from '../shared/ipc'
import type { ProjectTab } from '../shared/types'

/**
 * Project tabs: several projects in ONE window.
 *
 * Every tab is a complete Studio of its own — its own page, dev server, open files and unsaved
 * typing — exactly as a second window would be. That is why switching tabs loses nothing: the tab you
 * left is still there, still running, just covered. The first tab is the window's own page ("host"),
 * which cannot be removed without the window; the others are views laid over it.
 *
 * The host with no project is an empty shell once other tabs exist, so it is left out of the strip.
 */
interface Tab {
  wc: WebContents
  view: WebContentsView | null
  name: string | null
  path: string | null
  status: string
  /** It has typing that is not on disk. */
  dirty: boolean
  /** The user agreed to lose it. */
  agreed: boolean
}
interface Group {
  win: BrowserWindow
  tabs: Tab[]
  active: Tab
}

const groups = new Map<number, Group>()

const newTab = (wc: WebContents, view: WebContentsView | null): Tab => ({ wc, view, name: null, path: null, status: 'idle', dirty: false, agreed: false })
const groupOf = (wc: WebContents): Group | undefined => [...groups.values()].find((g) => g.tabs.some((t) => t.wc === wc))
const alive = (wc: WebContents): boolean => !wc.isDestroyed()

/** The window a page belongs to. `BrowserWindow.fromWebContents` only knows a window's OWN page. */
export function windowOf(wc: WebContents): BrowserWindow | null {
  return groupOf(wc)?.win ?? BrowserWindow.fromWebContents(wc)
}

/** Every open page: all tabs of all windows. */
export function allContents(): WebContents[] {
  return [...groups.values()].flatMap((g) => g.tabs.map((t) => t.wc)).filter(alive)
}

/** The page the user is looking at. */
export function activeContents(): WebContents | null {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  if (!win || win.isDestroyed()) return null
  return groups.get(win.id)?.active.wc ?? win.webContents
}

/** The page that has this project open, preferring the one on screen. */
export function contentsForProject(path: string): WebContents | null {
  const shown = activeContents()
  const open = [...groups.values()].flatMap((g) => g.tabs).filter((t) => t.path === path && alive(t.wc))
  return (open.find((t) => t.wc === shown) ?? open[0])?.wc ?? shown
}

function publish(g: Group): void {
  const shown = g.tabs.filter((t) => t.view || t.path || t === g.active)
  const tabs: ProjectTab[] = shown.map((t) => ({ id: t.wc.id, name: t.name, path: t.path, status: t.status }))
  for (const t of g.tabs) if (alive(t.wc)) t.wc.send(IPC.tabsChanged, { self: t.wc.id, tabs })
}

let onShown: (wc: WebContents) => void = () => {}
/** Called whenever a different page comes to the front (the menu bar follows it). */
export function onTabShown(cb: (wc: WebContents) => void): void {
  onShown = cb
}

function show(g: Group, tab: Tab): void {
  g.active = tab
  for (const t of g.tabs) t.view?.setVisible(t === tab)
  tab.wc.focus()
  onShown(tab.wc)
  publish(g)
}

export function registerWindow(win: BrowserWindow): void {
  const host = newTab(win.webContents, null)
  const g: Group = { win, tabs: [host], active: host }
  const id = win.id
  groups.set(id, g)
  const fit = (): void => {
    const { width, height } = win.getContentBounds()
    for (const t of g.tabs) t.view?.setBounds({ x: 0, y: 0, width, height })
  }
  win.on('resize', fit)
  win.on('focus', () => onShown(g.active.wc))
  // Every tab with unsaved typing gets its question; one "Keep editing" keeps the whole window.
  win.on('close', (e) => {
    if (g.tabs.every((t) => mayClose(g, t))) return
    for (const t of g.tabs) t.agreed = false
    e.preventDefault()
  })
  win.on('closed', () => {
    groups.delete(id)
    // A window does not take the pages laid over it with it.
    for (const t of g.tabs) if (t.view && alive(t.wc)) t.wc.close()
  })
}

export function addTab(from: WebContents, view: WebContentsView): void {
  const g = groupOf(from)
  if (!g) return
  const tab = newTab(view.webContents, view)
  g.tabs.push(tab)
  view.webContents.once('destroyed', () => drop(g, tab))
  g.win.contentView.addChildView(view)
  const { width, height } = g.win.getContentBounds()
  view.setBounds({ x: 0, y: 0, width, height })
  show(g, tab)
}

/** A tab's page is gone, whoever closed it (the ×, the window, or a crash): never leave it in the list. */
function drop(g: Group, tab: Tab): void {
  const at = g.tabs.indexOf(tab)
  if (at < 0) return
  g.tabs.splice(at, 1)
  if (g.win.isDestroyed()) return
  g.win.contentView.removeChildView(tab.view!)
  if (g.active !== tab) {
    publish(g)
    return
  }
  const open = g.tabs.filter((t) => t.view || t.path)
  show(g, g.tabs[at] ?? open[open.length - 1] ?? g.tabs[0])
}

let askUnsaved: (win: BrowserWindow) => boolean = () => true
/** How to ask about unsaved typing: true means "close and lose it". */
export function onAskUnsaved(ask: (win: BrowserWindow) => boolean): void {
  askUnsaved = ask
}

/**
 * May this page close? Each page reports whether it has unsaved typing, so every tab of a window can be
 * asked about before any of them goes. The page's own `beforeunload` stays as the second net.
 */
function mayClose(g: Group, tab: Tab): boolean {
  if (!tab.dirty) return true
  show(g, tab) // the question must be asked over the work it is about
  tab.agreed = askUnsaved(g.win)
  return tab.agreed
}

/** The user has already said this page's unsaved typing may go, so do not ask a second time. */
export function hasAgreed(wc: WebContents): boolean {
  return !!groupOf(wc)?.tabs.find((t) => t.wc === wc)?.agreed
}

/** "Keep editing": whatever was agreed for this window no longer stands. */
export function keepEditing(wc: WebContents): void {
  for (const t of groupOf(wc)?.tabs ?? []) t.agreed = false
}

function closeView(g: Group, tab: Tab): void {
  if (mayClose(g, tab)) tab.wc.close({ waitForBeforeUnload: !tab.agreed })
}

export function activateTab(from: WebContents, id: number): void {
  const g = groupOf(from)
  const tab = g?.tabs.find((t) => t.wc.id === id)
  if (g && tab) show(g, tab)
}

export function closeTab(from: WebContents, id: number): void {
  const g = groupOf(from)
  const tab = g?.tabs.find((t) => t.wc.id === id)
  if (!g || !tab) return
  if (tab.view) closeView(g, tab)
  else {
    // The host page asks about its own unsaved work, then answers with `releaseTab`.
    show(g, tab)
    tab.wc.send(IPC.tabCloseSelf)
  }
}

/** The host page has let go of its project: move to a tab that still has one. */
export function releaseTab(wc: WebContents): void {
  const g = groupOf(wc)
  const next = g?.tabs.find((t) => t.view)
  if (g && next) show(g, next)
}

export function reportTab(wc: WebContents, info: { name: string | null; path: string | null; status: string; dirty: boolean }): void {
  const g = groupOf(wc)
  const tab = g?.tabs.find((t) => t.wc === wc)
  if (!g || !tab) return
  tab.name = info.name
  tab.path = info.path
  tab.status = info.status
  tab.dirty = info.dirty
  publish(g)
}
