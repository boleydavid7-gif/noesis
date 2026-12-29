// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const cloud = vi.hoisted(() => ({
  connections: [] as Array<Record<string, unknown>>,
  files: new Map<string, ArrayBuffer>(),
  fail: '' as string,
  spoil: false,
}))
vi.mock('../lib/cloudProviders', () => ({
  readCloudConnections: () => cloud.connections,
  seesFolders: () => false,
  cloudConnectionUsable: (item: { expired?: boolean }) => !item.expired,
  freshCloudConnection: async (item: unknown) => item,
  readCloudFile: async (_: unknown, path: string) => {
    if (cloud.fail) throw new Error(cloud.fail)
    return cloud.files.get(path) ?? null
  },
  writeCloudFile: async (_: unknown, path: string, data: Blob) => {
    const bytes = await new Promise<ArrayBuffer>((done) => {
      const reader = new FileReader()
      reader.onload = () => done(reader.result as ArrayBuffer)
      reader.readAsArrayBuffer(data)
    })
    cloud.files.set(path, cloud.spoil ? bytes.slice(0, 5) : bytes)
  },
}))
vi.mock('../lib/accountLibrary', () => ({
  downloadAccountBook: async () => null,
  indexDownloadedBook: async () => undefined,
}))

import { fetchKept, fileStatus, freeSpace, keepOffline, downloadBook } from '../lib/availability'
import { fileMoves, forgetFailure } from '../lib/fileMoves'
import { openBookFile } from '../lib/bookFiles'
import {
  filesHere,
  loadBookText,
  loadEpubFile,
  readLibraryBooks,
  saveBookText,
  saveEpubFile,
  upsertLibraryBook,
  writeSyncedBooks,
  type LibraryBook,
} from '../lib/library'
import { setProfileForTests, store } from '../lib/profile'

const pdf = (text = 'words') => new TextEncoder().encode(`%PDF-1.7 ${text}`).slice().buffer
const book = {
  id: 'b1',
  title: 'B',
  author: '',
  format: 'pdf',
  progress: 42,
  cfi: 'here',
  updated: '2026-01-01',
  chapter: '',
  cover: '',
} as LibraryBook
const PATH = 'books/b1.pdf'
const dropbox = { provider: 'dropbox', ownerUserId: 'ada' }
const online = (value: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value)
const status = async (item = book) =>
  fileStatus(item, {
    here: await filesHere(),
    kept: new Set(JSON.parse(store.getItem('noesis:keep-offline:v1') ?? '[]') as string[]),
    moves: fileMoves(),
  })?.state

beforeEach(() => {
  localStorage.clear()
  setProfileForTests('ada')
  globalThis.indexedDB = new IDBFactory()
  Object.assign(cloud, { connections: [dropbox], fail: '', spoil: false })
  cloud.files.clear()
  forgetFailure('b1')
  online(true)
})

describe('freeing space', () => {
  it('removes the file only after the same bytes were read back, and keeps everything else', async () => {
    upsertLibraryBook(book)
    await saveEpubFile('b1', pdf())
    await saveBookText('b1', 'the text')
    cloud.files.set(PATH, pdf())
    expect(await freeSpace(book)).toMatchObject({ from: 'Dropbox' })
    expect(await loadEpubFile('b1')).toBeNull()
    expect(await loadBookText('b1')).toBe('the text')
    expect(readLibraryBooks()[0]).toMatchObject({ progress: 42, cfi: 'here' })
    expect(await status({ ...book, cloudAt: 'x' })).toBe('online')
    expect(new Uint8Array(await openBookFile(book))).toEqual(new Uint8Array(pdf()))
    expect(await status()).toBe('offline')
  })

  it('uploads a book that is only here, checks it, then removes it', async () => {
    await saveEpubFile('b1', pdf())
    await freeSpace(book)
    expect(cloud.files.has(PATH)).toBe(true)
    expect(await status()).toBe('online')
  })

  it.each([
    ['the online copy is another file', () => cloud.files.set(PATH, pdf('other')), /not the same file/],
    ['the cloud cannot be read', () => (cloud.fail = 'Dropbox could not read it (500).'), /could not be checked/],
    ['the upload arrives broken', () => (cloud.spoil = true), /could not be verified/],
    ['no storage is connected', () => (cloud.connections = []), /only copy/],
    ['the connection has expired', () => (cloud.connections = [{ ...dropbox, expired: true }]), /expired/],
    ['the device is offline', () => online(false), /offline/],
  ])('keeps the file when %s', async (_, arrange, message) => {
    await saveEpubFile('b1', pdf())
    arrange()
    await expect(freeSpace(book)).rejects.toThrow(message)
    expect(await loadEpubFile('b1')).not.toBeNull()
    expect(await status()).toBe('offline')
  })

  it('does not trust a record that the book was uploaded', async () => {
    store.setItem('noesis:cloud-uploaded:dropbox', '["b1"]')
    await saveEpubFile('b1', pdf())
    cloud.fail = 'Dropbox could not read it (404).'
    await expect(freeSpace({ ...book, cloudAt: '2026-01-01' })).rejects.toThrow()
    expect(await loadEpubFile('b1')).not.toBeNull()
  })
})

describe('downloading and keeping', () => {
  it('shows a failed download with its reason, and recovers', async () => {
    cloud.fail = 'Failed to fetch'
    await expect(downloadBook(book)).rejects.toThrow(/interrupted/)
    expect(await status()).toBe('failed')
    cloud.fail = 'Your cloud connection has expired. Reconnect it from Cloud Backup.'
    await expect(downloadBook(book)).rejects.toThrow(/Reconnect/)
    online(false)
    await expect(downloadBook(book)).rejects.toThrow(/Connect to the internet/)
    online(true)
    cloud.fail = ''
    cloud.files.set(PATH, pdf())
    const running = downloadBook(book)
    expect(await status()).toBe('syncing')
    await running
    expect(await status()).toBe('offline')
  })

  it('never keeps half a file', async () => {
    cloud.files.set(PATH, new TextEncoder().encode('<html>Sign in').slice().buffer)
    await expect(downloadBook(book)).rejects.toThrow(/damaged/)
    expect(await loadEpubFile('b1')).toBeNull()
  })

  it('finishes a kept book’s download later, when the first try was cut off', async () => {
    upsertLibraryBook(book)
    cloud.fail = 'Failed to fetch'
    await expect(keepOffline(book, true)).rejects.toThrow()
    cloud.fail = ''
    cloud.files.set(PATH, pdf())
    await fetchKept()
    expect(await status()).toBe('always')
    await keepOffline(book, false)
    expect(await status()).toBe('offline')
  })

  it('says a book is not here when no online copy is known, and nothing for a link', async () => {
    cloud.connections = []
    expect(await status()).toBe('missing')
    expect(await status({ ...book, format: 'web' })).toBeUndefined()
  })
})

it('a page turned while a sync ran is not turned back by it', () => {
  upsertLibraryBook({ ...book, progress: 10, updated: '2026-01-01' })
  const synced = readLibraryBooks().map((item) => ({ ...item, cloudAt: 'now' }))
  upsertLibraryBook({ ...readLibraryBooks()[0], progress: 60, updated: '2026-01-02' })
  expect(writeSyncedBooks(synced)[0]).toMatchObject({ progress: 60, cloudAt: 'now' })
})
