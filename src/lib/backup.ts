// A backup file: a ZIP with the library, notes, rabbit holes, cards and calendar, and the book files on this device.
// Every part is listed with its size and SHA-256, and all of it is checked before anything is restored. Restoring
// adds to what is here and replaces an item only with a newer copy of it; nothing is removed.

import JSZip from 'jszip'
import { cleanBooks, loadEpubFile, saveEpubFile, type LibraryBook } from './library'
import { cleanNotes, type BrainNote } from './knowledge'
import { BACKUP_LIMITS, UnsafeFileError, checkArchive, openZip, readPart } from './safeZip'
import { isLocked, lockFile, unlockFile } from './lockedFile'
import { sanitizeBundle, type SyncBundle } from './syncData'

export { isLocked }

type Listed = { size: number; sha256: string }
export type BackupPayload = {
  version: 1 | 2
  createdAt: string
  books: LibraryBook[]
  notes: BrainNote[]
  paths: Array<{ id: string }>
  bundle?: SyncBundle
}
type Manifest = Omit<BackupPayload, 'version'> & { version: 2; files: Record<string, Listed> }

async function sha256(data: Uint8Array | ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data as BufferSource)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export type MadeBackup = { blob: Blob; books: number; files: number }

/** Makes the backup, locked when a passphrase is given. `files` is how many books have their file inside. */
export async function createBackup(
  data: { books: LibraryBook[]; notes: BrainNote[]; paths: unknown[]; bundle?: SyncBundle },
  passphrase?: string,
): Promise<MadeBackup> {
  const zip = new JSZip()
  const files: Record<string, Listed> = {}
  for (const book of data.books) {
    if (book.format !== 'epub' && book.format !== 'pdf') continue
    const bytes = await loadEpubFile(book.id).catch(() => null)
    if (!bytes) continue
    const path = `books/${encodeURIComponent(book.id)}.${book.format}`
    files[path] = { size: bytes.byteLength, sha256: await sha256(bytes) }
    // Books are compressed already; doing it again only costs time.
    zip.file(path, bytes, { compression: 'STORE' })
  }
  const manifest: Manifest = {
    version: 2,
    createdAt: new Date().toISOString(),
    books: data.books,
    notes: data.notes,
    paths: data.paths as Array<{ id: string }>,
    bundle: data.bundle,
    files,
  }
  const text = JSON.stringify(manifest)
  zip.file('manifest.json', text)
  zip.file('manifest.sha256', await sha256(new TextEncoder().encode(text)))
  const plain = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
  return {
    blob: passphrase ? await lockFile(plain, passphrase) : new Blob([plain], { type: 'application/zip' }),
    books: data.books.length,
    files: Object.keys(files).length,
  }
}

const DAMAGED = 'This backup is damaged, so nothing was restored.'

export type OpenedBackup = {
  payload: BackupPayload
  /** Puts the backup's book files on this device, for books that have none here. Call after the check has passed. */
  saveFiles: () => Promise<number>
}

/** Opens and checks the whole backup. Nothing on the device changes until `saveFiles`. */
export async function openBackup(file: Blob, passphrase = ''): Promise<OpenedBackup> {
  const data = (await isLocked(file)) ? await unlockFile(file, passphrase) : file
  const zip = await openZip(data, BACKUP_LIMITS)
  const entry = zip.file('manifest.json')
  if (!entry) throw new Error('This is not a Noesis backup file.')
  const raw = await readPart(entry, 300_000_000)
  let parsed: Partial<Manifest>
  try {
    parsed = JSON.parse(new TextDecoder().decode(raw)) as Partial<Manifest>
  } catch {
    throw new Error(DAMAGED)
  }
  const version = parsed.version as unknown
  if (
    (version !== 1 && version !== 2) ||
    !Array.isArray(parsed.books) ||
    !Array.isArray(parsed.notes) ||
    !Array.isArray(parsed.paths)
  )
    throw new Error('This backup was made by a version of Noesis this one cannot read.')
  const books = cleanBooks(parsed.books)
  const parts: Array<{ book: LibraryBook; path: string }> = []
  if (version === 2) {
    const sum = zip.file('manifest.sha256')
    if (!sum || new TextDecoder().decode(await readPart(sum, 100)) !== (await sha256(raw))) throw new Error(DAMAGED)
    const listed = Object.entries(parsed.files ?? {})
    for (const [path, expected] of listed) {
      const part = zip.file(path)
      if (!part) throw new Error(DAMAGED)
      const bytes = await readPart(part, BACKUP_LIMITS.entry)
      if (bytes.length !== expected?.size || (await sha256(bytes)) !== expected.sha256) throw new Error(DAMAGED)
    }
    for (const book of books) {
      const path = `books/${encodeURIComponent(book.id)}.${book.format}`
      if (listed.some(([name]) => name === path)) parts.push({ book, path })
    }
  } else {
    // The first version listed nothing; the ZIP's own checks are all there is.
    for (const book of books) if (zip.file(`books/${book.id}.epub`)) parts.push({ book, path: `books/${book.id}.epub` })
  }
  return {
    payload: {
      version: version as 1 | 2,
      createdAt: String(parsed.createdAt ?? ''),
      books,
      notes: cleanNotes(parsed.notes),
      paths: (parsed.paths as unknown[]).filter(
        (path): path is { id: string } => typeof (path as { id?: unknown } | null)?.id === 'string',
      ),
      bundle: sanitizeBundle(parsed.bundle),
    },
    saveFiles: async () => {
      let saved = 0
      for (const { book, path } of parts) {
        if (await loadEpubFile(book.id).catch(() => null)) continue
        const bytes = await readPart(zip.file(path)!, BACKUP_LIMITS.entry)
        const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
        try {
          if (book.format === 'epub') await checkArchive(copy)
        } catch (reason) {
          // One unsafe book does not hold back the rest; it stays in the list without its file.
          if (reason instanceof UnsafeFileError || reason instanceof Error) continue
        }
        await saveEpubFile(book.id, copy)
        saved += 1
      }
      return saved
    },
  }
}

export function saveBackupFile({ blob }: MadeBackup, locked: boolean): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `noesis-backup-${new Date().toISOString().slice(0, 10)}.${locked ? 'noesis' : 'zip'}`
  link.click()
  // Safari reads the address after the click has returned.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
