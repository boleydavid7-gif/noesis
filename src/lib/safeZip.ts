// Opening ZIP archives that came from anywhere (EPUB, comics, Word files, backups) without trusting what they say
// about themselves: a small file can claim, or turn into, far more than a device can hold.

import JSZip, { type JSZipObject } from 'jszip'

const MB = 1024 * 1024
export type ZipLimits = { file: number; entries: number; entry: number; total: number }
/** Generous for real books: long illustrated EPUBs and comics fit well inside. */
export const BOOK_LIMITS: ZipLimits = { file: 500 * MB, entries: 20_000, entry: 200 * MB, total: 1_000 * MB }
export const BACKUP_LIMITS: ZipLimits = { file: 2_000 * MB, entries: 60_000, entry: 500 * MB, total: 3_000 * MB }

export class UnsafeFileError extends Error {}

/** A name that stays inside the archive: no way up, no absolute or drive paths, no control characters. */
const safeName = (name: string) =>
  // eslint-disable-next-line no-control-regex
  !/^[\\/]|^[a-z]:|(^|[\\/])\.\.([\\/]|$)|[\x00-\x1f]/i.test(name)

type Declared = { _data?: { compressedSize?: number; uncompressedSize?: number } }

export async function openZip(data: ArrayBuffer | Blob, limits: ZipLimits = BOOK_LIMITS): Promise<JSZip> {
  const size = data instanceof Blob ? data.size : data.byteLength
  if (size > limits.file) throw new UnsafeFileError(`This file is over ${Math.round(limits.file / MB)} MB.`)
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(data)
  } catch {
    throw new Error('This file is damaged or is not the kind it says it is.')
  }
  const entries = Object.values(zip.files)
  if (entries.length > limits.entries) throw new UnsafeFileError('This file holds too many parts to open safely.')
  let total = 0
  for (const entry of entries) {
    // JSZip tidies names as it reads; the archive's own name is what is checked.
    if (!safeName((entry as JSZipObject & { unsafeOriginalName?: string }).unsafeOriginalName ?? entry.name))
      throw new UnsafeFileError('This file has parts that point outside it, so it was not opened.')
    const declared = Number((entry as unknown as Declared)._data?.uncompressedSize ?? 0)
    total += declared
    if (declared > limits.entry || total > limits.total)
      throw new UnsafeFileError('This file unpacks to more than Noesis can open safely.')
  }
  return zip
}

/** One part of an archive, stopping as soon as it grows past `limit` whatever size the archive claimed. */
export function readPart(entry: JSZipObject, limit = BOOK_LIMITS.entry, keep = true): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const pieces: Uint8Array[] = []
    let size = 0
    // JSZip streams a part in small pieces; pausing it is how it is told to stop.
    const stream = (
      entry as unknown as {
        internalStream: (type: 'uint8array') => {
          on: (event: string, run: (value: never) => void) => unknown
          resume: () => void
          pause: () => void
        }
      }
    ).internalStream('uint8array')
    stream.on('data', (piece: Uint8Array) => {
      size += piece.length
      if (size > limit) {
        stream.pause()
        pieces.length = 0
        reject(new UnsafeFileError('This file unpacks to more than Noesis can open safely.'))
      } else if (keep) pieces.push(piece)
    })
    stream.on('error', () => reject(new Error('Part of this file is damaged.')))
    stream.on('end', () => {
      const out = new Uint8Array(keep ? size : 0)
      let at = 0
      for (const piece of pieces) {
        out.set(piece, at)
        at += piece.length
      }
      resolve(out)
    })
    stream.resume()
  })
}

export const readText = async (entry: JSZipObject | null | undefined, limit = 50 * MB) =>
  entry ? new TextDecoder().decode(await readPart(entry, limit)) : undefined

/**
 * For archives another library unpacks (epub.js): every part that could be far bigger than it says is unpacked once
 * here, counted and thrown away. Deflate grows a file at most 1,032 times, so small books skip the work.
 */
export async function checkArchive(data: ArrayBuffer, limits: ZipLimits = BOOK_LIMITS): Promise<JSZip> {
  const zip = await openZip(data, limits)
  if (data.byteLength * 1032 <= 100 * MB) return zip
  let left = limits.total
  for (const entry of Object.values(zip.files)) {
    if (entry.dir) continue
    const sizes = (entry as unknown as Declared)._data
    const declared = sizes?.uncompressedSize ?? 0
    // Stored as it is, or already checked against its own claim by JSZip when read.
    await readPart(entry, Math.min(limits.entry, left, declared), false)
    left -= declared
  }
  return zip
}
