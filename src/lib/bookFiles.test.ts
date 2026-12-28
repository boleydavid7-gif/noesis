import { beforeEach, describe, expect, it, vi } from 'vitest'

const library = vi.hoisted(() => ({ files: new Map<string, ArrayBuffer>() }))
const account = vi.hoisted(() => ({ result: null as ArrayBuffer | null }))
const cloud = vi.hoisted(() => ({ result: null as ArrayBuffer | null, connections: [] as unknown[] }))

vi.mock('./library', () => ({
  loadEpubFile: async (id: string) => library.files.get(id) ?? null,
  saveEpubFile: async (id: string, bytes: ArrayBuffer) => void library.files.set(id, bytes),
}))
vi.mock('./accountLibrary', () => ({
  downloadAccountBook: async () => account.result,
  indexDownloadedBook: async () => undefined,
}))
vi.mock('./cloudProviders', () => ({ seesFolders: () => false, readCloudConnections: () => cloud.connections }))
vi.mock('./cloudSync', () => ({ downloadCloudBook: async () => cloud.result }))

import JSZip from 'jszip'
import { BookNotFoundError, openBookFile } from './bookFiles'

const book = { id: 'b1', title: 'B', format: 'epub' } as never
const bytes = (n: number) => new Uint8Array(n).buffer
const archive = () => new JSZip().file('mimetype', 'application/epub+zip').generateAsync({ type: 'arraybuffer' })

describe('opening a book file', () => {
  beforeEach(() => {
    library.files.clear()
    account.result = null
    cloud.result = null
    cloud.connections = [{ provider: 'dropbox' }]
  })

  it('uses the copy on this device', async () => {
    library.files.set('b1', bytes(3))
    expect((await openBookFile(book)).byteLength).toBe(3)
  })

  it('fetches from the account when the device does not have it, and keeps it', async () => {
    account.result = await archive()
    expect(await openBookFile(book)).toBe(account.result)
    expect(library.files.get('b1')).toBe(account.result)
  })

  it('falls back to a connected cloud', async () => {
    cloud.result = await archive()
    expect(await openBookFile(book)).toBe(cloud.result)
  })

  it('does not keep a file from a cloud that is not a book', async () => {
    cloud.result = bytes(7)
    await expect(openBookFile(book)).rejects.toThrow(/damaged/)
    expect(library.files.size).toBe(0)
  })

  it('says the book was not found when it is nowhere', async () => {
    await expect(openBookFile(book)).rejects.toBeInstanceOf(BookNotFoundError)
    await expect(openBookFile(book)).rejects.toThrow(/Book not found/)
  })
})
