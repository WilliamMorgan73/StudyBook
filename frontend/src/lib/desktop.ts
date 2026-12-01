import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { openPath } from '@tauri-apps/plugin-opener'

/** True inside the Tauri desktop shell (`src-tauri/`), false in a browser. */
export const isDesktop = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

/**
 * Rounds the frameless window's corners on Linux, where the shell makes the window transparent
 * (`src-tauri/src/lib.rs`); index.css does the drawing from `data-frame` / `data-maximized` on <html>.
 * Corners go square while maximised or fullscreen, against the screen edges. Windows 11 rounds frameless
 * windows itself, and browsers aren't affected.
 */
export function setUpWindowFrame(): void {
  if (!isDesktop || !navigator.userAgent.includes('Linux')) return
  const root = document.documentElement
  root.dataset.frame = 'rounded'
  const appWindow = getCurrentWindow()
  const update = async () => {
    const edgeToEdge = (await appWindow.isMaximized()) || (await appWindow.isFullscreen())
    root.toggleAttribute('data-maximized', edgeToEdge)
  }
  void update()
  void appWindow.onResized(() => void update())
}

/** The `download-finished` event `src-tauri/src/lib.rs` emits once the webview has saved a download. */
export interface DownloadFinished {
  url: string
  /** Where it was saved; may be null even on success. */
  path: string | null
  success: boolean
}

/** Calls `handler` for each finished download in the desktop shell; returns an unsubscribe. No-op in a browser. */
export function onDownloadFinished(handler: (download: DownloadFinished) => void): () => void {
  if (!isDesktop) return () => {}
  const unlisten = listen<DownloadFinished>('download-finished', (event) => handler(event.payload))
  return () => void unlisten.then((stop) => stop())
}

/** The frameless desktop window's own controls (the OS title bar is turned off in tauri.conf.json). */
export const desktopWindow = {
  minimize: () => getCurrentWindow().minimize(),
  toggleMaximize: () => getCurrentWindow().toggleMaximize(),
  close: () => getCurrentWindow().close(),
}

/**
 * Opens a folder in the OS file manager (desktop only). The shell only allows the backup folder
 * (`opener:allow-open-path` in `src-tauri/capabilities/default.json`).
 */
export function openFolder(path: string): Promise<void> {
  return openPath(path)
}

/** The track the OS says is playing (`src-tauri/src/media.rs`), for the Now playing widget. */
export interface NowPlaying {
  title: string
  artist: string
  album: string
  /** https or `data:`; null when the player gives none. */
  artUrl: string | null
  playing: boolean
  /** Where playback was when this was read; the widget counts on from there while playing. */
  positionMs: number | null
  lengthMs: number | null
  /** The app playing it, e.g. "Spotify". */
  player: string
}

export type MediaAction = 'playPause' | 'next' | 'previous'

/** What's playing now, or null; also starts the shell's `media-changed` events. Desktop only. */
export function nowPlaying(): Promise<NowPlaying | null> {
  return invoke<NowPlaying | null>('media_now_playing')
}

/** Play/pause, next or previous on the player `nowPlaying` reports. Desktop only. */
export function mediaControl(action: MediaAction): Promise<void> {
  return invoke('media_control', { action })
}

/** Calls `handler` whenever the track, its state or its position changes; returns an unsubscribe. */
export function onMediaChanged(handler: (playing: NowPlaying | null) => void): () => void {
  if (!isDesktop) return () => {}
  const unlisten = listen<NowPlaying | null>('media-changed', (event) => handler(event.payload))
  return () => void unlisten.then((stop) => stop())
}
