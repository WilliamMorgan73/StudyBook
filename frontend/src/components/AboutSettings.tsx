import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import type { AppSettings } from '@/lib/api'
import { isDesktop } from '@/lib/desktop'
import { saveAppSettings } from '@/lib/queries'
import { openReportProblem } from '@/lib/reportProblem'
import { checkForUpdate, setAvailableUpdate } from '@/lib/updates'
import { APP_VERSION } from '@/lib/version'

type CheckState = { phase: 'idle' } | { phase: 'checking' } | { phase: 'done'; message: string }

/** Settings → General: the version, updates (desktop app only) and "Report a problem". */
export function AboutSettings({ settings }: { settings: AppSettings }) {
  const [check, setCheck] = useState<CheckState>({ phase: 'idle' })
  const [automatic, setAutomatic] = useState(settings.check_for_updates)

  async function checkNow() {
    setCheck({ phase: 'checking' })
    try {
      const update = await checkForUpdate()
      setAvailableUpdate(update)
      setCheck({ phase: 'done', message: update ? `StudyBook ${update.version} is available.` : 'You’re up to date.' })
    } catch (e) {
      setCheck({ phase: 'done', message: e instanceof Error ? e.message : String(e) })
    }
  }

  return (
    <div className="space-y-1.5">
      <Label>About</Label>
      <p className="text-xs text-muted-foreground">StudyBook {APP_VERSION}</p>
      {isDesktop ? (
        <>
          <div className="flex items-center gap-2 pt-1">
            <Checkbox
              id="check-for-updates"
              checked={automatic}
              onCheckedChange={(checked) => {
                setAutomatic(checked === true)
                void saveAppSettings({ check_for_updates: checked === true })
              }}
            />
            <Label htmlFor="check-for-updates" className="font-normal">
              Check for updates automatically
            </Label>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button size="sm" variant="outline" disabled={check.phase === 'checking'} onClick={() => void checkNow()}>
              {check.phase === 'checking' ? 'Checking…' : 'Check for updates'}
            </Button>
            {check.phase === 'done' && (
              <span role="status" className="text-xs text-muted-foreground">
                {check.message}
              </span>
            )}
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">Updates come with the desktop app.</p>
      )}
      <div className="pt-1">
        <Button size="sm" variant="outline" onClick={() => void openReportProblem()}>
          Report a problem
        </Button>
        <p className="pt-1 text-xs text-muted-foreground">
          Opens a new GitHub issue with your StudyBook version, system and recent errors filled in.
        </p>
      </div>
    </div>
  )
}
