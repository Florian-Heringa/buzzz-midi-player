import { describe, expect, it } from 'vitest'
import { pinchZoom } from '../pinchZoom'

describe('pinchZoom', () => {
  it('scales the starting zoom by how far the fingers spread', () => {
    expect(pinchZoom(100, 100, 150, 40, 200)).toBe(150)
    expect(pinchZoom(100, 200, 100, 40, 200)).toBe(50)
  })

  it('keeps the zoom when the fingers have not moved', () => {
    expect(pinchZoom(80, 120, 120, 40, 200)).toBe(80)
  })

  it('stays within the zoom limits', () => {
    expect(pinchZoom(100, 50, 500, 40, 200)).toBe(200)
    expect(pinchZoom(100, 500, 50, 40, 200)).toBe(40)
  })

  it('ignores a pinch with no distance between the fingers', () => {
    expect(pinchZoom(100, 0, 80, 40, 200)).toBe(100)
    expect(pinchZoom(100, 80, 0, 40, 200)).toBe(100)
  })
})
