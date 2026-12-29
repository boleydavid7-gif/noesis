// Books, shown one way everywhere: the same cover, the same line of facts, the same menu. The library adds a list
// view and a details pane; Home, Read and Explore use the tiles.
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import {
  BookOpen,
  Check,
  CircleAlert,
  CircleCheck,
  Cloud,
  CloudDownload,
  CloudOff,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Heart,
  Info,
  MoreHorizontal,
  Pencil,
  Pin,
  Play,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import { BookCover } from './BookCover'
import { Menu, placeBy, type MenuItem, type MenuPlace } from './Menu'
import {
  downloadBook,
  fileStatus,
  freeSpace,
  hasFile,
  keepOffline,
  sizeText,
  useFiles,
  type FileState,
  type FileStatus,
} from './lib/availability'
import { bookSource } from './lib/bookSource'
import { leave } from './lib/device'
import { chosenLibraryFolder } from './lib/libraryFolder'
import { INTENTS, isStarted, type LibraryBook } from './lib/library'
import { linkLabel } from './lib/notesBooks'
import { lastReadPhrase } from './lib/resume'

export type BookView = 'grid' | 'large' | 'list'

/** What can be done with a book. A page gives only what it offers; the menu shows no more than that. */
export type BookHands = {
  onOpen: (book: LibraryBook) => void
  onNotice?: (message: string) => void
  onFavorite?: (book: LibraryBook) => void
  onRead?: (book: LibraryBook, read: boolean) => void
  onEdit?: (book: LibraryBook) => void
  onDelete?: (book: LibraryBook) => void
  onIntent?: (book: LibraryBook, intent: string) => void
  shelves?: string[]
  onShelves?: (book: LibraryBook, shelves: string[]) => void
  onSeries?: (book: LibraryBook, series: string, index?: number) => void
}

const STATE_ICON: Record<FileState, typeof Cloud> = {
  offline: CircleCheck,
  always: Pin,
  online: Cloud,
  syncing: RefreshCw,
  failed: CircleAlert,
  missing: CloudOff,
}

export function FileMark({ status, words = false }: { status: FileStatus; words?: boolean }) {
  const Icon = STATE_ICON[status.state]
  return (
    <span
      className={`bk-file bk-file-${status.state}`}
      title={`${status.label}. ${status.detail}`}
      {...(words ? {} : { role: 'img', 'aria-label': status.label })}
    >
      <Icon size={14} aria-hidden="true" />
      {words ? status.label : null}
    </span>
  )
}

const said = (reason: unknown) => (reason instanceof Error ? reason.message : 'Something went wrong. Try again.')

/** The storage actions that make sense for a book as it is now. */
function fileItems(book: LibraryBook, status: FileStatus | null, say: (message: string) => void): MenuItem[] {
  if (!status || status.state === 'syncing') return []
  const attempt = (work: () => Promise<string>) => () => void work().then(say, (reason) => say(said(reason)))
  const get = attempt(async () => {
    await downloadBook(book)
    return `${book.title} is available offline.`
  })
  const here = status.state === 'offline' || status.state === 'always'
  return [
    'line',
    ...(here
      ? []
      : ([
          status.state === 'failed'
            ? { label: 'Try again', detail: status.detail, icon: <RotateCcw size={16} />, run: get }
            : { label: 'Download', icon: <CloudDownload size={16} />, run: get },
        ] as MenuItem[])),
    {
      label: 'Always keep on this device',
      icon: <Pin size={16} />,
      checked: status.state === 'always',
      run: attempt(async () => {
        const on = status.state !== 'always'
        await keepOffline(book, on)
        return on ? `${book.title} stays on this device.` : `${book.title} is no longer always kept on this device.`
      }),
    },
    ...(here
      ? ([
          {
            label: 'Free up space',
            detail: 'Checks the online copy first',
            icon: <Cloud size={16} />,
            run: attempt(async () => {
              const { from, bytes } = await freeSpace(book)
              return `${sizeText(bytes)} freed. ${book.title} is in ${from} and downloads when you open it.`
            }),
          },
        ] as MenuItem[])
      : []),
  ]
}

const openLabel = (book: LibraryBook) =>
  book.format === 'external' && book.externalUrl
    ? `Open at ${linkLabel(book.externalUrl)}`
    : book.finished
      ? 'Read again'
      : isStarted(book)
        ? 'Continue reading'
        : 'Start reading'

function progressText(book: LibraryBook): string {
  if (book.finished) return 'Read'
  if (book.format === 'external') return book.store ?? 'External'
  if (book.progress >= 1) return `${Math.round(book.progress)}%`
  return isStarted(book) ? 'Started' : 'Not started'
}

/** The menu for one book: from its button, a right-click or a long press. */
export function useBookMenu(hands: BookHands, onDetails?: (book: LibraryBook) => void) {
  const files = useFiles()
  const [open, setOpen] = useState<{ book: LibraryBook; place: MenuPlace } | null>(null)
  const [filing, setFiling] = useState<LibraryBook | null>(null)
  const items = (book: LibraryBook): MenuItem[] => {
    const all: MenuItem[] = [
      {
        label: openLabel(book),
        icon: book.format === 'external' ? <ExternalLink size={16} /> : <BookOpen size={16} />,
        run: () => hands.onOpen(book),
      },
    ]
    if (onDetails) all.push({ label: 'Details', icon: <Info size={16} />, run: () => onDetails(book) })
    all.push(...fileItems(book, fileStatus(book, files), hands.onNotice ?? (() => undefined)))
    const more: MenuItem[] = []
    if (hands.onFavorite)
      more.push({
        label: book.favorite ? 'Remove from Favorites' : 'Add to Favorites',
        icon: <Heart size={16} fill={book.favorite ? 'currentColor' : 'none'} />,
        run: () => hands.onFavorite!(book),
      })
    if (hands.onRead)
      more.push({
        label: book.finished ? 'Mark as not read' : 'Mark as read',
        icon: <Check size={16} />,
        run: () => hands.onRead!(book, !book.finished),
      })
    if (hands.onShelves)
      more.push({ label: 'Collections and series', icon: <FolderOpen size={16} />, run: () => setFiling(book) })
    if (hands.onEdit) more.push({ label: 'Edit details', icon: <Pencil size={16} />, run: () => hands.onEdit!(book) })
    if (more.length) all.push('line', ...more)
    if (hands.onDelete)
      all.push('line', {
        label: 'Remove from library',
        icon: <Trash2 size={16} />,
        danger: true,
        run: () => hands.onDelete!(book),
      })
    return all
  }
  return {
    openMenu: (book: LibraryBook, place: MenuPlace) => setOpen({ book, place }),
    menu: (
      <>
        {open ? (
          <Menu title={open.book.title} items={items(open.book)} place={open.place} onClose={() => setOpen(null)} />
        ) : null}
        {filing ? <CollectionsDialog book={filing} hands={hands} onClose={() => setFiling(null)} /> : null}
      </>
    ),
  }
}

function Sheet({
  label,
  wide,
  onClose,
  children,
}: {
  label: string
  wide?: boolean
  onClose: () => void
  children: (close: () => void) => ReactNode
}) {
  const box = useRef<HTMLDialogElement | null>(null)
  const close = () => leave(box.current, onClose)
  useEffect(() => {
    if (!box.current?.open) box.current?.showModal()
  }, [])
  return (
    <dialog
      ref={box}
      className={`nx-dialog${wide ? ' nx-dialog-wide' : ''}`}
      data-overlay
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === box.current) close()
      }}
    >
      {children(close)}
    </dialog>
  )
}

/** Which collections a book is in, and its place in a series. Nothing changes until Save. */
function CollectionsDialog({ book, hands, onClose }: { book: LibraryBook; hands: BookHands; onClose: () => void }) {
  const [mine, setMine] = useState(book.shelves ?? [])
  const [draft, setDraft] = useState('')
  const [series, setSeries] = useState(book.series ?? '')
  const [number, setNumber] = useState(book.seriesIndex ? String(book.seriesIndex) : '')
  const all = [...new Set([...(hands.shelves ?? []), ...mine])]
  const withDraft = () => {
    const name = draft.trim().slice(0, 30)
    return name && !mine.includes(name) ? [...mine, name] : mine
  }
  return (
    <Sheet label="Collections and series" onClose={onClose}>
      {(close) => (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const shelves = withDraft()
            const changed = { ...book, shelves: shelves.length ? shelves : undefined }
            hands.onShelves?.(book, shelves)
            if (series.trim() !== (book.series ?? '') || (Number(number) || undefined) !== book.seriesIndex)
              hands.onSeries?.(changed, series, Number(number) || undefined)
            close()
          }}
        >
          <div className="nx-dialog-body">
            <h2>Collections and series</h2>
            <p>{book.title}</p>
            <fieldset className="bk-choices">
              <legend>Collections</legend>
              {all.map((name) => (
                <label key={name}>
                  <input
                    type="checkbox"
                    checked={mine.includes(name)}
                    onChange={() =>
                      setMine(mine.includes(name) ? mine.filter((item) => item !== name) : [...mine, name])
                    }
                  />
                  {name}
                </label>
              ))}
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || !draft.trim()) return
                  event.preventDefault()
                  setMine(withDraft())
                  setDraft('')
                }}
                placeholder="New collection"
                maxLength={30}
                aria-label="New collection"
              />
            </fieldset>
            {hands.onSeries ? (
              <fieldset className="bk-choices bk-series">
                <legend>Series</legend>
                <input
                  value={series}
                  onChange={(event) => setSeries(event.target.value)}
                  placeholder="Series name"
                  maxLength={60}
                  aria-label="Series name"
                />
                <input
                  value={number}
                  onChange={(event) => setNumber(event.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                  placeholder="No."
                  inputMode="numeric"
                  aria-label="Number in series"
                />
              </fieldset>
            ) : null}
          </div>
          <div className="nx-dialog-actions">
            <button className="primary-button" type="submit">
              Save
            </button>
            <button className="secondary-button" type="button" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </Sheet>
  )
}

export function ProgressLine({ value, label }: { value: number; label?: string }) {
  const now = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <span
      className="nx-progress"
      {...(label
        ? { role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': now }
        : { 'aria-hidden': true })}
    >
      <span style={{ width: `${now}%` }} />
    </span>
  )
}

function Facts({ book, status }: { book: LibraryBook; status: FileStatus | null }) {
  return (
    <span className="bk-facts">
      {book.favorite ? (
        <Heart size={12} fill="currentColor" role="img" aria-label="Favorite" className="bk-fav" />
      ) : null}
      <span>{progressText(book)}</span>
      {status && status.state !== 'offline' ? <FileMark status={status} /> : null}
    </span>
  )
}

function Tile({
  book,
  selected,
  onPick,
  onOpen,
  onMenu,
}: {
  book: LibraryBook
  selected?: boolean
  onPick: () => void
  onOpen?: () => void
  onMenu?: (place: MenuPlace) => void
}) {
  const files = useFiles()
  const going = !book.finished && book.progress >= 1 && book.format !== 'external'
  return (
    <li
      className={`bk-tile${selected ? ' bk-on' : ''}`}
      onContextMenu={onMenu ? (event) => menuAt(event, onMenu) : undefined}
    >
      <button className="bk-main" onClick={onPick} onDoubleClick={onOpen} aria-pressed={selected}>
        <span className="bk-cover">
          <BookCover book={book} compact />
          {going ? <ProgressLine value={book.progress} /> : null}
        </span>
        <strong>{book.title}</strong>
        <span className="bk-author">{book.author}</span>
        <Facts book={book} status={fileStatus(book, files)} />
      </button>
      {onMenu ? <More book={book} onMenu={onMenu} /> : null}
    </li>
  )
}

function menuAt(event: MouseEvent, onMenu: (place: MenuPlace) => void) {
  event.preventDefault()
  onMenu({ x: event.clientX, y: event.clientY })
}
const More = ({ book, onMenu }: { book: LibraryBook; onMenu: (place: MenuPlace) => void }) => (
  <button
    className="icon-button bk-more"
    aria-label={`More for ${book.title}`}
    aria-haspopup="menu"
    onClick={(event) => onMenu(placeBy(event.currentTarget))}
  >
    <MoreHorizontal size={16} />
  </button>
)

/** A plain row or grid of covers with the book's menu, as on Home. */
export function BookTiles({ books, hands, row }: { books: LibraryBook[]; hands: BookHands; row?: boolean }) {
  const { openMenu, menu } = useBookMenu(hands)
  return (
    <>
      <ul className={row ? 'bk-grid bk-rowed' : 'bk-grid'}>
        {books.map((book) => (
          <Tile key={book.id} book={book} onPick={() => hands.onOpen(book)} onMenu={(place) => openMenu(book, place)} />
        ))}
      </ul>
      {menu}
    </>
  )
}

/** The library's books in the chosen view, with the details pane beside them where there is room. */
export function BookShelf({
  books,
  view,
  details,
  hands,
}: {
  books: LibraryBook[]
  view: BookView
  /** Whether the details pane is open. Then a click selects, and a double click opens. */
  details: boolean
  hands: BookHands
}) {
  const files = useFiles()
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const picked = details ? (books.find((book) => book.id === pickedId) ?? books[0]) : undefined
  const { openMenu, menu } = useBookMenu(hands, (book) => (details ? setPickedId(book.id) : setShown(book.id)))
  const shownBook = shown ? books.find((book) => book.id === shown) : undefined
  const each = (book: LibraryBook) => ({
    selected: picked ? picked.id === book.id : undefined,
    onPick: () => (picked ? setPickedId(book.id) : hands.onOpen(book)),
    onOpen: picked ? () => hands.onOpen(book) : undefined,
    onMenu: (place: MenuPlace) => openMenu(book, place),
  })
  const more = (book: LibraryBook) => (event: MouseEvent) => openMenu(book, placeBy(event.currentTarget))
  return (
    <div className={`bk-body${picked ? ' bk-split' : ''}`}>
      {view === 'list' ? (
        <ul className="bk-list">
          {books.map((book) => {
            const { selected, onPick, onOpen, onMenu } = each(book)
            const status = fileStatus(book, files)
            return (
              <li
                key={book.id}
                className={`bk-row${selected ? ' bk-on' : ''}`}
                onContextMenu={(event) => menuAt(event, onMenu)}
              >
                <button className="bk-main" onClick={onPick} onDoubleClick={onOpen} aria-pressed={selected}>
                  <span className="bk-cover">
                    <BookCover book={book} compact />
                  </span>
                  <span className="bk-names">
                    <strong>{book.title}</strong>
                    <span className="bk-author">{book.author}</span>
                  </span>
                  <span className="bk-col">{progressText(book)}</span>
                  <span className="bk-col bk-col-file">{status ? <FileMark status={status} words /> : null}</span>
                </button>
                <More book={book} onMenu={onMenu} />
              </li>
            )
          })}
        </ul>
      ) : (
        <ul className={`bk-grid${view === 'large' ? ' bk-large' : ''}`}>
          {books.map((book) => (
            <Tile key={book.id} book={book} {...each(book)} />
          ))}
        </ul>
      )}
      {picked ? (
        <aside className="bk-details" aria-label="Book details">
          <Details key={picked.id} book={picked} hands={hands} onMore={more(picked)} />
        </aside>
      ) : null}
      {shownBook ? (
        <Sheet label="Book details" onClose={() => setShown(null)}>
          {(close) => (
            <div className="bk-details bk-details-sheet">
              <button className="icon-button bk-close" onClick={close} aria-label="Close">
                <X size={18} />
              </button>
              <Details book={shownBook} hands={{ ...hands, onOpen: (book) => (setShown(null), hands.onOpen(book)) }} />
            </div>
          )}
        </Sheet>
      ) : null}
      {menu}
    </div>
  )
}

const day = (value?: string) => {
  const time = value ? Date.parse(value) : NaN
  return Number.isFinite(time)
    ? new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : ''
}
const KIND: Record<LibraryBook['format'], string> = {
  epub: 'EPUB',
  pdf: 'PDF',
  resource: 'Online source',
  web: 'Web page',
  external: 'External e-book',
}

function Details({
  book,
  hands,
  onMore,
}: {
  book: LibraryBook
  hands: BookHands
  onMore?: (event: MouseEvent) => void
}) {
  const files = useFiles()
  const status = fileStatus(book, files)
  const say = hands.onNotice ?? (() => undefined)
  const storage = fileItems(book, status, say).filter((item): item is Exclude<MenuItem, 'line'> => item !== 'line')
  const facts: Array<[string, string]> = [
    ['Last read', isStarted(book) ? lastReadPhrase(book.updated) : ''],
    ['Finished', day(book.finished)],
    ['Series', book.series ? `${book.series}${book.seriesIndex ? `, book ${book.seriesIndex}` : ''}` : ''],
    ['Collections', book.shelves?.join(', ') ?? ''],
    ['Type', `${KIND[book.format]}${book.fileSize ? `, ${sizeText(book.fileSize)}` : ''}`],
    ['Source', bookSource(book, chosenLibraryFolder()?.provider)],
    ['Added', book.fromFolder || book.foundIn || book.sourceName ? day(book.added) : ''],
  ]
  return (
    <>
      <div className="bk-details-head">
        <span className="bk-cover">
          <BookCover book={book} compact />
        </span>
        <div>
          <h3>{book.title}</h3>
          <p>{book.author}</p>
        </div>
      </div>
      <div className="bk-details-actions">
        <button className="primary-button" onClick={() => hands.onOpen(book)}>
          {book.format === 'external' ? <ExternalLink size={15} /> : <Play size={15} />} {openLabel(book)}
        </button>
        {hands.onFavorite ? (
          <button
            className={`icon-button${book.favorite ? ' nx-on' : ''}`}
            onClick={() => hands.onFavorite!(book)}
            aria-pressed={Boolean(book.favorite)}
            aria-label="Favorite"
            title="Favorite"
          >
            <Heart size={16} fill={book.favorite ? 'currentColor' : 'none'} />
          </button>
        ) : null}
        {onMore ? (
          <button className="icon-button" onClick={onMore} aria-label={`More for ${book.title}`} aria-haspopup="menu">
            <MoreHorizontal size={16} />
          </button>
        ) : null}
      </div>
      {book.format === 'external' ? null : (
        <section>
          <h4>Reading progress</h4>
          <ProgressLine value={book.finished ? 100 : book.progress} label="Reading progress" />
          <p>
            {book.finished ? 'Read' : `${Math.round(book.progress)}%`}
            {book.chapter && isStarted(book) ? ` · ${book.chapter}` : ''}
          </p>
          {book.review ? (
            <p>
              <span role="img" aria-label={`${book.review.stars} of 5 stars`}>
                {'★'.repeat(book.review.stars)}
                {'☆'.repeat(5 - book.review.stars)}
              </span>{' '}
              {book.review.line}
            </p>
          ) : null}
        </section>
      )}
      {status ? (
        <section>
          <h4>Storage</h4>
          <p className="bk-storage">
            <FileMark status={status} words />
            <small>{status.detail}</small>
          </p>
          {storage.length ? (
            <div className="bk-storage-actions">
              {storage.map((item) =>
                'heading' in item ? null : (
                  <button
                    key={item.label}
                    className="nx-chip"
                    onClick={item.run}
                    title={item.detail}
                    aria-pressed={item.checked}
                  >
                    {item.icon} {item.label === 'Always keep on this device' ? 'Always keep' : item.label}
                  </button>
                ),
              )}
            </div>
          ) : null}
        </section>
      ) : hasFile(book) ? null : (
        <section>
          <h4>Storage</h4>
          <p className="bk-storage">
            <HardDrive size={14} aria-hidden="true" /> A link. Nothing is stored on this device.
          </p>
        </section>
      )}
      <section>
        <h4>Details</h4>
        <dl>
          {facts
            .filter(([, value]) => value)
            .map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>
        {hands.onIntent ? (
          <label className="bk-intent">
            Purpose
            <select value={book.intent ?? ''} onChange={(event) => hands.onIntent!(book, event.target.value)}>
              <option value="">Not set</option>
              {INTENTS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
        ) : null}
      </section>
      {book.description ? (
        <section>
          <h4>About</h4>
          <p>{book.description.slice(0, 420)}</p>
        </section>
      ) : null}
    </>
  )
}
