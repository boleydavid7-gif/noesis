// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('../lib/auth', () => ({
  getCurrentSession: async () => ({ access_token: 'mine' }),
  startGuestSession: async () => undefined,
  authHeaders: async () => ({ authorization: 'Bearer mine' }),
}))
import { readFileSync } from 'node:fs'
import worker from '../worker'
import { PLACE_HEADER } from '../noemaRegion'
import { noemaHeaders } from '../lib/noemaAccess'
import { refreshPlus } from '../lib/plus'

const env = {
  ASSETS: { fetch: async () => new Response('asset') },
  GEMINI_API_KEY: 'k',
  VITE_SUPABASE_URL: 'https://db.test',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'pub',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x',
  STRIPE_SECRET_KEY: 'sk',
  STRIPE_WEBHOOK_SECRET: 'whsec',
}
let next = 0
/** A request as Cloudflare hands it over; `country` undefined is one Cloudflare could not place. */
const from = (country: string | undefined, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const request = new Request(`https://noesis.test${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'cf-connecting-ip': `10.7.0.${(next += 1)}`, 'content-type': 'application/json', ...headers },
    body: body ? JSON.stringify(body) : undefined,
  })
  Object.defineProperty(request, 'cf', { value: { country } })
  return worker.fetch(request, env)
}
const ROUTES = ['/api/tutor', '/api/review', '/api/clarify', '/api/subject', '/api/question', '/api/sumup']
const ask = { question: 'Why?', goal: 'Why do we dream?', subject: 'Sleep', passage: 'x'.repeat(200), area: 'a' }

let sent: string[] = []
beforeEach(() => {
  sent = []
  vi.stubGlobal('fetch', async (url: string | URL | Request) => {
    sent.push(String(url instanceof Request ? url.url : url))
    return new Response('{}', { status: 401 })
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('where Noema is not offered', () => {
  it('every Noema route refuses, and nothing goes to Google', async () => {
    for (const route of ROUTES)
      for (const country of ['DE', 'FR', 'NO', 'IS', 'LI', 'CH', 'GB', 'RE', 'T1', undefined])
        expect((await from(country, route, ask)).status, `${route} ${country}`).toBe(451)
    expect(sent.filter((url) => url.includes('googleapis'))).toEqual([])
  })

  it('covers every route that calls the model', () => {
    const source = readFileSync('src/worker.ts', 'utf8')
    const callers = source
      .split(/\n(?=(?:export )?(?:async )?function )/)
      .filter((part) => /await generate\(env/.test(part))
    expect(callers.length).toBeGreaterThanOrEqual(6)
    for (const part of callers) {
      const name = /function (\w+)/.exec(part)![1]
      // Either it is guarded itself, or only guarded functions call it.
      const users = source
        .split(/\n(?=(?:export )?(?:async )?function )/)
        .filter((p) => p !== part && p.includes(`${name}(`))
      const guarded = part.includes('guardAi(') || users.every((p) => p.includes('guardAi('))
      expect(guarded, name).toBe(true)
    }
  })

  it('cannot be talked round by a header', async () => {
    expect((await from('DE', '/api/tutor', ask, { [PLACE_HEADER]: 'US', 'cf-ipcountry': 'US' })).status).toBe(451)
  })

  it('sells no new subscription, and leaves managing one open', async () => {
    expect((await from('DE', '/api/plus/checkout', { plan: 'month' })).status).toBe(451)
    expect((await from('DE', '/api/plus/portal', {})).status).not.toBe(451)
  })

  it('works elsewhere as before: the next check is the session', async () => {
    for (const route of ROUTES) expect((await from('US', route, ask)).status, route).toBe(401)
  })

  it('tells the app, which then asks nothing', async () => {
    const said = async (country: string) => (await (await from(country, '/api/plus')).json()) as { noemaHere: boolean }
    expect((await said('GB')).noemaHere).toBe(false)
    expect((await said('US')).noemaHere).toBe(true)
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ noemaHere: false })))
    await refreshPlus()
    const person = vi.fn(async () => true)
    await expect(noemaHeaders(person)).rejects.toThrow(/available in your region/)
    expect(person).not.toHaveBeenCalled()
  })
})
