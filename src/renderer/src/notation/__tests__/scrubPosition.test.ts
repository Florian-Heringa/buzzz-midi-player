import { describe, expect, it } from 'vitest'
import { scrubPosition } from '../scrubPosition'

describe('scrubPosition', () => {
  it('brings later music under the playhead when dragging left', () => {
    expect(scrubPosition(500, -120, 100)).toEqual({ contentX: 620, scrollLeft: 520 })
  })

  it('brings earlier music under the playhead when dragging right', () => {
    expect(scrubPosition(500, 80, 100)).toEqual({ contentX: 420, scrollLeft: 320 })
  })

  it('keeps the playhead at its offset in the view', () => {
    const { contentX, scrollLeft } = scrubPosition(900, -37, 140)
    expect(contentX - scrollLeft).toBe(140)
  })
})
