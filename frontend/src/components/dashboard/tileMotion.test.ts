// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { nudge, playTileMotion } from '@/components/dashboard/tileMotion'

const NUDGE = nudge(300)

function element() {
  const el = document.createElement('div')
  const animate = vi.fn()
  Object.assign(el, { animate })
  return { el, animate }
}

function reduce(on: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: on }) as unknown as typeof window.matchMedia
}

describe('nudge', () => {
  const peak = (width: number) => Math.abs(parseFloat(String(nudge(width)[1].rotate)))

  it('swings small tiles further than wide ones, within limits', () => {
    expect(peak(200)).toBe(1.5)
    expect(peak(1200)).toBeCloseTo(0.38, 1)
    expect(peak(5000)).toBe(0.3)
  })

  it('comes to rest', () => {
    expect(nudge(300).at(-1)).toEqual({ rotate: '0.00deg' })
  })
})

describe('playTileMotion', () => {
  afterEach(() => vi.restoreAllMocks())

  it('plays once', () => {
    reduce(false)
    const { el, animate } = element()
    playTileMotion(el, NUDGE, 450)
    expect(animate).toHaveBeenCalledWith(
      NUDGE.map((k) => ({ easing: 'ease-in-out', ...k })),
      { duration: 450, easing: 'linear' },
    )
  })

  it('stays still when the OS asks for reduced motion', () => {
    reduce(true)
    const { el, animate } = element()
    playTileMotion(el, NUDGE, 450)
    expect(animate).not.toHaveBeenCalled()
  })

  it('does nothing without an element', () => {
    reduce(false)
    expect(() => playTileMotion(undefined, NUDGE, 450)).not.toThrow()
  })
})
