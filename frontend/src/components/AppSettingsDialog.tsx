import { CalendarDays, Database, GraduationCap, Keyboard, Palette, SlidersHorizontal, Sparkles } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { AISettingsPanel } from '@/components/AISettingsPanel'
import { BackupSettings } from '@/components/BackupSettings'
import { CalendarFeedsSettings } from '@/components/CalendarFeedsSettings'
import { KeybindInput } from '@/components/KeybindInput'
import { PersonalEventsSettings } from '@/components/PersonalEventsSettings'
import { SettingsNav } from '@/components/SettingsNav'
import { YearsSettings } from '@/components/YearsSettings'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { pickAISettings, type AISettingsState } from '@/lib/ai'
import { updateAppSettings, type AppSettings, type Skin, type TableAlignment, type ThemeMode } from '@/lib/api'
import { DEFAULT_KEYBINDS, KEYBIND_ACTIONS, type EditorKeybinds } from '@/lib/keybinds'
import { applyTheme, SKINS } from '@/lib/theme'

export type SettingsCategory = 'appearance' | 'general' | 'years' | 'keybinds' | 'calendars' | 'ai' | 'data'
type Category = SettingsCategory

const CATEGORIES: { id: Category; label: string; icon: typeof Palette }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'general', label: 'General', icon: SlidersHorizontal },
  { id: 'years', label: 'Years', icon: GraduationCap },
  { id: 'keybinds', label: 'Keybinds', icon: Keyboard },
  { id: 'calendars', label: 'Calendars', icon: CalendarDays },
  { id: 'ai', label: 'AI Integration', icon: Sparkles },
  { id: 'data', label: 'Data', icon: Database },
]

const FONT_SIZE_MIN = 10
const FONT_SIZE_MAX = 32

export function AppSettingsDialog({
  settings,
  open,
  onOpenChange,
  onChanged,
  onCalendarChanged,
  onYearsChanged,
  initialCategory = 'appearance',
}: {
  settings: AppSettings
  open: boolean
  onOpenChange: (open: boolean) => void
  /** App settings changed. */
  onChanged: () => void
  /** Personal events changed, so calendars showing busy time should refetch. */
  onCalendarChanged?: () => void
  /** Years were added, changed, reordered or deleted, so anything showing them should refetch. */
  onYearsChanged?: () => void
  /** Where the dialog opens, e.g. Years from the Overview's "Manage years…". */
  initialCategory?: Category
}) {
  const navigate = useNavigate()
  const [category, setCategory] = useState<Category>(initialCategory)
  // Drafts for the fields that commit on save/blur rather than on click. Everything else reads
  // straight from `settings`, which the parent refetches (in place) after each change.
  const [fontSizeDraft, setFontSizeDraft] = useState(String(settings.note_font_size))
  // Theme mode and skin are applied together, so each click must pair with the latest pick of the
  // other, not the `settings` prop, which lags until the refetch lands (skin-then-mode clicked
  // quickly would otherwise re-apply the old skin).
  const [themeMode, setThemeMode] = useState(settings.theme_mode)
  const [skin, setSkin] = useState(settings.skin)
  const keybinds: EditorKeybinds = {
    bold: settings.keybind_bold,
    italic: settings.keybind_italic,
    code: settings.keybind_code,
    wikilink: settings.keybind_wikilink,
  }
  // Like appearance, AI settings stay local (seeded from the prop) instead of going through
  // `onChanged`, so saving a key doesn't remount the dialog. Unlike appearance it isn't re-seeded
  // on open (the prop is stale after a save); the panel keeps it current from each PATCH response.
  const [aiSettings, setAISettings] = useState<AISettingsState>(() => pickAISettings(settings))

  // Reset the category and drafts each time the dialog opens (not on every settings refetch,
  // which would discard an in-progress edit or jump back to Appearance).
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setCategory(initialCategory)
      setFontSizeDraft(String(settings.note_font_size))
      setThemeMode(settings.theme_mode)
      setSkin(settings.skin)
    }
  }

  async function handleThemeMode(mode: ThemeMode) {
    setThemeMode(mode)
    applyTheme(mode, skin)
    await updateAppSettings({ theme_mode: mode })
    onChanged()
  }

  async function handleSkin(nextSkin: Skin) {
    setSkin(nextSkin)
    applyTheme(themeMode, nextSkin)
    await updateAppSettings({ skin: nextSkin })
    onChanged()
  }

  async function handleResetModuleLayout() {
    await updateAppSettings({ default_module_layout: null })
    onChanged()
  }

  async function handleTableAlignment(next: TableAlignment) {
    await updateAppSettings({ table_alignment: next })
    onChanged()
  }

  async function handleFontSizeCommit() {
    const clamped = Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, Number(fontSizeDraft) || settings.note_font_size))
    setFontSizeDraft(String(clamped))
    if (clamped === settings.note_font_size) return
    await updateAppSettings({ note_font_size: clamped })
    onChanged()
  }

  async function handleKeybind(action: keyof EditorKeybinds, combo: string) {
    const field = (
      { bold: 'keybind_bold', italic: 'keybind_italic', code: 'keybind_code', wikilink: 'keybind_wikilink' } as const
    )[action]
    await updateAppSettings({ [field]: combo })
    onChanged()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>

        <div className="flex min-h-[30rem] min-w-0">
          <SettingsNav categories={CATEGORIES} value={category} onChange={setCategory} />

          <motion.div
            key={category}
            className="max-h-[calc(100dvh-10rem)] min-w-0 flex-1 space-y-6 overflow-y-auto p-5"
            initial={{ opacity: 0, x: 6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.18 }}
          >
            {category === 'appearance' && (
              <>
                <div className="space-y-2">
                  <Label>Theme</Label>
                  <Tabs value={themeMode} onValueChange={(v) => handleThemeMode(v as ThemeMode)}>
                    <TabsList>
                      <TabsTrigger value="light">Light</TabsTrigger>
                      <TabsTrigger value="dark">Dark</TabsTrigger>
                      <TabsTrigger value="system">System</TabsTrigger>
                    </TabsList>
                  </Tabs>
                </div>

                <div className="space-y-2">
                  <Label>Skin</Label>
                  <div className="flex flex-wrap gap-3">
                    {SKINS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSkin(s.id)}
                        aria-pressed={skin === s.id}
                        className={`flex flex-col items-center gap-1.5 rounded-lg p-2 transition-shadow ${
                          skin === s.id ? 'ring-2 ring-foreground' : 'ring-1 ring-border hover:ring-foreground/40'
                        }`}
                      >
                        <span
                          className="flex size-12 items-center justify-center rounded-md"
                          style={{ backgroundColor: s.swatch.bg }}
                        >
                          <span className="size-5 rounded-full" style={{ backgroundColor: s.swatch.accent }} />
                        </span>
                        <span className="text-xs text-muted-foreground">{s.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Table alignment</Label>
                  <Tabs value={settings.table_alignment} onValueChange={(v) => handleTableAlignment(v as TableAlignment)}>
                    <TabsList>
                      <TabsTrigger value="left">Left</TabsTrigger>
                      <TabsTrigger value="center">Center</TabsTrigger>
                    </TabsList>
                  </Tabs>
                  <p className="text-xs text-muted-foreground">
                    How rendered tables sit in the notes editor.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="note-font-size">Note font size</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="note-font-size"
                      type="number"
                      min={FONT_SIZE_MIN}
                      max={FONT_SIZE_MAX}
                      value={fontSizeDraft}
                      onChange={(e) => setFontSizeDraft(e.target.value)}
                      onBlur={handleFontSizeCommit}
                      className="max-w-24"
                    />
                    <span className="text-sm text-muted-foreground">px</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Editor text size in submodule notes ({FONT_SIZE_MIN}–{FONT_SIZE_MAX}px).
                  </p>
                </div>
              </>
            )}

            {category === 'general' && (
              <div className="space-y-1.5">
                <Label>Default module layout</Label>
                <p className="text-xs text-muted-foreground">
                  {settings.default_module_layout
                    ? 'Modules you haven’t customised use your own default. Set it from any module with Edit layout, then Make default.'
                    : 'Modules you haven’t customised use the built-in layout. Set your own from any module with Edit layout, then Make default.'}
                </p>
                {settings.default_module_layout && (
                  <Button size="sm" variant="outline" onClick={handleResetModuleLayout} className="mt-1">
                    Use the built-in layout
                  </Button>
                )}
              </div>
            )}
            {category === 'general' && (
              <div className="space-y-1.5">
                <Label>Setup</Label>
                <p className="text-xs text-muted-foreground">
                  Go through the first-run steps again: appearance, modules, layout, AI and calendars.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-1"
                  onClick={() => {
                    onOpenChange(false)
                    navigate('/setup')
                  }}
                >
                  Run setup again
                </Button>
              </div>
            )}

            {category === 'keybinds' && (
              <div className="divide-y">
                {KEYBIND_ACTIONS.map(({ id, label, description }) => {
                  const conflict = KEYBIND_ACTIONS.find((other) => other.id !== id && keybinds[other.id] === keybinds[id])
                  return (
                    <KeybindInput
                      key={id}
                      label={label}
                      description={description}
                      value={keybinds[id]}
                      defaultValue={DEFAULT_KEYBINDS[id]}
                      onChange={(combo) => handleKeybind(id, combo)}
                      conflictLabel={conflict?.label}
                    />
                  )
                })}
              </div>
            )}

            {category === 'years' && (
              <YearsSettings
                currentYearId={settings.current_year_id}
                onChanged={() => {
                  onYearsChanged?.()
                  onChanged()
                }}
              />
            )}
            {category === 'calendars' && (
              <div className="space-y-8">
                <CalendarFeedsSettings onChanged={() => onCalendarChanged?.()} />
                <PersonalEventsSettings onChanged={() => onCalendarChanged?.()} />
              </div>
            )}

            {category === 'ai' && <AISettingsPanel settings={aiSettings} onSaved={setAISettings} />}

            {category === 'data' && <BackupSettings settings={settings} onChanged={onChanged} />}
          </motion.div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
