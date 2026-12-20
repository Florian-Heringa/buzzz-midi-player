/**
 * Tape-style dragging of the note display: the playhead stays at `offset` px from the view's
 * left edge while the music follows the finger. Given where the playhead was in the content
 * (`startX`) and how far the finger has moved (`dx`, positive to the right), returns the content
 * x now under the playhead and the scroll position that keeps it at `offset`.
 */
export function scrubPosition(
  startX: number,
  dx: number,
  offset: number
): { contentX: number; scrollLeft: number } {
  // Dragging the music to the left brings later music under the playhead.
  const contentX = startX - dx
  return { contentX, scrollLeft: contentX - offset }
}
