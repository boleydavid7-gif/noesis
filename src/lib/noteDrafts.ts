// Words typed but not yet part of a note: written on every change, so closing the app loses nothing.

import type { BrainNote } from './knowledge'
import { store } from './profile'

export type StoredDraft<D = unknown> = { draft: D; at: string; base?: BrainNote }
const KEY = 'noesis:note-drafts:v1'

function all(): Record<string, StoredDraft> {
  try {
    const value = JSON.parse(store.getItem(KEY) ?? '{}') as unknown
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, StoredDraft>) : {}
  } catch {
    return {}
  }
}

function write(drafts: Record<string, StoredDraft>): void {
  try {
    if (Object.keys(drafts).length) store.setItem(KEY, JSON.stringify(drafts))
    else store.removeItem(KEY)
  } catch {
    // Storage is full: saving the note itself says so.
  }
}

export function readDraft<D>(key: string): StoredDraft<D> | null {
  const found = all()[key]
  return found && typeof found === 'object' && found.draft ? (found as StoredDraft<D>) : null
}
/** The notes with unfinished words, the latest first. */
export const readDrafts = (): string[] =>
  Object.entries(all())
    .sort(([, a], [, b]) => String(b?.at).localeCompare(String(a?.at)))
    .map(([key]) => key)

export const writeDraft = <D>(key: string, draft: D, base?: BrainNote): void =>
  write({ ...all(), [key]: { draft, base, at: new Date().toISOString() } })

export function clearDraft(key: string): void {
  const drafts = all()
  if (!(key in drafts)) return
  delete drafts[key]
  write(drafts)
}

export function moveDraft(from: string, to: string): void {
  const drafts = all()
  if (!(from in drafts)) return
  drafts[to] = drafts[from]
  delete drafts[from]
  write(drafts)
}
