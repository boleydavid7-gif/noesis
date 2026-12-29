// Home: the book being read first, then one list of what wants attention, then books and notes.
import { useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Lightbulb,
  Highlighter,
  Link2,
  NotebookPen,
  CircleHelp,
} from 'lucide-react'
import { BookCover } from './BookCover'
import { BookTiles, ProgressLine, type BookHands } from './Books'
import { MenuButton } from './Menu'
import type { BrainNote } from './lib/knowledge'
import { isStarted, type LibraryBook } from './lib/library'
import { store } from './lib/profile'
import { resumeLine } from './lib/resume'

/** The book to go on with: the one read last, else the newest one not started. */
export function currentBook(books: LibraryBook[]): LibraryBook | undefined {
  const open = books.filter((book) => !book.finished && book.progress < 100 && book.format !== 'external')
  return (
    open.filter(isStarted).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))[0] ??
    open.sort((a, b) => (b.added ?? b.updated ?? '').localeCompare(a.added ?? a.updated ?? ''))[0]
  )
}

export function CurrentBook({
  book,
  onOpen,
  onRecap,
  onNote,
}: {
  book: LibraryBook
  onOpen: () => void
  onRecap?: () => void
  onNote: () => void
}) {
  const started = isStarted(book)
  return (
    <section className="now" aria-labelledby="now-title">
      <button className="bk-cover now-cover" onClick={onOpen} aria-label={`Open ${book.title}`}>
        <BookCover book={book} />
      </button>
      <div className="now-words">
        <p className="nx-eyebrow">{started ? 'Continue reading' : 'Ready to read'}</p>
        <h2 id="now-title">{book.title}</h2>
        <p className="now-author">{book.author}</p>
        {started ? (
          <div className="now-progress">
            <ProgressLine value={book.progress} label="Reading progress" />
            <span aria-hidden="true">{Math.round(book.progress)}%</span>
          </div>
        ) : null}
        {started ? <p className="now-place">{resumeLine(book)}</p> : null}
        <div className="now-actions">
          <button className="primary-button" onClick={onOpen}>
            {started ? 'Continue' : 'Start reading'} <ArrowRight size={16} />
          </button>
          {onRecap && started ? (
            <button className="secondary-button" onClick={onRecap}>
              Recap
            </button>
          ) : null}
          <button className="icon-button" onClick={onNote} aria-label="Add a note" title="Add a note">
            <NotebookPen size={17} />
          </button>
        </div>
      </div>
    </section>
  )
}

export type Task = {
  id: string
  icon: ReactNode
  title: string
  detail?: string
  onOpen: () => void
  progress?: number
  /** A small control of its own, such as a menu. */
  aside?: ReactNode
}

/** One line in Home's list. Everything that wants attention looks the same and is one press away. */
export function TaskRow({ task }: { task: Task }) {
  return (
    <li className="task">
      <button className="task-main" onClick={task.onOpen}>
        <span className="task-icon" aria-hidden="true">
          {task.icon}
        </span>
        <span className="task-words">
          <strong>{task.title}</strong>
          {task.detail ? <small>{task.detail}</small> : null}
          {task.progress !== undefined ? <ProgressLine value={task.progress} label={task.title} /> : null}
        </span>
        <ChevronRight size={16} aria-hidden="true" className="task-go" />
      </button>
      {task.aside}
    </li>
  )
}

export function HomeSection({
  title,
  action,
  children,
}: {
  title: ReactNode
  action?: { label: string; run: () => void }
  children: ReactNode
}) {
  return (
    <section className="home-part">
      <header>
        {typeof title === 'string' ? <h2>{title}</h2> : title}
        {action ? (
          <button className="text-button" onClick={action.run}>
            {action.label}
          </button>
        ) : null}
      </header>
      {children}
    </section>
  )
}

const SHELF_KEY = 'noesis:home-shelf:v1'
type ShelfMode = 'reading' | 'added'
const SHELF_LABEL: Record<ShelfMode, string> = { added: 'Recently added', reading: 'Recently read' }

/** The other books: newest first, or those read lately. The book already shown above is left out. */
export function HomeShelf({
  books,
  except,
  hands,
  onLibrary,
}: {
  books: LibraryBook[]
  except?: string
  hands: BookHands
  onLibrary: () => void
}) {
  const [mode, setMode] = useState<ShelfMode>(() => (store.getItem(SHELF_KEY) === 'reading' ? 'reading' : 'added'))
  const rest = books.filter((book) => book.id !== except)
  const read = rest.filter(isStarted).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))
  const shown = mode === 'reading' && read.length ? 'reading' : 'added'
  const shelf =
    shown === 'reading'
      ? read
      : [...rest].sort((a, b) => (b.added ?? b.updated ?? '').localeCompare(a.added ?? a.updated ?? ''))
  if (!shelf.length) return null
  const choose = (next: ShelfMode) => {
    setMode(next)
    try {
      store.setItem(SHELF_KEY, next)
    } catch {
      // The choice lasts for this visit.
    }
  }
  return (
    <HomeSection
      title={
        read.length ? (
          <h2>
            <MenuButton
              label="Show"
              className="home-switch"
              items={(['added', 'reading'] as const).map((id) => ({
                label: SHELF_LABEL[id],
                checked: id === shown,
                run: () => choose(id),
              }))}
            >
              {SHELF_LABEL[shown]} <ChevronDown size={16} aria-hidden="true" />
            </MenuButton>
          </h2>
        ) : (
          SHELF_LABEL[shown]
        )
      }
      action={{ label: 'Library', run: onLibrary }}
    >
      <BookTiles books={shelf.slice(0, 8)} hands={hands} row />
    </HomeSection>
  )
}

const NOTE_ICON: Partial<Record<BrainNote['kind'], typeof Lightbulb>> = {
  highlight: Highlighter,
  idea: Lightbulb,
  connection: Link2,
  question: CircleHelp,
}

export function RecentNotes({
  notes,
  onOpen,
  onAll,
}: {
  notes: BrainNote[]
  onOpen: (note: BrainNote) => void
  onAll: () => void
}) {
  if (!notes.length) return null
  return (
    <HomeSection title="Recent notes" action={{ label: 'Second Brain', run: onAll }}>
      <ul className="task-list task-columns">
        {notes.slice(0, 4).map((note) => {
          const Icon = NOTE_ICON[note.kind] ?? NotebookPen
          return (
            <TaskRow
              key={note.id}
              task={{
                id: note.id,
                icon: <Icon size={17} />,
                title: note.kind === 'highlight' ? note.body : note.title || note.body || 'Untitled note',
                detail:
                  [note.bookTitle ?? (note.source !== 'Noesis' ? note.source : ''), note.chapter]
                    .filter(Boolean)
                    .join(' · ') || (note.kind === 'highlight' ? '' : note.body.slice(0, 120)),
                onOpen: () => onOpen(note),
              }}
            />
          )
        })}
      </ul>
    </HomeSection>
  )
}
