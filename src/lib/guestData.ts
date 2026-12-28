// What was read and written on this device without an account, and adding it to one. It happens only when the person
// says so: signing in by itself moves nothing. The guest's copy stays where it is.

import { mergeById } from './merge'
import { cleanNotes, readLocalNotes, writeLocalNotes, type BrainNote } from './knowledge'
import { booksOf, copyBookFrom, readLibraryBooks, writeLibraryBooks, libraryIdle } from './library'
import { LOANS_KEY, readLoans, writeLoans } from './loans'
import { mergeDiary, readDiary, writeDiary, type DiaryEntry } from './diary'
import { NOTES_BOOKS_KEY, readNotesBooks, writeNotesBooks } from './notesBooks'
import { readEvents, writeEvents, EVENTS_KEY } from './calendar'
import { readReviewCards, writeReviewCards, CARDS_KEY } from './review'
import { sanitizeBundle } from './syncData'
import { markRestored } from './tombstones'
import { GUEST, activeProfile, store, storeFor } from './profile'

export const PATHS_KEY = 'noesis:paths:v1'
const NOTES_KEY = 'noesis:second-brain:v1'
const DIARY_KEY = 'noesis:diary:v1'
const ANSWERED = 'noesis:guest-offer:v1'

type WithId = { id: string; createdAt?: string; updated?: string }
const list = (key: string, area: Pick<Storage, 'getItem'>): unknown[] => {
  try {
    const value = JSON.parse(area.getItem(key) ?? '[]') as unknown
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}
const withIds = (values: unknown[]) =>
  values.filter((item): item is WithId => typeof (item as { id?: unknown } | null)?.id === 'string')

export type GuestHoldings = { books: number; notes: number; paths: number; cards: number }

/** What the guest has here that this account does not, or null when there is nothing (or no account). */
export async function guestHoldings(): Promise<GuestHoldings | null> {
  if (activeProfile() === GUEST) return null
  const guest = storeFor(GUEST)
  const here = new Set([
    ...readLibraryBooks().map((book) => book.id),
    ...withIds(list(PATHS_KEY, store)).map((path) => path.id),
    ...readReviewCards().map((card) => card.id),
  ])
  // A synced note gets a new id from the server, so notes are told apart by when and what as well.
  const written = new Set(readLocalNotes().flatMap((note) => [note.id, noteMark(note)]))
  const fresh = (items: WithId[]) => items.filter((item) => !here.has(item.id)).length
  const holdings = {
    books: fresh(await booksOf(GUEST)),
    notes: cleanNotes(list(NOTES_KEY, guest)).filter((note) => !written.has(note.id) && !written.has(noteMark(note)))
      .length,
    paths: fresh(withIds(list(PATHS_KEY, guest))),
    cards: fresh(withIds(list(CARDS_KEY, guest))),
  }
  return holdings.books + holdings.notes + holdings.paths + holdings.cards > 0 ? holdings : null
}
const noteMark = (note: BrainNote) => `${note.kind}|${note.body}|${note.quote ?? ''}`

/** Said once and remembered in the account, until the guest has something more. */
export const offerAnswered = (holdings: GuestHoldings) => store.getItem(ANSWERED) === JSON.stringify(holdings)
export const answerOffer = (holdings: GuestHoldings) => store.setItem(ANSWERED, JSON.stringify(holdings))

/** "3 books, 12 notes and 1 rabbit hole" */
export function describeHoldings({ books, notes, paths, cards }: GuestHoldings): string {
  const parts = [
    [books, 'book'],
    [notes, 'note'],
    [paths, 'rabbit hole'],
    [cards, 'review card'],
  ]
    .filter(([count]) => Number(count) > 0)
    .map(([count, word]) => `${count} ${word}${count === 1 ? '' : 's'}`)
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? 'nothing')
}

/**
 * Copies the guest's books, notes, rabbit holes, cards, calendar, loans and diary into this account. What the account
 * already has wins, and nothing is taken from the guest. Settings, sign-ins and cloud connections are not copied.
 */
export async function addGuestData(): Promise<void> {
  if (activeProfile() === GUEST) throw new Error('Sign in first.')
  const guest = storeFor(GUEST)
  const books = await booksOf(GUEST)
  const here = new Set(readLibraryBooks().map((book) => book.id))
  const added = books.filter((book) => !here.has(book.id))
  // Files first: a book only appears in the library once its file is there to open.
  for (const book of added) {
    await copyBookFrom(GUEST, book.id)
    markRestored('book', book.id)
  }
  writeLibraryBooks([...readLibraryBooks(), ...added.map((book) => ({ ...book, cloudAt: undefined }))])

  const written = new Set(readLocalNotes().flatMap((note) => [note.id, noteMark(note)]))
  const notes = cleanNotes(list(NOTES_KEY, guest))
    .filter((note) => !written.has(note.id) && !written.has(noteMark(note)))
    .map((note) => ({ ...note, synced: undefined }))
  for (const note of notes) markRestored('note', note.id)
  if (notes.length) writeLocalNotes([...readLocalNotes(), ...notes])

  const paths = withIds(list(PATHS_KEY, guest))
  for (const path of paths) markRestored('path', path.id)
  if (paths.length) store.setItem(PATHS_KEY, JSON.stringify(mergeById(paths, withIds(list(PATHS_KEY, store)))))

  const bundle = sanitizeBundle({ events: list(EVENTS_KEY, guest), cards: list(CARDS_KEY, guest), focus: {} })
  for (const event of bundle?.events ?? []) markRestored('event', event.id)
  for (const card of bundle?.cards ?? []) markRestored('card', card.id)
  if (bundle?.events.length) writeEvents(mergeById(bundle.events, readEvents()))
  if (bundle?.cards.length) writeReviewCards(mergeById(bundle.cards, readReviewCards()))

  const byId = <T extends { id: string }>(mine: T[], theirs: T[]) => [
    ...mine,
    ...theirs.filter((item) => !mine.some((each) => each.id === item.id)),
  ]
  if (guest.getItem(LOANS_KEY)) writeLoans(byId(readLoans(), readLoans(guest)))
  if (guest.getItem(NOTES_BOOKS_KEY)) writeNotesBooks(byId(readNotesBooks(), readNotesBooks(guest)))
  if (guest.getItem(DIARY_KEY)) writeDiary(mergeDiary(readDiary(), list(DIARY_KEY, guest) as DiaryEntry[]))
  await libraryIdle()
}
