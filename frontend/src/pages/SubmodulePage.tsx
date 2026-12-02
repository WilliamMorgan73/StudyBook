import { ArrowLeft, Code2, Columns2, FileText, Layers, RotateCcw, ScrollText, Settings as SettingsIcon, SquarePlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { AIActionButton } from '@/components/AIActionButton'
import { AttachmentList } from '@/components/AttachmentList'
import { DangerZone } from '@/components/DangerZone'
import { ErrorState } from '@/components/ErrorState'
import { FlashcardBrowser } from '@/components/flashcards/FlashcardBrowser'
import { GenerateFlashcardsDialog } from '@/components/GenerateFlashcardsDialog'
import { MarkdownEditor, type MarkdownEditorHandle } from '@/components/MarkdownEditor'
import { MaterialPane } from '@/components/MaterialPane'
import { PageHeader } from '@/components/PageHeader'
import { ServerOfflineState } from '@/components/ServerOfflineState'
import { StudySession } from '@/components/StudySession'
import { SubmoduleLectures } from '@/components/SubmoduleLectures'
import { SubmoduleSummary, SummarizeDialog } from '@/components/SubmoduleSummary'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  deleteSubmodule,
  getModule,
  getSubmodule,
  isNotFound,
  resolveWikilink,
  updateSubmodule,
  uploadSubmoduleAttachment,
  type AppSettings,
  type ModuleDetail,
  type SubmoduleDetail,
} from '@/lib/api'
import { DEFAULT_KEYBINDS } from '@/lib/keybinds'
import {
  defaultView,
  loadMaterialPane,
  MAX_MATERIAL_SIZE,
  MIN_MATERIAL_SIZE,
  saveMaterialPane,
  type MaterialPaneState,
} from '@/lib/materialPane'
import { deleteWithUndo } from '@/lib/undoToast'
import { queryKeys, useApiQuery, useAppSettings } from '@/lib/queries'
import { useMediaQuery } from '@/lib/useMediaQuery'

/** Below this width the notes and the material pane are tabs instead of side by side. */
const NARROW_QUERY = '(max-width: 899px)'

export function SubmodulePage() {
  const { moduleId, submoduleId } = useParams()
  const id = Number(submoduleId)
  const { data: module, refetch: refetchModule } = useApiQuery(queryKeys.module(Number(moduleId)), () =>
    getModule(Number(moduleId)),
  )
  const { data: submodule, error, loading, refetch: refetchSubmodule } = useApiQuery(queryKeys.submodule(id), () =>
    getSubmodule(id),
  )
  const { data: appSettings, refetch: refetchAppSettings } = useAppSettings()

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-8 py-8">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  // Not loading and no data means the first load failed; a failed refresh keeps the data.
  if (!submodule) {
    const parentUrl = moduleId ? `/modules/${moduleId}` : '/'
    const parentLabel = module?.name ?? 'Module'
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <PageHeader
          left={
            <Link to={parentUrl} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-4" />
              <span>{parentLabel}</span>
            </Link>
          }
        />
        <div className="flex flex-1 items-center justify-center p-6">
          {isNotFound(error) ? (
            <ErrorState
              icon={FileText}
              iconVariant="muted"
              badge="404"
              title="Topic not found"
              description="We couldn't find this topic or note. It may have been deleted or the link is invalid."
              primaryAction={{
                label: `Back to ${parentLabel}`,
                to: parentUrl,
                icon: ArrowLeft,
              }}
              secondaryAction={{
                label: 'Try again',
                onClick: refetchSubmodule,
                icon: RotateCcw,
              }}
            />
          ) : (
            <ServerOfflineState onRetry={() => Promise.all([refetchSubmodule(), refetchModule(), refetchAppSettings()])} />
          )}
        </div>
      </div>
    )
  }

  // Keyed by id so another Submodule gets a fresh view, its editor seeded from that note; refetches
  // of this one keep the view (and unsaved typing) in place.
  return (
    <SubmoduleView
      key={submodule.id}
      submodule={submodule}
      module={module}
      appSettings={appSettings}
      refetchSubmodule={refetchSubmodule}
    />
  )
}

function SubmoduleView({
  submodule,
  module,
  appSettings,
  refetchSubmodule,
}: {
  submodule: SubmoduleDetail
  module: ModuleDetail | null
  appSettings: AppSettings | null
  refetchSubmodule: () => Promise<void>
}) {
  const { moduleId } = useParams()
  const navigate = useNavigate()
  const id = submodule.id
  const refetch = refetchSubmodule

  const [content, setContent] = useState(submodule.content_markdown)
  // Mirrors `content` for saveContent: the editor can ask for a save straight after an edit
  // (onCommit), before a re-render would give saveContent's closure the new value.
  const contentRef = useRef(submodule.content_markdown)

  function updateContent(value: string) {
    contentRef.current = value
    setContent(value)
  }
  const [sourceMode, setSourceMode] = useState(false)

  const [settingsOpen, setSettingsOpen] = useState(false)

  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')

  const [pdfOpen, setPdfOpen] = useState(false)
  const [flashcardsOpen, setFlashcardsOpen] = useState(false)
  const [summarizeOpen, setSummarizeOpen] = useState(false)
  const editorRef = useRef<MarkdownEditorHandle>(null)

  // The lecture material pane (#149), remembered per topic.
  const [pane, setPane] = useState<MaterialPaneState>(() => loadMaterialPane(submodule.id))
  const narrow = useMediaQuery(NARROW_QUERY)
  const [narrowTab, setNarrowTab] = useState<'notes' | 'material'>('material')

  function updatePane(patch: Partial<MaterialPaneState>) {
    setPane((current) => {
      const next = { ...current, ...patch }
      saveMaterialPane(submodule.id, next)
      return next
    })
  }

  function openBeside(attachmentId: number) {
    const attachment = submodule.attachments.find((a) => a.id === attachmentId)
    updatePane({ open: true, attachmentId, ...(attachment && { view: defaultView(attachment.kind) }) })
    setNarrowTab('material')
    setPdfOpen(false)
  }

  // Resolves once the refetched Submodule lists the new Attachment, so an embed of it renders
  // straight away instead of as "missing".
  async function uploadToNote(file: File) {
    const attachment = await uploadSubmoduleAttachment(id, file)
    await refetchSubmodule()
    return attachment
  }

  async function saveContent() {
    const latest = contentRef.current
    if (latest !== submodule.content_markdown) {
      await updateSubmodule(id, { content_markdown: latest })
      refetch()
    }
  }

  async function openSummarize() {
    // Flush unsaved note edits first so the summary (and its source hash) reflects them.
    await saveContent()
    setSummarizeOpen(true)
  }

  function startEditingTitle() {
    setTitleDraft(submodule.title)
    setEditingTitle(true)
  }

  async function saveTitle() {
    setEditingTitle(false)
    const trimmed = titleDraft.trim()
    if (trimmed && trimmed !== submodule.title) {
      await updateSubmodule(id, { title: trimmed })
      refetch()
    }
  }

  async function handleDeleteSubmodule() {
    await deleteWithUndo({
      label: submodule.title,
      del: () => deleteSubmodule(id),
      onUndone: () => navigate(`/modules/${moduleId}/submodules/${id}`),
    })
    navigate(`/modules/${moduleId}`)
  }

  async function handleNavigateWikilink(title: string) {
    try {
      const target = await resolveWikilink(title, submodule.module_id)
      // Cmd/Ctrl+click navigates straight from a click handler inside the editor, not via a DOM
      // blur — so the usual onBlur={saveContent} on MarkdownEditor never fires, and this route
      // swap would otherwise unmount the page (and any unsaved edits) before they're persisted.
      await saveContent()
      navigate(`/modules/${target.module_id}/submodules/${target.id}`)
    } catch {
      // Unresolved link (typo, or the note doesn't exist yet) — no-op, nothing to navigate to.
    }
  }

  const notes = (
    <main className="mx-auto w-full max-w-3xl flex-1 px-8 py-10">
      {module && <SubmoduleLectures lectures={module.lectures} submoduleId={id} />}
      <SubmoduleSummary submodule={submodule} aiEnabled={appSettings?.ai_enabled} onRegenerate={openSummarize} />
      <MarkdownEditor
        ref={editorRef}
        value={content}
        onChange={updateContent}
        onBlur={saveContent}
        onCommit={saveContent}
        attachments={submodule.attachments}
        foldStorageKey={`submodule:${submodule.id}`}
        onUploadFile={uploadToNote}
        sourceMode={sourceMode}
        placeholder="Start writing…"
        minHeight="70vh"
        onNavigateWikilink={handleNavigateWikilink}
        fontSize={appSettings?.note_font_size}
        tableAlign={appSettings?.table_alignment}
        keybinds={
          appSettings
            ? {
                bold: appSettings.keybind_bold,
                italic: appSettings.keybind_italic,
                code: appSettings.keybind_code,
                wikilink: appSettings.keybind_wikilink,
              }
            : DEFAULT_KEYBINDS
        }
      />
    </main>
  )

  // The Files and Flashcards buttons float over the notes: over the page, or inside the notes pane
  // when the material is open, so they never cover the material.
  const fabs = (position: 'fixed' | 'absolute') => (
    <div className={`${position} right-6 bottom-6 z-10 flex flex-col gap-3`}>
      <Button
        size="icon-lg"
        variant="secondary"
        className="rounded-full shadow-lg"
        aria-label="Files"
        onClick={() => setPdfOpen(true)}
      >
        <FileText />
      </Button>
      <Button
        size="icon-lg"
        className="rounded-full shadow-lg"
        aria-label="Flashcards"
        onClick={() => setFlashcardsOpen(true)}
      >
        <Layers />
      </Button>
    </div>
  )

  const material = (
    <MaterialPane
      attachments={submodule.attachments}
      state={pane}
      onStateChange={updatePane}
      onInsert={(text) => editorRef.current?.insertText(text)}
      upload={uploadToNote}
      onClose={() => updatePane({ open: false })}
    />
  )

  // Each side scrolls on its own; the page itself doesn't.
  const notesPane = (
    <div className="relative h-full">
      <div className="h-full overflow-y-auto">{notes}</div>
      {fabs('absolute')}
    </div>
  )

  const materialLayout = narrow ? (
    <Tabs
      value={narrowTab}
      onValueChange={(value) => setNarrowTab(value as 'notes' | 'material')}
      className="min-h-0 flex-1 gap-0"
    >
      <TabsList className="mx-4 my-2 shrink-0">
        <TabsTrigger value="notes">Notes</TabsTrigger>
        <TabsTrigger value="material">Material</TabsTrigger>
      </TabsList>
      {/* Both stay mounted so "Copy into notes" can reach the editor from the Material tab. */}
      <TabsContent value="notes" forceMount className="min-h-0 flex-1 data-[state=inactive]:hidden">
        {notesPane}
      </TabsContent>
      <TabsContent value="material" forceMount className="min-h-0 flex-1 data-[state=inactive]:hidden">
        {material}
      </TabsContent>
    </Tabs>
  ) : (
    <ResizablePanelGroup
      orientation="horizontal"
      className="min-h-0 flex-1"
      defaultLayout={{ material: pane.size, notes: 100 - pane.size }}
      onLayoutChanged={(layout) => {
        if (layout.material !== undefined) updatePane({ size: layout.material })
      }}
    >
      {pane.side === 'left' && (
        <>
          <ResizablePanel id="material" minSize={`${MIN_MATERIAL_SIZE}%`} maxSize={`${MAX_MATERIAL_SIZE}%`}>
            {material}
          </ResizablePanel>
          <ResizableHandle withHandle />
        </>
      )}
      <ResizablePanel id="notes">{notesPane}</ResizablePanel>
      {pane.side === 'right' && (
        <>
          <ResizableHandle withHandle />
          <ResizablePanel id="material" minSize={`${MIN_MATERIAL_SIZE}%`} maxSize={`${MAX_MATERIAL_SIZE}%`}>
            {material}
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  )

  return (
    <div className={`flex h-full flex-col ${pane.open ? 'overflow-hidden' : 'overflow-y-auto'}`}>
      <PageHeader
        left={
          <>
        <Link
          to={`/modules/${moduleId}`}
          aria-label={`Back to ${module?.name ?? "module"}`}
          className="inline-flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-4 shrink-0" />
            <span className="truncate">{module?.name}</span>
        </Link>
            <span className="text-muted-foreground">/</span>
            {editingTitle ? (
              <input
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={saveTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                  if (e.key === 'Escape') {
                    setTitleDraft(submodule.title)
                    e.currentTarget.blur()
                  }
                }}
                autoFocus
                className="min-w-0 truncate border-b border-foreground bg-transparent text-sm font-medium outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={startEditingTitle}
                className="truncate text-sm font-medium hover:underline"
              >
                {submodule.title}
              </button>
            )}
          </>
        }
        right={
          <>
            <StudySession scope={{ submoduleId: id }} title={submodule.title} color={module?.color} />
            <GenerateFlashcardsDialog
              submodule={submodule}
              aiEnabled={appSettings?.ai_enabled}
              beforeOpen={saveContent}
              onSaved={refetch}
            />
            {/* Once a summary exists, Regenerate lives on the summary block instead. */}
            {submodule.summary_markdown === null && (
              <AIActionButton size="sm" variant="outline" aiEnabled={appSettings?.ai_enabled} onClick={openSummarize}>
                <ScrollText /> Summarize
              </AIActionButton>
            )}
            <Button
              variant={pane.open ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={pane.open}
              title="Read the lecture material beside your notes"
              onClick={() => {
                updatePane({ open: !pane.open })
                setNarrowTab('material')
              }}
            >
              <Columns2 /> Side by side
            </Button>
            <Button variant="ghost" size="sm" onClick={() => editorRef.current?.openBlockDialog()}>
              <SquarePlus /> Insert
            </Button>
            <Button
              variant={sourceMode ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setSourceMode((s) => !s)}
            >
              <Code2 /> Source
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)}>
              <SettingsIcon /> Settings
            </Button>
          </>
        }
      />

      {pane.open ? materialLayout : notes}

      {!pane.open && fabs('fixed')}

      <SummarizeDialog
        submodule={submodule}
        open={summarizeOpen}
        onOpenChange={setSummarizeOpen}
        onSummarized={() => refetchSubmodule()}
      />

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submodule settings</DialogTitle>
          </DialogHeader>
          <DangerZone
            action="Delete submodule"
            description="Its notes and files go with it; its flashcards stay in the module, unlinked. You can undo for a few seconds."
            onDelete={handleDeleteSubmodule}
            className="mt-0"
          />
        </DialogContent>
      </Dialog>

      <Dialog open={pdfOpen} onOpenChange={setPdfOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Files</DialogTitle>
          </DialogHeader>
          <AttachmentList
            attachments={submodule.attachments}
            upload={(file) => uploadSubmoduleAttachment(id, file)}
            onChanged={refetch}
            onOpenBeside={openBeside}
          />
        </DialogContent>
      </Dialog>

      <FlashcardBrowser
        open={flashcardsOpen}
        onOpenChange={setFlashcardsOpen}
        moduleId={submodule.module_id}
        topics={module?.submodules ?? [{ id, title: submodule.title }]}
        color={module?.color ?? 'var(--primary)'}
        initialTopic={`${id}`}
        onChanged={refetch}
      />
    </div>
  )
}
