import { downloadAccountBook, indexDownloadedBook } from './accountLibrary'
import { downloadCloudBook } from './cloudSync'
import { downloadById, findInStorage } from './cloudFind'
import { readCloudConnections, seesFolders, type CloudConnection } from './cloudProviders'
import { moveFile } from './fileMoves'
import { loadEpubFile, readLibraryBooks, saveEpubFile, upsertLibraryBook, type LibraryBook } from './library'

export class BookNotFoundError extends Error {
  constructor() {
    super('Book not found. It is not on this device or in your connected cloud.')
  }
}
/** The book may well be online, but could not be fetched now; the message says what to do. */
export class BookUnavailableError extends Error {
  readonly reason: 'offline' | 'expired' | 'interrupted'
  constructor(reason: 'offline' | 'expired' | 'interrupted') {
    super(
      reason === 'offline'
        ? 'This book is online only. Connect to the internet to open it.'
        : reason === 'expired'
          ? 'Your cloud connection has expired. Reconnect it in Settings, Sync, then try again.'
          : 'The download was interrupted. Try again.',
    )
    this.reason = reason
  }
}

const isExpired = (reason: unknown) =>
  reason instanceof Error && /expired|connect again|reconnect|\(40[13]\)/i.test(reason.message)

export type Copy = { bytes: ArrayBuffer; connection?: CloudConnection; noesisFolder?: boolean }

/**
 * Every copy of the book that can be fetched, one by one: the account's storage (older books only), each connected
 * cloud's Noesis folder, then anywhere in the person's own storage. `problems` gets what kept a place from answering.
 */
export async function* onlineCopies(book: LibraryBook, problems: unknown[], account = true): AsyncGenerator<Copy> {
  if (account) {
    const bytes = await downloadAccountBook(book).catch((reason) => void problems.push(reason))
    if (bytes) yield { bytes }
  }
  const connections = readCloudConnections()
  for (const connection of connections) {
    // An expired or unreachable cloud is skipped; the next one may have it.
    const bytes = await downloadCloudBook(connection, book).catch((reason) => void problems.push(reason))
    if (bytes) yield { bytes, connection, noesisFolder: true }
  }
  if (!book.fileName) return
  // Where it was found before, else by its file name and size.
  const readers = connections.filter(seesFolders)
  const first = book.foundIn ? readers.filter((connection) => connection.provider === book.foundIn!.provider) : []
  for (const connection of [...first, ...readers.filter((each) => !first.includes(each))]) {
    try {
      const known = book.foundIn?.provider === connection.provider
      const place = known
        ? { id: book.foundIn!.id }
        : await findInStorage(connection, book.fileName, book.fileSize)
      if (!place) continue
      const bytes = await downloadById(connection, place)
      if (book.fileSize && bytes.byteLength !== book.fileSize && !known) continue
      if (!known) {
        const current = readLibraryBooks().find((item) => item.id === book.id) ?? book
        upsertLibraryBook({ ...current, foundIn: { provider: connection.provider, id: place.id } })
      }
      yield { bytes, connection }
    } catch (reason) {
      problems.push(reason)
    }
  }
}

/** A half-arrived or wrong file is never kept. */
async function checkFile(book: LibraryBook, bytes: ArrayBuffer): Promise<void> {
  if (book.format === 'epub') await (await import('./safeZip')).checkArchive(bytes)
  else if (book.format === 'pdf' && !new TextDecoder('latin1').decode(bytes.slice(0, 1024)).includes('%PDF-'))
    throw new Error('The online copy is damaged and was not saved.')
}

const under = new Map<string, Promise<ArrayBuffer>>()

/** Fetches the book's file from the cloud and keeps it on this device. */
export function fetchBookFile(book: LibraryBook): Promise<ArrayBuffer> {
  const running = under.get(book.id)
  if (running) return running
  const job = moveFile(book.id, 'download', async () => {
    const problems: unknown[] = []
    let damaged: unknown
    for await (const { bytes } of onlineCopies(book, problems)) {
      try {
        await checkFile(book, bytes)
      } catch (reason) {
        damaged = reason
        continue
      }
      await saveEpubFile(book.id, bytes).catch(() => undefined)
      void indexDownloadedBook(book, bytes)
      return bytes
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new BookUnavailableError('offline')
    if (damaged) throw damaged
    if (problems.some(isExpired)) throw new BookUnavailableError('expired')
    if (problems.length) throw new BookUnavailableError('interrupted')
    throw new BookNotFoundError()
  }).finally(() => under.delete(book.id))
  under.set(book.id, job)
  return job
}

/**
 * The book's file: from this device if it is here, otherwise fetched from the cloud and kept for next time.
 * Throws BookNotFoundError when it is in neither place, BookUnavailableError when it could not be fetched now.
 */
export async function openBookFile(book: LibraryBook): Promise<ArrayBuffer> {
  return (await loadEpubFile(book.id).catch(() => null)) ?? fetchBookFile(book)
}
