import { useEffect, useRef, type RefObject } from 'react'
import { useAppStore } from '../store/appStore'
import { scrubPosition } from './scrubPosition'
import { FOLLOW_POSITION } from './useWheelZoom'

/** A finger has to move this far, mostly sideways, before it drags the music. */
const DRAG_THRESHOLD_PX = 8
/** A click this soon after a drag ends is the drag's lifted finger, not a tap to seek. */
const DRAG_CLICK_GRACE_MS = 400

/**
 * Touch screens: dragging the note display sideways with one finger moves through the song
 * like tape under a fixed playhead. The playhead stays where it is on screen while the music
 * follows the finger, and the play position follows the music. Playback pauses for the drag
 * and resumes on release. Vertical swipes still scroll, two fingers still pinch-zoom (see
 * useWheelZoom) and a tap still seeks. Mouse input is unaffected.
 *
 * `tickAt` maps a content x (scroll included) to a tick, `xOfTick` the other way round; either
 * may return null while the view isn't laid out.
 */
export function useTouchScrub(
  scroller: RefObject<HTMLDivElement | null>,
  tickAt: (x: number) => number | null,
  xOfTick: (tick: number) => number | null
): void {
  const mapping = useRef({ tickAt, xOfTick })
  useEffect(() => {
    mapping.current = { tickAt, xOfTick }
  })

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    let touch: { x: number; y: number } | null = null
    let drag: { startX: number; offset: number; resume: boolean } | null = null
    let dragEndedAt = -Infinity

    const startDrag = (): void => {
      const state = useAppStore.getState()
      const startX = mapping.current.xOfTick(state.positionTick)
      if (startX === null) return
      let offset = startX - el.scrollLeft
      // A playhead out of sight is first brought to where following playback keeps it.
      if (offset < 0 || offset > el.clientWidth) {
        offset = el.clientWidth * FOLLOW_POSITION
        el.scrollLeft = startX - offset
      }
      const resume = state.transport === 'playing'
      if (resume) void state.pause()
      drag = { startX, offset, resume }
    }

    const endDrag = (): void => {
      if (!drag) return
      if (drag.resume) void useAppStore.getState().play()
      drag = null
      dragEndedAt = performance.now()
    }

    const onTouchStart = (event: TouchEvent): void => {
      if (event.touches.length === 1) {
        touch = { x: event.touches[0].clientX, y: event.touches[0].clientY }
      } else {
        // A second finger: leave it to the pinch zoom.
        touch = null
        endDrag()
      }
    }

    const onTouchMove = (event: TouchEvent): void => {
      if (!touch || event.touches.length !== 1) return
      const dx = event.touches[0].clientX - touch.x
      const dy = event.touches[0].clientY - touch.y
      if (!drag) {
        if (Math.abs(dx) < DRAG_THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy)) {
          // Mostly vertical: a scroll of the page, not ours.
          if (Math.abs(dy) >= DRAG_THRESHOLD_PX) touch = null
          return
        }
        startDrag()
        if (!drag) return
      }
      event.preventDefault()
      const current: { startX: number; offset: number } = drag
      const { contentX, scrollLeft } = scrubPosition(current.startX, dx, current.offset)
      const tick = mapping.current.tickAt(contentX)
      if (tick !== null) useAppStore.getState().seek(tick)
      el.scrollLeft = scrollLeft
    }

    const onTouchEnd = (event: TouchEvent): void => {
      if (event.touches.length === 0) {
        touch = null
        endDrag()
      }
    }

    const onClick = (event: MouseEvent): void => {
      if (performance.now() - dragEndedAt < DRAG_CLICK_GRACE_MS) event.stopPropagation()
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd)
    el.addEventListener('touchcancel', onTouchEnd)
    el.addEventListener('click', onClick, true)
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
      el.removeEventListener('click', onClick, true)
      endDrag()
    }
  }, [scroller])
}
