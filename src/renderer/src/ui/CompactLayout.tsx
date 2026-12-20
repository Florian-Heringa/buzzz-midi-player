import { useState, type ReactNode } from 'react'
import { trackDisplayName, useAppStore } from '../store/appStore'
import { MixerSheet } from './MixerSheet'
import { trackHueStyle } from './theme'

/**
 * Phone and portrait-tablet layout: controls on top, the staff filling the screen, and a bottom
 * bar that opens the mixer as a sheet over the lower part of the staff.
 */
export function CompactLayout({ topBar, staff }: { topBar: ReactNode; staff: ReactNode }): React.JSX.Element {
  const [mixerOpen, setMixerOpen] = useState(false)
  const selectedTrackId = useAppStore((s) => s.selectedTrackId)
  const trackCount = useAppStore((s) => s.song?.tracks.length ?? 0)
  const name = useAppStore((s) => trackDisplayName(s, s.selectedTrackId))

  return (
    <div className="compact-layout">
      <div className="compact-layout__top">{topBar}</div>
      <div className="compact-layout__staff">{staff}</div>
      <div className="compact-layout__bottom">
        <span
          className="compact-layout__part track-scope"
          style={selectedTrackId !== null ? trackHueStyle(selectedTrackId) : undefined}
        >
          <span className="practice-header__swatch" aria-hidden />
          <span className="compact-layout__part-name">{name}</span>
        </span>
        <button
          className="compact-layout__mixer button--primary"
          onClick={() => setMixerOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={mixerOpen}
        >
          Mixer · {trackCount} {trackCount === 1 ? 'track' : 'tracks'}
        </button>
      </div>
      <MixerSheet open={mixerOpen} onClose={() => setMixerOpen(false)} />
    </div>
  )
}
