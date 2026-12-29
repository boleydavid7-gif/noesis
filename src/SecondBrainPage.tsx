import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FileText, ListFilter, MoreHorizontal, NotebookPen, Plus, Search, Share2, Upload, X } from 'lucide-react'
import { diaryDays, type DiaryEntry } from './lib/diary'
import { formatHours, readingStats } from './lib/stats'
import { renderYearCard } from './lib/yearCard'
import type { LibraryBook } from './lib/library'
import { relatedNotes } from './lib/related'
import { semanticRelated, type Embed } from './lib/semantic'
import { downloadBlob } from './lib/quoteCard'
import { KnowledgeMap } from './KnowledgeMap'
import { MenuButton } from './Menu'
import { KIND_LABEL, NoteEditor, sourceLine } from './NoteEditor'
import { readDrafts } from './lib/noteDrafts'
import type { LearningPath } from './lib/pathPlan'
import { NEW_NOTE } from './useNoteEditor'
import { isBookmark } from './lib/bookmarks'
import { mergeNotes, notebookCounts, readSavedSearches, tagCounts, writeSavedSearches } from './lib/noteLinks'
import { HIGHLIGHT_COLORS, findNote, persistNote, type BrainNote, type HighlightColor } from './lib/knowledge'

type TabId = 'all' | 'highlight' | 'thoughts' | 'bookmarks' | 'elsewhere' | 'words' | 'map' | 'diary'
const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'all', label: 'All notes' },
  { id: 'highlight', label: 'Highlights' },
  { id: 'thoughts', label: 'My thoughts' },
  { id: 'bookmarks', label: 'Bookmarks' },
  { id: 'words', label: 'Words' },
  { id: 'elsewhere', label: 'From elsewhere' },
  { id: 'map', label: 'Map' },
  { id: 'diary', label: 'Diary' },
]
type Sort = 'modified' | 'created' | 'title'
function inTab(note: BrainNote, tab: TabId): boolean {
  if (tab === 'all' || tab === 'map' || tab === 'diary') return true
  const word = (note.tags ?? []).includes('word')
  if (tab === 'elsewhere') return !note.bookId && !word && !isBookmark(note)
  if (tab === 'words') return word
  if (tab === 'bookmarks') return isBookmark(note)
  if (tab === 'thoughts') return note.kind !== 'highlight' && !word && !isBookmark(note)
  return note.kind === tab
}
const stamp = (note: BrainNote) => note.updated ?? note.createdAt
function when(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.valueOf())
    ? ''
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

/** The note to open on arriving: one left half written, or the one asked for. */
function firstOpen(openId?: string): { key: number; id: string } | null {
  if (openId && findNote(openId)) return { key: 0, id: openId }
  const left = readDrafts()[0]
  return left && (left === NEW_NOTE || findNote(left)) ? { key: 0, id: left } : null
}

// The full Second Brain: every note in one list with an editor beside it, the map of how they connect, and the diary.
export function SecondBrainPage({
  notes,
  openId,
  onDelete,
  onOpenNote,
  onOpenBook,
  onOpenHole,
  onFallIn,
  diary,
  bookmarklet,
  onExport,
  onShare,
  onImportClippings,
  embed,
  books,
  paths,
}: {
  books: LibraryBook[]
  paths: LearningPath[]
  /** A note to open straight away. */
  openId?: string
  embed?: Embed
  diary: DiaryEntry[]
  bookmarklet: string
  onExport: () => void
  onShare: (notes: BrainNote[]) => void
  onImportClippings: (file: File) => void
  notes: BrainNote[]
  onDelete: (note: BrainNote, quiet?: boolean) => void
  onOpenNote: (note: BrainNote) => void
  onOpenBook: (id: string) => void
  onOpenHole: (id: string) => void
  onFallIn?: (note: BrainNote) => void
}) {
  const [tab, setTab] = useState<TabId>('all')
  const [colorFilter, setColorFilter] = useState<HighlightColor | ''>('')
  const [captureOpen, setCaptureOpen] = useState(false)
  const clippingsInput = useRef<HTMLInputElement | null>(null)
  const bookmarkletLink = useRef<HTMLAnchorElement | null>(null)
  useEffect(() => {
    // React won't render a javascript: address, so the button is given its address directly.
    bookmarkletLink.current?.setAttribute('href', bookmarklet)
  }, [bookmarklet, captureOpen])
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('modified')
  // `key` changes with every note opened; `id` can change under an open note, when the account gives it its own.
  const [open, setOpen] = useState(() => firstOpen(openId))
  const [editorOpen, setEditorOpen] = useState(open !== null)
  const [notebook, setNotebook] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [filters, setFilters] = useState(false)
  const [saved, setSaved] = useState<string[]>(readSavedSearches)
  const notebooks = useMemo(() => notebookCounts(notes), [notes])
  const tags = useMemo(() => tagCounts(notes).slice(0, 14), [notes])
  const colors = useMemo(() => HIGHLIGHT_COLORS.filter((item) => notes.some((note) => note.color === item.id)), [notes])
  const filtering = [colorFilter, notebook, tagFilter].filter(Boolean).length

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return notes
      .filter((note) => !colorFilter || note.color === colorFilter)
      .filter((note) => !notebook || note.notebook === notebook)
      .filter((note) => !tagFilter || (note.tags ?? []).includes(tagFilter))
      .filter((note) => inTab(note, tab))
      .filter(
        (note) =>
          !q ||
          `${note.title} ${note.body} ${sourceLine(note)} ${(note.tags ?? []).join(' ')}`.toLowerCase().includes(q),
      )
      .sort((a, b) =>
        sort === 'title'
          ? a.title.localeCompare(b.title)
          : sort === 'created'
            ? b.createdAt.localeCompare(a.createdAt)
            : stamp(b).localeCompare(stamp(a)),
      )
  }, [notes, tab, query, sort, colorFilter, notebook, tagFilter])

  const selectedId = open?.id ?? null
  const selected = open && open.id !== NEW_NOTE ? (notes.find((note) => note.id === open.id) ?? null) : null
  const keywordRelated = useMemo(() => (selected ? relatedNotes(selected, notes) : []), [selected, notes])
  // With the model on, notes that mean the same thing are added to the ones that share words.
  const vectorCache = useRef(new Map<string, Float32Array>())
  const [byMeaning, setByMeaning] = useState<{ id: string; found: typeof notes }>({ id: '', found: [] })
  useEffect(() => {
    if (!embed || !selected) return
    let active = true
    void semanticRelated(selected, notes, embed, vectorCache.current)
      .then((found) => {
        if (active) setByMeaning({ id: selected.id, found: found.map((item) => item.note) })
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [embed, selected, notes])
  const related = useMemo(() => {
    const seen = new Set(keywordRelated.map((item) => item.note.id))
    const extra = byMeaning.id === selected?.id ? byMeaning.found.filter((note) => !seen.has(note.id)) : []
    return [...keywordRelated, ...extra.map((note) => ({ note, shared: ['similar idea'] }))].slice(0, 5)
  }, [keywordRelated, byMeaning, selected])
  const editing = selected !== null || open?.id === NEW_NOTE

  function openNote(id: string) {
    setEditorOpen(true)
    if (open?.id !== id) setOpen({ key: (open?.key ?? 0) + 1, id })
  }
  function startNew() {
    setTab((current) => (current === 'map' || current === 'diary' ? 'all' : current))
    openNote(NEW_NOTE)
  }
  function closeNote() {
    setOpen(null)
    setEditorOpen(false)
  }
  function showNote(id: string) {
    setTab('all')
    openNote(id)
  }

  return (
    <div className={`brain-page${editorOpen && editing && tab !== 'diary' && tab !== 'map' ? ' brain-editor-open' : ''}`}>
      <div className="brain-page-bar">
        <div className="brain-page-tabs" role="tablist" aria-label="Note types">
          {TABS.filter(
            (item) =>
              item.id === 'all' || item.id === 'map' || item.id === 'diary' || item.id === tab || notes.some((note) => inTab(note, item.id)),
          ).map((item) => (
            <button
              key={item.id}
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? 'brain-filter-active' : ''}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="brain-page-bar-actions">
          <button className="primary-button" onClick={startNew}>
            <Plus size={16} /> New note
          </button>
          <MenuButton
            label="More"
            items={[
              { label: 'Import…', icon: <Upload size={16} />, run: () => setCaptureOpen(true) },
              {
                label: 'Share these notes',
                icon: <Share2 size={16} />,
                disabled: shown.length === 0 || tab === 'diary' || tab === 'map',
                run: () => onShare(shown),
              },
              { label: 'Export', icon: <Download size={16} />, run: onExport },
              'line',
              { label: 'Open Noesis Notes', icon: <NotebookPen size={16} />, href: '/notes/' },
            ]}
          >
            <MoreHorizontal size={18} aria-label="More" />
          </MenuButton>
        </span>
      </div>
      {captureOpen ? (
        <section className="brain-capture panel-card" aria-label="Import notes">
          <button className="icon-button brain-capture-close" onClick={() => setCaptureOpen(false)} aria-label="Close">
            <X size={16} />
          </button>
          <div>
            <strong>From your phone</strong>
            <p>
              Install Noesis, then use Share in any app or browser and choose Noesis. The text and link arrive as a
              note.
            </p>
          </div>
          <div>
            <strong>From your computer’s browser</strong>
            <p>
              Drag to your bookmarks bar.
              <br />
              <a
                ref={bookmarkletLink}
                className="brain-bookmarklet"
                onClick={(event) => event.preventDefault()}
                draggable
              >
                Save to Noesis
              </a>
            </p>
          </div>
          <div>
            <strong>From a Kindle</strong>
            <p>“My Clippings.txt”, in the Kindle’s documents folder.</p>
            <button className="secondary-button" onClick={() => clippingsInput.current?.click()}>
              Import highlights
            </button>
            <input
              ref={clippingsInput}
              type="file"
              accept=".txt,text/plain"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) onImportClippings(file)
                event.target.value = ''
              }}
            />
          </div>
        </section>
      ) : null}
      {tab === 'map' ? (
        <KnowledgeMap
          notes={notes}
          books={books}
          paths={paths}
          onOpenNote={showNote}
          onOpenPassage={onOpenNote}
          onOpenBook={onOpenBook}
          onOpenHole={onOpenHole}
          onShowTag={(tag) => {
            setTagFilter(tag)
            setFilters(true)
            setTab('all')
            closeNote()
          }}
          onLink={(from, to) => {
            const note = findNote(from)
            const other = findNote(to)
            if (!note || !other) return
            void persistNote({
              ...note,
              body: `${note.body.trimEnd()}${note.body.trim() ? '\n\n' : ''}[[${other.title}]]`,
              updated: new Date().toISOString(),
            })
          }}
        />
      ) : tab === 'diary' ? (
        <section className="brain-diary panel-card" aria-label="Reading diary">
          <YearStats diary={diary} notes={notes} books={books} />
          {diaryDays(diary, notes).length === 0 ? (
            <p className="brain-rail-empty">Your reading days will appear here as you read.</p>
          ) : (
            diaryDays(diary, notes)
              .slice(0, 60)
              .map((day) => (
                <div className="brain-diary-day" key={day.day}>
                  <h4>
                    {new Date(`${day.day}T12:00:00`).toLocaleDateString(undefined, {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </h4>
                  <ul>
                    {day.reading.map((entry) => (
                      <li key={entry.bookId}>
                        Read <strong>{entry.title}</strong> for {Math.max(1, Math.round(entry.minutes))} min
                        <small>
                          {' '}
                          · {Math.round(entry.from)}% → {Math.round(entry.to)}%
                        </small>
                      </li>
                    ))}
                    {day.notes.map((note) => (
                      <li key={note.id}>
                        Saved {note.kind === 'idea' ? 'a reflection' : `a ${note.kind}`}: <em>{note.title}</em>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
          )}
        </section>
      ) : (
        <div className="brain-page-body">
          <section className="brain-page-list panel-card" aria-label="Your notes">
            <div className="brain-page-search">
              <div className="field-with-icon">
                <Search size={15} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search"
                  aria-label="Search notes"
                />
              </div>
              <select value={sort} onChange={(event) => setSort(event.target.value as Sort)} aria-label="Sort notes">
                <option value="modified">Last modified</option>
                <option value="created">Date created</option>
                <option value="title">Title</option>
              </select>
              {notebooks.length > 0 || tags.length > 0 || colors.length > 0 || saved.length > 0 ? (
                <button
                  className={`icon-button${filtering ? ' nx-on' : ''}`}
                  aria-expanded={filters}
                  aria-label={filtering ? `Filter (${filtering} on)` : 'Filter'}
                  title="Filter"
                  onClick={() => setFilters(!filters)}
                >
                  <ListFilter size={17} />
                </button>
              ) : null}
            </div>
            {filters || query.trim() ? (
              <div className="brain-organize">
                {filters && colors.length > 0 ? (
                  <span className="brain-page-colors" role="group" aria-label="Highlight color">
                    {colors.map((item) => (
                      <button
                        key={item.id}
                        className={'brain-color-dot' + (colorFilter === item.id ? ' brain-color-dot-on' : '')}
                        style={{ background: item.css }}
                        aria-label={`${item.label} highlights`}
                        aria-pressed={colorFilter === item.id}
                        onClick={() => setColorFilter(colorFilter === item.id ? '' : item.id)}
                      />
                    ))}
                  </span>
                ) : null}
                {filters && notebooks.length > 0 ? (
                  <select value={notebook} onChange={(event) => setNotebook(event.target.value)} aria-label="Notebook">
                    <option value="">All notebooks</option>
                    {notebooks.map((item) => (
                      <option key={item.name} value={item.name}>
                        {item.name} ({item.count})
                      </option>
                    ))}
                  </select>
                ) : null}
                {filters && tags.length > 0 ? (
                  <div className="brain-tag-chips" aria-label="Tags">
                    {tags.map((item) => (
                      <button
                        key={item.name}
                        className={tagFilter === item.name ? 'brain-tag-on' : ''}
                        aria-pressed={tagFilter === item.name}
                        onClick={() => setTagFilter(tagFilter === item.name ? '' : item.name)}
                      >
                        #{item.name} <small>{item.count}</small>
                      </button>
                    ))}
                  </div>
                ) : null}
                {(filters && saved.length > 0) || query.trim() ? (
                  <div className="brain-tag-chips" aria-label="Saved searches">
                    {saved.map((item) => (
                      <button
                        key={item}
                        className={query === item ? 'brain-tag-on' : ''}
                        aria-pressed={query === item}
                        onClick={() => setQuery(query === item ? '' : item)}
                        onContextMenu={(event) => {
                          event.preventDefault()
                          const next = saved.filter((value) => value !== item)
                          setSaved(next)
                          writeSavedSearches(next)
                        }}
                        title="Right-click to forget this search"
                      >
                        “{item}”
                      </button>
                    ))}
                    {query.trim() && !saved.includes(query.trim()) ? (
                      <button
                        onClick={() => {
                          const next = [query.trim(), ...saved].slice(0, 12)
                          setSaved(next)
                          writeSavedSearches(next)
                        }}
                      >
                        <Plus size={13} /> Save this search
                      </button>
                    ) : null}
                  </div>
                ) : null}
                {filtering ? (
                  <button
                    className="text-button"
                    onClick={() => {
                      setColorFilter('')
                      setNotebook('')
                      setTagFilter('')
                    }}
                  >
                    Clear filters
                  </button>
                ) : null}
              </div>
            ) : null}
            <small className="brain-page-count" role="status">
              {shown.length} {shown.length === 1 ? 'note' : 'notes'}
            </small>
            {shown.length === 0 ? (
              <p className="brain-rail-empty">{notes.length === 0 ? 'No notes yet.' : 'No notes match that.'}</p>
            ) : (
              <ul>
                {shown.map((note) => (
                  <li key={note.id}>
                    <button
                      className={`brain-page-item${selectedId === note.id ? ' brain-page-item-active' : ''}`}
                      aria-pressed={selectedId === note.id}
                      onClick={() => openNote(note.id)}
                    >
                      <strong>
                        {note.color ? (
                          <i
                            className="brain-item-dot"
                            style={{ background: HIGHLIGHT_COLORS.find((item) => item.id === note.color)?.css }}
                          />
                        ) : null}
                        {note.title || 'Untitled'}
                      </strong>
                      {note.body || note.quote ? <span>{note.body || note.quote}</span> : null}
                      <small>
                        {KIND_LABEL[note.kind]} · {sourceLine(note)} · {when(stamp(note))}
                      </small>
                      {note.tags?.length ? (
                        <em>
                          {note.tags.slice(0, 4).map((tag) => (
                            <i key={tag}>#{tag}</i>
                          ))}
                        </em>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="brain-page-editor panel-card" aria-label="Note editor">
            {editing && open ? (
              <NoteEditor
                key={open.key}
                id={open.id}
                notes={notes}
                related={related}
                onId={(id) => setOpen((current) => (current?.key === open.key ? { ...current, id } : current))}
                onPick={(note) => openNote(note.id)}
                onBack={() => setEditorOpen(false)}
                onDelete={(note) => {
                  closeNote()
                  onDelete(note)
                }}
                onMerge={(keep, other) => {
                  onDelete(other, true)
                  return mergeNotes(keep, other)
                }}
                onOpenInBook={onOpenNote}
                onFallIn={onFallIn}
              />
            ) : (
              <div className="brain-page-placeholder">
                <FileText size={22} aria-hidden="true" />
                <p>{notes.length ? 'Select a note' : 'Write your first note'}</p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function YearStats({
  diary,
  notes,
  books,
}: {
  diary: DiaryEntry[]
  notes: BrainNote[]
  books: Pick<LibraryBook, 'finished'>[]
}) {
  const [year] = useState(() => new Date().getFullYear())
  const stats = readingStats(diary, notes, books, year)
  if (stats.days === 0) return null
  return (
    <div className="year-stats">
      <h4>Your {stats.year} so far</h4>
      <dl>
        <div>
          <dt>Time reading</dt>
          <dd>{formatHours(stats.minutes)}</dd>
        </div>
        <div>
          <dt>Days</dt>
          <dd>{stats.days}</dd>
        </div>
        <div>
          <dt>Finished</dt>
          <dd>{stats.booksFinished}</dd>
        </div>
      </dl>
      <button
        type="button"
        className="secondary-button"
        onClick={() => void renderYearCard(stats).then((blob) => downloadBlob(blob, `noesis-${stats.year}.png`))}
      >
        Save as picture
      </button>
    </div>
  )
}
