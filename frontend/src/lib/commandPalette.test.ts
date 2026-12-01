import { describe, expect, it } from 'vitest'

import { isPaletteShortcut, snippetParts } from '@/lib/commandPalette'

const key = (over: Partial<KeyboardEvent>) => ({ key: 'k', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...over })

describe('isPaletteShortcut', () => {
  it('is Ctrl+K, or ⌘K on a Mac', () => {
    expect(isPaletteShortcut(key({ ctrlKey: true }), false)).toBe(true)
    expect(isPaletteShortcut(key({ metaKey: true }), true)).toBe(true)
    expect(isPaletteShortcut(key({ metaKey: true }), false)).toBe(false)
  })

  it("isn't Ctrl+Shift+K, the editor's wikilink key", () => {
    expect(isPaletteShortcut(key({ key: 'K', ctrlKey: true, shiftKey: true }), false)).toBe(false)
  })
})

describe('snippetParts', () => {
  it('splits the text around its highlights', () => {
    expect(snippetParts({ text: 'the worst case here', highlights: [[4, 9], [10, 14]] })).toEqual([
      { text: 'the ', marked: false },
      { text: 'worst', marked: true },
      { text: ' ', marked: false },
      { text: 'case', marked: true },
      { text: ' here', marked: false },
    ])
  })
})
