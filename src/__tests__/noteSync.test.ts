// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// The account's notes table: updates carry the version they were made from, as the real one is asked to check.
const table = vi.hoisted(() => ({ rows: new Map<string, Record<string, unknown>>(), clock: 0, offline: false, dropAnswer: false }))
vi.mock('../lib/auth', () => {
  const stamp = () => new Date(Date.UTC(2026, 0, 1) + ++table.clock * 1000).toISOString()
  const down = { error: { message: 'Failed to fetch' }, data: null }
  const answer = (data: unknown) => {
    if (table.dropAnswer) {
      table.dropAnswer = false
      return down
    }
    return { error: null, data }
  }
  type Filter = [string, unknown]
  const from = () => {
    const find = (filters: Filter[]) =>
      [...table.rows.values()].filter((row) => filters.every(([key, value]) => row[key] === value))
    const chain = (run: (filters: Filter[]) => unknown[]) => {
      const filters: Filter[] = []
      const api = {
        eq: (key: string, value: unknown) => (filters.push([key, value]), api),
        select: () => api,
        in: () => api,
        order: () => api,
        range: async (a: number, b: number) =>
          table.offline ? down : { error: null, data: run(filters).slice(a, b + 1) },
        maybeSingle: async () => (table.offline ? down : answer(run(filters)[0] ?? null)),
        then: (done: (value: unknown) => void) => done(table.offline ? down : answer(run(filters))),
      }
      return api
    }
    return {
      select: () => chain(find),
      insert: (row: Record<string, unknown>) => ({
        select: () => ({
          single: async () => {
            if (table.offline) return down
            const id = String(row.id ?? crypto.randomUUID())
            if (table.rows.has(id)) return { error: { code: '23505' }, data: null }
            table.rows.set(id, { ...row, id, updated_at: stamp() })
            return answer(table.rows.get(id))
          },
        }),
      }),
      update: (change: Record<string, unknown>) =>
        chain((filters) =>
          find(filters).map((row) => {
            table.rows.set(String(row.id), { ...row, ...change, updated_at: stamp() })
            return table.rows.get(String(row.id))!
          }),
        ),
      delete: () => chain((filters) => find(filters).filter((row) => table.rows.delete(String(row.id)))),
    }
  }
  return {
    getAuthClient: () => ({
      auth: { getSession: async () => ({ data: { session: { user: { id: 'ada' } } } }) },
      from,
    }),
    isAnonymousUser: () => false,
    deleteAccount: async () => undefined,
  }
})

import {
  deleteNote,
  findNote,
  keepNote,
  mergeNoteLists,
  noteIdNow,
  onNoteConflict,
  persistNote,
  readLocalNotes,
  sendNote,
  syncPendingNotes,
  takeCloudNotes,
  writeLocalNotes,
  type BrainNote,
} from '../lib/knowledge'
import { EDIT_SPACING_MS, listVersions, recordVersion } from '../lib/noteHistory'
import { clearDraft, readDraft, writeDraft } from '../lib/noteDrafts'
import { setProfileForTests, store } from '../lib/profile'

const note = (body: string, more: Partial<BrainNote> = {}): BrainNote => ({
  id: `local-${crypto.randomUUID()}`,
  kind: 'note',
  title: 'T',
  body,
  source: 'Noesis',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...more,
})
const sync = () => syncPendingNotes(readLocalNotes())
const bodies = () => readLocalNotes().map((item) => item.body).sort()
const online = () => [...table.rows.values()].map((row) => row.notes).sort()
/** What another device does: an edit made straight in the account. */
const elsewhere = (id: string, body: string) => {
  const row = table.rows.get(id)!
  table.clock += 1
  table.rows.set(id, {
    ...row,
    notes: body,
    content: JSON.stringify({ ...JSON.parse(String(row.content)), body, updated: '2030-01-01T00:00:00.000Z' }),
    updated_at: new Date(Date.UTC(2026, 0, 1) + table.clock * 1000).toISOString(),
  })
}

beforeEach(() => {
  localStorage.clear()
  globalThis.indexedDB = new IDBFactory()
  localStorage.setItem('sb-dbcvziimlumlqpehgapi-auth-token', JSON.stringify({ user: { id: 'ada' } }))
  setProfileForTests('ada')
  table.rows.clear()
  Object.assign(table, { clock: 0, offline: false, dropAnswer: false })
})

async function savedNote(body = 'one'): Promise<BrainNote> {
  const made = note(body)
  expect(await persistNote(made)).toBe('remote')
  return findNote(made.id)!
}

describe('notes and the account', () => {
  it('an edit made offline survives the next sync, goes up once, and makes no second note', async () => {
    const first = await savedNote()
    table.offline = true
    expect(await persistNote({ ...first, body: 'edited offline' })).toBe('local')
    await sync()
    expect(bodies()).toEqual(['edited offline'])
    table.offline = false
    await sync()
    expect(online()).toEqual(['edited offline'])
    expect(readLocalNotes()).toHaveLength(1)
    expect(readLocalNotes()[0].synced).toBe(true)
  })

  it('keeps both texts when two devices changed the same note', async () => {
    const first = await savedNote()
    const told = vi.fn()
    const stop = onNoteConflict(told)
    table.offline = true
    await persistNote({ ...first, body: 'mine' })
    table.offline = false
    elsewhere(first.id, 'theirs')
    await sync()
    stop()
    expect(bodies()).toEqual(['mine', 'theirs'])
    expect(online()).toEqual(['mine', 'theirs'])
    expect(findNote(first.id)!.body).toBe('theirs')
    expect(readLocalNotes().find((item) => item.body === 'mine')).toMatchObject({ conflictOf: first.id })
    expect(told).toHaveBeenCalledTimes(1)
  })

  it('two devices making the same change is no conflict', async () => {
    const first = await savedNote()
    table.offline = true
    await persistNote({ ...first, body: 'same' })
    table.offline = false
    elsewhere(first.id, 'same')
    await sync()
    expect(bodies()).toEqual(['same'])
  })

  it('an edit begun before a sync brought new text does not replace that text', async () => {
    const first = await savedNote()
    elsewhere(first.id, 'theirs')
    await sync()
    const kept = keepNote({ ...first, body: 'mine' }, first)
    expect(kept.conflict?.body).toBe('theirs')
    expect(bodies()).toEqual(['mine', 'theirs'])
  })

  it('an edited note that was deleted elsewhere is kept as a new note', async () => {
    const first = await savedNote()
    table.offline = true
    await persistNote({ ...first, body: 'still wanted' })
    table.offline = false
    table.rows.delete(first.id)
    await sync()
    expect(bodies()).toEqual(['still wanted'])
    expect(online()).toEqual(['still wanted'])
    expect(readLocalNotes()[0].id).not.toBe(first.id)
  })

  it('sending again after a lost answer does not make a second note', async () => {
    table.dropAnswer = true
    const made = note('once')
    expect(await persistNote(made)).toBe('local')
    expect(online()).toEqual(['once'])
    await sync()
    expect(online()).toEqual(['once'])
    expect(readLocalNotes()).toHaveLength(1)
  })

  it('words typed while a note is on its way are not lost', async () => {
    const made = note('first')
    keepNote(made)
    const sending = sendNote(made.id)
    keepNote({ ...made, body: 'first, and more' }, made)
    await sending
    expect(bodies()).toEqual(['first, and more'])
    expect(noteIdNow(made.id)).toBe(made.id.slice(6))
    await sync()
    expect(online()).toEqual(['first, and more'])
  })

  it('a note deleted offline is deleted in the account later, and does not come back', async () => {
    const first = await savedNote()
    table.offline = true
    await deleteNote(first.id)
    expect(readLocalNotes()).toEqual([])
    table.offline = false
    await sync()
    expect(readLocalNotes()).toEqual([])
    expect(table.rows.size).toBe(0)
  })

  it('an untitled note comes back untitled', async () => {
    const made = note('x', { title: '' })
    await persistNote(made)
    expect(findNote(made.id)!.title).toBe('')
  })

  it('cloud storage never replaces an edit that is still waiting', () => {
    const base = note('x', { id: 'a', synced: true })
    const waiting = { ...base, body: 'mine', synced: undefined }
    const newer = { ...base, body: 'theirs', updated: '2030-01-01T00:00:00Z' }
    expect(mergeNoteLists([waiting], [newer])[0].body).toBe('mine')
    expect(mergeNoteLists([base], [newer])[0].body).toBe('theirs')
    expect(mergeNoteLists([base], [{ ...base, id: 'local-a' }])).toHaveLength(1)
  })

  it('an edit or a deletion made while a cloud sync ran is not undone by its result', async () => {
    const first = await savedNote('old')
    const other = await savedNote('gone')
    const sent = readLocalNotes()
    keepNote({ ...first, body: 'typed meanwhile' }, first)
    await deleteNote(other.id)
    takeCloudNotes(sent)
    expect(bodies()).toEqual(['typed meanwhile'])
  })

  it('says so when the device has no room, and changes nothing', async () => {
    await savedNote('kept')
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(keepNote(note('too much')).saved).toBe(false)
    full.mockRestore()
    expect(bodies()).toEqual(['kept'])
  })
})

describe('earlier versions', () => {
  it('are kept when words change, not on every pause, and can be put back', async () => {
    const first = await savedNote('one')
    keepNote({ ...first, body: 'two' }, first)
    keepNote({ ...first, body: 'three' }, findNote(first.id))
    let versions = await listVersions(first.id)
    expect(versions.map((item) => item.note.body)).toEqual(['one'])
    await recordVersion(findNote(first.id)!, 'edit', new Date(Date.now() + EDIT_SPACING_MS + 1000))
    versions = await listVersions(first.id)
    expect(versions.map((item) => item.note.body)).toEqual(['three', 'one'])
  })

  it('include the text another device replaced', async () => {
    const first = await savedNote('one')
    elsewhere(first.id, 'theirs')
    await sync()
    expect((await listVersions(first.id)).map((item) => [item.reason, item.note.body])).toEqual([['sync', 'one']])
  })

  it('follow a note to its permanent id', async () => {
    const made = note('one')
    writeLocalNotes([made])
    keepNote({ ...made, body: 'two' }, made)
    await sendNote(made.id)
    expect((await listVersions(noteIdNow(made.id))).map((item) => item.note.body)).toEqual(['one'])
  })
})

describe('unfinished words', () => {
  it('stay after the app closes, until they are saved', () => {
    writeDraft('new', { body: 'half a thou' })
    expect(readDraft<{ body: string }>('new')?.draft.body).toBe('half a thou')
    expect(store.keys()).toContain('noesis:note-drafts:v1')
    clearDraft('new')
    expect(readDraft('new')).toBeNull()
  })
})
