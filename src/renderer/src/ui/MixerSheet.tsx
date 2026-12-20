import { useEffect } from 'react'
import { MixerPanel } from './MixerPanel'

/** The mixer as a sheet that slides up from the bottom of the screen (compact layout). */
export function MixerSheet({ open, onClose }: { open: boolean; onClose: () => void }): React.JSX.Element | null {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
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
          <MixerPanel />
        </div>
      </section>
    </>
  )
}
