import { useSyncExternalStore } from 'react'

/**
 * Below this width (phones, portrait iPad) the app uses the compact layout: the staff fills the
 * screen and the mixer opens as a sheet. Landscape iPad and desktop windows keep the split panes.
 */
const COMPACT_QUERY = '(max-width: 1023px)'
/** Phones held sideways: too short for more than one line of controls above the staff. */
const SHORT_QUERY = '(max-height: 500px)'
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

/**
 * Whether to use the compact (phone / portrait tablet) layout: the web version on a narrow
 * screen. The desktop app always keeps the split panes, even in a narrow window (it can be as
 * narrow as 800px, e.g. half a monitor), where the mixer belongs on screen rather than in a sheet.
 */
export function useCompactLayout(): boolean {
  const narrow = useMediaQuery(COMPACT_QUERY)
  return narrow && window.api.platform === 'web'
}

/** Whether the window is short (a phone in landscape). */
export function useShortScreen(): boolean {
  return useMediaQuery(SHORT_QUERY)
}

/** Whether the main pointer is a finger. */
export function useCoarsePointer(): boolean {
  return useMediaQuery(COARSE_QUERY)
}
