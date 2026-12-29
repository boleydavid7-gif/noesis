// Earlier versions of notes, kept on this device only (each profile has its own database). A version is written when a
// note's words change, whoever changed them: the person, another device's sync, a merge or a restored backup.

import type { BrainNote } from './knowledge'
import { profileDatabase } from './profile'

export type VersionReason = 'edit' | 'sync' | 'restore'
export type NoteVersion = { key: number; noteId: string; at: string; reason: VersionReason; note: BrainNote }

export const HISTORY_DB = 'noesis-note-history'
const STORE = 'versions'
export const VERSIONS_KEPT = 40
/** While someone is writing, one version is kept for this long, rather than one for every pause. */
export const EDIT_SPACING_MS = 5 * 60_000

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(profileDatabase(HISTORY_DB), 1)
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: 'key', autoIncrement: true }).createIndex('note', 'noteId')
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error ?? new Error('Could not open note history.'))
  })
}

/** Runs `work` in one transaction and resolves with what it `give`s once everything is on disk. */
async function within<T>(
  mode: IDBTransactionMode,
  work: (versions: IDBObjectStore, give: (value: T) => void) => void,
): Promise<T | undefined> {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      let value: T | undefined
      transaction.oncomplete = () => resolve(value)
      transaction.onerror = transaction.onabort = () => reject(transaction.error ?? new Error('Could not use note history.'))
      work(transaction.objectStore(STORE), (given) => {
        value = given
      })
    })
  } finally {
    db.close()
  }
}

// One after another, so two quick saves never both think the last version is old.
let line: Promise<unknown> = Promise.resolve()
function next<T>(work: () => Promise<T>, otherwise: T): Promise<T> {
  const job = line.then(() => (typeof indexedDB === 'undefined' ? otherwise : work())).catch(() => otherwise)
  line = job
  return job
}

export function recordVersion(note: BrainNote, reason: VersionReason, now = new Date()): Promise<void> {
  return next(async () => {
    await within('readwrite', (versions) => {
      const found = versions.index('note').getAll(note.id)
      found.onsuccess = () => {
        const kept = found.result as NoteVersion[]
        const last = kept[kept.length - 1]
        if (reason === 'edit' && last && now.getTime() - Date.parse(last.at) < EDIT_SPACING_MS) return
        versions.add({ noteId: note.id, at: now.toISOString(), reason, note })
        for (const old of kept.slice(0, Math.max(0, kept.length + 1 - VERSIONS_KEPT))) versions.delete(old.key)
      }
    })
  }, undefined)
}

/** The versions of a note, newest first. */
export function listVersions(noteId: string): Promise<NoteVersion[]> {
  return next(async () => {
    const found = await within<NoteVersion[]>('readonly', (versions, give) => {
      const request = versions.index('note').getAll(noteId)
      request.onsuccess = () => give(request.result as NoteVersion[])
    })
    return (found ?? []).reverse()
  }, [])
}

/** A note got its permanent id: its history goes with it. */
export function moveHistory(from: string, to: string): Promise<void> {
  return next(async () => {
    await within('readwrite', (versions) => {
      const found = versions.index('note').getAll(from)
      found.onsuccess = () => {
        for (const version of found.result as NoteVersion[]) versions.put({ ...version, noteId: to })
      }
    })
  }, undefined)
}

/** Forgets the history of notes that no longer exist. Run on opening, so Undo after a delete still finds it. */
export function pruneHistory(noteIds: string[]): Promise<void> {
  const known = new Set(noteIds)
  return next(async () => {
    await within('readwrite', (versions) => {
      const walk = versions.index('note').openCursor()
      walk.onsuccess = () => {
        const cursor = walk.result
        if (!cursor) return
        if (!known.has((cursor.value as NoteVersion).noteId)) cursor.delete()
        cursor.continue()
      }
    })
  }, undefined)
}
