import { useState } from 'react'

const TARGET_KEY = (moduleId: number) => `studybook.gradeTarget.${moduleId}`
const DEFAULT_TARGET = 70

function readTarget(moduleId: number): number {
  try {
    const stored = Number(localStorage.getItem(TARGET_KEY(moduleId)))
    return stored > 0 && stored <= 100 ? stored : DEFAULT_TARGET
  } catch {
    return DEFAULT_TARGET
  }
}

/**
 * A module's grade target (%), remembered in this browser: the module page's Grade breakdown and the
 * assignment page's Grade target share it. `setTarget` ignores values outside 1–100 (half-typed input).
 */
export function useModuleGradeTarget(moduleId: number): [number, (value: string) => void] {
  const [target, setTargetState] = useState(() => readTarget(moduleId))
  function setTarget(value: string) {
    const next = Number(value)
    if (!(next > 0 && next <= 100)) return
    setTargetState(next)
    try {
      localStorage.setItem(TARGET_KEY(moduleId), String(next))
    } catch {
      // Storage blocked: the target just won't be remembered.
    }
  }
  return [target, setTarget]
}
