/**
 * Zoom for a pinch: the zoom at its start scaled by how far the fingers have spread (or
 * closed) since, kept within [min, max].
 */
export function pinchZoom(
  startZoom: number,
  startDistance: number,
  distance: number,
  min: number,
  max: number
): number {
  if (startDistance <= 0 || distance <= 0) return startZoom
  return Math.max(min, Math.min(max, startZoom * (distance / startDistance)))
}
