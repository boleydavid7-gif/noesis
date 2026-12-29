import { ownsPage, store } from './profile'
import { oneAtATime } from './device'
import { cleanBooks, loadEpubFile, readLibraryBooks, writeSyncedBooks, type LibraryBook } from './library'
import { cleanNotes, mergeNoteLists, type BrainNote } from './knowledge'
import { mergeById } from './merge'
import { moveFile } from './fileMoves'
import {
  applyTombstones,
  mergeTombstones,
  pruneTombstones,
  readTombstones,
  sanitizeTombstones,
  writeTombstones,
  type Tombstones,
} from './tombstones'
import { readCloudFile, writeCloudFile, type CloudConnection } from './cloudProviders'
import { mergeBundles, sanitizeBundle, type SyncBundle } from './syncData'

export type CloudSyncState = {
  books: LibraryBook[]
  notes: BrainNote[]
  paths: unknown[]
  bundle?: SyncBundle
}

type CloudManifest = CloudSyncState & {
  version: 2
  updatedAt: string
  tombstones?: Tombstones
  /** Whose library this is (`accountMark`). Folders written before this do not say. */
  account?: string
}

function text(value: ArrayBuffer): string {
  return new TextDecoder().decode(value)
}

function jsonBlob(value: unknown): Blob {
  return new Blob([JSON.stringify(value)], { type: 'application/json' })
}

function mergePaths(local: unknown[], remote: unknown[]): unknown[] {
  const localPaths = local.filter((item): item is { id: string; createdAt?: string } =>
    Boolean(item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'),
  )
  const remotePaths = remote.filter((item): item is { id: string; createdAt?: string } =>
    Boolean(item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string'),
  )
  return mergeById(localPaths, remotePaths)
}

async function readManifest(connection: CloudConnection): Promise<CloudManifest | null> {
  const bytes = await readCloudFile(connection, 'manifest.json')
  if (!bytes) return null
  try {
    const parsed = JSON.parse(text(bytes)) as Partial<CloudManifest>
    if (
      parsed.version !== 2 ||
      !Array.isArray(parsed.books) ||
      !Array.isArray(parsed.notes) ||
      !Array.isArray(parsed.paths)
    )
      return null
    return {
      version: 2,
      updatedAt: String(parsed.updatedAt ?? new Date(0).toISOString()),
      account: typeof parsed.account === 'string' ? parsed.account : undefined,
      books: cleanBooks(parsed.books),
      notes: cleanNotes(parsed.notes),
      paths: parsed.paths,
      bundle: sanitizeBundle(parsed.bundle),
      tombstones: sanitizeTombstones(parsed.tombstones),
    }
  } catch {
    return null
  }
}

const extensionFor = (book: LibraryBook) => (book.format === 'pdf' ? 'pdf' : 'epub')
const uploadedKey = (connection: CloudConnection) => `noesis:cloud-uploaded:${connection.provider}`

function readUploaded(connection: CloudConnection): Set<string> {
  try {
    return new Set(JSON.parse(store.getItem(uploadedKey(connection)) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

/** Notes that a book's file is in this cloud's Noesis folder, so it is not sent again. */
export function markUploaded(connection: CloudConnection, bookId: string): void {
  const uploaded = readUploaded(connection)
  uploaded.add(bookId)
  try {
    store.setItem(uploadedKey(connection), JSON.stringify([...uploaded]))
  } catch {
    // Without the note, the book is simply sent again next time.
  }
}

/** Whether a connected cloud already holds the book's file (sent from this device). */
export function inConnectedCloud(connections: CloudConnection[], bookId: string): boolean {
  return connections.some((connection) => readUploaded(connection).has(bookId))
}

export const cloudBookPath = (book: LibraryBook) => `books/${book.id}.${extensionFor(book)}`

/** The book's file from a connected cloud's Noesis folder, or null when it is not there. */
export async function downloadCloudBook(connection: CloudConnection, book: LibraryBook): Promise<ArrayBuffer | null> {
  if (book.format !== 'epub' && book.format !== 'pdf') return null
  return readCloudFile(connection, `books/${book.id}.${extensionFor(book)}`)
}

// Books travel to the cloud's Noesis folder once; files come back only when a book is opened (bookFiles.ts).
async function uploadLocalBooks(connection: CloudConnection, books: LibraryBook[]): Promise<void> {
  const uploaded = readUploaded(connection)
  for (const book of books.filter((item) => item.format === 'epub' || item.format === 'pdf')) {
    if (uploaded.has(book.id)) continue
    const bytes = await loadEpubFile(book.id).catch(() => null)
    if (!bytes) continue
    await moveFile(book.id, 'upload', () => uploadBook(connection, book, bytes))
  }
}

/** Sends one book's file to the cloud's Noesis folder. */
export async function uploadBook(connection: CloudConnection, book: LibraryBook, bytes: ArrayBuffer): Promise<void> {
  const contentType = book.format === 'pdf' ? 'application/pdf' : 'application/epub+zip'
  await writeCloudFile(connection, cloudBookPath(book), new Blob([bytes], { type: contentType }), contentType)
  markUploaded(connection, book.id)
}

const joinKey = (connection: CloudConnection) => `noesis:cloud-joined:${connection.provider}`
/** The person said that the other account's library in this storage is theirs too, and may be combined with this one. */
export const joinCloudLibrary = (connection: CloudConnection) => store.setItem(joinKey(connection), '1')

/** Says whose library a cloud folder holds, without naming the account. */
async function accountMark(userId: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`noesis-library:${userId}`))
  return [...new Uint8Array(digest).slice(0, 12)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** The connected folder holds another Noesis account's library: nothing is read from it or written to it. */
export class OtherLibraryError extends Error {
  constructor() {
    super('This storage already holds the library of another Noesis account, so nothing was synced.')
    this.name = 'OtherLibraryError'
  }
}

async function syncCloudStateHere(connection: CloudConnection, local: CloudSyncState): Promise<CloudSyncState> {
  if (!ownsPage(connection.ownerUserId)) throw new Error('Sign in to sync with your storage.')
  // React state can be briefly stale during auth transitions. Read the durable
  // local catalog as well so a sign-out/sign-in cycle can never replace a
  // library with an empty in-memory value.
  const durableLocalBooks = mergeById(readLibraryBooks(), local.books)
  const remote = await readManifest(connection)
  const mark = await accountMark(connection.ownerUserId!)
  if (remote && !store.getItem(joinKey(connection))) {
    // Folders from before the mark do not say whose they are. One with things in it, none of them here and none sent
    // from here, is treated as someone else's until the person says otherwise.
    const here = new Set([...durableLocalBooks, ...local.notes].map((item) => item.id))
    const theirs = [...remote.books, ...remote.notes]
    const strange =
      theirs.length > 0 &&
      readUploaded(connection).size === 0 &&
      here.size > 0 &&
      !theirs.some((item) => here.has(item.id))
    if (remote.account ? remote.account !== mark : strange) throw new OtherLibraryError()
  }
  const unfiltered: CloudSyncState = remote
    ? {
        books: mergeById(durableLocalBooks, remote.books),
        notes: mergeNoteLists(local.notes, remote.notes),
        paths: mergePaths(local.paths, remote.paths),
      }
    : { ...local, books: durableLocalBooks }
  // Deletions recorded on any device win over copies that device never saw.
  const tombstones = pruneTombstones(mergeTombstones(readTombstones(), remote?.tombstones ?? {}))
  const merged: CloudSyncState = {
    books: applyTombstones('book', unfiltered.books, tombstones),
    notes: applyTombstones('note', unfiltered.notes, tombstones),
    paths: applyTombstones('path', unfiltered.paths as Array<{ id: string }>, tombstones),
    bundle: local.bundle ? mergeBundles(local.bundle, remote?.bundle, tombstones) : remote?.bundle,
  }
  writeTombstones(tombstones)
  const manifest: CloudManifest = {
    version: 2,
    updatedAt: new Date().toISOString(),
    account: mark,
    ...merged,
    tombstones,
  }
  await writeCloudFile(connection, 'manifest.json', jsonBlob(manifest), 'application/json')
  await uploadLocalBooks(connection, merged.books)
  return { ...merged, books: writeSyncedBooks(merged.books) }
}

/** syncCloudState, one tab or window at a time (Web Locks), so two never write the same records at once. */
export function syncCloudState(connection: CloudConnection, local: CloudSyncState): Promise<CloudSyncState> {
  return oneAtATime('noesis-sync-cloud', () => syncCloudStateHere(connection, local))
}
