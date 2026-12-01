import { Settings2 } from 'lucide-react'

import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Year } from '@/lib/api'

const MANAGE = 'manage'

/** The Overview header's year picker (#101): choosing a year makes it current; "Manage years…" opens settings. */
export function YearSwitcher({
  years,
  current,
  onSwitch,
  onManage,
}: {
  years: Year[]
  current: Year | null
  onSwitch: (yearId: number) => void
  onManage: () => void
}) {
  return (
    <Select
      value={current ? String(current.id) : undefined}
      onValueChange={(value) => (value === MANAGE ? onManage() : onSwitch(Number(value)))}
    >
      <SelectTrigger size="sm" aria-label="Current year" className="min-w-28">
        <SelectValue placeholder="Year" />
      </SelectTrigger>
      <SelectContent>
        {years.map((year) => (
          <SelectItem key={year.id} value={String(year.id)}>
            {year.name}
          </SelectItem>
        ))}
        <SelectSeparator />
        <SelectItem value={MANAGE}>
          <Settings2 /> Manage years…
        </SelectItem>
      </SelectContent>
    </Select>
  )
}
