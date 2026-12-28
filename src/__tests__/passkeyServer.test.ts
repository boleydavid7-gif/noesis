import { beforeEach, describe, expect, it } from 'vitest'
import { handlePasskey } from '../workerAccount'
import { softAuthenticator, type Twist } from './support/authenticator'

const env = {
  VITE_SUPABASE_URL: 'https://db.test',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'pub',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_x',
}
const SITE = { origin: 'https://noesis.test', rpId: 'noesis.test' }
type Row = Record<string, unknown>

// The two passkey tables and Supabase's sign-in service, kept in memory and filtered the way PostgREST would.
function database() {
  const tables: Record<string, Row[]> = { noesis_passkeys: [], noesis_passkey_challenges: [] }
  const people: Record<string, Row> = {
    ada: { id: 'ada', email: 'ada@test' },
    eve: { id: 'eve', email: 'eve@test' },
    guest: { id: 'guest', is_anonymous: true },
  }
  const fetcher = async (address: string, init: RequestInit = {}) => {
    const url = new URL(address)
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status })
    if (url.pathname === '/auth/v1/user') {
      const token = new Headers(init.headers).get('authorization')?.replace('Bearer ', '') ?? ''
      return people[token] ? json(people[token]) : json({}, 401)
    }
    if (url.pathname.startsWith('/auth/v1/admin/users/')) return json(people[url.pathname.split('/').pop()!] ?? {})
    if (url.pathname.endsWith('/generate_link'))
      return json({ hashed_token: `token-for-${(JSON.parse(String(init.body)) as { email: string }).email}` })
    const table = tables[url.pathname.split('/').pop()!]
    const fits = (row: Row) =>
      [...url.searchParams].every(([key, filter]) => {
        if (key === 'select') return true
        const [op, ...rest] = filter.split('.')
        const value = rest.join('.')
        if (op === 'eq') return String(row[key]) === value
        if (op === 'is') return row[key] === null
        if (op === 'lt') return String(row[key]) < value
        if (op === 'gte') return String(row[key]) >= value
        throw new Error(filter)
      })
    const method = init.method ?? 'GET'
    if (method === 'POST') {
      const row = JSON.parse(String(init.body)) as Row
      if (row.credential_id && table.some((held) => held.credential_id === row.credential_id)) return json({}, 409)
      table.push({ expires_at: new Date(Date.now() + 120_000).toISOString(), ...row })
      return new Response(null, { status: 201 })
    }
    const found = table.filter(fits)
    if (method === 'DELETE') for (const row of found) table.splice(table.indexOf(row), 1)
    if (method === 'PATCH') for (const row of found) Object.assign(row, JSON.parse(String(init.body)))
    return json(found)
  }
  return { tables, fetcher }
}

let db: ReturnType<typeof database>
const ask = async (step: string, body: unknown = {}, who?: string, host = 'https://noesis.test') => {
  const response = await handlePasskey(
    new Request(`${host}/api/passkey/${step}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(who ? { authorization: `Bearer ${who}` } : {}) },
      body: JSON.stringify(body),
    }),
    env,
    step,
    db.fetcher,
  )
  const answer = (await response.json()) as {
    options: { challenge: string; rp?: { id: string }; authenticatorSelection?: { userVerification: string } }
    token_hash?: string
  }
  return { status: response.status, ...answer }
}
type Device = Awaited<ReturnType<typeof softAuthenticator>>
const register = async (device: Device, who = 'ada', twist: Twist = {}) => {
  const { options } = await ask('register-begin', {}, who)
  return ask('register-finish', { response: await device.register(options.challenge, twist), label: 'Mac' }, who)
}

beforeEach(() => {
  db = database()
})

describe('registering a passkey', () => {
  it('stores a passkey only after the server verified it, then lets it sign in', async () => {
    const device = await softAuthenticator(SITE)
    const begun = await ask('register-begin', {}, 'ada')
    expect(begun.options.rp?.id).toBe('noesis.test')
    expect(begun.options.authenticatorSelection?.userVerification).toBe('required')
    expect((await register(device)).status).toBe(200)
    expect(db.tables.noesis_passkeys).toMatchObject([{ user_id: 'ada', key_format: 'cose', rp_id: 'noesis.test' }])

    const { options } = await ask('begin')
    const done = await ask('finish', { response: await device.signIn(options.challenge) })
    expect(done).toMatchObject({ status: 200, token_hash: 'token-for-ada@test' })
    expect(db.tables.noesis_passkeys[0].counter).toBe(1)
  })

  it('needs an account: nobody and guests are refused', async () => {
    expect((await ask('register-begin')).status).toBe(401)
    expect((await ask('register-begin', {}, 'guest')).status).toBe(401)
  })

  it.each<[string, Twist]>([
    ['another origin', { origin: 'https://evil.example' }],
    ['a subdomain of this site', { origin: 'https://evil.noesis.test' }],
    ['another relying party', { rpId: 'evil.example' }],
    ['a person who was not verified', { verified: false }],
    ['an answer to a sign-in', { type: 'webauthn.get' }],
    ['a challenge the server never made', { challenge: 'bWFkZS11cA' }],
  ])('refuses %s', async (_name, twist) => {
    const done = await register(await softAuthenticator(SITE), 'ada', twist)
    expect(done.status).toBe(400)
    expect(db.tables.noesis_passkeys).toEqual([])
  })

  it('refuses a challenge made for someone else, for signing in, or already used', async () => {
    const device = await softAuthenticator(SITE)
    const adas = await ask('register-begin', {}, 'ada')
    const answer = await device.register(adas.options.challenge)
    expect((await ask('register-finish', { response: answer }, 'eve')).status).toBe(400)
    const signIn = await ask('begin')
    expect(
      (await ask('register-finish', { response: await device.register(signIn.options.challenge) }, 'ada')).status,
    ).toBe(400)
    expect((await ask('register-finish', { response: answer }, 'ada')).status).toBe(200)
    expect((await ask('register-finish', { response: answer }, 'ada')).status).toBe(400)
  })

  it('refuses an expired challenge', async () => {
    const { options } = await ask('register-begin', {}, 'ada')
    db.tables.noesis_passkey_challenges[0].expires_at = new Date(Date.now() - 1).toISOString()
    const device = await softAuthenticator(SITE)
    expect((await ask('register-finish', { response: await device.register(options.challenge) }, 'ada')).status).toBe(
      400,
    )
  })

  it('will not move a passkey to a second account', async () => {
    const device = await softAuthenticator(SITE)
    expect((await register(device, 'ada')).status).toBe(200)
    expect((await register(device, 'eve')).status).toBe(409)
    expect(db.tables.noesis_passkeys).toHaveLength(1)
  })
})

describe('signing in with a passkey', () => {
  it.each<[string, Twist]>([
    ['another origin', { origin: 'https://evil.example' }],
    ['a subdomain', { origin: 'https://evil.noesis.test' }],
    ['another relying party', { rpId: 'evil.example' }],
    ['a person who was not verified', { verified: false }],
    ['a challenge the server never made', { challenge: 'bWFkZS11cA' }],
  ])('refuses %s', async (_name, twist) => {
    const device = await softAuthenticator(SITE)
    await register(device)
    const { options } = await ask('begin')
    const done = await ask('finish', { response: await device.signIn(options.challenge, twist) })
    expect(done.status).toBe(401)
    expect(done.token_hash).toBeUndefined()
  })

  it('refuses a replayed answer, a copied device and a forged signature', async () => {
    const device = await softAuthenticator(SITE)
    await register(device)
    const first = await ask('begin')
    const answer = await device.signIn(first.options.challenge)
    expect((await ask('finish', { response: answer })).status).toBe(200)
    expect((await ask('finish', { response: answer })).status).toBe(401)

    // A clone whose counter is behind.
    device.rewind()
    const second = await ask('begin')
    expect((await ask('finish', { response: await device.signIn(second.options.challenge) })).status).toBe(401)

    const other = await softAuthenticator(SITE)
    const third = await ask('begin')
    const forged = { ...(await other.signIn(third.options.challenge)), id: device.id, rawId: device.id }
    expect((await ask('finish', { response: forged })).status).toBe(401)
  })

  it('does not accept a passkey row that the server did not verify', async () => {
    const device = await softAuthenticator(SITE)
    await register(device)
    db.tables.noesis_passkeys[0].key_format = 'browser'
    const { options } = await ask('begin')
    expect((await ask('finish', { response: await device.signIn(options.challenge) })).status).toBe(401)
  })
})
