import { Pencil } from 'lucide-react'

import { MaturityBar, MaturityLegend } from '@/components/flashcards/MaturityBar'
import { StudySession } from '@/components/StudySession'
import { Button } from '@/components/ui/button'
import { isDue, maturityCounts, type TopicCards } from '@/lib/flashcards'
import { cn } from '@/lib/utils'

/**
 * Each topic's cards as a maturity bar and due count. The topic's name studies it; the pencil
 * opens its cards in the browser (a topic with no cards opens straight to a new card). Cards on no
 * topic get their own row, set apart so it doesn't read as a total. Then the maturity legend.
 */
export function TopicCardList({
  rows,
  moduleId,
  color,
  onStudied,
  onEdit,
}: {
  rows: TopicCards[]
  /** The cards' Module, for studying the "No topic" row. */
  moduleId: number
  color: string
  onStudied: () => void
  /** Opens the browser on a topic (null: the cards on no topic); `startNew` for a topic with none. */
  onEdit: (topic: number | null, startNew: boolean) => void
}) {
  const now = new Date()

  function renderRow(row: TopicCards) {
    const due = row.cards.filter((c) => isDue(c, now)).length
    const scope = row.id === null ? { moduleId, noTopic: true } : { submoduleId: row.id }
    const empty = row.cards.length === 0
    return (
      <li key={row.id ?? 'none'} className="grid grid-cols-[minmax(0,10rem)_minmax(3rem,1fr)_3.5rem_2rem] items-center gap-3">
        {empty ? (
          <span className="truncate text-sm text-muted-foreground" title={`${row.title} has no cards yet`}>
            {row.title}
          </span>
        ) : (
          <StudySession
            scope={scope}
            title={row.title}
            color={color}
            onFinished={onStudied}
            trigger={(open) => (
              <button
                type="button"
                onClick={open}
                className={cn('truncate text-left text-sm hover:underline', row.id === null && 'text-muted-foreground')}
                title={`Study ${row.title} (${row.cards.length} card${row.cards.length === 1 ? '' : 's'})`}
              >
                {row.title}
              </button>
            )}
          />
        )}
        <MaturityBar counts={maturityCounts(row.cards)} color={color} label={row.title} />
        <span
          className={cn('text-right text-xs tabular-nums', due > 0 ? 'text-foreground' : 'text-muted-foreground')}
        >
          {empty ? 'No cards' : due > 0 ? `${due} due` : 'Done'}
        </span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={empty ? `Add ${row.title} cards` : `Edit ${row.title} cards`}
          title={empty ? `Add ${row.title} cards` : `Edit ${row.title} cards`}
          onClick={() => onEdit(row.id, empty)}
        >
          <Pencil />
        </Button>
      </li>
    )
  }

  const topicRows = rows.filter((r) => r.id !== null)
  const looseRow = rows.find((r) => r.id === null)

  return (
    <>
      {topicRows.length > 0 && <ul className="space-y-1">{topicRows.map(renderRow)}</ul>}
      {looseRow && <ul className={cn(topicRows.length > 0 && 'border-t pt-2')}>{renderRow(looseRow)}</ul>}
      <MaturityLegend color={color} />
    </>
  )
}
