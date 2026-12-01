import { ArrowDown, ArrowUp } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { DeleteIconButton } from '@/components/DeleteIconButton'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { WidgetError } from '@/components/WidgetError'
import { createYear, deleteYear, listYears, reorderYears, updateYear, type Year, type YearInput } from '@/lib/api'
import { deleteWithUndo } from '@/lib/undoToast'
import { useAsync } from '@/lib/useAsync'
import { currentYear } from '@/lib/years'

/** "" → null (cleared), else the number; NaN stays NaN so the caller can refuse it. */
function parseOptionalNumber(text: string): number | null {
  return text.trim() === '' ? null : Number(text)
}

function YearRow({
  year,
  current,
  first,
  last,
  onSave,
  onMove,
  onDelete,
}: {
  year: Year
  current: boolean
  first: boolean
  last: boolean
  onSave: (input: YearInput) => Promise<void>
  onMove: (by: -1 | 1) => void
  onDelete: () => void
}) {
  // Drafts commit on blur. They're keyed on the row's values, so a refetch after a save resets them.
  const [name, setName] = useState(year.name)
  const [weighting, setWeighting] = useState(year.weighting === null ? '' : String(year.weighting))
  const [cap, setCap] = useState(year.credit_cap === null ? '' : String(year.credit_cap))

  function commitName() {
    const trimmed = name.trim()
    if (!trimmed) {
      setName(year.name)
      return
    }
    if (trimmed !== year.name) void onSave({ name: trimmed })
  }

  function commitNumber(text: string, old: number | null, field: 'weighting' | 'credit_cap', reset: () => void) {
    const value = parseOptionalNumber(text)
    if (value !== null && (Number.isNaN(value) || value < 0)) {
      reset()
      return
    }
    if (value !== old) void onSave({ [field]: value }).catch(reset)
  }

  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_6rem_6rem_auto] items-center gap-2 py-2">
      <div className="flex flex-col">
        <Button size="icon-xs" variant="ghost" aria-label={`Move ${year.name} up`} disabled={first} onClick={() => onMove(-1)}>
          <ArrowUp />
        </Button>
        <Button size="icon-xs" variant="ghost" aria-label={`Move ${year.name} down`} disabled={last} onClick={() => onMove(1)}>
          <ArrowDown />
        </Button>
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <Input aria-label="Year name" value={name} onChange={(e) => setName(e.target.value)} onBlur={commitName} />
        {current && <Badge variant="secondary">Current</Badge>}
      </div>
      <Input
        aria-label={`${year.name} weighting (%)`}
        type="number"
        min={0}
        max={100}
        placeholder="—"
        value={weighting}
        onChange={(e) => setWeighting(e.target.value)}
        onBlur={() =>
          commitNumber(weighting, year.weighting, 'weighting', () =>
            setWeighting(year.weighting === null ? '' : String(year.weighting)),
          )
        }
      />
      <Input
        aria-label={`${year.name} credit cap`}
        type="number"
        min={0}
        placeholder="No limit"
        value={cap}
        onChange={(e) => setCap(e.target.value)}
        onBlur={() =>
          commitNumber(cap, year.credit_cap, 'credit_cap', () => setCap(year.credit_cap === null ? '' : String(year.credit_cap)))
        }
      />
      <DeleteIconButton label={`Delete ${year.name}`} onClick={onDelete} />
    </li>
  )
}

/** Settings → Years (#101): name, weighting and credit cap per year, their order, and adding or deleting them. */
export function YearsSettings({ currentYearId, onChanged }: { currentYearId: number | null; onChanged: () => void }) {
  const { data: years, loading, error, refetch: refetchYears } = useAsync(() => listYears(), [])
  const current = currentYear(years, { current_year_id: currentYearId })
  const totalWeighting = (years ?? []).reduce((sum, y) => sum + (y.weighting ?? 0), 0)

  async function refetch() {
    await refetchYears()
    onChanged()
  }

  /** Runs a change; a refusal (e.g. weightings over 100%) shows its message and is rethrown so drafts reset. */
  async function attempt(action: () => Promise<unknown>) {
    try {
      await action()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save that.')
      throw err
    } finally {
      await refetch()
    }
  }

  async function move(index: number, by: -1 | 1) {
    if (!years) return
    const ids = years.map((y) => y.id)
    ;[ids[index], ids[index + by]] = [ids[index + by], ids[index]]
    await attempt(() => reorderYears(ids)).catch(() => {})
  }

  async function add() {
    const next = (years?.length ?? 0) + 1
    await attempt(() => createYear({ name: `Year ${next}` })).catch(() => {})
  }

  async function remove(year: Year) {
    try {
      await deleteWithUndo({ label: year.name, del: () => deleteYear(year.id), onUndone: () => void refetch() })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Couldn't delete “${year.name}”.`)
    }
    await refetch()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium">Years</h3>
          <p className="text-xs text-muted-foreground">
            Each module belongs to a year. The weighting is the year's share of your degree; leave it blank if it
            doesn't count. Switch the current year from the Overview.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={add} className="shrink-0" disabled={!years}>
          Add year
        </Button>
      </div>

      {loading && !years && <Skeleton className="h-24 w-full" />}
      {error && <WidgetError message="Couldn't load years." onRetry={refetch} className="mb-2" />}
      {years && (
        <>
          <div className="grid grid-cols-[auto_minmax(0,1fr)_6rem_6rem_auto] gap-2 text-xs text-muted-foreground">
            <span className="w-6" />
            <span>Name</span>
            <span>Weighting %</span>
            <span>Credit cap</span>
            <span className="w-8" />
          </div>
          <ul className="-mt-2 divide-y">
            {years.map((year, i) => (
              <YearRow
                // Keyed on the saved values too, so a refetch (or a refused save) resets the drafts.
                key={`${year.id}:${year.name}:${year.weighting}:${year.credit_cap}`}
                year={year}
                current={year.id === current?.id}
                first={i === 0}
                last={i === years.length - 1}
                onSave={(input) => attempt(() => updateYear(year.id, input))}
                onMove={(by) => void move(i, by)}
                onDelete={() => void remove(year)}
              />
            ))}
          </ul>
          {totalWeighting > 0 && (
            <p className="text-xs text-muted-foreground">
              Weightings total {totalWeighting}%{totalWeighting < 100 ? ' (the rest is unassigned)' : ''}.
            </p>
          )}
        </>
      )}
    </div>
  )
}
