// Writing a note, saved by itself. Every change is kept as a draft at once; after a short pause it becomes part of the
// note on this device, and then goes to the account. Leaving the note, the page or the app saves straight away.

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  findNote,
  isSending,
  keepNote,
  noteIdNow,
  onNoteConflict,
  onNotesChanged,
  sameNote,
  sendNote,
  type BrainNote,
} from './lib/knowledge'
import { clearDraft, readDraft, writeDraft } from './lib/noteDrafts'
import { GUEST, activeProfile } from './lib/profile'

export const SAVE_AFTER_MS = 900
export const NEW_NOTE = 'new'

/** What is true of the note right now. `draft`: typed, but too little to be a note yet. */
export type SaveState = 'empty' | 'draft' | 'saving' | 'device' | 'waiting' | 'syncing' | 'synced' | 'full'
export const SAVE_LABEL: Record<SaveState, string> = {
  empty: '',
  draft: 'Draft kept on this device',
  saving: 'Saving…',
  device: 'Saved on this device',
  waiting: 'Saved on this device · Not synced yet',
  syncing: 'Saved · Syncing…',
  synced: 'Saved · Synced',
  full: 'Not saved. This device is out of space.',
}

export function noteState(note: BrainNote): SaveState {
  if (activeProfile() === GUEST) return 'device'
  return isSending(note.id) ? 'syncing' : note.synced ? 'synced' : 'waiting'
}

export type NoteEditing<D> = {
  draft: D
  change: (change: Partial<D>) => void
  /** The note as it is kept, or null while a new one has no words yet. */
  note: BrainNote | null
  state: SaveState
  flush: () => BrainNote | null
  undo?: () => void
  redo?: () => void
  /** Puts an earlier version's words back, as a new edit. */
  put: (draft: D) => void
  /** The note is being deleted: save nothing more. */
  stop: () => void
}

export function useNoteEditor<D extends object>({
  id,
  empty,
  load,
  build,
  onId,
}: {
  /** A note's id, or `new`. Give the component a key per note opened; the id itself may change while it is open. */
  id: string
  empty: D
  load: (note: BrainNote) => D
  /** The note these words make, or null when there is not enough to keep. `base` is null for a new one. */
  build: (draft: D, base: BrainNote | null) => BrainNote | null
  onId: (id: string) => void
}): NoteEditing<D> {
  const live = useRef({ load, build, onId })
  live.current = { load, build, onId }
  const [start] = useState(() => {
    const stored = id === NEW_NOTE ? null : (findNote(id) ?? null)
    const left = readDraft<D>(id)
    // A draft left behind keeps the words it was made from, so a change made elsewhere meanwhile is still noticed.
    return { base: stored && left?.base ? left.base : stored, draft: left?.draft ?? (stored ? load(stored) : empty) }
  })
  const [draft, setDraft] = useState<D>(start.draft)
  const state = useRef({ id, base: start.base, draft: start.draft, past: [] as D[], future: [] as D[], stopped: false })
  const timer = useRef(0)
  const [full, setFull] = useState(false)
  const [, redraw] = useState(0)
  const same = (a: D, b: D) => JSON.stringify(a) === JSON.stringify(b)

  /** The draft as a note, when it says something the kept note does not. */
  const waiting = useCallback((): BrainNote | null => {
    const now = state.current
    const next = live.current.build(now.draft, now.base)
    return next && !(now.base && sameNote(next, now.base)) ? next : null
  }, [])

  const flush = useCallback((): BrainNote | null => {
    window.clearTimeout(timer.current)
    timer.current = 0
    const now = state.current
    if (now.stopped) return null
    const next = waiting()
    if (!next) {
      if (now.base) clearDraft(now.id)
      return now.base
    }
    const before = now.id
    const kept = keepNote(next, now.base ?? undefined)
    if (!kept.saved) {
      setFull(true)
      return null
    }
    setFull(false)
    clearDraft(before)
    now.base = kept.note
    if (now.id !== kept.note.id) {
      now.id = kept.note.id
      live.current.onId(kept.note.id)
    }
    void sendNote(kept.note.id)
    return kept.note
  }, [waiting])

  const set = useCallback(
    (next: D) => {
      const now = state.current
      now.draft = next
      setDraft(next)
      writeDraft(now.id, next, now.base ?? undefined)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        flush()
        redraw((value) => value + 1)
      }, SAVE_AFTER_MS)
    },
    [flush],
  )
  const change = useCallback(
    (part: Partial<D>) => {
      const now = state.current
      // One step of Undo for each pause in the writing.
      if (!timer.current) {
        now.past = [...now.past.slice(-49), now.draft]
        now.future = []
      }
      set({ ...now.draft, ...part })
    },
    [set],
  )
  const put = useCallback(
    (next: D) => {
      flush()
      const now = state.current
      now.past = [...now.past.slice(-49), now.draft]
      now.future = []
      set(next)
      flush()
    },
    [flush, set],
  )
  const step = (from: 'past' | 'future') => {
    const now = state.current
    const to = from === 'past' ? 'future' : 'past'
    let next = now[from].pop()
    while (next && same(next, now.draft)) next = now[from].pop()
    if (!next) return
    now[to].push(now.draft)
    set(next)
  }

  // Leaving in any way saves first. A phone may end the app without another word once it is hidden.
  useEffect(() => {
    const now = state.current
    now.stopped = false
    if (readDraft(now.id)) flush()
    const hide = () => document.visibilityState === 'hidden' && flush()
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])

  useEffect(() => {
    const look = () => {
      const now = state.current
      if (!now.base || now.stopped) return
      const id = noteIdNow(now.id)
      const kept = findNote(id)
      if (kept && kept.id !== now.id) {
        now.id = kept.id
        live.current.onId(kept.id)
      }
      if (kept && !sameNote(kept, now.base)) {
        // New words from another device or tab: shown when nothing is being written here. Otherwise the next save
        // finds the difference and keeps both.
        if (!waiting()) {
          now.base = kept
          now.draft = live.current.load(kept)
          now.past = []
          now.future = []
          setDraft(now.draft)
        }
      }
      redraw((value) => value + 1)
    }
    const stopNotes = onNotesChanged(look)
    const stopConflicts = onNoteConflict(({ id, copyId }) => {
      const now = state.current
      if (now.id !== id) return
      // Keep writing in the copy that has this device's words.
      const copy = findNote(copyId)
      if (!copy) return
      now.id = copyId
      now.base = copy
      live.current.onId(copyId)
    })
    return () => {
      stopNotes()
      stopConflicts()
    }
  }, [waiting])

  const now = state.current
  const note = now.base ? (findNote(now.id) ?? now.base) : null
  const saveState: SaveState = full
    ? 'full'
    : timer.current && waiting()
      ? 'saving'
      : note
        ? noteState(note)
        : same(draft, empty)
          ? 'empty'
          : 'draft'
  return {
    draft,
    change,
    note,
    state: saveState,
    flush,
    put,
    undo: now.past.some((item) => !same(item, draft)) ? () => step('past') : undefined,
    redo: now.future.length ? () => step('future') : undefined,
    stop: () => {
      now.stopped = true
      window.clearTimeout(timer.current)
      clearDraft(now.id)
    },
  }
}
