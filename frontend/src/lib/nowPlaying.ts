import type { NowPlaying } from '@/lib/desktop'

/**
 * Where playback is at `now`, counting on from the position the shell read at `readAt` while it's
 * playing, and never past the end. Null when the player doesn't say.
 */
export function playbackPosition(track: NowPlaying, readAt: number, now: number): number | null {
  if (track.positionMs === null) return null
  const at = track.positionMs + (track.playing ? Math.max(0, now - readAt) : 0)
  return track.lengthMs === null ? at : Math.min(at, track.lengthMs)
}

/** 72_000 → "1:12", 3_723_000 → "1:02:03". */
export function formatTrackTime(ms: number): string {
  const total = Math.floor(ms / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}
