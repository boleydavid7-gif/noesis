// @vitest-environment jsdom
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { makePageSafe } from '../lib/bookSafety'
import { cleanBooks } from '../lib/library'
import { openZip, checkArchive, readPart } from '../lib/safeZip'
import { decodeCollection, packJson, unpackJson } from '../lib/share'
import { openOutside, readerFrame, sameServer, webLink } from '../lib/safeUrl'
import { mobiToDraft } from '../lib/convert/mobi'
import { fb2ToDraft } from '../lib/convert/documents'
import { tidyHtml } from '../lib/convert/html'

const page = (body: string, head = '') => {
  const doc = new DOMParser().parseFromString(
    `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:xlink="http://www.w3.org/1999/xlink"><head>${head}</head><body>${body}</body></html>`,
    'application/xhtml+xml',
  )
  makePageSafe(doc)
  return new XMLSerializer().serializeToString(doc)
}

describe('a book’s pages', () => {
  it('lose scripts, frames, handlers and script links', () => {
    const out = page(
      '<p onclick="x()">Words</p><script>steal()</script><iframe src="https://e.test"/><object data="x.swf"/>' +
        '<a href=" java&#10;script:x()">a</a><a href="data:text/html,x">b</a><form action="https://e.test"><p>Kept</p></form>' +
        '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><script>x()</script><a xlink:href="javascript:x()"/></svg>',
    )
    expect(out).toContain('Words')
    expect(out).toContain('Kept')
    expect(out).not.toMatch(/<script|<iframe|<object|<form|onclick|onload|script:|data:text/i)
  })

  it('call no outside server', () => {
    const out = page(
      '<img src="https://t.test/pixel.gif"/><img src="//t.test/p"/><img srcset="a.png 1x, https://t.test/b.png 2x"/>' +
        '<video poster="http://t.test/p" src="blob:https://noesis.test/1"/><img src="blob:https://noesis.test/2"/><img src="pic.png"/>' +
        '<svg xmlns="http://www.w3.org/2000/svg"><image xlink:href="https://t.test/x"/></svg><a href="https://site.test/read">link</a>',
      '<link rel="preconnect" href="https://t.test"/><meta http-equiv="refresh" content="0;url=https://t.test"/>',
    )
    expect(out).not.toContain('t.test')
    expect(out).toContain('blob:https://noesis.test/2')
    expect(out).toContain('pic.png')
    // A link the reader can see and choose is part of the book.
    expect(out).toContain('https://site.test/read')
    // What the clean-up cannot see (styles) is held by the page's own policy.
    expect(out).toMatch(/Content-Security-Policy" content="default-src 'none'; img-src blob: data:/)
  })
})

const zipOf = (files: Record<string, string | Uint8Array>) => {
  const zip = new JSZip()
  for (const [name, value] of Object.entries(files)) zip.file(name, value)
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
const buffer = (bytes: Uint8Array) => bytes.slice().buffer as ArrayBuffer
const limits = { file: 1_000_000, entries: 5, entry: 100_000, total: 150_000 }

describe('archives', () => {
  it('that unpack to too much are refused before they are unpacked', async () => {
    const bomb = await zipOf({ 'a.txt': new Uint8Array(5_000_000) })
    expect(bomb.length).toBeLessThan(10_000)
    await expect(openZip(buffer(bomb), limits)).rejects.toThrow(/unpacks to more/)
    const many = await zipOf({ a: new Uint8Array(90_000), b: new Uint8Array(90_000) })
    await expect(openZip(buffer(many), limits)).rejects.toThrow(/unpacks to more/)
    await expect(
      openZip(buffer(await zipOf(Object.fromEntries('abcdefg'.split('').map((n) => [n, n])))), limits),
    ).rejects.toThrow(/too many/)
    await expect(openZip(new ArrayBuffer(1_000_001), limits)).rejects.toThrow(/over/)
  })

  it('that lie about their size are stopped while unpacking', async () => {
    const bomb = await zipOf({ 'a.txt': new Uint8Array(5_000_000) })
    // The size each header claims, rewritten to ten bytes.
    const view = new DataView(bomb.buffer, bomb.byteOffset, bomb.byteLength)
    for (let at = 0; at < bomb.length - 4; at += 1) {
      if (view.getUint32(at, true) === 0x04034b50) view.setUint32(at + 22, 10, true)
      if (view.getUint32(at, true) === 0x02014b50) view.setUint32(at + 24, 10, true)
    }
    const zip = await openZip(buffer(bomb), limits)
    await expect(readPart(zip.file('a.txt')!, 100_000)).rejects.toThrow(/unpacks to more|damaged/)
  })

  it('with parts that point outside are refused, and ordinary books pass', async () => {
    const evil = await zipOf({ '../../x.txt': 'x' })
    await expect(openZip(buffer(evil))).rejects.toThrow(/outside/)
    await expect(
      checkArchive(buffer(await zipOf({ 'OEBPS/ch1.xhtml': '<p/>', '..dots.txt': 'x' }))),
    ).resolves.toBeDefined()
    await expect(openZip(new TextEncoder().encode('<html>').buffer as ArrayBuffer)).rejects.toThrow(/damaged/)
  })

  it('a shared link cannot unpack without end', async () => {
    const code = await packJson({ title: 't', quotes: [], pad: 'a'.repeat(5_000_000) })
    expect(code.length).toBeLessThan(20_000)
    expect(await unpackJson(code)).toBeNull()
    expect(await decodeCollection(code)).toBeNull()
    expect(await decodeCollection(await packJson({ title: 't', quotes: [{ text: 'q' }] }))).toMatchObject({
      title: 't',
    })
  })
})

describe('other formats', () => {
  it('a Kindle file whose records repeat the file is refused', () => {
    const data = new Uint8Array(4_000)
    const view = new DataView(data.buffer)
    const count = 200
    view.setUint16(76, count)
    for (let i = 0; i < count; i += 1)
      view.setUint32(78 + i * 8, i === 0 ? 3_000 : i === 1 ? 3_100 : i % 2 ? 3_999 : 100)
    view.setUint16(3_000, 1)
    view.setUint16(3_008, count)
    expect(() => mobiToDraft(data.buffer, 'x.mobi')).toThrow(/damaged/)
  })

  it('pictures that can carry scripts are left out, and markup is cleaned', () => {
    const draft = fb2ToDraft(
      '<FictionBook><body><section><p>Hi<script>x()</script></p></section></body><binary id="a" content-type="image/svg+xml">PHN2Zz4=</binary></FictionBook>',
      'x.fb2',
    )
    expect(draft.pictures).toEqual([])
    expect(
      tidyHtml('<p onclick="x()">a<img src="https://t.test/x"><a href="javascript:x()">b</a></p><script>x()</script>', {
        images: true,
      }),
    ).toBe('<p>a<a>b</a></p>')
  })
})

describe('addresses inside books, backups and synced lists', () => {
  it('only web addresses are links', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,x',
      'file:///etc/passwd',
      'blob:x',
      '//x.test',
      'https://a:b@x.test/',
    ])
      expect(webLink(bad)).toBeUndefined()
    expect(openOutside('javascript:alert(1)')).toBe(false)
    const [book] = cleanBooks([
      {
        id: 'b',
        title: 't',
        author: 'a',
        externalUrl: 'javascript:x()',
        readerUrl: 'https://archive.org/x',
        coverUrl: '/api/cover?url=x',
      },
    ])
    expect(book.externalUrl).toBeUndefined()
    expect(book.readerUrl).toBe('https://archive.org/x')
    expect(book.coverUrl).toBe('/api/cover?url=x')
    expect(cleanBooks([null, { id: 1 }, 'x'])).toEqual([])
  })

  it('only the Internet Archive’s reader is framed', () => {
    expect(readerFrame('https://archive.org/embed/x')).toBeTruthy()
    for (const bad of ['https://archive.org.evil.test/', 'https://evilarchive.org/', 'http://archive.org/', '/'])
      expect(readerFrame(bad)).toBeUndefined()
  })

  it('a catalog’s password goes only to that catalog', () => {
    expect(sameServer('https://books.test/opds', 'https://books.test/get/1.epub')).toBe(true)
    for (const other of [
      'https://cdn.test/1',
      'http://books.test/1',
      'https://books.test:8443/1',
      'https://books.test.evil.test/',
    ])
      expect(sameServer('https://books.test/opds', other)).toBe(false)
  })
})
