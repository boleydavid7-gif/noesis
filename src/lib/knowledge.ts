import { GUEST, activeProfile, ownsPage, profileKey, store, type Store } from './profile'
import type { SupabaseClient } from '@supabase/supabase-js'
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

export function writeLocalNotes(notes: BrainNote[]): void {
  try {
    getStorage()?.setItem(STORAGE_KEY, JSON.stringify(sortNotes(notes).slice(0, NOTES_LIMIT)))
  } catch {
    // Storage is full: keep the newest half rather than losing the change entirely.
    getStorage()?.setItem(STORAGE_KEY, JSON.stringify(sortNotes(notes).slice(0, NOTES_LIMIT / 2)))
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(NOTES_CHANGED))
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
    title: String(row.title ?? saved.title ?? 'Quick note'),
    body: String(row.notes ?? saved.body ?? (rawContent.startsWith('{') ? '' : rawContent)),
    source: String(row.source_url ?? saved.source ?? 'Noesis'),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    synced: true,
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

async function readRows(client: SupabaseClient): Promise<Record<string, unknown>[] | null> {
  // The server hands back at most a thousand rows at a time.
  const rows: Record<string, unknown>[] = []
  for (let from = 0; from < NOTES_LIMIT; from += 1_000) {
    const result = await client
      .from('knowledge_items')
      .select('id, kind, title, notes, content, source_url, created_at')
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
    const all = sortNotes([...local, ...missing]).map((note) => ({ ...note, synced: undefined }))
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

export async function hydrateRemoteNotes(local: BrainNote[]): Promise<BrainNote[]> {
  const account = await accountClient()
  if (!account) return sortNotes(await recoverGuestNotes(local))
  const rows = await readRows(account.client)
  if (!rows) return sortNotes(local)

  const remote = rows.map((row) => fromRemote(row))
  const remoteIds = new Set(remote.map((note) => note.id))
  const pendingLocal = local.filter((note) => !note.synced && !remoteIds.has(note.id))
  const merged = sortNotes([...remote, ...pendingLocal])
  writeLocalNotes(merged)
  return merged
}

export async function persistNote(note: BrainNote): Promise<'remote' | 'local'> {
  const account = await accountClient()
  if (!account) {
    writeLocalNotes([note, ...readLocalNotes().filter((item) => item.id !== note.id)])
    return 'local'
  }
  const result = await account.client
    .from('knowledge_items')
    .insert({
      user_id: account.userId,
      kind: note.kind,
      title: note.title || 'Quick note',
      source_url: note.source || null,
      notes: note.body,
      content: JSON.stringify({ __noesisBrainNote: 1, ...note, synced: undefined }),
      status: 'ready',
    })
    .select('id, kind, title, notes, content, source_url, created_at')
    .single()

  if (result.error || !result.data) {
    writeLocalNotes([note, ...readLocalNotes().filter((item) => item.id !== note.id)])
    return 'local'
  }

  const saved = fromRemote(result.data as Record<string, unknown>)
  writeLocalNotes([saved, ...readLocalNotes().filter((item) => item.id !== note.id && item.id !== saved.id)])
  return 'remote'
}

export async function syncPendingNotes(notes: BrainNote[]): Promise<BrainNote[]> {
  if (!(await accountClient())) return hydrateRemoteNotes(notes)
  const pending = notes.filter((note) => !note.synced)
  for (const note of pending) await persistNote(note)
  return hydrateRemoteNotes(readLocalNotes())
}

const isRemoteId = (id: string) => !id.startsWith('local-')

// Saves an edit to a note. Notes that only exist on this device are just stored locally.
export async function updateNote(note: BrainNote): Promise<'remote' | 'local'> {
  writeLocalNotes([note, ...readLocalNotes().filter((item) => item.id !== note.id)])
  if (!isRemoteId(note.id)) return 'local'
  const account = await accountClient()
  if (!account) return 'local'
  const result = await account.client
    .from('knowledge_items')
    .update({
      kind: note.kind,
      title: note.title || 'Quick note',
      source_url: note.source || null,
      notes: note.body,
      content: JSON.stringify({ __noesisBrainNote: 1, ...note, synced: undefined }),
    })
    .eq('id', note.id)
  return result.error ? 'local' : 'remote'
}

export async function deleteNote(id: string): Promise<void> {
  writeLocalNotes(readLocalNotes().filter((item) => item.id !== id))
  if (!isRemoteId(id)) return
  const account = await accountClient()
  if (account) await account.client.from('knowledge_items').delete().eq('id', id)
}
