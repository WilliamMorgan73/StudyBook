import { Download, X } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/ui/button'
import { isDesktop } from '@/lib/desktop'
import { openExternal } from '@/lib/reportProblem'
import {
  availableUpdate,
  CHECK_INTERVAL_MS,
  checkForUpdate,
  installUpdate,
  setAvailableUpdate,
  subscribeToUpdates,
} from '@/lib/updates'

/**
 * "StudyBook X is available · What's new · Restart to update" (#117), floating over the page's corner so it
 * never moves the layout. The desktop app checks at launch and daily while `checkAutomatically` is on;
 * Settings → General's "Check now" can find one too. Dismissing hides it until the app is next opened.
 */
export function UpdateBanner({ checkAutomatically }: { checkAutomatically: boolean }) {
  const update = useSyncExternalStore(subscribeToUpdates, availableUpdate)
  const [dismissed, setDismissed] = useState<string | null>(null)
  const [installing, setInstalling] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isDesktop || !checkAutomatically || import.meta.env.DEV) return
    // Quietly: offline is normal, and Settings → General shows errors when checking by hand.
    const check = () =>
      checkForUpdate()
        .then((found) => found && setAvailableUpdate(found))
        .catch(() => {})
    void check()
    const timer = setInterval(check, CHECK_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [checkAutomatically])

  if (!update || dismissed === update.version) return null

  async function install() {
    setInstalling(true)
    setError(null)
    try {
      await installUpdate()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setInstalling(false)
    }
  }

  return (
    <div
      role="status"
      className="fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2 rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
    >
      <div className="flex items-start gap-2">
        <Download className="mt-0.5 size-4 shrink-0 text-primary" />
        <p className="flex-1">
          {installing ? (
            <>Installing StudyBook {update.version}… The app will restart.</>
          ) : (
            <>
              StudyBook {update.version} is available.{' '}
              <button
                type="button"
                className="underline underline-offset-2 hover:text-primary"
                onClick={() => void openExternal(update.notesUrl)}
              >
                What’s new
              </button>
            </>
          )}
        </p>
        {!installing && (
          <button
            type="button"
            aria-label="Dismiss"
            className="text-muted-foreground hover:text-foreground"
            onClick={() => setDismissed(update.version)}
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      {error && <p className="text-destructive">{error}</p>}
      {!installing && (
        <Button size="sm" className="self-end" onClick={() => void install()}>
          Restart to update
        </Button>
      )}
    </div>
  )
}
