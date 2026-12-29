// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/auth', () => ({ authHeaders: async () => ({ authorization: 'Bearer mine' }) }))
import {
  connectCloudProvider,
  consumeCloudOAuthRedirect,
  disconnectCloudProvider,
  freshCloudConnection,
  loadCloudProviderConfig,
  readCloudConnections,
  withdrawEverywhere,
  type CloudProviderId,
} from '../lib/cloudProviders'
import { OtherLibraryError, joinCloudLibrary, syncCloudState } from '../lib/cloudSync'
import { setProfileForTests } from '../lib/profile'

const KEY = 'noesis:cloud-connections:v1'
const session = (id: string) =>
  localStorage.setItem('sb-dbcvziimlumlqpehgapi-auth-token', JSON.stringify({ user: { id } }))
const held = (provider: CloudProviderId, extra = {}) => ({
  provider,
  accessToken: 'access',
  refreshToken: 'refresh',
  expiresAt: Date.now() + 3_600_000,
  connectedAt: '',
  ownerUserId: 'u1',
  ...extra,
})
let answers: Record<string, () => Response>
let sent: Array<{ url: string; init?: RequestInit }>
let popup: { closed: boolean } | null
let opened: URL

beforeEach(async () => {
  localStorage.clear()
  session('u1')
  setProfileForTests('u1')
  sent = []
  answers = {
    '/api/config': () =>
      Response.json({
        googleRenews: true,
        oneDriveRenews: true,
        googleDriveClientId: 'g',
        oneDriveClientId: 'o',
        dropboxAppKey: 'd',
      }),
    '/api/cloud-token': () => Response.json({ access_token: 'new', refresh_token: 'r', expires_in: 3600 }),
  }
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    sent.push({ url: String(url), init })
    return answers[String(url)]?.() ?? new Response('{}', { status: 404 })
  })
  popup = { closed: false }
  vi.stubGlobal('open', (address: string) => {
    opened = new URL(address)
    return popup
  })
  window.open = globalThis.open
  await loadCloudProviderConfig()
})
afterEach(() => vi.unstubAllGlobals())

const answer = (data: Record<string, unknown>, origin = window.location.origin) =>
  window.dispatchEvent(new MessageEvent('message', { origin, data: { type: 'noesis-cloud-oauth', ...data } }))
const start = async (provider: CloudProviderId, options = {}) => {
  opened = undefined as never
  const done = connectCloudProvider(provider, 'u1', options)
  done.catch(() => undefined)
  await vi.waitFor(() => expect(opened?.searchParams.get('state')).toBeTruthy())
  return { done, state: opened.searchParams.get('state')! }
}

describe('what a connection may do', () => {
  it('asks for Noesis’s own files only, and for reading the rest only with a library folder', async () => {
    await start('google-drive')
    expect(opened.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/drive.file')
    expect(opened.searchParams.has('include_granted_scopes')).toBe(false)
    await start('onedrive')
    expect(opened.searchParams.get('scope')).toBe('Files.ReadWrite.AppFolder offline_access')
    await start('google-drive', { readsFolders: true })
    expect(opened.searchParams.get('scope')).toContain('drive.readonly')
  })
})

describe('connecting', () => {
  it('never falls back to short-lived implicit tokens after a refused code exchange', async () => {
    const first = await start('onedrive')
    answers['/api/cloud-token'] = () => Response.json({ error: 'invalid_grant' }, { status: 400 })
    answer({ state: first.state, code: 'refused' })
    await expect(first.done).rejects.toThrow(/automatic renewal/)
    const next = await start('onedrive')
    expect(opened.searchParams.get('response_type')).toBe('code')
    expect(opened.searchParams.get('scope')).toContain('offline_access')
    answers['/api/cloud-token'] = () => Response.json({ access_token: 'new', refresh_token: 'r', expires_in: 3600 })
    answer({ state: next.state, code: 'good' })
    await expect(next.done).resolves.toMatchObject({ refreshToken: 'r', viaServer: true })
  })
  it('uses PKCE and a random state, and ignores answers from elsewhere or for another request', async () => {
    const { done, state } = await start('onedrive')
    expect(opened.searchParams.get('code_challenge_method')).toBe('S256')
    expect(state.length).toBeGreaterThanOrEqual(32)
    answer({ state, code: 'stolen' }, 'https://evil.test')
    answer({ state: 'guess', code: 'stolen' })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(sent.some((each) => each.url === '/api/cloud-token')).toBe(false)
    answer({ state, code: 'good' })
    expect(await done).toMatchObject({ accessToken: 'new', ownerUserId: 'u1', readsFolders: false })
    const exchange = sent.find((each) => each.url === '/api/cloud-token')!
    expect(new Headers(exchange.init?.headers).get('authorization')).toBe('Bearer mine')
    expect(JSON.parse(String(exchange.init?.body))).toMatchObject({
      code: 'good',
      redirect_uri: `${window.location.origin}/oauth/onedrive`,
    })
  })

  it('keeps nothing when someone else has signed in meanwhile, and needs an account', async () => {
    const { done, state } = await start('onedrive')
    session('u2')
    answer({ state, code: 'good' })
    await expect(done).rejects.toThrow(/Sign in again/)
    expect(localStorage.getItem(KEY) ?? '[]').not.toContain('new')
    await expect(connectCloudProvider('dropbox', 'u2')).rejects.toThrow(/Sign in/)
  })

  it('finishes in this window only for the request and the account that started it', async () => {
    const pending = (extra = {}) =>
      localStorage.setItem(
        'noesis:cloud-pending:v1',
        JSON.stringify({
          provider: 'onedrive',
          state: 's',
          verifier: 'v',
          ownerUserId: 'u1',
          readsFolders: false,
          at: Date.now(),
          ...extra,
        }),
      )
    const come = (query: string) => {
      window.history.replaceState(null, '', `/oauth/onedrive?${query}`)
      return consumeCloudOAuthRedirect()
    }
    expect(await come('code=x&state=s')).toBeNull()
    pending()
    expect(await come('code=x&state=other')).toBeNull()
    pending({ ownerUserId: 'u2' })
    expect(await come('code=x&state=s')).toBeNull()
    pending({ at: Date.now() - 3_600_000 })
    expect(await come('code=x&state=s')).toBeNull()
    expect(readCloudConnections()).toEqual([])
    pending()
    expect(await come('code=x&state=s')).toMatch(/connected/)
    expect(window.location.search).toBe('')
    expect(readCloudConnections()).toHaveLength(1)
  })
})

describe('renewing and ending', () => {
  it('a sign-in problem on our side does not end the connection', async () => {
    const old = held('onedrive', { expiresAt: 0, viaServer: true })
    localStorage.setItem(KEY, JSON.stringify([old]))
    for (const status of [401, 403, 429, 503]) {
      answers['/api/cloud-token'] = () => Response.json({ error: 'no', signIn: true }, { status })
      await expect(freshCloudConnection(old)).rejects.toThrow(/try again/)
    }
    expect(readCloudConnections()[0].refreshToken).toBe('refresh')
  })

  it('disconnecting forgets the tokens, and withdraws them where the provider can', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify([held('dropbox'), held('google-drive'), held('onedrive', { ownerUserId: 'u2' })]),
    )
    answers['https://api.dropboxapi.com/2/auth/token/revoke'] = () => new Response('null')
    answers['https://oauth2.googleapis.com/revoke'] = () => new Response('{}')
    await disconnectCloudProvider('dropbox')
    expect(sent.at(-1)!.url).toBe('https://api.dropboxapi.com/2/auth/token/revoke')
    const { gone, connections } = await disconnectCloudProvider('google-drive')
    expect(connections).toEqual([])
    expect(await withdrawEverywhere(gone!)).toBe(true)
    // Another account's connection on this device is not this account's to touch.
    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject([{ ownerUserId: 'u2' }])
  })
})

describe('a cloud folder that holds another account’s library', () => {
  const remoteBook = { id: 'theirs', title: 'Theirs', author: 'A', format: 'web', updated: '2026-01-01' }
  const local = { books: [{ ...remoteBook, id: 'mine', title: 'Mine' }] as never, notes: [], paths: [] }
  const folder = (account?: string) => {
    answers['https://content.dropboxapi.com/2/files/download'] = () =>
      Response.json({ version: 2, updatedAt: '', books: [remoteBook], notes: [], paths: [], account })
    answers['https://content.dropboxapi.com/2/files/upload'] = () => new Response('{}')
  }
  it('is neither read into this one nor overwritten until the person says it is theirs', async () => {
    for (const mark of ['someone-else', undefined]) {
      folder(mark)
      sent = []
      await expect(syncCloudState(held('dropbox'), local)).rejects.toBeInstanceOf(OtherLibraryError)
      expect(sent.some((each) => each.url.endsWith('/upload'))).toBe(false)
    }
    joinCloudLibrary(held('dropbox'))
    const merged = await syncCloudState(held('dropbox'), local)
    expect(merged.books.map((item) => item.id).sort()).toEqual(['mine', 'theirs'])
  })
})
