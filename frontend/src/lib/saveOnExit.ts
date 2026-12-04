// Saves unsaved notes (#181) before they can be lost: when the page is hidden or unloaded (a reload, a
// closed tab, switching away) and, in the desktop app, before the window closes. See `lib/useAutosave.ts`.

import { getCurrentWindow } from '@tauri-apps/api/window'

import { setKeepalive } from '@/lib/api'
import { isDesktop } from '@/lib/desktop'
import { flushAllSaves } from '@/lib/useAutosave'

/** How long closing the window waits for saves, so a backend that's gone can't keep it open. */
export const CLOSE_WAIT_MS = 3000

async function flushForExit(): Promise<void> {
  setKeepalive(true)
  try {
    await flushAllSaves()
  } finally {
    setKeepalive(false)
  }
}

export function setUpSaveOnExit(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushForExit()
  })
  window.addEventListener('pagehide', () => void flushForExit())

  if (isDesktop) {
    // Tauri awaits this, then destroys the window (`core:window:allow-destroy`). The bundled server is
    // only stopped once the app exits, so the save lands first.
    void getCurrentWindow().onCloseRequested(async () => {
      await Promise.race([flushForExit(), new Promise((resolve) => setTimeout(resolve, CLOSE_WAIT_MS))])
    })
  }
}
