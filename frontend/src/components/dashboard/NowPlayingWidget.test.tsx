// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { NowPlayingWidget } from '@/components/dashboard/NowPlayingWidget'
import type { NowPlaying } from '@/lib/desktop'
import { buildSampleData, SampleDataContext } from '@/lib/sampleData'

const shell = vi.hoisted(() => ({
  desktop: true,
  track: null as NowPlaying | null,
  reject: false,
  handler: null as ((track: NowPlaying | null) => void) | null,
  control: vi.fn<(action: string) => Promise<void>>(async () => {}),
}))

vi.mock('@/lib/desktop', () => ({
  get isDesktop() {
    return shell.desktop
  },
  nowPlaying: async () => {
    if (shell.reject) throw new Error('Command media_now_playing not allowed by ACL')
    return shell.track
  },
  mediaControl: (action: string) => shell.control(action),
  onMediaChanged: (handler: (track: NowPlaying | null) => void) => {
    shell.handler = handler
    return () => {}
  },
}))

// jsdom has no layout, so give the widget a size to lay itself out in.
vi.mock('@/lib/useElementSize', () => ({ useElementSize: () => [() => {}, { width: 400, height: 200 }] }))

const song: NowPlaying = {
  title: 'Song',
  artist: 'Band',
  album: '',
  artUrl: null,
  playing: true,
  positionMs: 1000,
  lengthMs: 60_000,
  player: 'Spotify',
}

describe('NowPlayingWidget', () => {
  beforeEach(() => {
    shell.desktop = true
    shell.reject = false
    shell.track = null
    shell.handler = null
    shell.control.mockClear()
  })
  afterEach(() => cleanup())

  it('says the browser build can’t see other apps', () => {
    shell.desktop = false
    render(<NowPlayingWidget />)
    expect(screen.getByText('Available in the desktop app')).not.toBeNull()
  })

  it('shows nothing playing, then the track the shell reports', async () => {
    render(<NowPlayingWidget />)
    expect(await screen.findByText('Nothing playing')).not.toBeNull()
    act(() => shell.handler?.(song))
    expect(screen.getByText('Song')).not.toBeNull()
    expect(screen.getByText('Band')).not.toBeNull()
  })

  it('says so when the shell refuses, instead of "Nothing playing"', async () => {
    shell.reject = true
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<NowPlayingWidget />)
    expect(await screen.findByText('Couldn’t read what’s playing')).not.toBeNull()
  })

  it('pauses through the shell, flipping the button straight away', async () => {
    shell.track = song
    render(<NowPlayingWidget />)
    fireEvent.click(await screen.findByRole('button', { name: 'Pause' }))
    expect(shell.control).toHaveBeenCalledWith('playPause')
    expect(screen.getByRole('button', { name: 'Play' })).not.toBeNull()
  })

  it('shows the sample track in previews, even in a browser', () => {
    shell.desktop = false
    render(
      <SampleDataContext value={buildSampleData(new Date(2026, 10, 2, 9), '#3366ff')}>
        <NowPlayingWidget />
      </SampleDataContext>,
    )
    expect(screen.getByText('Late Night Library')).not.toBeNull()
  })
})
