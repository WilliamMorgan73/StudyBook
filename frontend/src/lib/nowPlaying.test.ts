import { describe, expect, it } from 'vitest'

import type { NowPlaying } from '@/lib/desktop'
import { formatTrackTime, playbackPosition } from '@/lib/nowPlaying'

const track = (over: Partial<NowPlaying> = {}): NowPlaying => ({
  title: 'Song',
  artist: 'Band',
  album: '',
  artUrl: null,
  playing: true,
  positionMs: 10_000,
  lengthMs: 60_000,
  player: 'Spotify',
  ...over,
})

describe('playbackPosition', () => {
  it('counts on while playing', () => {
    expect(playbackPosition(track(), 1000, 4000)).toBe(13_000)
  })

  it('stays put while paused', () => {
    expect(playbackPosition(track({ playing: false }), 1000, 4000)).toBe(10_000)
  })

  it('stops at the end, and is unknown when the player gives no position', () => {
    expect(playbackPosition(track(), 0, 120_000)).toBe(60_000)
    expect(playbackPosition(track({ positionMs: null }), 0, 1)).toBeNull()
  })
})

describe('formatTrackTime', () => {
  it('formats minutes and hours', () => {
    expect(formatTrackTime(72_000)).toBe('1:12')
    expect(formatTrackTime(5_000)).toBe('0:05')
    expect(formatTrackTime(3_723_000)).toBe('1:02:03')
  })
})
