import { CalendarClock, CircleCheck, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { ColorSwatchPicker } from '@/components/ColorSwatchPicker'
import { DangerZone } from '@/components/DangerZone'
import { ModuleLecturesSettings } from '@/components/ModuleLecturesSettings'
import { SettingsNav } from '@/components/SettingsNav'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { deleteModule, getAppSettings, listModules, updateModule, type ModuleDetail } from '@/lib/api'
import { completedLabel, completionActionLabel, setModuleCompleted } from '@/lib/moduleCompletion'
import { deleteWithUndo } from '@/lib/undoToast'
import { useAsync } from '@/lib/useAsync'

type Category = 'general' | 'lectures'

const CATEGORIES: { id: Category; label: string; icon: typeof SlidersHorizontal }[] = [
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'lectures', label: 'Lectures', icon: CalendarClock },
]

export function ModuleSettingsDialog({
  module,
  open,
  onOpenChange,
  onChanged,
  onLecturesChanged,
  onCodeSaved,
}: {
  module: ModuleDetail
  open: boolean
  onOpenChange: (open: boolean) => void
  /** After a General save; the page closes the dialog. */
  onChanged: () => void
  /** After any lecture change (series, topics, calendar links), which leaves the dialog open. */
  onLecturesChanged: () => void
  /** After a General save that set a new course code, so the page can offer matching calendar series. */
  onCodeSaved: () => void
}) {
  const navigate = useNavigate()
  const [category, setCategory] = useState<Category>('general')

  const { data: appSettings } = useAsync(() => getAppSettings(), [])
  const { data: allModules } = useAsync(() => listModules(), [])
  const maxCredits = appSettings?.max_credits ?? null
  const otherCredits = (allModules ?? [])
    .filter((m) => m.id !== module.id)
    .reduce((sum, m) => sum + (m.credits ?? 0), 0)

  const [name, setName] = useState(module.name)
  const [code, setCode] = useState(module.code ?? '')
  const [credits, setCredits] = useState(module.credits !== null ? String(module.credits) : '')
  const [color, setColor] = useState(module.color)
  const [savingIdentity, setSavingIdentity] = useState(false)
  const [identityError, setIdentityError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setCategory('general')
      setName(module.name)
      setCode(module.code ?? '')
      setCredits(module.credits !== null ? String(module.credits) : '')
      setColor(module.color)
      setIdentityError(null)
    }
  }, [open, module.name, module.code, module.credits, module.color])

  async function saveIdentity() {
    if (!name.trim()) {
      setIdentityError('Give the module a name.')
      return
    }
    const creditsValue = credits ? Number(credits) : null
    if (creditsValue !== null && maxCredits !== null && otherCredits + creditsValue > maxCredits) {
      setIdentityError(
        `That's ${otherCredits + creditsValue} credits total, over your ${maxCredits}-credit max (${maxCredits - otherCredits} left for this module).`,
      )
      return
    }
    setSavingIdentity(true)
    setIdentityError(null)
    try {
      const newCode = code.trim() || null
      await updateModule(module.id, { name: name.trim(), code: newCode, credits: creditsValue, color })
      onChanged()
      if (newCode !== null && newCode !== module.code) onCodeSaved()
    } catch (err) {
      setIdentityError(err instanceof Error ? err.message : 'Could not save changes.')
    } finally {
      setSavingIdentity(false)
    }
  }

  const [savingCompleted, setSavingCompleted] = useState(false)
  const completed = module.completed_at !== null
  async function toggleCompleted() {
    setSavingCompleted(true)
    setIdentityError(null)
    try {
      await setModuleCompleted(module.id, !completed)
      onChanged()
    } catch (err) {
      setIdentityError(err instanceof Error ? err.message : 'Could not save changes.')
    } finally {
      setSavingCompleted(false)
    }
  }

  async function handleDeleteModule() {
    await deleteWithUndo({
      label: module.name,
      del: () => deleteModule(module.id),
      onUndone: () => navigate(`/modules/${module.id}`),
    })
    navigate('/')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle>Module settings</DialogTitle>
        </DialogHeader>

        <div className="flex min-h-[26rem]">
          <SettingsNav categories={CATEGORIES} value={category} onChange={setCategory} />

          <motion.div
            key={category}
            className="max-h-[70vh] flex-1 overflow-y-auto p-5"
            initial={{ opacity: 0, x: 6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.18 }}
          >
            {category === 'general' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="module-name">Name</Label>
                  <Input id="module-name" value={name} onChange={(e) => setName(e.target.value)} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="module-code">Course code</Label>
                    <Input id="module-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="CS201" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="module-credits">Credits</Label>
                    <Input
                      id="module-credits"
                      type="number"
                      min={0}
                      value={credits}
                      onChange={(e) => setCredits(e.target.value)}
                      placeholder="4"
                    />
                  </div>
                </div>
                {maxCredits !== null && (
                  <p className="-mt-2 text-xs text-muted-foreground">
                    {otherCredits} of {maxCredits} max credits used by your other modules.
                  </p>
                )}

                <div className="space-y-1.5">
                  <Label>Color</Label>
                  <ColorSwatchPicker value={color} onChange={setColor} />
                </div>

                {identityError && <p className="text-sm text-destructive">{identityError}</p>}

                <div className="flex items-center pt-1">
                  <Button size="sm" onClick={saveIdentity} disabled={savingIdentity}>
                    {savingIdentity ? 'Saving…' : 'Save'}
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-4 border-t pt-4">
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium">{module.completed_at ? completedLabel(module.completed_at) : 'Open'}</p>
                    <p className="text-xs text-muted-foreground">
                      {completed
                        ? 'Reopen it to list it with your open modules again.'
                        : 'Finished with it? Completing keeps everything, and Modules widgets can hide it.'}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={toggleCompleted} disabled={savingCompleted} className="shrink-0">
                    {completed ? <RotateCcw /> : <CircleCheck />}
                    {completionActionLabel(completed)}
                  </Button>
                </div>

                <DangerZone
                  action="Delete module"
                  description="Its lectures, assignments, topics, notes, flashcards and files go with it. You can undo for a few seconds."
                  onDelete={handleDeleteModule}
                />
              </div>
            )}

            {category === 'lectures' && <ModuleLecturesSettings module={module} onLecturesChanged={onLecturesChanged} />}
          </motion.div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
