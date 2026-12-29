// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ session: null as null | { access_token: string }, made: 0 }))
vi.mock('../lib/auth', () => ({
  getCurrentSession: async () => auth.session,
  startGuestSession: async () => {
    auth.made += 1
    auth.session = { access_token: 'guest' }
  },
  authHeaders: async () => (auth.session ? { authorization: `Bearer ${auth.session.access_token}` } : {}),
}))
import { readFileSync } from 'node:fs'
import { GUEST_QUESTION, adultQuestion, noemaHeaders } from '../lib/noemaAccess'
import type { Question } from '../lib/ask'
import { passwordProblem, timesLeaked } from '../lib/password'
import { DEFAULT_SETTINGS, sanitizeSettings, writeSettings } from '../lib/settings'

beforeEach(() => {
  localStorage.clear()
  auth.session = null
  auth.made = 0
})

describe('before anything goes to Noema', () => {
  it('a guest says yes first, once, and says they are 18 or over', async () => {
    await expect(noemaHeaders(() => false)).rejects.toThrow(/Nothing was sent/)
    expect(auth.made).toBe(0)
    const ask = vi.fn(async (question: Question) => /18 or over/.test(question.title))
    expect(await noemaHeaders(ask)).toMatchObject({ authorization: 'Bearer guest' })
    await noemaHeaders(ask)
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('someone signed in is asked their age once, and not asked to be a guest', async () => {
    auth.session = { access_token: 'mine' }
    await expect(noemaHeaders(() => false)).rejects.toThrow(/18 and over/)
    const ask = vi.fn((question: Question) => !/guest/i.test(question.body ?? ''))
    await noemaHeaders(ask)
    await noemaHeaders(ask)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(auth.made).toBe(0)
  })

  it('notes are shared only after the person turns that on, also for those who had the old default', () => {
    expect(DEFAULT_SETTINGS.ai.shareNotes).toBe(false)
    expect(sanitizeSettings({ ai: { useNotes: true } }).ai.shareNotes).toBe(false)
    expect(sanitizeSettings({ ai: { shareNotes: true } }).ai.shareNotes).toBe(true)
  })

  it('Noema is on in Settings', async () => {
    auth.session = { access_token: 'mine' }
    writeSettings({ ...DEFAULT_SETTINGS, ai: { ...DEFAULT_SETTINGS.ai, enabled: false } })
    await expect(noemaHeaders(() => true)).rejects.toThrow(/off/)
  })
})

describe('what Google may do with it', () => {
  it('is said before a guest agrees, in Settings and on the privacy page', () => {
    expect(GUEST_QUESTION.body).toMatch(/Google may use it .* people may read it/)
    expect(adultQuestion(true).body).toMatch(/Google may use it .* people may read it/)
    expect(GUEST_QUESTION.body).not.toContain('stay on this device')
    expect(readFileSync('src/SettingsPage.tsx', 'utf8')).toMatch(/Google may use them .* people may read them/)
    expect(readFileSync('public/privacy.html', 'utf8')).toContain('uses the free version of Google’s Gemini')
  })
})

describe('new passwords', () => {
  // SHA-1 of "password12" begins with these; the service is only ever sent the first five characters.
  it('are long enough and not in a known leak, and the password itself is never sent', async () => {
    const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode('password12'))
    const hash = [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
    const urls: string[] = []
    const fetcher = (async (url: string) => {
      urls.push(url)
      return new Response(`${hash.slice(5)}:42\r\n${'0'.repeat(35)}:0`)
    }) as unknown as typeof fetch
    expect(await passwordProblem('short', fetcher)).toMatch(/at least/)
    expect(await passwordProblem('password12', fetcher)).toMatch(/leak/)
    expect(await passwordProblem('an unusual passphrase', fetcher)).toBeNull()
    expect(urls[0]).toBe(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`)
    expect(await timesLeaked('x', (async () => Promise.reject(new Error('offline'))) as never)).toBeNull()
  })
})
