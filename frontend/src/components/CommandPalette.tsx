import { useEffect, useState, type ReactNode } from 'react'

import { BookOpen, Bug, ClipboardList, FileText, GraduationCap, House, Layers, Plus, Settings } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'

import { AddModuleDialog } from '@/components/AddModuleDialog'
import { StudySession } from '@/components/StudySession'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { search, type ModuleSummary, type SearchResults, type SearchSnippet } from '@/lib/api'
import {
  IS_MAC,
  isPaletteShortcut,
  onOpenCommandPalette,
  PALETTE_SHORTCUT,
  requestSettings,
  snippetParts,
  type OpenSettingsState,
} from '@/lib/commandPalette'
import { fetchModules } from '@/lib/queries'
import { openReportProblem } from '@/lib/reportProblem'

/** Wait this long after the last keystroke before searching. */
const DEBOUNCE_MS = 120

type Dialog = 'newModule' | 'study' | null

interface Action {
  id: string
  label: string
  icon: ReactNode
  run: () => void
}

/**
 * The command palette (#119): Ctrl/⌘+K from any page (or the header's search button) searches
 * modules, topics (and their note text), assignments and flashcards through `GET /search`, and
 * offers a few commands. Mounted once in `App`, outside the routes, so it survives navigation.
 */
export function CommandPalette() {
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<{ query: string; data: SearchResults } | null>(null)
  const [failed, setFailed] = useState(false)
  const [modules, setModules] = useState<ModuleSummary[] | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const onSetup = location.pathname === '/setup'

  useEffect(() => {
    if (onSetup) return
    function onKeyDown(e: KeyboardEvent) {
      if (!isPaletteShortcut(e, IS_MAC)) return
      e.preventDefault()
      e.stopPropagation()
      setOpen((was) => !was)
    }
    // Capture, so a focused editor or input can't swallow it first.
    window.addEventListener('keydown', onKeyDown, true)
    const stop = onOpenCommandPalette(() => setOpen(true))
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      stop()
    }
  }, [onSetup])

  // The module list for an empty query, fresh each time the palette opens.
  useEffect(() => {
    if (!open) return
    let live = true
    fetchModules()
      .then((list) => live && setModules(list))
      .catch(() => live && setModules([]))
    return () => {
      live = false
    }
  }, [open])

  const trimmed = query.trim()
  useEffect(() => {
    if (!trimmed) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      search(trimmed, controller.signal)
        .then((data) => {
          setResults({ query: trimmed, data })
          setFailed(false)
        })
        .catch((error: unknown) => {
          if ((error as Error).name !== 'AbortError') setFailed(true)
        })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [trimmed])

  function handleOpenChange(next: boolean) {
    setOpen(next)
    if (!next) {
      setQuery('')
      setResults(null)
      setFailed(false)
    }
  }

  function go(path: string, state?: OpenSettingsState) {
    handleOpenChange(false)
    navigate(path, state ? { state } : undefined)
  }

  function openDialog(which: Exclude<Dialog, null>) {
    handleOpenChange(false)
    setDialog(which)
  }

  const actions: Action[] = [
    { id: 'overview', label: 'Go to Overview', icon: <House />, run: () => go('/') },
    { id: 'new-module', label: 'New module', icon: <Plus />, run: () => openDialog('newModule') },
    { id: 'study', label: 'Study due flashcards', icon: <GraduationCap />, run: () => openDialog('study') },
    {
      id: 'settings',
      label: 'Open settings',
      icon: <Settings />,
      run: () => {
        if (location.pathname === '/') {
          handleOpenChange(false)
          requestSettings()
        } else {
          go('/', { openSettings: true })
        }
      },
    },
    {
      id: 'report-problem',
      label: 'Report a problem',
      icon: <Bug />,
      run: () => {
        handleOpenChange(false)
        void openReportProblem()
      },
    },
  ]
  const lowered = trimmed.toLowerCase()
  const available = actions.filter((a) => !(a.id === 'overview' && location.pathname === '/'))
  const shownActions = trimmed ? available.filter((a) => a.label.toLowerCase().includes(lowered)) : available
  // Results for an older query stay up until the new ones arrive, so the list doesn't flash empty.
  const data = trimmed ? results?.data : null
  const searching = Boolean(trimmed) && results?.query !== trimmed && !failed
  const shownModules = trimmed ? (data?.modules ?? []) : (modules ?? []).filter((m) => m.completed_at === null)
  const nothing =
    Boolean(trimmed) &&
    !searching &&
    shownActions.length === 0 &&
    data !== undefined &&
    data !== null &&
    data.modules.length + data.topics.length + data.assignments.length + data.flashcards.length === 0

  return (
    <>
      <CommandDialog
        open={open}
        onOpenChange={handleOpenChange}
        title="Search"
        description="Search modules, topics, notes, assignments and flashcards, or run a command."
        className="sm:max-w-2xl"
      >
        <Command shouldFilter={false} loop>
          <CommandInput value={query} onValueChange={setQuery} placeholder="Search notes, topics, assignments, cards…" />
          <CommandList className="max-h-[min(28rem,60vh)]">
            {nothing && <CommandEmpty>No matches for “{trimmed}”.</CommandEmpty>}
            {failed && <p className="py-6 text-center text-sm text-destructive">Couldn’t search. Is the server running?</p>}

            {shownActions.length > 0 && (
              <CommandGroup heading="Commands">
                {shownActions.map((action) => (
                  <CommandItem key={action.id} value={`action:${action.id}`} onSelect={action.run}>
                    {action.icon}
                    {action.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {shownModules.length > 0 && (
              <CommandGroup heading="Modules">
                {shownModules.map((m) => (
                  <CommandItem key={m.id} value={`module:${m.id}`} onSelect={() => go(`/modules/${m.id}`)}>
                    <BookOpen style={{ color: m.color }} />
                    <span className="truncate">{m.name}</span>
                    {m.code && <span className="text-xs text-muted-foreground">{m.code}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {data && data.topics.length > 0 && (
              <CommandGroup heading="Topics">
                {data.topics.map((t) => (
                  <Hit
                    key={t.id}
                    value={`topic:${t.id}`}
                    icon={<FileText />}
                    title={t.title}
                    module={t}
                    snippet={t.snippet}
                    onSelect={() => go(`/modules/${t.module_id}/submodules/${t.id}`)}
                  />
                ))}
              </CommandGroup>
            )}

            {data && data.assignments.length > 0 && (
              <CommandGroup heading="Assignments">
                {data.assignments.map((a) => (
                  <Hit
                    key={a.id}
                    value={`assignment:${a.id}`}
                    icon={a.kind === 'exam' ? <GraduationCap /> : <ClipboardList />}
                    title={a.title}
                    module={a}
                    snippet={a.snippet}
                    onSelect={() => go(`/modules/${a.module_id}/assignments/${a.id}`)}
                  />
                ))}
              </CommandGroup>
            )}

            {data && data.flashcards.length > 0 && (
              <CommandGroup heading="Flashcards">
                {data.flashcards.map((c) => (
                  <Hit
                    key={c.id}
                    value={`card:${c.id}`}
                    icon={<Layers />}
                    title={c.front}
                    module={c}
                    snippet={c.snippet}
                    // Cards have no page of their own: open their topic, or the module for loose cards.
                    onSelect={() =>
                      go(c.submodule_id ? `/modules/${c.module_id}/submodules/${c.submodule_id}` : `/modules/${c.module_id}`)
                    }
                  />
                ))}
              </CommandGroup>
            )}
            {searching && !data && <p className="py-6 text-center text-sm text-muted-foreground">Searching…</p>}
          </CommandList>
          <div className="flex gap-4 border-t px-3 py-2 text-xs text-muted-foreground">
            <span>↑↓ to move</span>
            <span>Enter to open</span>
            <span>Esc to close</span>
            <span className="ml-auto">{PALETTE_SHORTCUT} anywhere</span>
          </div>
        </Command>
      </CommandDialog>

      {dialog === 'newModule' && (
        <AddModuleDialog
          trigger={null}
          defaultOpen
          onOpenChange={(next) => !next && setDialog(null)}
          onCreated={(created) => navigate(`/modules/${created.id}`)}
        />
      )}
      {dialog === 'study' && (
        <StudySession
          scope={{}}
          title="All due flashcards"
          trigger={() => null}
          defaultOpen
          onOpenChange={(next) => !next && setDialog(null)}
        />
      )}
    </>
  )
}

function Hit({
  value,
  icon,
  title,
  module,
  snippet,
  onSelect,
}: {
  value: string
  icon: ReactNode
  title: string
  module: { module_name: string; module_color: string }
  snippet: SearchSnippet | null
  onSelect: () => void
}) {
  return (
    <CommandItem value={value} onSelect={onSelect} className="items-start">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate">{title}</span>
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="size-2 rounded-full" style={{ backgroundColor: module.module_color }} aria-hidden />
            {module.module_name}
          </span>
        </div>
        {snippet && (
          <p className="line-clamp-2 text-xs text-muted-foreground">
            {snippetParts(snippet).map((part, i) =>
              part.marked ? (
                <mark key={i} className="rounded-sm bg-primary/15 px-0.5 text-foreground">
                  {part.text}
                </mark>
              ) : (
                <span key={i}>{part.text}</span>
              ),
            )}
          </p>
        )}
      </div>
    </CommandItem>
  )
}
