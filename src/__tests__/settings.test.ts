import { describe, expect, it } from 'vitest'
import { normalizeSection, searchSettings, SETTINGS_SECTIONS } from '../settings/sections'
import { DEFAULT_SETTINGS, rootAppearance, sanitizeSettings, updateSetting } from '../lib/settings'

describe('settings', () => {
  it('returns defaults for missing or corrupt storage', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(sanitizeSettings('nope')).toEqual(DEFAULT_SETTINGS)
    expect(sanitizeSettings([1, 2])).toEqual(DEFAULT_SETTINGS)
  })

  it('keeps valid values and fills in the rest', () => {
    const settings = sanitizeSettings({ reading: { theme: 'night', fontSize: 115 }, ai: { length: 'concise' } })
    expect(settings.reading.theme).toBe('night')
    expect(settings.reading.fontSize).toBe(115)
    expect(settings.reading.font).toBe(DEFAULT_SETTINGS.reading.font)
    expect(settings.ai.length).toBe('concise')
    expect(settings.ai.enabled).toBe(true)
  })

  it('rejects unknown choices and clamps numbers', () => {
    const settings = sanitizeSettings({
      reading: { theme: 'neon', fontSize: 900, lineHeight: 0.2 },
      appearance: { accent: 'purple', scenery: 'yes' },
    })
    expect(settings.reading.theme).toBe('paper')
    expect(settings.reading.fontSize).toBe(140)
    expect(settings.reading.lineHeight).toBe(1.3)
    expect(settings.appearance.accent).toBe('gold')
    expect(settings.appearance.scenery).toBe(true)
  })

  it('updates one value without mutating the original', () => {
    const next = updateSetting(DEFAULT_SETTINGS, 'reading', 'theme', 'sepia')
    expect(next.reading.theme).toBe('sepia')
    expect(next.reading.fontSize).toBe(DEFAULT_SETTINGS.reading.fontSize)
    expect(DEFAULT_SETTINGS.reading.theme).toBe('paper')
  })

  it('maps appearance settings to root classes and accent variables', () => {
    const settings = sanitizeSettings({ appearance: { accent: 'sage', scenery: false, reduceMotion: true } })
    const { classes, vars } = rootAppearance(settings)
    expect(classes).toEqual(['no-scenery', 'reduce-motion'])
    // Every color is made by Lamplight's scheme from the chosen color and background.
    expect(vars['--gold-warm']).toBe(vars['--ll-lamp'])
    expect(vars['--gold-warm']).not.toBe(rootAppearance(DEFAULT_SETTINGS).vars['--gold-warm'])
    expect(rootAppearance(DEFAULT_SETTINGS).vars['--tone-1']).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('carries colors chosen before the Lamplight palette to the nearest new one', () => {
    expect(sanitizeSettings({ appearance: { accent: 'blue' } }).appearance.accent).toBe('ink')
    expect(sanitizeSettings({ appearance: { accent: 'teal' } }).appearance.accent).toBe('tide')
    expect(sanitizeSettings({ appearance: { accent: 'rose' } }).appearance.accent).toBe('rose')
    expect(sanitizeSettings({ appearance: { accent: 'nope' } }).appearance.accent).toBe('gold')
  })
})

describe('settings navigation', () => {
  it('keeps every settings destination reachable without aliases or duplicates', () => {
    expect(new Set(SETTINGS_SECTIONS.map((section) => section.id)).size).toBe(10)
    for (const section of SETTINGS_SECTIONS) expect(normalizeSection(section.id)).toBe(section.id)
  })
  it('finds settings by multiple words and familiar terminology', () => {
    expect(searchSettings('cloud storage').map((section) => section.id)).toContain('backup')
    expect(searchSettings('sign in').map((section) => section.id)).toContain('account')
    expect(searchSettings('review reminders').map((section) => section.id)).toContain('notifications')
    expect(searchSettings('nonsense xyz')).toEqual([])
  })
})
