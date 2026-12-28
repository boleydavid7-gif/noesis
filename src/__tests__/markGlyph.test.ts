import { describe, expect, it } from 'vitest'
import { MARK_GLYPH } from '../lib/markGlyph'

describe("the app's mark", () => {
  it('is the traced glyph: the book with its sprout and the two cuts through the leaves', () => {
    const parts = MARK_GLYPH.trim().split(/(?=M)/)
    expect(parts).toHaveLength(3)
    for (const part of parts) expect(part.trim().endsWith('Z')).toBe(true)
    const numbers = MARK_GLYPH.match(/-?\d+(\.\d+)?/g)!.map(Number)
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...numbers)).toBeLessThanOrEqual(1024)
  })
})
