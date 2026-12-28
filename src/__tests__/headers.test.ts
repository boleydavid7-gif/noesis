import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// What a browser does with these was checked in Chromium (docs/SECURITY_REPORT.md); this keeps them from loosening.
const file = readFileSync('public/_headers', 'utf8')
const everywhere = file.split('\n/assets/')[0]
const header = (name: string) => new RegExp(`^  ${name}: (.*)$`, 'm').exec(everywhere)?.[1] ?? ''
const policy = Object.fromEntries(
  header('Content-Security-Policy')
    .split(';')
    .map((part) => part.trim().split(/\s+/))
    .map(([name, ...values]) => [name, values]),
)

describe('the headers of every page', () => {
  it('allow no inline script, eval or script from elsewhere', () => {
    expect(policy['script-src']).toEqual(["'self'", "'wasm-unsafe-eval'"])
    expect(policy['object-src']).toEqual(["'none'"])
    expect(policy['base-uri']).toEqual(["'self'"])
    expect(policy['default-src']).toEqual(["'self'"])
  })
  it('let only Noesis and ProairetOS frame it, and only named players be framed', () => {
    expect(policy['frame-ancestors']).toEqual(["'self'", 'https://proairetos.com'])
    expect(policy['frame-src'].some((source) => /^(\*|https:|http:)$/.test(source))).toBe(false)
  })
  it('carry the rest', () => {
    expect(Number(/max-age=(\d+)/.exec(header('Strict-Transport-Security'))?.[1])).toBeGreaterThanOrEqual(31536000)
    expect(header('X-Content-Type-Options')).toBe('nosniff')
    expect(header('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
    for (const off of ['camera', 'microphone', 'payment', 'usb'])
      expect(header('Permissions-Policy')).toContain(`${off}=()`)
    // Cloudflare ignores a line longer than this.
    expect(Math.max(...file.split('\n').map((line) => line.length))).toBeLessThan(2000)
  })
  it('no page has an inline script that the policy would stop', () => {
    for (const page of [
      'index.html',
      'notes/index.html',
      'public/privacy.html',
      'public/terms.html',
      'public/about/index.html',
    ])
      for (const [tag] of readFileSync(page, 'utf8').matchAll(/<script[^>]*>/g))
        expect(tag).toMatch(/src="\/|application\/ld\+json/)
  })
})
