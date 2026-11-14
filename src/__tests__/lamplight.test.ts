import { describe, expect, it } from 'vitest'
import { contrast } from '../lamplight/color'
import { noesisScheme } from '../lamplight/noesis'
import { ACCENTS, SURFACES } from '../lib/settings'

describe('Noesis in Lamplight', () => {
  it('reads in every background with every color', () => {
    for (const accent of Object.keys(ACCENTS))
      for (const [surface, { vars }] of Object.entries(SURFACES)) {
        const s = noesisScheme(accent, surface, vars['--surface-shell'])
        const where = `${surface} ${accent}`
        for (const bg of [s.page, s.card, s.inset]) {
          expect(contrast(s.ink, bg), where).toBeGreaterThanOrEqual(7)
          for (const fg of [s.ink2, s.ink3, s.lamp, s.remove])
            expect(contrast(fg, bg), where).toBeGreaterThanOrEqual(4.5)
        }
        expect(contrast(s.onLamp, s.lampFill), where).toBeGreaterThanOrEqual(4.5)
      }
  })

  it('keeps each background its own hue, in the deep cut', () => {
    const midnight = noesisScheme('gold', 'midnight')
    const forest = noesisScheme('gold', 'forest', SURFACES.forest.vars['--surface-shell'])
    expect(midnight.page).not.toBe(forest.page)
    expect(midnight.hair).toMatch(/0\.06\)$/)
  })
})

import { barProgress, BAR_FADE_PX } from '../lamplight/glide'

describe('the top bar fade', () => {
  it('starts at nothing, grows smoothly with the scroll and is whole after BAR_FADE_PX', () => {
    expect(barProgress(0)).toBe(0)
    expect(barProgress(-20)).toBe(0)
    expect(barProgress(BAR_FADE_PX)).toBe(1)
    expect(barProgress(BAR_FADE_PX * 3)).toBe(1)
    let last = 0
    for (let y = 0; y <= BAR_FADE_PX; y += 4) {
      const now = barProgress(y)
      expect(now).toBeGreaterThanOrEqual(last)
      last = now
    }
    // Gentle at the start: not a switch at 24px.
    expect(barProgress(8)).toBeLessThan(0.1)
    expect(barProgress(24)).toBeGreaterThan(0.3)
    expect(barProgress(24)).toBeLessThan(0.6)
  })
})

import { mixColor, parseColor } from '../lamplight/glide'

describe('the strip color', () => {
  it('reads hex and rgb colors and mixes between them', () => {
    expect(parseColor('#060d14')).toEqual([6, 13, 20])
    expect(parseColor('#abc')).toEqual([170, 187, 204])
    expect(parseColor('rgb(12, 22, 34)')).toEqual([12, 22, 34])
    expect(parseColor('transparent')).toBeUndefined()
    expect(mixColor([0, 0, 0], [100, 200, 50], 0)).toBe('#000000')
    expect(mixColor([0, 0, 0], [100, 200, 50], 1)).toBe('#64c832')
    expect(mixColor([0, 0, 0], [100, 200, 50], 0.5)).toBe('#326419')
  })
})

describe('appearance strength and own color', () => {
  it('builds schemes for every strength and a custom hue', async () => {
    const { noesisScheme } = await import('../lamplight/noesis')
    const subtle = noesisScheme('own', 'midnight', undefined, { ownHue: 150, strength: 'subtle' })
    const strong = noesisScheme('own', 'midnight', undefined, { ownHue: 150, strength: 'strong' })
    expect(subtle.page).not.toBe(strong.page)
  })
})
