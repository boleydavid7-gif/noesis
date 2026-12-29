import { GUEST, activeProfile, ownsPage, profileKey, store, type Store } from './profile'
import type { SupabaseClient } from '@supabase/supabase-js'
import { oneAtATime } from './device'
import { moveDraft } from './noteDrafts'
import { moveHistory, pruneHistory, recordVersion, type VersionReason } from './noteHistory'
import { applyTombstones, markDeleted, readTombstones, tombstoneKey } from './tombstones'
import { deleteAccount, getAuthClient, isAnonymousUser } from './auth'

export type BrainNoteKind = 'highlight' | 'idea' | 'question' | 'note' | 'connection'

export type HighlightColor =
  'yellow' | 'green' | 'blue' | 'pink' | 'orange' | 'purple' | 'teal' | 'red' | 'lime' | 'sky' | 'brown' | 'gray'
export const HIGHLIGHT_COLORS: Array<{ id: HighlightColor; label: string; css: string }> = [
  { id: 'yellow', label: 'Yellow', css: '#f2d46b' },
  { id: 'green', label: 'Green', css: '#86d19a' },
  { id: 'blue', label: 'Blue', css: '#7fb8f2' },
  { id: 'pink', label: 'Pink', css: '#ef9ab0' },
  { id: 'orange', label: 'Orange', css: '#f0a868' },
  { id: 'purple', label: 'Purple', css: '#b79cef' },
  { id: 'teal', label: 'Teal', css: '#6fd3c9' },
  { id: 'red', label: 'Red', css: '#f07a76' },
  { id: 'lime', label: 'Lime', css: '#bfe063' },
  { id: 'sky', label: 'Sky', css: '#7fd4f4' },
  { id: 'brown', label: 'Brown', css: '#c9a078' },
  { id: 'gray', label: 'Gray', css: '#c3c8d0' },
]

export type BrainNoteLocation = {
  bookId?: string
  bookTitle?: string
  author?: string
  chapter?: string
  chapterIndex?: number
  page?: number
  href?: string
  cfi?: string
}

export type BrainNote = {
  id: string
  kind: BrainNoteKind
  title: string
  body: string
  source: string
  createdAt: string
  updated?: string // set when a note is edited, so edits win when devices sync
  synced?: boolean
  rev?: string // the account's version this copy was made from; an edit is only sent on top of that one
  conflictOf?: string // another device changed that note at the same time; this is this device's text
  bookId?: string
  bookTitle?: string
  author?: string
  chapter?: string
  chapterIndex?: number
  page?: number
  href?: string
  cfi?: string
  tags?: string[]
  quote?: string // the passage a note was written about
  notebook?: string // a named folder the reader keeps this note in
  revisit?: string // a day (YYYY-MM-DD) the reader asked to see this note again
  color?: HighlightColor
}

const STORAGE_KEY = 'noesis:second-brain:v1'

function getStorage(): Store | null {
  return typeof window === 'undefined' ? null : store
}

function sortNotes(notes: BrainNote[]): BrainNote[] {
  return [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** The entries of a list that are notes, wherever the list came from. */
export function cleanNotes(value: unknown): BrainNote[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is BrainNote => {
    if (!item || typeof item !== 'object') return false
    const note = item as Record<string, unknown>
    return typeof note.id === 'string' && typeof note.body === 'string' && typeof note.createdAt === 'string'
  })
}

export function readLocalNotes(): BrainNote[] {
  const storage = getStorage()
  if (!storage) return []
  try {
    const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? '[]') as unknown
    return sortNotes(cleanNotes(parsed))
  } catch {
    return []
  }
}

// Noesis Notes keeps whole notebooks here, so the device holds many notes (well within browser storage).
export const NOTES_LIMIT = 2_000

/** What the person wrote or chose, without the bookkeeping. Two copies that agree on this are the same note. */
const words = (note: BrainNote) =>
  JSON.stringify([
    note.kind,
    note.title || 'Quick note',
    note.body,
    note.source || 'Noesis',
    note.quote ?? '',
    note.notebook ?? '',
    note.revisit ?? '',
    note.color ?? '',
    note.chapter ?? '',
    note.page ?? '',
    note.tags ?? [],
  ])
export const sameNote = (a: BrainNote, b: BrainNote): boolean => words(a) === words(b)

export const NOTES_FULL = 'noesis-notes-full'

/**
 * Keeps the list on this device, and an earlier version of every note whose words it changes. False when the device
 * has no room: nothing is changed then, and nothing is dropped to make room.
 */
export function writeLocalNotes(notes: BrainNote[], reason: VersionReason = 'edit'): boolean {
  const before = new Map(readLocalNotes().map((note) => [note.id, note]))
  try {
    getStorage()?.setItem(STORAGE_KEY, JSON.stringify(sortNotes(notes).slice(0, NOTES_LIMIT)))
  } catch {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(NOTES_FULL))
    return false
  }
  for (const note of notes) {
    const old = before.get(note.id)
    if (old && !sameNote(old, note)) void recordVersion(old, reason)
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(NOTES_CHANGED))
  return true
}

export const NOTES_CHANGED = 'noesis-notes-changed'
// Another tab or app (Noesis and Noesis Notes share these notes) changed them.
export function onNotesChanged(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const storage = (event: StorageEvent) => {
    if (event.key === profileKey(STORAGE_KEY)) listener()
  }
  window.addEventListener(NOTES_CHANGED, listener)
  window.addEventListener('storage', storage)
  return () => {
    window.removeEventListener(NOTES_CHANGED, listener)
    window.removeEventListener('storage', storage)
  }
}

/**
 * Supabase for the account this page belongs to, or null. A guest's notes stay on the device: no session is made for
 * them, and a session that is anonymous or someone else's is never used.
 */
async function accountClient(): Promise<{ client: SupabaseClient; userId: string } | null> {
  try {
    const client = getAuthClient()
    const user = (await client.auth.getSession()).data.session?.user
    return user && !isAnonymousUser(user) && ownsPage(user.id) ? { client, userId: user.id } : null
  } catch {
    return null
  }
}

function fromRemote(row: Record<string, unknown>): BrainNote {
  const rawContent = typeof row.content === 'string' ? row.content : ''
  let saved: Partial<BrainNote> = {}
  try {
    const parsed = JSON.parse(rawContent) as unknown
    if (parsed && typeof parsed === 'object' && (parsed as { __noesisBrainNote?: unknown }).__noesisBrainNote === 1)
      saved = parsed as Partial<BrainNote>
  } catch {
    // Older notes stored plain text in content.
  }
  const rawKind = row.kind ?? saved.kind
  const kind: BrainNoteKind =
    rawKind === 'highlight' || rawKind === 'idea' || rawKind === 'question' || rawKind === 'connection'
      ? rawKind
      : 'note'
  return {
    id: String(row.id),
    kind,
    title: typeof saved.title === 'string' ? saved.title : String(row.title ?? 'Quick note'),
    body: String(row.notes ?? saved.body ?? (rawContent.startsWith('{') ? '' : rawContent)),
    source: String(row.source_url ?? saved.source ?? 'Noesis'),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updated: typeof saved.updated === 'string' ? saved.updated : undefined,
    synced: true,
    rev: typeof row.updated_at === 'string' ? row.updated_at : undefined,
    conflictOf: typeof saved.conflictOf === 'string' ? saved.conflictOf : undefined,
    bookId: typeof saved.bookId === 'string' ? saved.bookId : undefined,
    bookTitle: typeof saved.bookTitle === 'string' ? saved.bookTitle : undefined,
    author: typeof saved.author === 'string' ? saved.author : undefined,
    chapter: typeof saved.chapter === 'string' ? saved.chapter : undefined,
    chapterIndex: typeof saved.chapterIndex === 'number' ? saved.chapterIndex : undefined,
    page: typeof saved.page === 'number' ? saved.page : undefined,
    href: typeof saved.href === 'string' ? saved.href : undefined,
    cfi: typeof saved.cfi === 'string' ? saved.cfi : undefined,
    tags: Array.isArray(saved.tags) ? saved.tags.filter((tag): tag is string => typeof tag === 'string') : undefined,
    quote: typeof saved.quote === 'string' ? saved.quote : undefined,
    notebook: typeof saved.notebook === 'string' ? saved.notebook : undefined,
    revisit: typeof saved.revisit === 'string' ? saved.revisit : undefined,
    color: HIGHLIGHT_COLORS.some((item) => item.id === saved.color) ? saved.color : undefined,
  }
}

const COLUMNS = 'id, kind, title, notes, content, source_url, created_at, updated_at'

async function readRows(client: SupabaseClient): Promise<Record<string, unknown>[] | null> {
  // The server hands back at most a thousand rows at a time.
  const rows: Record<string, unknown>[] = []
  for (let from = 0; from < NOTES_LIMIT; from += 1_000) {
    const result = await client
      .from('knowledge_items')
      .select(COLUMNS)
      .in('kind', ['note', 'highlight', 'idea', 'question', 'connection'])
      .order('created_at', { ascending: false })
      .range(from, from + 999)
    if (result.error || !result.data) return from === 0 ? null : rows
    rows.push(...(result.data as Record<string, unknown>[]))
    if (result.data.length < 1_000) break
  }
  return rows
}

const GUEST_COPY = 'noesis:guest-online-copy:v1'

/**
 * Earlier versions gave every guest an anonymous session and kept a copy of their notes online. Those are brought
 * back to the device once, as ordinary local notes, and nothing is sent any more. The online copy is deleted when the
 * guest asks (Settings, Privacy).
 */
export async function recoverGuestNotes(local: BrainNote[]): Promise<BrainNote[]> {
  if (activeProfile() !== GUEST || store.getItem(GUEST_COPY)) return local
  try {
    const client = getAuthClient()
    const user = (await client.auth.getSession()).data.session?.user
    if (!user || !isAnonymousUser(user)) return local
    const rows = await readRows(client)
    if (!rows) return local
    const known = new Set(local.map((note) => note.id))
    const missing = rows.map(fromRemote).filter((note) => !known.has(note.id))
    const all = sortNotes([...local, ...missing]).map((note) => ({ ...note, synced: undefined, rev: undefined }))
    if (rows.length) writeLocalNotes(all)
    store.setItem(GUEST_COPY, rows.length ? 'kept' : 'none')
    return all
  } catch {
    return local
  }
}

/** Whether an earlier version left a guest's notes online. */
export const hasGuestCopy = () => activeProfile() === GUEST && store.getItem(GUEST_COPY) === 'kept'

/** Deletes that online copy with the guest's own session, then ends the session. The notes here stay. */
export async function deleteGuestCopy(): Promise<void> {
  const client = getAuthClient()
  const user = (await client.auth.getSession()).data.session?.user
  if (!user || !isAnonymousUser(user) || activeProfile() !== GUEST) throw new Error('The online copy is not reachable.')
  await deleteAccount()
  store.setItem(GUEST_COPY, 'none')
}

// ---------- Saving: here first, then the account ----------

const freshId = () => `local-${crypto.randomUUID()}`
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const isRemote = (note: BrainNote) => Boolean(note.synced || note.rev) || UUID.test(note.id)

// A note gets its permanent id when the account first has it. Whoever still holds the old one asks here.
const renamed = new Map<string, string>()
export const noteIdNow = (id: string): string => renamed.get(id) ?? id
/** The note with this id among `all`, also when another tab sent it and it lost its `local-` (see `insertNote`). */
function noteIn(all: BrainNote[], id: string): BrainNote | undefined {
  const now = noteIdNow(id)
  const known = all.find((note) => note.id === now)
  return known ?? (now.startsWith('local-') ? all.find((note) => note.id === now.slice(6)) : undefined)
}
export const findNote = (id: string): BrainNote | undefined => noteIn(readLocalNotes(), id)

const NOTE_CONFLICT = 'noesis-note-conflict'
/** Another device changed a note while this one did. `id` keeps the other text; `copyId` has this device's. */
export type NoteConflict = { id: string; copyId: string }
export function onNoteConflict(listener: (conflict: NoteConflict) => void): () => void {
  const hear = (event: Event) => listener((event as CustomEvent<NoteConflict>).detail)
  window.addEventListener(NOTE_CONFLICT, hear)
  return () => window.removeEventListener(NOTE_CONFLICT, hear)
}

const tellConflict = (detail: NoteConflict) =>
  typeof window !== 'undefined' && window.dispatchEvent(new CustomEvent<NoteConflict>(NOTE_CONFLICT, { detail }))

const conflictCopy = (note: BrainNote): BrainNote => ({
  ...note,
  id: freshId(),
  title: `${note.title || 'Quick note'} (conflicting copy)`,
  conflictOf: note.id,
  synced: undefined,
  rev: undefined,
})

export type Kept = { note: BrainNote; conflict?: BrainNote; saved: boolean }

/**
 * Keeps a note on this device, at once. `base` is the note as it was when the edit began: when it has changed since
 * (another tab, or a sync), that text stays and this one is kept beside it as a copy.
 */
export function keepNote(note: BrainNote, base?: BrainNote): Kept {
  const all = readLocalNotes()
  const stored = noteIn(all, note.id)
  const id = stored?.id ?? noteIdNow(note.id)
  if (stored && base && !sameNote(stored, base) && !sameNote(stored, note)) {
    const copy = conflictCopy({ ...note, id })
    const saved = writeLocalNotes([copy, ...all])
    if (saved) tellConflict({ id, copyId: copy.id })
    return { note: copy, conflict: stored, saved }
  }
  const next: BrainNote = {
    ...note,
    // Deleted somewhere while it was being edited: the words are kept, as a new note.
    id: base && !stored ? freshId() : id,
    rev: stored ? stored.rev : base ? undefined : note.rev,
    synced: undefined,
  }
  return { note: next, saved: writeLocalNotes([next, ...all.filter((item) => item.id !== id)]) }
}

// Everything sent to the account goes one at a time, across tabs too, so no two changes to a note cross on the way.
let turn: Promise<unknown> = Promise.resolve()
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const job = turn.then(() => oneAtATime('noesis-sync-notes', work))
  turn = job.catch(() => undefined)
  return job
}

const sending = new Set<string>()
export const isSending = (id: string) => sending.has(noteIdNow(id))
const tellChanged = () => typeof window !== 'undefined' && window.dispatchEvent(new Event(NOTES_CHANGED))

type Account = { client: SupabaseClient; userId: string }
const rowOf = (note: BrainNote) => ({
  kind: note.kind,
  title: note.title || 'Quick note',
  source_url: note.source || null,
  notes: note.body,
  content: JSON.stringify({ __noesisBrainNote: 1, ...note, synced: undefined, rev: undefined }),
})

/** The account has `sent`. If it was edited again meanwhile, the newer words stay and go up next. */
async function settle(account: Account, sent: BrainNote, row: Record<string, unknown>): Promise<void> {
  const saved = fromRemote(row)
  const all = readLocalNotes()
  const now = all.find((note) => note.id === sent.id)
  if (!now) {
    // Deleted here while it was on its way.
    markDeleted('note', saved.id)
    await account.client.from('knowledge_items').delete().eq('id', saved.id)
    return
  }
  const next = sameNote(now, sent) ? saved : { ...now, id: saved.id, rev: saved.rev, synced: undefined }
  if (saved.id !== sent.id) {
    renamed.set(sent.id, saved.id)
    for (const [old, to] of renamed) if (to === sent.id) renamed.set(old, saved.id)
    moveDraft(sent.id, saved.id)
    void moveHistory(sent.id, saved.id)
  }
  writeLocalNotes([next, ...all.filter((note) => note.id !== sent.id && note.id !== saved.id)])
}

async function insertNote(account: Account, note: BrainNote): Promise<void> {
  // The id is chosen here, so sending the same note twice (an answer lost on the way) cannot make two of it.
  const id = note.id.replace(/^local-/, '')
  const result = await account.client
    .from('knowledge_items')
    .insert({ 
      ...(UUID.test(id) ? { id } : {}),
      ...(Number.isNaN(Date.parse(note.createdAt)) ? {} : { created_at: note.createdAt }),
      user_id: account.userId,
      status: 'ready',
      ...rowOf(note),
    })
    .select(COLUMNS)
    .single()
  if (result.data && !result.error) return settle(account, note, result.data as Record<string, unknown>)
  if (result.error?.code !== '23505') return
  const row = await account.client.from('knowledge_items').select(COLUMNS).eq('id', id).maybeSingle()
  if (row.error || !row.data) return
  await updateRow(account, note, fromRemote(row.data as Record<string, unknown>))
}

/** Writes `note` over exactly the version `over`. Returns false when the account no longer holds that version. */
async function updateRow(account: Account, note: BrainNote, over: { id: string; rev?: string }): Promise<boolean> {
  const change = account.client.from('knowledge_items').update(rowOf(note)).eq('id', over.id)
  const result = await (over.rev ? change.eq('updated_at', over.rev) : change).select(COLUMNS).maybeSingle()
  if (result.error) return true // Not reached: it stays waiting.
  if (!result.data) return false
  await settle(account, note, result.data as Record<string, unknown>)
  return true
}

async function sendOne(account: Account, note: BrainNote): Promise<void> {
  if (!isRemote(note)) return insertNote(account, note)
  if (note.rev && (await updateRow(account, note, { id: note.id, rev: note.rev }))) return
  const row = await account.client.from('knowledge_items').select(COLUMNS).eq('id', note.id).maybeSingle()
  if (row.error) return
  if (!row.data) {
    // Not in the account (deleted elsewhere, or from a backup), but changed here: kept, as a new note.
    const again = { ...note, id: freshId(), rev: undefined, synced: undefined }
    const rest = readLocalNotes().filter((item) => item.id !== note.id)
    if (!writeLocalNotes([again, ...rest])) return
    renamed.set(note.id, again.id)
    moveDraft(note.id, again.id)
    void moveHistory(note.id, again.id)
    return insertNote(account, again)
  }
  const other = fromRemote(row.data as Record<string, unknown>)
  if (sameNote(other, note)) return settle(account, note, row.data as Record<string, unknown>)
  // Without a version to go by (kept by an older Noesis), the account's text only wins when it is the newer one.
  const older = (other.updated ?? other.createdAt) <= (note.updated ?? note.createdAt)
  if (!note.rev && older) return void (await updateRow(account, note, other))
  const copy = conflictCopy(note)
  const rest = readLocalNotes().filter((item) => item.id !== note.id)
  if (!writeLocalNotes([copy, other, ...rest], 'sync')) return
  tellConflict({ id: note.id, copyId: copy.id })
  await insertNote(account, copy)
}

async function send(account: Account, note: BrainNote): Promise<void> {
  sending.add(note.id)
  tellChanged()
  try {
    await sendOne(account, note)
  } catch {
    // Offline or interrupted: it stays on the device and waits for the next sync.
  } finally {
    sending.delete(note.id)
    tellChanged()
  }
}

/** Sends one kept note to the account. 'local' means it is only here, for now or because nobody is signed in. */
export function sendNote(id: string): Promise<'remote' | 'local'> {
  return inTurn(async () => {
    const account = await accountClient()
    const note = account ? findNote(id) : undefined
    if (account && note && !note.synced) await send(account, note)
    return account && findNote(id)?.synced ? 'remote' : 'local'
  })
}

export const persistNote = (note: BrainNote): Promise<'remote' | 'local'> => {
  const kept = keepNote(note)
  return kept.saved ? sendNote(kept.note.id) : Promise.resolve('local')
}
/** Saves an edit to a note. */
export const updateNote = persistNote

/** Brings the account's notes here. What waits to be sent stays as it is on this device. */
async function takeRemote(account: Account): Promise<BrainNote[]> {
  const rows = await readRows(account.client)
  if (!rows) return readLocalNotes()
  const gone = readTombstones()
  const remote: BrainNote[] = []
  for (const row of rows) {
    const note = fromRemote(row)
    // Deleted here while offline: the account still has to hear of it.
    if (gone[tombstoneKey('note', note.id)]?.deleted)
      await account.client.from('knowledge_items').delete().eq('id', note.id)
    else remote.push(note)
  }
  const waiting = readLocalNotes().filter((note) => !note.synced)
  const held = new Set(waiting.map((note) => note.id))
  writeLocalNotes([...waiting, ...remote.filter((note) => !held.has(note.id))], 'sync')
  const now = readLocalNotes()
  void pruneHistory(now.map((note) => note.id))
  return now
}

/** Sends what waits, then takes what is new. For a guest nothing is sent (`recoverGuestNotes`). */
export async function syncPendingNotes(notes: BrainNote[]): Promise<BrainNote[]> {
  return inTurn(async () => {
    const account = await accountClient()
    if (!account) return sortNotes(await recoverGuestNotes(notes))
    for (const { id, synced } of readLocalNotes()) {
      const note = synced ? undefined : findNote(id)
      if (note && !note.synced) await send(account, note)
    }
    return takeRemote(account)
  }).catch(() => readLocalNotes())
}

/**
 * Two lists of notes from one person's devices, by way of their cloud storage. A note waiting to go to the account is
 * left alone (the account notices when both changed); otherwise the newer words stay.
 */
export function mergeNoteLists(local: BrainNote[], remote: BrainNote[]): BrainNote[] {
  const merged = new Map(local.map((note) => [note.id, note]))
  const time = (note: BrainNote) => Date.parse(note.updated ?? note.createdAt) || 0
  const ids = new Set([...local, ...remote].map((note) => note.id))
  for (const note of remote) {
    // The same note from before it had its permanent id.
    if (note.id.startsWith('local-') && ids.has(note.id.slice(6))) continue
    const mine = merged.get(note.id)
    if (!mine || (mine.synced && !sameNote(mine, note) && time(note) > time(mine))) merged.set(note.id, note)
  }
  return sortNotes([...merged.values()])
}

/** Joins what a cloud sync brought to the notes kept now, which may have changed while it ran. */
export function takeCloudNotes(remote: BrainNote[]): void {
  const now = readLocalNotes()
  const next = applyTombstones('note', mergeNoteLists(now, remote), readTombstones())
  if (JSON.stringify(next) !== JSON.stringify(now)) writeLocalNotes(next, 'sync')
}

export async function deleteNote(id: string): Promise<void> {
  const note = findNote(id)
  const now = note?.id ?? noteIdNow(id)
  if (note) markDeleted('note', now)
  writeLocalNotes(readLocalNotes().filter((item) => item.id !== now))
  if (note ? !isRemote(note) : now.startsWith('local-')) return
  await inTurn(async () => {
    const account = await accountClient()
    // A failure is made good at the next sync, from the record of what was deleted (tombstones.ts).
    if (account) await account.client.from('knowledge_items').delete().eq('id', now)
  }).catch(() => undefined)
}
