import { afterEach, describe, expect, it, vi } from 'vitest'
import worker from '../worker'
import { deleteAccount, sendReviewReminders } from '../workerAccount'
import { handlePlus } from '../workerPlus'
import { addressKey, bookType, callerPlace, hmacHex, pictureType, readCapped, sameSecret } from '../workerSafe'
import { publicAddress, webLink } from '../lib/safeUrl'
import { toBase64Url } from '../lib/webauthn'

const USER = '11111111-1111-4111-8111-111111111111'
const env = {
  ASSETS: { fetch: async () => new Response('asset') },
  VITE_SUPABASE_URL: 'https://db.test',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'pub',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x',
  STRIPE_SECRET_KEY: 'sk',
  STRIPE_WEBHOOK_SECRET: 'whsec',
}
let next = 0
const call = (path: string, init: RequestInit = {}, extra: Record<string, unknown> = {}) =>
  worker.fetch(
    new Request(`https://noesis.test${path}`, {
      ...init,
      headers: { 'cf-connecting-ip': `10.9.${(next += 1) >> 8}.${next & 255}`, ...(init.headers ?? {}) },
    }),
    { ...env, ...extra },
  )
const upstream = (body: BodyInit | null, headers: Record<string, string> = {}, status = 200) => {
  const mock = vi.fn(async (_url: string | URL, _init?: RequestInit) => new Response(body, { status, headers }))
  vi.stubGlobal('fetch', mock)
  return mock
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status })

afterEach(() => vi.unstubAllGlobals())

describe('nothing the Worker passes on can run on the Noesis address', () => {
  const script = '<html xmlns="http://www.w3.org/1999/xhtml"><script>alert(document.domain)</script></html>'

  it('never serves a page from an allowed book host', async () => {
    for (const type of ['text/html', 'application/xhtml+xml', 'image/svg+xml', 'text/xml']) {
      upstream(script, { 'content-type': type })
      expect((await call('/api/resource?url=https://archive.org/download/x/x.html')).status).toBe(415)
    }
    // A type that only looks harmless is passed on as a plain download.
    upstream(script, { 'content-type': 'text/x-whatever' })
    const other = await call('/api/resource?url=https://archive.org/download/x/x')
    expect(other.headers.get('content-type')).toBe('application/octet-stream')
    expect(other.headers.get('content-disposition')).toBe('attachment')
  })

  it('takes a cover for what its bytes are, and never an SVG', async () => {
    upstream(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`, {
      'content-type': 'image/svg+xml',
    })
    expect((await call('/api/cover?url=https://archive.org/services/img/x')).status).toBe(502)
    upstream(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0), { 'content-type': 'image/svg+xml' })
    const real = await call('/api/cover?url=https://archive.org/services/img/x')
    expect(real.headers.get('content-type')).toBe('image/jpeg')
  })

  it('hands on catalogs and folder listings as text, not as documents', async () => {
    upstream('<feed/>', { 'content-type': 'application/atom+xml' })
    const feed = await call('/api/opds?url=https://books.example.com/opds')
    expect(feed.headers.get('content-type')).toBe('text/plain; charset=utf-8')
    upstream(script, { 'content-type': 'application/xhtml+xml' })
    expect((await call('/api/opds?url=https://books.example.com/opds')).status).toBe(422)
    upstream(script, { 'content-type': 'text/html' })
    const file = await call('/api/webdav', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'https://dav.example.com/a.epub', op: 'get' }),
    })
    expect(file.headers.get('content-type')).toBe('application/octet-stream')
  })

  it('seals every answer, errors included', async () => {
    for (const path of ['/api/config', '/api/nothing-here', '/api/resource']) {
      const { headers } = await call(path)
      expect(headers.get('x-content-type-options')).toBe('nosniff')
      expect(headers.get('content-security-policy')).toContain('sandbox')
      expect(headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
      expect(headers.get('strict-transport-security')).toContain('max-age=')
    }
    expect((await call('/api/nothing-here')).status).toBe(404)
  })

  it('stops reading at the limit instead of afterwards', async () => {
    let pulled = 0
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1
        controller.enqueue(new Uint8Array(1_000_000))
      },
    })
    expect(await readCapped(new Response(endless), 3_000_000)).toBeNull()
    expect(pulled).toBeLessThan(8)
  })

  it('knows pictures and books by a short list', () => {
    expect(pictureType(new TextEncoder().encode('<svg'))).toBeNull()
    expect(bookType('application/epub+zip; x=1')).toBe('application/epub+zip')
    expect(bookType('text/html')).toBe('application/octet-stream')
  })
})

describe('where the Worker may be sent', () => {
  it.each([
    'http://example.com/',
    'https://127.0.0.1/',
    'https://2130706433/',
    'https://0x7f.1/',
    'https://0177.0.0.1/',
    'https://[::1]/',
    'https://[::ffff:10.0.0.1]/',
    'https://localhost/',
    'https://printer.local/',
    'https://metadata.google.internal/',
    'https://router.lan/',
    'https://a.localhost/',
    'https://user:pass@example.com/',
    'https://127.0.0.1.nip.io/',
    'https://example.com:22/',
    'file:///etc/passwd',
    'javascript:alert(1)',
  ])('refuses %s', (address) => {
    expect(publicAddress(address)).toBeNull()
    expect(publicAddress(address, { ports: true })).toBeNull()
  })

  it('lets a home book server keep its port, for catalogs and folders only', () => {
    expect(publicAddress('https://books.example.com:8443/opds')).toBeNull()
    expect(publicAddress('https://books.example.com:8443/opds', { ports: true })?.port).toBe('8443')
  })

  it('checks each redirect, not only the first address', async () => {
    const mock = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://10.0.0.5/' } }))
    vi.stubGlobal('fetch', mock)
    expect((await call('/api/opds?url=https://books.example.com/opds')).status).toBe(400)
    expect((await call('/api/article?url=https://books.example.com/a')).status).toBe(400)
    expect((await call('/api/resource?url=https://archive.org/a.epub')).status).toBe(403)
    expect(mock).toHaveBeenCalledTimes(3)
  })

  it('does not follow a WebDAV redirect with the login', async () => {
    const mock = upstream(null, { location: 'https://evil.example/' }, 302)
    const response = await call('/api/webdav', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: 'https://dav.example.com/', user: 'a', pass: 'b' }),
    })
    expect(response.status).toBe(502)
    expect(mock).toHaveBeenCalledTimes(1)
  })

  it('opens only web links', () => {
    expect(webLink('javascript:alert(1)')).toBeUndefined()
    expect(webLink('data:text/html,x')).toBeUndefined()
    expect(webLink(' https://example.com/a ')).toBe('https://example.com/a')
  })
})

describe('who may call', () => {
  it('turns away other sites, and answers Noesis and its phone apps', async () => {
    const mock = upstream('{}')
    const from = (headers: Record<string, string>) => call('/api/config', { headers }).then((r) => r.status)
    expect(await from({ origin: 'https://evil.example' })).toBe(403)
    expect(await from({ 'sec-fetch-site': 'cross-site' })).toBe(403)
    expect(await from({ origin: 'null' })).toBe(403)
    expect(await from({ origin: 'https://noesis.test' })).toBe(200)
    expect(await from({ 'sec-fetch-site': 'same-origin' })).toBe(200)
    const phone = await call('/api/config', { headers: { origin: 'capacitor://localhost' } })
    expect(phone.headers.get('access-control-allow-origin')).toBe('capacitor://localhost')
    const other = await call('/api/config', { headers: { origin: 'https://noesis.test' } })
    expect(other.headers.get('access-control-allow-origin')).toBeNull()
    expect(mock).not.toHaveBeenCalled()
  })

  it('takes JSON only, and not too much of it', async () => {
    const mock = upstream('{}')
    const send = (type: string, body: string) =>
      call('/api/webdav', { method: 'POST', headers: { 'content-type': type }, body }).then((r) => r.status)
    expect(await send('text/plain', '{"url":"https://dav.example.com/"}')).toBe(415)
    expect(await send('application/json', `"${'x'.repeat(600_000)}"`)).toBe(413)
    expect(mock).not.toHaveBeenCalled()
  })

  it("uses Cloudflare's limiter when it is there", async () => {
    const limit = vi.fn(async () => ({ success: false }))
    expect((await call('/api/config', {}, { API_LIMIT: { limit } })).status).toBe(429)
  })

  it('counts an IPv6 connection once, however many addresses it uses', async () => {
    const from = (address?: string) =>
      new Request('https://noesis.test/', address ? { headers: { 'cf-connecting-ip': address } } : {})
    const same = ['2001:db8:0:1::1', '2001:DB8:0:1:ffff:1:2:3', '2001:0db8:0000:0001:0:0:0:9', '2001:db8:0:1::']
    expect(new Set(same.map((address) => callerPlace(from(address)))).size).toBe(1)
    expect(new Set(await Promise.all(same.map((address) => addressKey(from(address), env)))).size).toBe(1)
    // Zeros left out before the fourth group, too.
    expect(callerPlace(from('2001:db8::1'))).toBe(callerPlace(from('2001:db8::2')))
    expect(callerPlace(from('::1'))).toBe('0:0:0:0::/64')
    // Neighbors, and IPv4, stay apart.
    expect(callerPlace(from('2001:db8:0:2::1'))).not.toBe(callerPlace(from(same[0])))
    expect(callerPlace(from('::ffff:203.0.113.7'))).toBe('203.0.113.7')
    expect(callerPlace(from('203.0.113.8'))).toBe('203.0.113.8')
    expect(callerPlace(from())).toBe('unknown')

    // Both of the Worker's own counters use it: Cloudflare's, and the one kept in the isolate.
    const keys: string[] = []
    const limit = async ({ key }: { key: string }) => (keys.push(key), { success: true })
    const statuses: number[] = []
    for (let n = 1; n <= 31; n += 1)
      statuses.push(
        (
          await call(
            '/api/passkey/begin',
            {
              method: 'POST',
              body: '{}',
              headers: { 'content-type': 'application/json', 'cf-connecting-ip': `2001:db8:77:1::${n.toString(16)}` },
            },
            { STRICT_LIMIT: { limit }, SUPABASE_SERVICE_ROLE_KEY: '' },
          )
        ).status,
      )
    expect(keys).toHaveLength(30)
    expect(new Set(keys).size).toBe(1)
    expect(statuses.slice(0, 30)).not.toContain(429)
    expect(statuses[30]).toBe(429)
  })

  it('compares secrets whole', () => {
    expect(sameSecret('abc', 'abc')).toBe(true)
    for (const other of ['abd', 'ab', 'abcd', '']) expect(sameSecret('abc', other)).toBe(false)
  })

  it('exchanges cloud tokens only for an account, and only back to its own address', async () => {
    const google = vi.fn()
    const as = (user: unknown) =>
      vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
        if (String(url).endsWith('/auth/v1/user')) return user ? json(user) : json({}, 401)
        google(url, init)
        return json({ access_token: 'a' })
      })
    const send = (body: Record<string, unknown>) =>
      call(
        '/api/cloud-token',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer t' },
          body: JSON.stringify({ provider: 'google-drive', ...body }),
        },
        { GOOGLE_DRIVE_CLIENT_SECRET: 's', GOOGLE_DRIVE_CLIENT_ID: 'id' },
      ).then((r) => r.status)
    const renew = { grant_type: 'refresh_token', refresh_token: 'r' }
    as(null)
    expect(await send(renew)).toBe(403)
    as({ id: 'g', is_anonymous: true })
    expect(await send(renew)).toBe(403)
    expect(google).not.toHaveBeenCalled()
    as({ id: 'u1' })
    expect(await send(renew)).toBe(200)
    const code = { grant_type: 'authorization_code', code: 'c', code_verifier: 'v' }
    expect(await send({ ...code, redirect_uri: 'https://noesis.test/oauth/google-drive' })).toBe(200)
    expect(await send({ ...code, redirect_uri: 'https://noesis.test/oauth/google-drive@evil.example' })).toBe(400)
    expect(await send({ ...code, redirect_uri: 'https://evil.example/oauth/google-drive' })).toBe(400)
  })
})

describe('Noema is never asked without a checked allowance', () => {
  const ai = ['/api/tutor', '/api/review', '/api/clarify', '/api/subject', '/api/question', '/api/sumup']
  const ask = (path: string, answers: (url: string) => Response, token = 'Bearer t') => {
    const gemini = vi.fn()
    vi.stubGlobal('fetch', async (url: string | URL) => {
      if (String(url).startsWith('https://db.test')) return answers(String(url))
      gemini(url)
      return json({ candidates: [] })
    })
    return call(
      path,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(token ? { authorization: token } : {}) },
        body: JSON.stringify({ question: 'Why do we dream?', goal: 'Dreams', passage: 'x'.repeat(300) }),
      },
      { GEMINI_API_KEY: 'k' },
    ).then((response) => ({ status: response.status, gemini }))
  }
  it.each(ai)('%s', async (path) => {
    const user = (url: string) => (url.endsWith('/auth/v1/user') ? json({ id: 'u1' }) : null)
    const nobody = await ask(path, () => json({}, 401), '')
    expect(nobody.status).toBe(401)
    const outage = await ask(path, (url) => user(url) ?? json({}, 500))
    expect(outage.status).toBe(503)
    const used = await ask(path, (url) => user(url) ?? (url.includes('rpc') ? json(null) : json([])))
    expect(used.status).toBe(402)
    for (const each of [nobody, outage, used]) expect(each.gemini).not.toHaveBeenCalled()
  })
})

describe('Stripe', () => {
  const now = Math.floor(Date.now() / 1000)
  const setup = (live: Record<string, unknown>, held: unknown[] = [], save = 201) => {
    const saved: Array<Record<string, unknown>> = []
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('api.stripe.com')) return json(live, live.missing ? 404 : 200)
      if (url.includes('on_conflict')) {
        if (save === 201) saved.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
        return new Response(null, { status: save })
      }
      return json(held)
    })
    const send = async (type: string, object: Record<string, unknown>) => {
      const payload = JSON.stringify({ type, data: { object } })
      const signature = `t=${now},v1=${await hmacHex('whsec', `${now}.${payload}`)}`
      const request = new Request('https://noesis.test/api/plus/webhook', {
        method: 'POST',
        body: payload,
        headers: { 'stripe-signature': signature },
      })
      return handlePlus(request, env, 'webhook', fetcher)
    }
    return { saved, send }
  }
  const metadata = { app: 'noesis-plus', user: USER }
  const period = { current_period_end: now + 86_400 * 20 }

  it('saves what Stripe says now, not what a late event says', async () => {
    const { saved, send } = setup({ id: 'sub_1', status: 'canceled', metadata, ...period })
    await send('customer.subscription.updated', { id: 'sub_1', status: 'active', metadata, ...period })
    expect(saved).toMatchObject([{ status: 'canceled', user_id: USER }])
  })

  it('does not let the end of an old subscription switch off its replacement', async () => {
    const held = [
      { status: 'active', current_period_end: new Date(Date.now() + 1e9).toISOString(), stripe_subscription: 'sub_2' },
    ]
    const { saved, send } = setup({ id: 'sub_1', status: 'canceled', metadata, ...period }, held)
    expect((await send('customer.subscription.deleted', { id: 'sub_1', metadata })).status).toBe(200)
    expect(saved).toEqual([])
  })

  it('believes the subscription, not the event, about whose it is', async () => {
    const { saved, send } = setup({ id: 'sub_1', status: 'active', metadata, ...period })
    await send('checkout.session.completed', {
      subscription: 'sub_1',
      client_reference_id: '22222222-2222-4222-8222-222222222222',
      metadata,
    })
    expect(saved).toEqual([])
  })

  it('asks Stripe to try again when saving fails, but not for a deleted account', async () => {
    const live = { id: 'sub_1', status: 'active', metadata, ...period }
    const event = ['customer.subscription.updated', { id: 'sub_1', metadata }] as const
    expect((await setup(live, [], 500).send(...event)).status).toBe(500)
    expect((await setup(live, [], 409).send(...event)).status).toBe(200)
  })
})

describe('deleting an account', () => {
  const token = (age: number) =>
    `h.${toBase64Url(new TextEncoder().encode(JSON.stringify({ amr: [{ timestamp: Math.floor(Date.now() / 1000) - age }] })))}.s`
  const run = async (options: { age?: number; stripe?: number; files?: number; body?: unknown } = {}) => {
    const steps: string[] = []
    const fetcher = async (url: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET'
      if (url.endsWith('/auth/v1/user')) return json({ id: USER, email: 'a@b.c' })
      if (url.includes('noesis_plus')) return json([{ status: 'active', stripe_subscription: 'sub_1' }])
      if (url.includes('api.stripe.com')) {
        steps.push(`stripe ${method}`)
        return json({ status: 'active' }, options.stripe ?? 200)
      }
      if (url.includes('/object/list/')) {
        const { prefix } = JSON.parse(String(init.body)) as { prefix: string }
        return prefix === USER
          ? json([{ name: 'data', id: null }])
          : json([{ name: 'state.json', id: 'x' }], options.files ?? 200)
      }
      if (url.includes('/storage/v1/object/')) {
        steps.push(`files ${(JSON.parse(String(init.body)) as { prefixes: string[] }).prefixes.join()}`)
        return json([])
      }
      if (url.includes('/admin/users/')) {
        steps.push(`user ${method}`)
        return json({})
      }
      return json({}, 404)
    }
    const response = await deleteAccount(
      new Request('https://noesis.test/api/account/delete', {
        method: 'POST',
        headers: { authorization: `Bearer ${token(options.age ?? 5)}` },
        body: JSON.stringify(options.body ?? { confirm: 'delete' }),
      }),
      env,
      fetcher,
    )
    return { status: response.status, steps }
  }

  it('ends the subscription, removes the files, then the account', async () => {
    expect(await run()).toEqual({
      status: 200,
      steps: ['stripe DELETE', `files ${USER}/data/state.json`, 'user DELETE'],
    })
  })
  it('asks for a recent sign-in and a confirmation', async () => {
    expect(await run({ age: 3_600 })).toEqual({ status: 403, steps: [] })
    expect(await run({ body: {} })).toEqual({ status: 400, steps: [] })
  })
  it('deletes nothing when an earlier step fails', async () => {
    expect((await run({ stripe: 500 })).steps.filter((step) => !step.startsWith('stripe'))).toEqual([])
    expect((await run({ files: 500 })).steps).toEqual(['stripe DELETE'])
  })
})

describe('review reminders', () => {
  it('never calls an address that is not a push service', async () => {
    const keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
    ])) as CryptoKeyPair
    const publicKey = toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey)))
    const { d } = await crypto.subtle.exportKey('jwk', keys.privateKey)
    const called: string[] = []
    const row = (endpoint: string) => ({ endpoint, last_sent_at: null, next_review_at: '2026-01-01T00:00:00Z' })
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      called.push(`${init?.method ?? 'GET'} ${url.split('?')[0]}`)
      if (url.includes('select=endpoint'))
        return json([
          row('https://internal.example/hook'),
          row('https://fcm.googleapis.com.evil.example/x'),
          row('https://fcm.googleapis.com/fcm/send/ok'),
        ])
      return new Response(null, { status: 201 })
    })
    const out = await sendReviewReminders({ ...env, VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: d })
    expect(out).toEqual({ sent: 1, removed: 2 })
    expect(called.filter((each) => !each.includes('db.test'))).toEqual(['POST https://fcm.googleapis.com/fcm/send/ok'])
  })
})
