// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import JSZip from 'jszip'
import { beforeEach, describe, expect, it } from 'vitest'
import { createBackup, isLocked, openBackup } from '../lib/backup'
import { loadEpubFile, saveEpubFile } from '../lib/library'

const book = (id: string, format: 'epub' | 'pdf' = 'epub') => ({
  id, title: id, author: 'A', progress: 40, chapter: '', updated: '2026-12-01T00:00:00Z', cover: '', format,
}) // prettier-ignore
const note = {
  id: 'n',
  kind: 'note' as const,
  title: 'N',
  body: 'Words',
  source: 's',
  createdAt: '2026-12-01T00:00:00Z',
}
const data = () => ({ books: [book('a/b'), book('p', 'pdf')], notes: [note], paths: [{ id: 'path' }] })
let epub: ArrayBuffer
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory()
  epub = await new JSZip().file('mimetype', 'application/epub+zip').generateAsync({ type: 'arraybuffer' })
  await saveEpubFile('a/b', epub)
  await saveEpubFile('p', new Uint8Array([37, 80, 68, 70]).buffer)
})

/** The same backup with one part changed. */
async function changed(blob: Blob, name: string, value: string | null) {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer())
  if (value === null) zip.remove(name)
  else zip.file(name, value)
  return new Blob([await zip.generateAsync({ type: 'arraybuffer' })])
}

describe('backups', () => {
  it('bring everything back on an empty device, PDFs included', async () => {
    const made = await createBackup(data())
    expect(made.files).toBe(2)
    globalThis.indexedDB = new IDBFactory()
    const { payload, saveFiles } = await openBackup(made.blob)
    expect(payload.books.map((item) => item.id)).toEqual(['a/b', 'p'])
    expect(payload.notes).toEqual([note])
    expect(payload.paths).toEqual([{ id: 'path' }])
    expect(await loadEpubFile('p')).toBeNull()
    expect(await saveFiles()).toBe(2)
    expect(new Uint8Array((await loadEpubFile('a/b'))!)).toEqual(new Uint8Array(epub))
    expect(new Uint8Array((await loadEpubFile('p'))!)).toEqual(new Uint8Array([37, 80, 68, 70]))
  })

  it('never replace a book file that is here', async () => {
    const made = await createBackup(data())
    await saveEpubFile('p', new Uint8Array([1]).buffer)
    expect(await (await openBackup(made.blob)).saveFiles()).toBe(0)
    expect((await loadEpubFile('p'))!.byteLength).toBe(1)
  })

  it('that were changed or cut short restore nothing', async () => {
    const { blob } = await createBackup(data())
    await expect(openBackup(await changed(blob, 'books/p.pdf', 'other'))).rejects.toThrow(/damaged/)
    await expect(openBackup(await changed(blob, 'books/p.pdf', null))).rejects.toThrow(/damaged/)
    await expect(openBackup(await changed(blob, 'manifest.sha256', null))).rejects.toThrow(/damaged/)
    const manifest = await (await JSZip.loadAsync(await blob.arrayBuffer())).file('manifest.json')!.async('string')
    await expect(openBackup(await changed(blob, 'manifest.json', manifest.replace('Words', 'Lies!')))).rejects.toThrow(
      /damaged/,
    )
    await expect(openBackup(blob.slice(0, blob.size - 40))).rejects.toThrow()
    await expect(openBackup(new Blob(['not a zip']))).rejects.toThrow()
  })

  it('from the first version still open', async () => {
    const zip = new JSZip()
    zip.file(
      'manifest.json',
      JSON.stringify({ version: 1, createdAt: '', books: [book('old')], notes: [note], paths: [] }),
    )
    zip.file('books/old.epub', epub)
    const opened = await openBackup(new Blob([await zip.generateAsync({ type: 'arraybuffer' })]))
    expect(opened.payload.books).toHaveLength(1)
    expect(await opened.saveFiles()).toBe(1)
  })

  it('locked with a passphrase open only with it, and show nothing without it', async () => {
    const { blob } = await createBackup(data(), 'a long passphrase')
    expect(await isLocked(blob)).toBe(true)
    const raw = new TextDecoder('latin1').decode(await blob.arrayBuffer())
    expect(raw).not.toContain('manifest')
    expect(raw).not.toContain('Words')
    await expect(openBackup(blob, 'a wrong passphrase')).rejects.toThrow(/passphrase/)
    expect((await openBackup(blob, 'a long passphrase')).payload.notes[0].body).toBe('Words')
    // One byte changed anywhere, the header included, and it does not open.
    for (const at of [10, 20, 33, blob.size - 5]) {
      const bytes = new Uint8Array(await blob.arrayBuffer())
      bytes[at] ^= 1
      await expect(openBackup(new Blob([bytes]), 'a long passphrase')).rejects.toThrow()
    }
    await expect(createBackup(data(), 'short')).rejects.toThrow(/at least/)
  }, 60_000)
})
