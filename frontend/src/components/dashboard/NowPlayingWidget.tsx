import { useEffect, useState } from 'react'

import { Music, Pause, Play, SkipBack, SkipForward } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { isDesktop, mediaControl, nowPlaying, onMediaChanged, type MediaAction, type NowPlaying } from '@/lib/desktop'
import { formatTrackTime, playbackPosition } from '@/lib/nowPlaying'
import { useSampleData } from '@/lib/sampleData'
import { useElementSize } from '@/lib/useElementSize'
import { useNow } from '@/lib/useNow'

/** Height (px) of the player name, title, artist, progress and buttons stacked, gaps included. */
const COLUMN_HEIGHT = 140

/** The track and when the shell read it, so the position can count on between reads. */
interface Reading {
  track: NowPlaying | null
  readAt: number
  /** The shell refused or failed the read (e.g. a missing permission); shown rather than "Nothing playing". */
  failed?: boolean
}

/**
 * What's playing, from the desktop shell (`lib/desktop.ts::nowPlaying`, then `media-changed`
 * events), or the sample track in previews. `undefined` until the first answer.
 */
function useNowPlaying(): [Reading | undefined, (reading: Reading) => void] {
  const sample = useSampleData()
  const [reading, setReading] = useState<Reading | undefined>(() =>
    sample ? { track: sample.nowPlaying, readAt: Date.now() } : undefined,
  )
  useEffect(() => {
    if (sample || !isDesktop) return
    let live = true
    const stop = onMediaChanged((track) => setReading({ track, readAt: Date.now() }))
    nowPlaying()
      .then((track) => live && setReading({ track, readAt: Date.now() }))
      .catch((error: unknown) => {
        console.error('Now playing: reading the media session failed', error)
        if (live) setReading({ track: null, readAt: Date.now(), failed: true })
      })
    return () => {
      live = false
      stop()
    }
  }, [sample])
  return [reading, setReading]
}

/**
 * Now playing (#94): the track the operating system says is playing, from Spotify, a browser tab
 * or any media app, with its art, progress and play/pause and skip. Desktop app only, since a
 * browser can't see other apps' playback. Lays itself out to the widget's shape.
 */
export function NowPlayingWidget() {
  const sample = useSampleData()
  const [reading, setReading] = useNowPlaying()
  const [sizeRef, size] = useElementSize<HTMLDivElement>()
  const now = useNow(true)

  if (!sample && !isDesktop) {
    return <Message title="Available in the desktop app">The browser can’t see what other apps are playing.</Message>
  }
  if (reading === undefined) return null
  const { track, readAt } = reading
  if (reading.failed) {
    return <Message title="Couldn’t read what’s playing">The desktop app wasn’t allowed to ask the system. Restart it after updating.</Message>
  }
  if (track === null) {
    return <Message title="Nothing playing">Play something in Spotify, a browser or any media app.</Message>
  }

  const position = playbackPosition(track, readAt, now.getTime())

  async function control(action: MediaAction) {
    if (sample || !track) return
    if (action === 'playPause') {
      // Flip it now; the shell's next event confirms it within a second.
      setReading({ track: { ...track, playing: !track.playing, positionMs: position }, readAt: Date.now() })
    }
    await mediaControl(action).catch(() => {})
  }

  // Too short for the player name, progress and buttons under the title: one row instead.
  const compact = size.height > 0 && size.height < COLUMN_HEIGHT
  const wide = size.width >= size.height * 1.3
  // The art takes what the text, progress and buttons leave.
  const art = compact
    ? Math.min(size.height, 64)
    : wide
      ? Math.min(size.height, size.width * 0.45)
      : Math.max(0, Math.min(size.width, size.height - COLUMN_HEIGHT - 16))

  return (
    <div
      ref={sizeRef}
      className={`flex min-h-0 flex-1 gap-4 ${compact || wide ? 'flex-row items-center' : 'flex-col items-center'}`}
    >
      {size.width > 0 && (
        <>
          {art >= 32 && <Cover url={track.artUrl} size={art} />}
          <div
            className={`flex min-w-0 flex-1 gap-2 ${compact ? 'flex-row items-center' : wide ? 'flex-col' : 'w-full flex-col items-center text-center'}`}
          >
            <div className={`min-w-0 max-w-full ${compact ? 'flex-1' : ''}`}>
              {!compact && <p className="truncate text-xs text-muted-foreground">{track.player}</p>}
              <p className="truncate font-semibold" title={track.title}>
                {track.title}
              </p>
              <p className="truncate text-sm text-muted-foreground" title={track.artist}>
                {track.artist}
              </p>
            </div>
            {!compact && position !== null && track.lengthMs !== null && (
              <Progress position={position} length={track.lengthMs} />
            )}
            <Controls playing={track.playing} onControl={control} compact={compact} />
          </div>
        </>
      )}
    </div>
  )
}

function Cover({ url, size }: { url: string | null; size: number }) {
  return url ? (
    <img src={url} alt="" className="shrink-0 rounded-lg object-cover shadow-sm" style={{ width: size, height: size }} />
  ) : (
    <div className="grid shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground" style={{ width: size, height: size }}>
      <Music style={{ width: size * 0.35, height: size * 0.35 }} />
    </div>
  )
}

function Progress({ position, length }: { position: number; length: number }) {
  return (
    <div className="flex w-full items-center gap-2 text-xs text-muted-foreground tabular-nums">
      <span>{formatTrackTime(position)}</span>
      <div
        role="progressbar"
        aria-label="Track position"
        aria-valuemin={0}
        aria-valuemax={length}
        aria-valuenow={position}
        aria-valuetext={`${formatTrackTime(position)} of ${formatTrackTime(length)}`}
        className="h-1 flex-1 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (position / length) * 100)}%` }} />
      </div>
      <span>{formatTrackTime(length)}</span>
    </div>
  )
}

function Controls({
  playing,
  onControl,
  compact,
}: {
  playing: boolean
  onControl: (action: MediaAction) => void
  compact: boolean
}) {
  return (
    <div className="flex items-center gap-1">
      {!compact && (
        <Button size="icon-sm" variant="ghost" aria-label="Previous track" title="Previous" onClick={() => onControl('previous')}>
          <SkipBack />
        </Button>
      )}
      <Button
        size="icon"
        variant="secondary"
        className="rounded-full"
        aria-label={playing ? 'Pause' : 'Play'}
        title={playing ? 'Pause' : 'Play'}
        onClick={() => onControl('playPause')}
      >
        {playing ? <Pause /> : <Play />}
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label="Next track" title="Next" onClick={() => onControl('next')}>
        <SkipForward />
      </Button>
    </div>
  )
}

function Message({ title, children }: { title: string; children: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 text-center">
      <Music className="size-6 text-muted-foreground" aria-hidden />
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-56 text-xs text-muted-foreground">{children}</p>
    </div>
  )
}
