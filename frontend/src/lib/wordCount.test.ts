import { describe, expect, it } from 'vitest'

import { countWords, wordLimitState } from './wordCount'

describe('countWords', () => {
  it('counts prose, ignoring markdown syntax', () => {
    expect(countWords('# A title\n\nSome **bold** and _italic_ words.')).toBe(7)
  })

  it('counts list items and table cells, not the table rule', () => {
    expect(countWords('- one item\n- [x] two\n1. three')).toBe(4)
    expect(countWords('| Name | Value |\n| --- | :-: |\n| heap sort | fast |')).toBe(5)
  })

  it('counts a wikilink as its display text, and a link as its text', () => {
    expect(countWords('See [[Sorting algorithms]] and [[Graphs|graph theory]].')).toBe(6)
    expect(countWords('Read [the brief](https://example.com/brief.pdf) first.')).toBe(4)
  })

  it('leaves out code blocks, block quotes, maths blocks and embeds', () => {
    expect(countWords('Before\n\n```ts\nconst a = 1\n```\n\nafter')).toBe(2)
    expect(countWords('Mine\n\n> A long quoted passage\n> over two lines\n\nmine')).toBe(2)
    expect(countWords('Text\n\n$$\nT(n) = 2T(n/2) + n\n$$\n\ntext')).toBe(2)
    expect(countWords('Figure ![[diagram.png]] here')).toBe(2)
  })

  it('leaves out a references section up to the next heading at its level or above', () => {
    const doc = [
      '# Essay',
      'Body text here.',
      '## References',
      'Smith, J. (2020) A book.',
      '### Online',
      'Some website.',
      '## Appendix',
      'Counted again.',
    ].join('\n')
    // "Essay", "Body text here.", "Appendix", "Counted again."
    expect(countWords(doc)).toBe(7)
    expect(countWords('Body\n\n# bibliography\nA. Author')).toBe(1)
    expect(countWords('Body\n\n## Works Cited\nA. Author')).toBe(1)
  })

  it('is zero for nothing', () => {
    expect(countWords('')).toBe(0)
    expect(countWords('---\n\n***')).toBe(0)
  })
})

describe('wordLimitState', () => {
  it('is fine below 90% of the limit, near within the last 10%, and over past it', () => {
    expect(wordLimitState(899, 1000)).toBe('fine')
    expect(wordLimitState(900, 1000)).toBe('near')
    expect(wordLimitState(1000, 1000)).toBe('near')
    expect(wordLimitState(1001, 1000)).toBe('over')
  })
})
