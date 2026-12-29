import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Cloud,
  CloudOff,
  Image,
  LoaderCircle,
  Merge,
  Redo2,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { MenuButton, type MenuItem } from './Menu'
import { ask } from './lib/ask'
import { isBookmark } from './lib/bookmarks'
import { findNote, persistNote, type BrainNote, type BrainNoteKind } from './lib/knowledge'
import { listVersions, recordVersion, type NoteVersion } from './lib/noteHistory'
import {
  REVISIT_CHOICES,
  backlinks as findBacklinks,
  linkTitles,
  notebookCounts,
  resolveLink,
  revisitDate,
} from './lib/noteLinks'
import { downloadBlob, renderQuoteCard } from './lib/quoteCard'
import { NEW_NOTE, SAVE_LABEL, useNoteEditor, type SaveState } from './useNoteEditor'

export const KIND_LABEL: Record<BrainNoteKind, string> = {
  highlight: 'Highlight',
  note: 'Note',
  idea: 'Reflection',
  question: 'Question',
  connection: 'Connection',
}
export const sourceLine = (note: BrainNote) =>
  note.bookTitle
    ? `${note.bookTitle}${note.chapter ? ` · ${note.chapter}` : ''}${note.page ? ` · p. ${note.page}` : ''}`
    : note.source

type Draft = {
  title: string
  body: string
  source: string
  kind: BrainNoteKind
  tags: string
  notebook: string
  revisit: string
}
const EMPTY: Draft = { title: '', body: '', source: '', kind: 'note', tags: '', notebook: '', revisit: '' }
const draftOf = (note: BrainNote): Draft => ({
  title: note.title,
  body: note.body,
  source: note.source,
  kind: note.kind,
  tags: (note.tags ?? []).join(', '),
  notebook: note.notebook ?? '',
  revisit: note.revisit ?? '',
})
export const parseTags = (value: string) =>
  [
    ...new Set(
      value
        .split(',')
        .map((tag) => tag.trim().replace(/^#/, ''))
        .filter(Boolean),
    ),
  ].slice(0, 12)

function build(draft: Draft, base: BrainNote | null): BrainNote | null {
  const body = draft.body.trim()
  const title = draft.title.trim()
  if (!body && !title && !base?.quote) return null
  const tags = parseTags(draft.tags)
  const now = new Date().toISOString()
  return {
    ...(base ?? { id: `local-${crypto.randomUUID()}`, createdAt: now }),
    kind: draft.kind,
    title: title || base?.title || 'Quick note',
    body,
    source: base?.bookId ? base.source : draft.source.trim() || 'Noesis',
    tags: tags.length ? tags : undefined,
    notebook: draft.notebook.trim().slice(0, 40) || undefined,
    revisit: draft.revisit || undefined,
    updated: now,
  }
}

const STATE_ICON: Partial<Record<SaveState, typeof Check>> = {
  draft: Clock,
  saving: LoaderCircle,
  device: Check,
  waiting: CloudOff,
  syncing: LoaderCircle,
  synced: Cloud,
  full: AlertCircle,
}

/** Whether the note is saved, and where. */
export function SaveStatus({ state }: { state: SaveState }) {
  const Icon = STATE_ICON[state]
  return (
    <span className={`save-status save-${state}`} role="status">
      {Icon ? <Icon size={14} aria-hidden="true" /> : null}
      {SAVE_LABEL[state]}
    </span>
  )
}

const REASON = { edit: 'Edited', sync: 'Replaced by another device', restore: 'Before a restore' }

export function NoteHistory({
  noteId,
  onRestore,
  onClose,
}: {
  noteId: string
  onRestore: (note: BrainNote) => void
  onClose: () => void
}) {
  const [versions, setVersions] = useState<NoteVersion[] | null>(null)
  const [open, setOpen] = useState<number | null>(null)
  const box = useRef<HTMLDialogElement | null>(null)
  useEffect(() => {
    void listVersions(noteId).then((found) => {
      setVersions(found)
      setOpen(found[0]?.key ?? null)
    })
    if (!box.current?.open) box.current?.showModal()
  }, [noteId])
  const shown = versions?.find((version) => version.key === open)
  return (
    <dialog
      ref={box}
      className="nx-dialog nx-dialog-wide"
      data-overlay
      aria-labelledby="note-history-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => event.target === box.current && onClose()}
    >
      <div className="nx-dialog-body">
        <header className="nx-dialog-head">
          <h2 id="note-history-title">Version history</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </header>
        {versions?.length === 0 ? (
          <p>No earlier versions yet. Noesis keeps one when you change a note, on this device.</p>
        ) : versions ? (
          <div className="note-versions">
            <ul>
              {versions.map((version) => (
                <li key={version.key}>
                  <button aria-pressed={version.key === open} onClick={() => setOpen(version.key)}>
                    <strong>
                      {new Date(version.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                    </strong>
                    <small>{REASON[version.reason]}</small>
                  </button>
                </li>
              ))}
            </ul>
            {shown ? (
              <article>
                <h3>{shown.note.title}</h3>
                {shown.note.quote ? <blockquote className="reader-note-quote">{shown.note.quote}</blockquote> : null}
                <p>{shown.note.body || 'No text'}</p>
              </article>
            ) : null}
          </div>
        ) : (
          <p>Loading…</p>
        )}
      </div>
      <div className="nx-dialog-actions">
        <button
          className="primary-button"
          disabled={!shown}
          onClick={() => {
            if (!shown) return
            const now = findNote(noteId)
            if (now) void recordVersion(now, 'restore')
            onRestore(shown.note)
            onClose()
          }}
        >
          Restore this version
        </button>
        <button className="secondary-button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </dialog>
  )
}

export function NoteEditor({
  id,
  notes,
  related,
  onId,
  onPick,
  onBack,
  onDelete,
  onMerge,
  onOpenInBook,
  onFallIn,
}: {
  id: string
  notes: BrainNote[]
  related: Array<{ note: BrainNote; shared: string[] }>
  onId: (id: string) => void
  onPick: (note: BrainNote) => void
  onBack: () => void
  onDelete: (note: BrainNote) => void
  /** Joins `other` into the note and returns the result. */
  onMerge: (keep: BrainNote, other: BrainNote) => BrainNote
  onOpenInBook: (note: BrainNote) => void
  onFallIn?: (note: BrainNote) => void
}) {
  const { draft, change, note, state, flush, undo, redo, put, stop } = useNoteEditor<Draft>({
    id,
    empty: EMPTY,
    load: draftOf,
    build,
    onId,
  })
  const [history, setHistory] = useState(false)
  const [merging, setMerging] = useState(false)
  const [today] = useState(() => new Date())
  const notebooks = useMemo(() => notebookCounts(notes), [notes])
  const other = note?.conflictOf ? notes.find((item) => item.id === note.conflictOf) : undefined
  const outgoing = linkTitles(draft.body).map((title) => ({ title, note: resolveLink(title, notes) }))
  const incoming = note ? findBacklinks(note, notes) : []
  const details = [KIND_LABEL[draft.kind], draft.notebook, ...parseTags(draft.tags).map((tag) => `#${tag}`)]
    .filter(Boolean)
    .join(' · ')

  const menu = (): MenuItem[] =>
    note
      ? [
          {
            label: 'Version history',
            icon: <Clock size={16} />,
            run: () => {
              flush()
              setHistory(true)
            },
          },
          { label: 'Merge with another note…', icon: <Merge size={16} />, run: () => setMerging(true) },
          ...(onFallIn
            ? [{ label: 'Start a rabbit hole', icon: <ArrowDown size={16} />, run: () => onFallIn(flush() ?? note) }]
            : []),
          {
            label: 'Save as image',
            icon: <Image size={16} />,
            run: () =>
              void renderQuoteCard(note.body || note.quote || note.title, sourceLine(note))
                .then((blob) => downloadBlob(blob, 'noesis-quote.png'))
                .catch(() => undefined),
          },
          'line',
          {
            label: 'Delete',
            icon: <Trash2 size={16} />,
            danger: true,
            run: () => {
              const current = flush() ?? note
              stop()
              onDelete(current)
            },
          },
        ]
      : []

  return (
    <>
      <div className="note-head">
        <button className="icon-button note-back" onClick={onBack} aria-label="Back to notes">
          <ArrowLeft size={18} />
        </button>
        <SaveStatus state={state} />
        <span className="note-tools">
          <button className="icon-button" onClick={undo} disabled={!undo} aria-label="Undo" title="Undo">
            <Undo2 size={17} />
          </button>
          <button className="icon-button" onClick={redo} disabled={!redo} aria-label="Redo" title="Redo">
            <Redo2 size={17} />
          </button>
          {note?.bookId ? (
            <button
              className="icon-button"
              onClick={() => onOpenInBook(flush() ?? note)}
              aria-label="Open in book"
              title="Open in book"
            >
              <BookOpen size={17} />
            </button>
          ) : null}
          {note ? <MenuButton label="More" items={menu} /> : null}
        </span>
      </div>
      {note?.conflictOf ? (
        <div className="note-conflict" role="note">
          <p>
            <strong>Two versions were kept.</strong> This note was changed on two devices at once. This is the text from
            this device.
          </p>
          <span>
            {other ? (
              <button className="secondary-button" onClick={() => onPick(other)}>
                Open the other version
              </button>
            ) : null}
            <button
              className="text-button"
              onClick={() => {
                const kept = flush() ?? note
                void persistNote({ ...kept, conflictOf: undefined, updated: new Date().toISOString() })
              }}
            >
              Keep both
            </button>
          </span>
        </div>
      ) : null}
      <input
        className="note-title"
        value={draft.title}
        onChange={(event) => change({ title: event.target.value })}
        placeholder="Title"
        aria-label="Title"
        maxLength={200}
      />
      {note?.quote ? <blockquote className="reader-note-quote">{note.quote}</blockquote> : null}
      <textarea
        className="note-text"
        value={draft.body}
        onChange={(event) => change({ body: event.target.value })}
        placeholder="Write here. [[Title]] links to another note."
        aria-label="Text"
        rows={10}
        autoFocus={id === NEW_NOTE}
      />
      <details className="note-details">
        <summary>
          <span>Details</span>
          <small>{details}</small>
        </summary>
        <div className="note-fields">
          <label>
            Type
            <select value={draft.kind} onChange={(event) => change({ kind: event.target.value as BrainNoteKind })}>
              {(Object.keys(KIND_LABEL) as BrainNoteKind[]).map((kind) => (
                <option key={kind} value={kind}>
                  {KIND_LABEL[kind]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Source
            <input
              value={note?.bookId ? sourceLine(note) : draft.source}
              onChange={(event) => change({ source: event.target.value })}
              readOnly={Boolean(note?.bookId)}
            />
          </label>
          <label>
            Notebook
            <input
              list="brain-notebooks"
              value={draft.notebook}
              onChange={(event) => change({ notebook: event.target.value })}
              maxLength={40}
            />
            <datalist id="brain-notebooks">
              {notebooks.map((item) => (
                <option key={item.name} value={item.name} />
              ))}
            </datalist>
          </label>
          <label>
            Reminder
            <select value={draft.revisit} onChange={(event) => change({ revisit: event.target.value })}>
              <option value="">None</option>
              {draft.revisit && !REVISIT_CHOICES.some((item) => revisitDate(item.days, today) === draft.revisit) ? (
                <option value={draft.revisit}>On {draft.revisit}</option>
              ) : null}
              {REVISIT_CHOICES.map((item) => (
                <option key={item.id} value={revisitDate(item.days, today)}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="note-field-wide">
            Tags
            <input
              value={draft.tags}
              onChange={(event) => change({ tags: event.target.value })}
              placeholder="Separate with commas"
            />
          </label>
        </div>
      </details>
      {note && /^https?:\/\//i.test(note.source) ? (
        <a className="text-button" href={note.source} target="_blank" rel="noreferrer noopener">
          Open the source
        </a>
      ) : null}
      {outgoing.length || incoming.length || related.length ? (
        <div className="note-links">
          {outgoing.length ? (
            <section>
              <h3>Links to</h3>
              <ul>
                {outgoing.map(({ title, note: to }) => (
                  <li key={title}>
                    {to ? (
                      <button className="text-button" onClick={() => onPick(to)}>
                        {to.title}
                      </button>
                    ) : (
                      <span>
                        {title} <small>No note with this title</small>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {incoming.length ? (
            <section>
              <h3>Linked from</h3>
              <ul>
                {incoming.map((from) => (
                  <li key={from.id}>
                    <button className="text-button" onClick={() => onPick(from)}>
                      {from.title}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {related.length ? (
            <section>
              <h3>Suggested</h3>
              <ul>
                {related.map(({ note: like, shared }) => (
                  <li key={like.id}>
                    <button className="text-button" onClick={() => onPick(like)}>
                      {like.title}
                    </button>
                    <small>{shared.join(', ')}</small>
                    <button
                      className="text-button note-link-add"
                      onClick={() =>
                        change({
                          body: `${draft.body.trimEnd()}${draft.body.trim() ? '\n\n' : ''}[[${like.title}]]`,
                        })
                      }
                    >
                      Link
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
      {note && merging ? (
        <label className="note-merge">
          Merge into this note
          <select
            autoFocus
            defaultValue=""
            onChange={async (event) => {
              const chosen = notes.find((item) => item.id === event.target.value)
              setMerging(false)
              const keep = flush() ?? note
              if (!chosen) return
              const yes = await ask({
                title: 'Merge these notes?',
                body: `The text of “${chosen.title}” is added to this note, and “${chosen.title}” is deleted.`,
                confirm: 'Merge',
              })
              if (yes) put(draftOf(onMerge(keep, chosen)))
            }}
          >
            <option value="">Choose a note…</option>
            {notes
              .filter((item) => item.id !== note.id && !isBookmark(item))
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
          </select>
        </label>
      ) : null}
      {history && note ? (
        <NoteHistory
          noteId={note.id}
          onRestore={(version) => put(draftOf(version))}
          onClose={() => setHistory(false)}
        />
      ) : null}
    </>
  )
}
