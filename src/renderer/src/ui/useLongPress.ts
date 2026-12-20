import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

/** How long a finger must rest before it counts as a long press. */
const LONG_PRESS_MS = 500
/** A finger that moves further than this is dragging or scrolling, not pressing. */
const MOVE_TOLERANCE_PX = 8

export interface LongPressHandlers {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void
  onPointerMove: (event: PointerEvent<HTMLElement>) => void
  onPointerUp: () => void
  onPointerCancel: () => void
  onClickCapture: (event: MouseEvent<HTMLElement>) => void
  onContextMenu: (event: MouseEvent<HTMLElement>) => void
}

/**
 * Long press by touch or pen: the touch-screen stand-in for double-click, which mouse users
 * keep. Never starts on a slider or text field, where holding still is part of using it. The
 * click that ends a long press is swallowed, so a long-pressed button doesn't also act.
 */
export function useLongPress(onLongPress: () => void): LongPressHandlers {
  const callback = useRef(onLongPress)
  useEffect(() => {
    callback.current = onLongPress
  })
  const press = useRef<{ timer: number; x: number; y: number } | null>(null)
  const fired = useRef(false)
  useEffect(() => () => clearTimeout(press.current?.timer), [])

  const cancel = (): void => {
    if (press.current) clearTimeout(press.current.timer)
    press.current = null
  }

  return {
    onPointerDown: (event) => {
      cancel()
      fired.current = false
      if (event.pointerType === 'mouse') return
      if ((event.target as Element).closest('input, select, textarea')) return
      const timer = window.setTimeout(() => {
        press.current = null
        fired.current = true
        callback.current()
      }, LONG_PRESS_MS)
      press.current = { timer, x: event.clientX, y: event.clientY }
    },
    onPointerMove: (event) => {
      const start = press.current
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE_PX) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onClickCapture: (event) => {
      if (!fired.current) return
      fired.current = false
      event.preventDefault()
      event.stopPropagation()
    },
    // Android opens a context menu on a long press.
    onContextMenu: (event) => {
      if (press.current || fired.current) event.preventDefault()
    }
  }
}
