import { canReset, type MixReset } from '../audio/mixer'
import { trackDisplayName, useAppStore } from '../store/appStore'
import { RESETS } from './MixerPanel'
import { useCompactLayout } from './useLayout'
import { useLongPress } from './useLongPress'
import { DEFAULT_SETTINGS, MAX_ZOOM, MIN_ZOOM, NOTE_DISPLAYS, updateSettings, useSettings } from './settings'

/**
 * Title of the practice track plus one-click solo / mute for it. In the compact layout, where
 * the mixer is tucked away in a sheet, each button gets a second half that clears solo / mute
 * on every track.
 */
export function PracticeHeader(): React.JSX.Element | null {
  const track = useAppStore((s) =>
    s.song && s.selectedTrackId !== null ? s.song.tracks[s.selectedTrackId] : null
  )
  const mix = useAppStore((s) => (s.selectedTrackId !== null ? s.mixes[s.selectedTrackId] : null))
  const updateMix = useAppStore((s) => s.updateMix)
  const name = useAppStore((s) => trackDisplayName(s, s.selectedTrackId))
  const compact = useCompactLayout()
  if (!track || !mix) return null

  return (
    <div className="practice-header">
      <h2 className="practice-header__title">
        <span className="practice-header__swatch" aria-hidden />
        {name}
      </h2>
      <WithClearAll show={compact} reset="solo" label="Solo">
        <button
          aria-pressed={mix.solo}
          className={mix.solo ? 'button--active' : ''}
          onClick={() => updateMix(track.id, { solo: !mix.solo, muted: false })}
          title="Hear only this part (other soloed parts stay audible)"
        >
          Solo part
        </button>
      </WithClearAll>
      <WithClearAll show={compact} reset="mute" label="Mute">
        <button
          aria-pressed={mix.muted}
          className={mix.muted ? 'button--active' : ''}
          onClick={() => updateMix(track.id, { muted: !mix.muted, solo: false })}
          title="Sing this part yourself with the other parts playing"
        >
          Mute part
        </button>
      </WithClearAll>
      <ViewSwitch />
      <ZoomControl />
    </div>
  )
}

/**
 * The part button joined to the mixer's "Unsolo all" / "Unmute all" (when `show`), so those
 * stay at hand while the mixer sheet is closed.
 */
function WithClearAll({
  show,
  reset,
  label,
  children
}: {
  show: boolean
  reset: Extract<MixReset, 'solo' | 'mute'>
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  const song = useAppStore((s) => s.song)
  const mixes = useAppStore((s) => s.mixes)
  const resetAllTracks = useAppStore((s) => s.resetAllTracks)
  if (!show || !song) return <>{children}</>
  const clear = RESETS.find((r) => r.reset === reset)
  return (
    <div className="button-pair" role="group" aria-label={label}>
      {children}
      <button
        onClick={() => resetAllTracks(reset)}
        disabled={!canReset(mixes, song.tracks, reset)}
        title={clear?.title}
      >
        {clear?.label}
      </button>
    </div>
  )
}

/** Piano roll or sheet music, as a pair of toggle buttons. */
function ViewSwitch(): React.JSX.Element {
  const { noteDisplay } = useSettings()
  return (
    <div className="view-switch button-pair" role="group" aria-label="Note display">
      {NOTE_DISPLAYS.filter((option) => option.available).map((option) => (
        <button
          key={option.value}
          className={noteDisplay === option.value ? 'button--active' : undefined}
          aria-pressed={noteDisplay === option.value}
          onClick={() => updateSettings({ noteDisplay: option.value })}
          title={option.hint}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** Zoom factor for one button press of − or +. */
const ZOOM_STEP = 1.25

/** Horizontal zoom of the note display (also: mouse wheel over the notes). */
function ZoomControl(): React.JSX.Element {
  const { zoom } = useSettings()
  const percent = Math.round((zoom / DEFAULT_SETTINGS.zoom) * 100)
  const set = (value: number): void => updateSettings({ zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value)) })
  const longPress = useLongPress(() => set(DEFAULT_SETTINGS.zoom))

  return (
    <div
      className="zoom-control"
      role="group"
      aria-label="Zoom"
      title="Zoom (or use the mouse wheel over the notes, or pinch) · double-click or long-press to reset"
      onDoubleClick={(e) => {
        if (!(e.target instanceof HTMLButtonElement)) set(DEFAULT_SETTINGS.zoom)
      }}
      {...longPress}
      // Holding − or + is pressing them, not resetting (as double-click skips them too).
      onPointerDown={(e) => {
        if (!(e.target instanceof Element && e.target.closest('button'))) longPress.onPointerDown(e)
      }}
    >
      <span className="zoom-control__label">Zoom</span>
      <button onClick={() => set(zoom / ZOOM_STEP)} aria-label="Zoom out" disabled={zoom <= MIN_ZOOM}>
        −
      </button>
      <input
        type="range"
        min={MIN_ZOOM}
        max={MAX_ZOOM}
        step={1}
        value={zoom}
        onChange={(e) => set(Number(e.target.value))}
        aria-label="Zoom"
        aria-valuetext={`${percent}%`}
      />
      <button onClick={() => set(zoom * ZOOM_STEP)} aria-label="Zoom in" disabled={zoom >= MAX_ZOOM}>
        +
      </button>
      <span className="zoom-control__value">{percent}%</span>
    </div>
  )
}
