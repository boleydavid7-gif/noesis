import { describe, expect, it } from 'vitest'
import { currentBook } from '../Home'
import { pausedQuestion } from '../Subjects'
import type { LibraryBook } from '../lib/library'
import { sanitizeSettings } from '../lib/settings'

const book = (id: string, more: Partial<LibraryBook> = {}) =>
  ({
    id,
    title: id,
    author: '',
    progress: 0,
    chapter: '',
    cover: '',
    format: 'epub',
    updated: '2026-01-01',
    ...more,
  }) as LibraryBook

describe('the book on Home', () => {
  it('is the one read last, not one finished since or read elsewhere', () => {
    const books = [
      book('old', { progress: 20, updated: '2026-01-02' }),
      book('reading', { progress: 40, updated: '2026-01-05' }),
      book('done', { progress: 100, finished: '2026-01-09', updated: '2026-01-09' }),
      book('kindle', { format: 'external', progress: 50, updated: '2026-01-10' }),
    ]
    expect(currentBook(books)?.id).toBe('reading')
  })
  it('is the newest unopened book when none is started, and nothing when all are read', () => {
    expect(currentBook([book('a', { added: '2026-01-01' }), book('b', { added: '2026-02-01' })])?.id).toBe('b')
    expect(currentBook([book('a', { finished: 'x', progress: 100 })])).toBeUndefined()
  })
})

it('has no paused question without rabbit holes', () => {
  expect(pausedQuestion([])).toBeUndefined()
})

it('keeps the library order chosen before, and accepts the new ones', () => {
  expect(sanitizeSettings({ library: { defaultSort: 'title' } }).library.defaultSort).toBe('title')
  expect(sanitizeSettings({ library: { defaultSort: 'author' } }).library.defaultSort).toBe('author')
  expect(sanitizeSettings({ library: { defaultSort: 'size' } }).library.defaultSort).toBe('recent')
})
