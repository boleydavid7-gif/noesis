// Where each book's file is, and moving it: on this device, online only, or always kept here. Says what the storage
// says (`filesHere`) and what is under way (`fileMoves`), never what a record from an earlier sync claims.
//
// Only the file moves. Reading progress, bookmarks, highlights, notes and the text used for search are kept apart
// from it and stay as they are.

import { useEffect, useSyncExternalStore } from 'react'
import { fetchBookFile, onlineCopies } from './bookFiles'
import { cloudLabel } from './cloudFind'
import { cloudConnectionUsable, freshCloudConnection, readCloudConnections } from './cloudProviders'
import { inConnectedCloud, markUploaded, uploadBook } from './cloudSync'
import { fileMoves, forgetFailure, moveFile, onFileMoves, type Moving } from './fileMoves'
import { filesHere, loadEpubFile, onFilesChanged, readLibraryBooks, releaseBookFile, type LibraryBook } from './library'
import { store } from './profile'

export type FileState = 'offline' | 'always' | 'online' | 'syncing' | 'failed' | 'missing'
export type FileStatus = { state: FileState; label: string; detail: string }

/** The choice is for this device, so it is not among the preferences that travel. */
const KEEP_KEY = 'noesis:keep-offline:v1'

export const hasFile = (book: LibraryBook) => book.format === 'epub' || book.format === 'pdf'

function readKept(): Set<string> {
  try {
    const value = JSON.parse(store.getItem(KEEP_KEY) ?? '[]') as unknown
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

export type Files = {
  /** Null until this device's storage has been read, or when it cannot be. */
  here: ReadonlySet<string> | null
  kept: ReadonlySet<string>
  moves: ReadonlyMap<string, Moving>
}
let files: Files = { here: null, kept: new Set(), moves: new Map() }
const listeners = new Set<() => void>()
let watching = false
const tell = (change: Partial<Files>) => {
  files = { ...files, ...change }
  listeners.forEach((listener) => listener())
}
let looking = 0
export async function lookAtFiles(): Promise<void> {
  const turn = ++looking
  const here = await filesHere().catch(() => null)
  if (turn === looking) tell({ here })
}
function watch(listener: () => void): () => void {
  listeners.add(listener)
  if (!watching) {
    watching = true
    files = { ...files, kept: readKept(), moves: fileMoves() }
    onFilesChanged(() => void lookAtFiles())
    onFileMoves(() => tell({ moves: fileMoves() }))
    void lookAtFiles()
  }
  return () => listeners.delete(listener)
}
export const useFiles = (): Files => useSyncExternalStore(watch, () => files)

const DOING = { download: 'Downloading…', upload: 'Uploading…', check: 'Checking the online copy…' }

/** Null for a book without a file of its own (a link), and until the storage has been read. */
export function fileStatus(book: LibraryBook, { here, kept, moves }: Files): FileStatus | null {
  if (!hasFile(book) || !here) return null
  const move = moves.get(book.id)
  if (move && !move.failed) return { state: 'syncing', label: 'Syncing', detail: DOING[move.kind] }
  if (move?.failed) return { state: 'failed', label: 'Sync failed', detail: move.failed }
  if (here.has(book.id))
    return kept.has(book.id)
      ? { state: 'always', label: 'Always available offline', detail: 'Kept on this device.' }
      : { state: 'offline', label: 'Available offline', detail: 'On this device.' }
  const known = book.cloudAt || book.fromFolder || book.foundIn || inConnectedCloud(readCloudConnections(), book.id)
  return known
    ? { state: 'online', label: 'Online only', detail: 'Downloads when you open it.' }
    : {
        state: 'missing',
        label: 'Not on this device',
        detail: 'Open it on the device you added it from, or connect the storage it is in.',
      }
}

/** Fetches the file and makes sure it stayed: a book opens even when the device is too full to keep it. */
export async function downloadBook(book: LibraryBook): Promise<void> {
  await fetchBookFile(book)
  if (!(await filesHere()).has(book.id)) throw new Error('There is not enough space on this device to keep this book.')
}

function setKept(id: string, on: boolean): void {
  const kept = readKept()
  if (on) kept.add(id)
  else kept.delete(id)
  store.setItem(KEEP_KEY, JSON.stringify([...kept]))
  tell({ kept })
}

/** Always keep the book on this device: fetched now if it is not here, and again whenever it is found missing. */
export async function keepOffline(book: LibraryBook, on: boolean): Promise<void> {
  setKept(book.id, on)
  if (on && !(await filesHere()).has(book.id)) await downloadBook(book)
}

/** Fetches books that should be here and are not: a download the app closed on, or one that failed offline. */
export async function fetchKept(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return
  const here = await filesHere().catch(() => null)
  if (!here) return
  const kept = readKept()
  for (const book of readLibraryBooks())
    if (kept.has(book.id) && hasFile(book) && !here.has(book.id)) await fetchBookFile(book).catch(() => undefined)
}

export function useKeptBooks(): void {
  useEffect(() => {
    const go = () => void fetchKept()
    const timer = window.setTimeout(go, 4_000)
    window.addEventListener('online', go)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('online', go)
    }
  }, [])
}

export const clearFailure = (id: string) => void forgetFailure(id)

async function fingerprint(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export class CannotFreeError extends Error {}

/**
 * Takes the book's file off this device, only after the same file was read back from the person's own storage, byte
 * for byte. A book that is not there yet is uploaded first. Anything short of that proof leaves everything in place.
 */
export async function freeSpace(book: LibraryBook): Promise<{ from: string; bytes: number }> {
  const local = await loadEpubFile(book.id).catch(() => null)
  if (!local) throw new CannotFreeError('This book is not on this device.')
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new CannotFreeError('You are offline, so the online copy cannot be checked. Nothing was removed.')
  const mine = await fingerprint(local)
  // The site's own storage is not counted: older books there are on their way out of it.
  const proven = async (): Promise<{ from?: string; different: boolean; problems: unknown[] }> => {
    const problems: unknown[] = []
    let different = false
    for await (const { bytes, connection, noesisFolder } of onlineCopies(book, problems, false)) {
      if (!connection) continue
      if (bytes.byteLength === local.byteLength && (await fingerprint(bytes)) === mine) {
        if (noesisFolder) markUploaded(connection, book.id)
        return { from: cloudLabel(connection.provider), different, problems }
      }
      if (noesisFolder) different = true
    }
    return { different, problems }
  }
  const from = await moveFile(book.id, 'check', async () => {
    const first = await proven()
    if (first.from) return first.from
    const connections = readCloudConnections()
    const usable = connections.find(cloudConnectionUsable)
    if (!usable)
      throw new CannotFreeError(
        connections.length
          ? 'Your cloud connection has expired. Reconnect it in Settings, Sync. Nothing was removed.'
          : 'Connect cloud storage in Settings, Sync first. This is the only copy, so nothing was removed.',
      )
    if (first.problems.length)
      throw new CannotFreeError('The online copy could not be checked. Nothing was removed. Try again.')
    if (first.different) throw new CannotFreeError('The online copy is not the same file, so this one was kept.')
    await uploadBook(await freshCloudConnection(usable), book, local)
    const second = await proven()
    if (!second.from) throw new CannotFreeError('The upload could not be verified. Nothing was removed. Try again.')
    return second.from
  }).catch((reason) => {
    // Nothing is out of step after a refusal, so the book does not stay marked as failed.
    forgetFailure(book.id)
    throw reason instanceof CannotFreeError
      ? reason
      : new CannotFreeError('The online copy could not be checked. Nothing was removed. Try again.')
  })
  // The file may have been replaced while the copy was checked.
  const now = await loadEpubFile(book.id).catch(() => null)
  if (!now || (await fingerprint(now)) !== mine)
    throw new CannotFreeError('The book changed while it was being checked. Nothing was removed.')
  setKept(book.id, false)
  await releaseBookFile(book.id)
  return { from, bytes: local.byteLength }
}

export const sizeText = (bytes: number): string =>
  bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1_000))} KB`
