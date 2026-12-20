import { useEffect, useState } from 'react'
import { canReset, DEFAULT_VOLUME, effectiveVolume, type TrackMix } from '../audio/mixer'
import { midiNoteName } from '../model/gm'
import { noteRange, type Track } from '../model/song'
import { useAppStore } from '../store/appStore'
import { panLabel } from './format'
import { InstrumentSelect, LevelMeter, RESETS, TrackNameInput, volumePercent } from './MixerPanel'
import { trackHueStyle } from './theme'
import { useLongPress } from './useLongPress'

/**
 * The mixer as a sheet that slides up from the bottom of the screen (compact layout): one row
 * per track, sized for fingers. The staff stays visible above it.
 */
export function MixerSheet({ open, onClose }: { open: boolean; onClose: () => void }): React.JSX.Element | null {
  const song = useAppStore((s) => s.song)
  const mixes = useAppStore((s) => s.mixes)
  const selectedTrackId = useAppStore((s) => s.selectedTrackId)
  const trackLabels = useAppStore((s) => s.trackLabels)
  const assignment = useAppStore((s) => s.assignment)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open || !song) return null
  const anySolo = mixes.some((m) => m.solo)

  return (
    <>
      <div className="mixer-sheet__backdrop" onClick={onClose} aria-hidden />
      <section className="mixer-sheet" role="dialog" aria-label="Mixer">
        <header className="mixer-sheet__header">
          <span className="mixer-sheet__handle" aria-hidden />
          <h2 className="mixer-sheet__title">Mixer</h2>
          <button className="mixer-sheet__close" onClick={onClose} aria-label="Close mixer">
            ✕
          </button>
        </header>
        <div className="mixer-sheet__body">
          <SheetResets />
          <ul className="mixer-rows">
            {song.tracks.map((track) => (
              <MixerRow
                key={track.id}
                track={track}
                name={trackLabels[track.id] || track.name}
                mix={mixes[track.id]}
                selected={track.id === selectedTrackId}
                shared={assignment?.sharedTrackIds.has(track.id) ?? false}
                anySolo={anySolo}
                onPractise={onClose}
              />
            ))}
          </ul>
          <p className="mixer-sheet__hint">Tap a name to practise that part · long-press to rename</p>
        </div>
      </section>
    </>
  )
}

/** Resets for all tracks, as a row of chips that scrolls sideways. */
function SheetResets(): React.JSX.Element | null {
  const song = useAppStore((s) => s.song)
  const mixes = useAppStore((s) => s.mixes)
  const resetAllTracks = useAppStore((s) => s.resetAllTracks)
  if (!song) return null
  return (
    <div className="mixer-sheet__resets" role="group" aria-label="All tracks">
      {RESETS.map(({ reset, label, title }) => (
        <button
          key={reset}
          onClick={() => resetAllTracks(reset)}
          disabled={!canReset(mixes, song.tracks, reset)}
          title={title}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/**
 * One track: name, mute, solo and volume. Tapping the name practises that part and closes the
 * sheet to show its staff; a long press renames it. The chevron shows the instrument, pan and
 * a reset of volume and pan.
 */
function MixerRow({
  track,
  name,
  mix,
  selected,
  shared,
  anySolo,
  onPractise
}: {
  track: Track
  name: string
  mix: TrackMix
  selected: boolean
  shared: boolean
  anySolo: boolean
  /** Called after the name is tapped and the track became the practice part. */
  onPractise: () => void
}): React.JSX.Element {
  const selectTrack = useAppStore((s) => s.selectTrack)
  const updateMix = useAppStore((s) => s.updateMix)
  const [expanded, setExpanded] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const longPress = useLongPress(() => setRenaming(true))
  const update = (change: Partial<TrackMix>): void => updateMix(track.id, change)
  const silenced = mix.muted || (anySolo && !mix.solo)
  const range = noteRange(track)
  const meta =
    range && !track.isDrum ? `${midiNoteName(range.low)}–${midiNoteName(range.high)}` : `${track.notes.length} notes`

  return (
    <li
      className={['mixer-row', 'track-scope', selected && 'mixer-row--selected', silenced && 'mixer-row--silenced']
        .filter(Boolean)
        .join(' ')}
      style={trackHueStyle(track.id)}
      aria-label={name}
    >
      <div className="mixer-row__main">
        {renaming ? (
          <TrackNameInput track={track} name={name} onDone={() => setRenaming(false)} />
        ) : (
          <button
            className="mixer-row__name"
            aria-pressed={selected}
            onClick={() => {
              selectTrack(track.id)
              onPractise()
            }}
            {...longPress}
            title={`${selected ? `${name} (practice part)` : `Practice ${name}`} · long-press to rename`}
          >
            <span className="mixer-row__name-text">{name}</span>
            <span className="mixer-row__meta">
              {meta}
              {shared && <span className="strip__warning"> ⚠ shares a channel</span>}
            </span>
          </button>
        )}
        <button
          className={`strip__toggle mixer-row__toggle${mix.muted ? ' strip__toggle--mute' : ''}`}
          aria-pressed={mix.muted}
          aria-label={`Mute ${name}`}
          onClick={() => update({ muted: !mix.muted })}
        >
          M
        </button>
        <button
          className={`strip__toggle mixer-row__toggle${mix.solo ? ' strip__toggle--solo' : ''}`}
          aria-pressed={mix.solo}
          aria-label={`Solo ${name}`}
          onClick={() => update({ solo: !mix.solo })}
        >
          S
        </button>
        <button
          className="mixer-row__expand"
          aria-expanded={expanded}
          aria-label={`More settings for ${name}`}
          onClick={() => setExpanded(!expanded)}
        >
          <span aria-hidden>{expanded ? '▴' : '▾'}</span>
        </button>
      </div>

      <label className="mixer-row__slider">
        <span className="control-group__label">Vol</span>
        <input
          type="range"
          min={0}
          max={127}
          value={mix.volume}
          onChange={(e) => update({ volume: Number(e.target.value) })}
          aria-label={`${name} volume`}
          aria-valuetext={volumePercent(mix.volume)}
        />
        <span className="mixer-row__value">{volumePercent(mix.volume)}</span>
      </label>
      <LevelMeter track={track} name={name} level={effectiveVolume(mix, anySolo) / 127} horizontal />

      {expanded && (
        <div className="mixer-row__details">
          {track.isDrum ? (
            <span className="strip__drums">Drum kit</span>
          ) : (
            <InstrumentSelect value={mix.program} onChange={(program) => update({ program })} />
          )}
          <label className="mixer-row__slider">
            <span className="control-group__label">Pan</span>
            <input
              type="range"
              min={-64}
              max={63}
              value={mix.pan}
              onChange={(e) => update({ pan: Number(e.target.value) })}
              aria-label={`${name} pan`}
              aria-valuetext={panLabel(mix.pan)}
            />
            <span className="mixer-row__value">{panLabel(mix.pan)}</span>
          </label>
          <div className="mixer-row__actions">
            <button
              onClick={() => update({ volume: DEFAULT_VOLUME, pan: 0 })}
              disabled={mix.volume === DEFAULT_VOLUME && mix.pan === 0}
            >
              Reset volume &amp; pan
            </button>
          </div>
        </div>
      )}
    </li>
  )
}
