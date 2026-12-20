import { useSyncExternalStore } from 'react'

/**
 * Below this width (phones, portrait iPad) the app uses the compact layout: the staff fills the
 * screen and the mixer opens as a sheet. Landscape iPad and desktop windows keep the split panes.
 */
const COMPACT_QUERY = '(max-width: 1023px)'
/** Touch screens: controls get finger-sized targets and pinch replaces the mouse wheel. */
const COARSE_QUERY = '(pointer: coarse)'

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches
  )
}

/** Whether the window is narrow enough for the compact (phone / portrait tablet) layout. */
export function useCompactLayout(): boolean {
  return useMediaQuery(COMPACT_QUERY)
}

/** Whether the main pointer is a finger. */
export function useCoarsePointer(): boolean {
  return useMediaQuery(COARSE_QUERY)
}
