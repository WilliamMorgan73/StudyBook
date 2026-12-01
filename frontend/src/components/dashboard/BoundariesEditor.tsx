import { useId } from 'react'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DEGREE_CLASSES, type DegreeClass } from '@/lib/gradeTarget'

/** The four class boundaries (%), as Grade target and Predicted classification edit them in their ⚙. */
export function BoundariesEditor({
  value,
  onChange,
}: {
  value: Record<DegreeClass, number>
  onChange: (boundaries: Record<DegreeClass, number>) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <Label>Class boundaries (%)</Label>
      <div className="grid grid-cols-4 gap-2">
        {DEGREE_CLASSES.map((c) => (
          <div key={c.id} className="flex flex-col gap-1">
            <Label htmlFor={`${id}-${c.id}`} className="text-xs font-normal text-muted-foreground">
              {c.label}
            </Label>
            <Input
              id={`${id}-${c.id}`}
              type="number"
              min={0}
              max={100}
              value={value[c.id]}
              onChange={(e) => onChange({ ...value, [c.id]: Number(e.target.value) })}
            />
          </div>
        ))}
      </div>
    </div>
  )
}
