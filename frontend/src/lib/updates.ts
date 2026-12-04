// The desktop app's updates (#117), checked and installed by the shell (`src-tauri/src/update.rs`).

import { invoke } from '@tauri-apps/api/core'

import { isDesktop } from '@/lib/desktop'
import { flushAllSaves } from '@/lib/useAutosave'

export interface AvailableUpdate {
  version: string
  currentVersion: string
  /** The release's page on GitHub. */
  notesUrl: string
}

/** How often a running app checks again, after the check at launch. */
export const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000

/** A newer release, or null when this is the newest. Desktop only; rejects with the shell's message. */
export function checkForUpdate(): Promise<AvailableUpdate | null> {
  if (!isDesktop) return Promise.resolve(null)
  return invoke<AvailableUpdate | null>('update_check')
}

/**
 * Saves unsaved notes, then has the shell download the update, stop the server, install it and restart.
 * Only resolves if something went wrong before the restart (it rejects with the shell's message).
 */
export async function installUpdate(): Promise<void> {
  await flushAllSaves()
  await invoke('update_install')
}

// The update to offer, shared by the banner and Settings → General's "Check now".
let available: AvailableUpdate | null = null
const listeners = new Set<() => void>()

export function availableUpdate(): AvailableUpdate | null {
  return available
}

export function setAvailableUpdate(update: AvailableUpdate | null): void {
  available = update
  listeners.forEach((listener) => listener())
}

export function subscribeToUpdates(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
