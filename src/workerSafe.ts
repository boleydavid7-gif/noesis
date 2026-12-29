// What every route of the Worker leans on for safety: which addresses it may fetch, how much of an answer or a
// request it reads, who may call it from a browser, how often, and the headers its own answers carry.

import { publicAddress } from './lib/safeUrl'

export { publicAddress }

export type LimitBinding = { limit(options: { key: string }): Promise<{ success: boolean }> }

export type SafeEnv = {
  VITE_SUPABASE_URL?: string
  SUPABASE_SERVICE_ROLE_KEY?: string
  /** Cloudflare's rate limiting (wrangler.jsonc `ratelimits`), shared by a data center rather than one isolate. */
  API_LIMIT?: LimitBinding
  STRICT_LIMIT?: LimitBinding
}

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>

export const reply = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

/** Supabase with the service role, or null when this Worker has no secret for it. */
export function serviceRole(env: SafeEnv, fetcher: Fetcher = fetch) {
  const base = env.VITE_SUPABASE_URL?.trim().replace(/\/$/, '')
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!base || !key) return null
  return (path: string, init: RequestInit = {}) =>
    fetcher(`${base}${path}`, {
      signal: AbortSignal.timeout(10_000),
      ...init,
      headers: {
        apikey: key,
        // A newer secret key (sb_secret_…) goes only in apikey; the older service_role key is a JWT and goes in both.
        ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}),
        'content-type': 'application/json',
        ...(init.headers ?? {}),
      },
    })
}

// ---- Addresses --------------------------------------------------------------------------------------------------

/** Follows redirects by hand, checking every hop. `null` when one leads somewhere not allowed. */
export async function fetchPublic(
  start: URL,
  init: RequestInit,
  options: { allowed?: (url: URL) => boolean; hops?: number; timeoutMs?: number; fetcher?: typeof fetch } = {},
): Promise<{ response: Response; url: URL } | { refused: 'address' | 'hops' }> {
  const { allowed = (url) => publicAddress(url) !== null, hops = 4, timeoutMs = 10_000, fetcher = fetch } = options
  let url = start
  for (let hop = 0; ; hop += 1) {
    if (!allowed(url)) return { refused: 'address' }
    const response = await fetcher(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) })
    const location = response.headers.get('location')
    if (response.status < 300 || response.status >= 400 || !location) return { response, url }
    void response.body?.cancel()
    if (hop >= hops) return { refused: 'hops' }
    try {
      url = new URL(location, url)
    } catch {
      return { refused: 'address' }
    }
  }
}

// ---- Sizes ------------------------------------------------------------------------------------------------------

/** Reads a body up to `max` bytes, stopping there; null when there is more. */
export async function readCapped(
  source: { body: ReadableStream<Uint8Array> | null; headers: Headers },
  max: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = Number(source.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > max) {
    void source.body?.cancel()
    return null
  }
  if (!source.body) return new Uint8Array(0)
  const reader = source.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const all = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    all.set(chunk, at)
    at += chunk.byteLength
  }
  return all
}

/** Passes a body on, breaking off when it grows past `max`. */
export function cappedStream(body: ReadableStream<Uint8Array>, max: number): ReadableStream<Uint8Array> {
  let received = 0
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength
        if (received > max) controller.error(new Error('too large'))
        else controller.enqueue(chunk)
      },
    }),
  )
}

/** The kind of picture these bytes are, by their first few, never by what a server called them. No SVG. */
export function pictureType(bytes: Uint8Array): string | null {
  const at = (offset: number, ...values: number[]) => values.every((value, i) => bytes[offset + i] === value)
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png'
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif'
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'
  if (at(4, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69)) return 'image/avif'
  return null
}

const BOOK_TYPES = ['application/epub+zip', 'application/pdf', 'application/zip', 'application/x-mobipocket-ebook']
/** What a proxied book is called: one of a few download types, and never one a browser would open as a page. */
export function bookType(upstream: string | null): string {
  const type = (upstream ?? '').split(';')[0].trim().toLowerCase()
  return BOOK_TYPES.includes(type) ? type : 'application/octet-stream'
}

// ---- Who is calling ---------------------------------------------------------------------------------------------

// Inside the phone apps the page's address is the device's own.
const NATIVE_ORIGINS = ['capacitor://localhost', 'https://localhost']

export function isNativeOrigin(origin: string | null): boolean {
  return origin !== null && NATIVE_ORIGINS.includes(origin)
}

/**
 * Whether a browser request comes from Noesis itself. Another site's page cannot use these routes as its own proxy
 * or post forms to them. Requests that are not from a browser (Stripe, scripts) carry neither header and are judged
 * by their signature or sign-in instead.
 */
export function fromNoesis(request: Request): boolean {
  const origin = request.headers.get('origin')
  if (origin !== null) return origin === new URL(request.url).origin || isNativeOrigin(origin)
  const site = request.headers.get('sec-fetch-site')
  return site === null || site === 'same-origin' || site === 'none'
}

/** Compares two secrets in the same time wherever they differ. */
export function sameSecret(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a)
  const right = new TextEncoder().encode(b)
  let different = left.length ^ right.length
  for (let i = 0; i < left.length; i += 1) different |= left[i] ^ (right[i % (right.length || 1)] ?? 0)
  return different === 0
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)))
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Who a limit counts. An IPv6 connection has a whole /64 to itself and can use a new address for every request, so
 * its first four groups are what count, however the address is shortened. IPv4 counts whole.
 */
export function callerPlace(request: Request): string {
  const address = (request.headers.get('cf-connecting-ip') ?? '').trim().toLowerCase()
  if (!address) return 'unknown'
  if (!address.includes(':')) return address
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address)
  if (v4) return v4[1]
  const [head, tail] = address.split('::')
  const groups = head ? head.split(':') : []
  if (tail !== undefined) {
    const end = tail ? tail.split(':') : []
    while (groups.length + end.length < 8) groups.push('0')
    groups.push(...end)
  }
  return `${groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`
}

/** The caller's address as a keyed hash, so the address itself is never stored. */
export async function addressKey(request: Request, env: SafeEnv): Promise<string> {
  const secret = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? ''
  return (await hmacHex(`noesis-address:${secret}`, callerPlace(request))).slice(0, 32)
}

// ---- How often --------------------------------------------------------------------------------------------------

const buckets = new Map<string, { count: number; resetAt: number }>()

/** One isolate's own count: quick and free, but only a first line. */
export function rateLimited(request: Request, route: string, limit: number, windowMs = 60_000): boolean {
  const now = Date.now()
  if (buckets.size > 5_000) for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key)
  const key = `${route}:${callerPlace(request)}`
  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return false
  }
  bucket.count += 1
  return bucket.count > limit
}

/** Cloudflare's own limiter, when the Worker has it. */
export async function overLimit(binding: LimitBinding | undefined, request: Request, route: string): Promise<boolean> {
  if (!binding) return false
  try {
    const { success } = await binding.limit({
      key: `${route}:${callerPlace(request)}`,
    })
    return !success
  } catch {
    return false
  }
}

/**
 * Takes one from a limit kept in the database (`noesis_rate_take`), so it holds everywhere at once. `undefined` when
 * it could not be checked; whoever asks decides, and anything that costs money says no.
 */
export async function takeRate(
  env: SafeEnv,
  key: string,
  limit: number,
  seconds: number,
  fetcher: Fetcher = fetch,
): Promise<boolean | undefined> {
  const call = serviceRole(env, fetcher)
  if (!call) return undefined
  try {
    const response = await call('/rest/v1/rpc/noesis_rate_take', {
      method: 'POST',
      body: JSON.stringify({ p_key: key, p_limit: limit, p_seconds: seconds }),
    })
    if (!response.ok) return undefined
    const took = (await response.json()) as unknown
    return typeof took === 'boolean' ? took : undefined
  } catch {
    return undefined
  }
}

// ---- What answers carry -----------------------------------------------------------------------------------------

/**
 * Every answer under /api/ is data for the app, never a page. Even if one were opened directly, nothing in it can
 * run: it is sandboxed, keeps its declared type, and anything that is not JSON is a download.
 */
export function sealAnswer(response: Response, request: Request): Response {
  const headers = new Headers(response.headers)
  headers.set('x-content-type-options', 'nosniff')
  headers.set('content-security-policy', "default-src 'none'; sandbox; frame-ancestors 'none'; base-uri 'none'")
  headers.set('referrer-policy', 'no-referrer')
  headers.set('cross-origin-resource-policy', 'same-origin')
  headers.set('strict-transport-security', 'max-age=31536000')
  headers.set('x-frame-options', 'DENY')
  const type = headers.get('content-type') ?? ''
  if (type && !type.startsWith('application/json') && !type.startsWith('image/'))
    headers.set('content-disposition', 'attachment')
  const origin = request.headers.get('origin')
  if (isNativeOrigin(origin)) {
    headers.set('access-control-allow-origin', origin!)
    headers.set('access-control-allow-headers', 'authorization, content-type')
    headers.set('access-control-allow-methods', 'GET, POST')
    headers.set('access-control-max-age', '600')
    headers.set('cross-origin-resource-policy', 'cross-origin')
  }
  headers.append('vary', 'origin')
  return new Response(response.body, { status: response.status, headers })
}
