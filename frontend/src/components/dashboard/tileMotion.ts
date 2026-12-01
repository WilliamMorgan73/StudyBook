/**
 * The one-off moments of dragging a widget (the steady lift is CSS: `.tile-motion` in index.css).
 * Each answers something the drag just did, then stops. They animate the individual `rotate` /
 * `translate` / `scale` properties, so they never fight react-grid-layout's `transform` on the
 * grid item or the card's fade-in. Amplitudes are small: these are big rectangles, not icons.
 */

/**
 * A tile that just slid aside to make room for the one being dragged: a damped wobble as it lands.
 * The swing is about 4px at the tile's edge, whatever its width: a degree and a half on a small
 * tile, under half a degree on a full-width one.
 */
export function nudge(width: number): Keyframe[] {
  const deg = Math.min(1.5, Math.max(0.3, (4 / Math.max(1, width / 2)) * (180 / Math.PI)))
  const at = (f: number) => ({ rotate: `${(deg * f).toFixed(2)}deg` })
  return [at(0), at(-1), at(0.6), at(-0.3), at(0.1), at(0)]
}

/** The dragged tile, over a widget it can't swap with: a quick head-shake. */
export const REFUSE: Keyframe[] = [
  { translate: '0 0' },
  { translate: '-6px 0' },
  { translate: '5px 0' },
  { translate: '-3px 0' },
  { translate: '2px 0' },
  { translate: '0 0' },
]

/** The dragged tile, just dropped: down from its lift with a small overshoot. */
export const SETTLE: Keyframe[] = [{ scale: '1.025' }, { scale: '0.99' }, { scale: '1.005' }, { scale: '1' }]

export const DURATION = { nudge: 520, refuse: 360, settle: 320 } as const

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/** Plays `keyframes` on `element` once, unless the OS asks for reduced motion. */
export function playTileMotion(element: Element | undefined, keyframes: Keyframe[], duration: number): void {
  if (!element || reducedMotion() || typeof element.animate !== 'function') return
  // Each swing eases on its own: easing the whole animation would rush through the first swing,
  // so the tile would never reach its peak.
  element.animate(
    keyframes.map((k) => ({ easing: 'ease-in-out', ...k })),
    { duration, easing: 'linear' },
  )
}
