// The assignment page's Word count widget (#176): how many words of the notes count towards a
// coursework's word limit.

const REFERENCES_HEADING = /^(#{1,6})\s+(references|bibliography|works cited)\s*#*\s*$/i
const HEADING = /^(#{1,6})\s/
const FENCE = /^\s*(```|~~~)/

/**
 * The words in markdown notes that count towards a word limit: prose, headings, list items and
 * table cells, with wikilinks and links as their display text. Code blocks, block quotes, maths
 * blocks (`$$`), attachment embeds (`![[file]]`) and a references section (a heading named
 * References, Bibliography or Works cited, up to the next heading at its level or above) are left
 * out, as most word limits leave them out.
 */
export function countWords(markdown: string): number {
  const kept: string[] = []
  let fence: string | null = null
  let inMaths = false
  // The level of the references heading being skipped, or null.
  let referencesLevel: number | null = null

  for (const line of markdown.split('\n')) {
    const fenceMatch = line.match(FENCE)
    if (fence !== null) {
      if (fenceMatch && fenceMatch[1] === fence) fence = null
      continue
    }
    if (fenceMatch) {
      fence = fenceMatch[1]
      continue
    }
    if (line.trim() === '$$' || (inMaths && line.trim().endsWith('$$'))) {
      inMaths = !inMaths
      continue
    }
    if (inMaths) continue
    // A one-line maths block: $$ … $$.
    if (/^\s*\$\$.*\$\$\s*$/.test(line)) continue

    const heading = line.match(HEADING)
    if (referencesLevel !== null) {
      if (heading && heading[1].length <= referencesLevel) referencesLevel = null
      else continue
    }
    const references = line.match(REFERENCES_HEADING)
    if (references) {
      referencesLevel = references[1].length
      continue
    }
    if (/^\s*>/.test(line)) continue
    // Table rules: | --- | :-: |
    if (/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line)) continue
    kept.push(line)
  }

  const text = kept
    .join('\n')
    .replace(/!\[\[[^\]]*\]\]/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2')
    .replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^\s*([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/gm, '')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/[|*_~`#>]/g, ' ')

  return text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length
}

export type WordLimitState = 'fine' | 'near' | 'over'

/** Over the limit, within its last 10% (amber), or comfortably under it. */
export function wordLimitState(count: number, limit: number): WordLimitState {
  if (count > limit) return 'over'
  return count >= limit * 0.9 ? 'near' : 'fine'
}
