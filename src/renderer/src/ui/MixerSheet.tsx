import { useEffect, useRef, useState } from 'react'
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

      <SwipeSafeSlider
        label="Vol"
        min={0}
        max={127}
        value={mix.volume}
        onChange={(volume) => update({ volume })}
        ariaLabel={`${name} volume`}
        valueText={volumePercent(mix.volume)}
      />
      <LevelMeter track={track} name={name} level={effectiveVolume(mix, anySolo) / 127} horizontal />

      {expanded && (
        <div className="mixer-row__details">
          {track.isDrum ? (
            <span className="strip__drums">Drum kit</span>
          ) : (
            <InstrumentSelect value={mix.program} onChange={(program) => update({ program })} />
          )}
          <SwipeSafeSlider
            label="Pan"
            min={-64}
            max={63}
            value={mix.pan}
            onChange={(pan) => update({ pan })}
            ariaLabel={`${name} pan`}
            valueText={panLabel(mix.pan)}
          />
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

/** A finger must move this far sideways, more than up or down, before it moves a slider. */
const SLIDE_THRESHOLD_PX = 8

/**
 * A slider for the scrolling track list. By touch, browsers jump a native slider to wherever
 * the finger lands, so swiping the list up or down past a slider changed it. Here touches go to
 * the row instead (the input ignores them, see the CSS): a vertical swipe scrolls, a tap does
 * nothing, and only a sideways drag changes the value, relative to where it was. Mouse and
 * keyboard use the native slider as usual.
 */
function SwipeSafeSlider({
  label,
  min,
  max,
  value,
  onChange,
  ariaLabel,
  valueText
}: {
  label: string
  min: number
  max: number
  value: number
  onChange: (value: number) => void
  ariaLabel: string
  valueText: string
}): React.JSX.Element {
  const row = useRef<HTMLLabelElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const latest = useRef({ value, min, max, onChange })
  useEffect(() => {
    latest.current = { value, min, max, onChange }
  })

  useEffect(() => {
    const el = row.current
    if (!el) return
    let touch: { x: number; y: number; value: number; sliding: boolean } | null = null
    const onTouchStart = (event: TouchEvent): void => {
      const t = event.touches[0]
      touch = event.touches.length === 1 ? { x: t.clientX, y: t.clientY, value: latest.current.value, sliding: false } : null
    }
    const onTouchMove = (event: TouchEvent): void => {
      if (!touch || event.touches.length !== 1) return
      const dx = event.touches[0].clientX - touch.x
      const dy = event.touches[0].clientY - touch.y
      if (!touch.sliding) {
        if (Math.abs(dx) < SLIDE_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy)) {
          if (Math.abs(dy) >= SLIDE_THRESHOLD_PX) touch = null // a scroll
          return
        }
        touch.sliding = true
      }
      event.preventDefault()
      const { min: lo, max: hi, onChange: change } = latest.current
      const width = input.current?.getBoundingClientRect().width || 1
      const next = Math.round(Math.max(lo, Math.min(hi, touch.value + (dx / width) * (hi - lo))))
      if (next !== latest.current.value) change(next)
    }
    const onTouchEnd = (): void => {
      touch = null
    }
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd)
    el.addEventListener('touchcancel', onTouchEnd)
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [])

  return (
    <label ref={row} className="mixer-row__slider">
      <span className="control-group__label">{label}</span>
      <input
        ref={input}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={ariaLabel}
        aria-valuetext={valueText}
      />
      <span className="mixer-row__value">{valueText}</span>
    </label>
  )
}
