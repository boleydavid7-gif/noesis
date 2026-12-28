// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// A stand-in for Supabase that keeps each account's rows and files apart, and records every call made to it.
const server = vi.hoisted(() => ({
  calls: [] as string[],
  files: new Map<string, string>(),
  rows: [] as Array<Record<string, unknown>>,
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => {
    const user = () => {
      for (const key of Object.keys(localStorage))
        if (key.startsWith('sb-')) return JSON.parse(localStorage.getItem(key)!).user as { id: string }
      return null
    }
    return {
      auth: {
        getSession: async () => ({
          error: null,
          data: { session: user() ? { user: user(), access_token: 't' } : null },
        }),
        signInAnonymously: async () => {
          server.calls.push('anonymous sign-in')
          return { error: null, data: { session: null } }
        },
      },
      storage: {
        from: () => ({
          list: async () => ({ error: null, data: [] }),
          download: async (path: string) => {
            server.calls.push(`download ${path}`)
            return server.files.has(path)
              ? { error: null, data: new Blob([server.files.get(path)!]) }
              : { error: { statusCode: '404', message: 'not found' }, data: null }
          },
          upload: async (path: string, blob: Blob) => {
            server.calls.push(`upload ${path}`)
            server.files.set(
              path,
              await new Promise<string>((done) => {
                const reader = new FileReader()
                reader.onload = () => done(String(reader.result))
                reader.readAsText(blob)
              }),
            )
            return { error: null }
          },
        }),
      },
      from: () => {
        const mine = () => server.rows.filter((row) => row.user_id === user()?.id)
        return {
          select: () => ({
            in: () => ({
              order: () => ({
                range: async (from: number, to: number) => {
                  server.calls.push('read notes')
                  return { error: null, data: mine().slice(from, to + 1) }
                },
              }),
            }),
          }),
          insert: (row: Record<string, unknown>) => {
            server.calls.push(`insert note for ${String(row.user_id)}`)
            const saved = { id: `row-${server.rows.length}`, created_at: '2026-12-01T00:00:00Z', ...row }
            server.rows.push(saved)
            return { select: () => ({ single: async () => ({ error: null, data: saved }) }) }
          },
        }
      },
    }
  },
}))

const signIn = (id: string | null, anonymous = false) => {
  if (id)
    localStorage.setItem(
      'sb-dbcvziimlumlqpehgapi-auth-token',
      JSON.stringify({ user: { id, is_anonymous: anonymous } }),
    )
  else localStorage.removeItem('sb-dbcvziimlumlqpehgapi-auth-token')
}

/** Loads the app's modules afresh, as opening the page does. */
async function openPage() {
  vi.resetModules()
  const [profile, library, knowledge, account, guest, clouds] = await Promise.all([
    import('../lib/profile'),
    import('../lib/library'),
    import('../lib/knowledge'),
    import('../lib/accountLibrary'),
    import('../lib/guestData'),
    import('../lib/cloudProviders'),
  ])
  await library.startLibrary()
  return { ...profile, ...library, ...knowledge, ...account, ...guest, ...clouds }
}
const book = (id: string) => ({
  id,
  title: `Book ${id}`,
  author: 'A',
  progress: 10,
  chapter: '',
  updated: '2026-12-01T00:00:00Z',
  cover: '',
  format: 'epub' as const,
})
const note = (id: string, body = id) => ({
  id,
  kind: 'note' as const,
  title: id,
  body,
  source: 'x',
  createdAt: '2026-12-01T00:00:00Z',
})
const connection = (ownerUserId?: string) => ({
  provider: 'dropbox',
  accessToken: 'secret',
  expiresAt: Date.now() + 3_600_000,
  connectedAt: '',
  ownerUserId,
})

beforeEach(() => {
  localStorage.clear()
  globalThis.indexedDB = new IDBFactory()
  server.calls.length = 0
  server.files.clear()
  server.rows.length = 0
})

describe('one account never sees another’s things', () => {
  it('keeps books, files, notes, paths and settings apart, and gives them back on signing in again', async () => {
    signIn('alice')
    let page = await openPage()
    page.upsertLibraryBook(book('a'))
    await page.saveEpubFile('a', new Uint8Array([1, 2, 3]).buffer)
    page.writeLocalNotes([note('alice-note')])
    page.store.setItem('noesis:paths:v1', '[{"id":"p"}]')
    page.store.setItem('noesis:settings:v1', '{"mine":1}')
    await page.libraryIdle()

    signIn('bob')
    page = await openPage()
    expect(page.readLibraryBooks()).toEqual([])
    expect(await page.loadEpubFile('a')).toBeNull()
    expect(page.readLocalNotes()).toEqual([])
    expect(page.store.keys()).toEqual([])
    // Nothing of Alice's goes up with Bob's first sync.
    await page.syncAccountLibrary(page.readLibraryBooks())
    await page.syncPendingNotes(page.readLocalNotes())
    expect(JSON.stringify([...server.files])).not.toContain('Book a')
    expect(server.rows).toEqual([])
    expect(await page.guestHoldings()).toBeNull()

    signIn(null)
    page = await openPage()
    expect(page.readLibraryBooks()).toEqual([])
    expect(page.readLocalNotes()).toEqual([])

    signIn('alice')
    page = await openPage()
    expect(page.readLibraryBooks().map((item) => item.id)).toEqual(['a'])
    expect(new Uint8Array((await page.loadEpubFile('a'))!)).toEqual(new Uint8Array([1, 2, 3]))
    expect(page.readLocalNotes()[0].id).toBe('alice-note')
    expect(page.store.getItem('noesis:settings:v1')).toBe('{"mine":1}')
  })

  it('leaves data from before profiles with the account that was signed in', async () => {
    localStorage.setItem('noesis:second-brain:v1', JSON.stringify([note('old')]))
    signIn('alice')
    expect((await openPage()).readLocalNotes()).toHaveLength(1)
    signIn('bob')
    expect((await openPage()).readLocalNotes()).toHaveLength(0)
    // Even if the record of whose they are is lost, the next account cannot claim them.
    ;(await openPage()).writeLocalNotes([note('bob')])
    localStorage.removeItem('noesis-plain-owner')
    expect((await openPage()).plainOwner()).toBe('guest')
  })

  it('a page still open for one account does nothing once another signs in', async () => {
    signIn('alice')
    const page = await openPage()
    page.upsertLibraryBook(book('a'))
    page.writeLocalNotes([note('alice-note')])
    signIn('bob')
    await page.syncAccountLibrary(page.readLibraryBooks())
    await page.syncPendingNotes(page.readLocalNotes())
    await page.persistNote(note('late'))
    expect(server.calls).toEqual([])
    expect(page.activeProfile()).toBe('alice')
  })

  it('gives cloud connections only to the account that made them', async () => {
    signIn('alice')
    localStorage.setItem('noesis:cloud-connections:v1', JSON.stringify([connection('alice'), connection('bob')]))
    let page = await openPage()
    expect(page.readCloudConnections().map((item) => item.ownerUserId)).toEqual(['alice'])
    signIn('bob')
    page = await openPage()
    expect(page.bindCloudConnectionsToUser('bob')).toEqual([])
    await expect(page.freshCloudConnection(connection('alice') as never)).rejects.toThrow(/another account/)
    signIn(null)
    expect((await openPage()).readCloudConnections()).toEqual([])
  })

  it('does not hand a connection without an owner to whoever signs in next', async () => {
    localStorage.setItem('noesis:cloud-connections:v1', JSON.stringify([connection()]))
    await openPage()
    signIn('bob')
    const page = await openPage()
    page.plainOwner()
    expect(page.bindCloudConnectionsToUser('bob')).toEqual([])
  })
})

describe('guests stay on the device', () => {
  it('makes no session and sends nothing', async () => {
    const page = await openPage()
    page.upsertLibraryBook(book('g'))
    expect(await page.persistNote(note('g'))).toBe('local')
    await page.syncPendingNotes(page.readLocalNotes())
    await page.updateNote(note('g', 'changed'))
    await page.deleteNote('g')
    await page.syncAccountLibrary(page.readLibraryBooks())
    expect(server.calls).toEqual([])
  })

  it('brings notes an earlier version kept online back to the device, and sends no more', async () => {
    signIn('anon-1', true)
    server.rows.push({ id: 'r1', user_id: 'anon-1', kind: 'note', title: 'T', notes: 'kept', created_at: '2026-01-01' })
    const page = await openPage()
    expect(page.activeProfile()).toBe('guest')
    const notes = await page.syncPendingNotes([note('here')])
    expect(notes.map((item) => item.id).sort()).toEqual(['here', 'r1'])
    expect(page.readLocalNotes()).toHaveLength(2)
    expect(page.hasGuestCopy()).toBe(true)
    await page.persistNote(note('new'))
    expect(server.calls).toEqual(['read notes'])
  })

  it('adds a guest’s things to an account only when asked, and keeps the guest’s copy', async () => {
    let page = await openPage()
    page.upsertLibraryBook(book('g'))
    await page.saveEpubFile('g', new Uint8Array([9]).buffer)
    page.writeLocalNotes([note('gn')])
    page.store.setItem('noesis:opds:v1', '[{"pass":"secret"}]')
    await page.libraryIdle()

    signIn('alice')
    page = await openPage()
    await page.syncAccountLibrary(page.readLibraryBooks())
    await page.syncPendingNotes(page.readLocalNotes())
    expect(JSON.stringify([...server.files])).not.toContain('Book g')
    expect(server.rows).toEqual([])
    expect(await page.guestHoldings()).toEqual({ books: 1, notes: 1, paths: 0, cards: 0 })

    await page.addGuestData()
    expect(page.readLibraryBooks().map((item) => item.id)).toEqual(['g'])
    expect(new Uint8Array((await page.loadEpubFile('g'))!)).toEqual(new Uint8Array([9]))
    expect(page.readLocalNotes()).toHaveLength(1)
    expect(page.store.getItem('noesis:opds:v1')).toBeNull()
    expect(await page.guestHoldings()).toBeNull()
    signIn(null)
    expect((await openPage()).readLibraryBooks()).toHaveLength(1)
  })
})
