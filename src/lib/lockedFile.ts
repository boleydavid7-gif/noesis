// A backup locked with a passphrase, on this device, before it is saved anywhere. AES-256-GCM with a key made from the
// passphrase (PBKDF2, SHA-256); the beginning of the file, which says how it was locked, is covered too, so a changed
// byte anywhere means it does not open. Noesis never sees or keeps the passphrase and cannot recover it.

const MAGIC = new TextEncoder().encode('NOESIS1\n')
const ROUNDS = 600_000
const HEAD = MAGIC.length + 4 + 16 + 12
export const PASSPHRASE_MIN = 10

const bytes = (value: Uint8Array) => value as Uint8Array<ArrayBuffer>

async function keyFor(passphrase: string, salt: Uint8Array, rounds: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase.normalize('NFKC')),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: rounds },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

export async function lockFile(data: ArrayBuffer, passphrase: string): Promise<Blob> {
  if (passphrase.length < PASSPHRASE_MIN) throw new Error(`Use at least ${PASSPHRASE_MIN} characters.`)
  const head = new Uint8Array(HEAD)
  head.set(MAGIC)
  new DataView(head.buffer).setUint32(MAGIC.length, ROUNDS)
  const salt = crypto.getRandomValues(head.subarray(MAGIC.length + 4, MAGIC.length + 20))
  const iv = crypto.getRandomValues(head.subarray(MAGIC.length + 20))
  const key = await keyFor(passphrase, salt, ROUNDS)
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: bytes(iv), additionalData: head }, key, data)
  return new Blob([head, locked], { type: 'application/octet-stream' })
}

export async function isLocked(file: Blob): Promise<boolean> {
  const start = new Uint8Array(await file.slice(0, MAGIC.length).arrayBuffer())
  return start.length === MAGIC.length && MAGIC.every((byte, index) => start[index] === byte)
}

export async function unlockFile(file: Blob, passphrase: string): Promise<ArrayBuffer> {
  const head = new Uint8Array(await file.slice(0, HEAD).arrayBuffer())
  const rounds = head.length === HEAD ? new DataView(head.buffer).getUint32(MAGIC.length) : 0
  // A file cannot ask for so many rounds that the device hangs, or so few that the lock means nothing.
  if (rounds < 100_000 || rounds > 10_000_000) throw new Error('This backup is damaged.')
  const key = await keyFor(passphrase, head.subarray(MAGIC.length + 4, MAGIC.length + 20), rounds)
  try {
    return await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes(head.subarray(MAGIC.length + 20)), additionalData: head },
      key,
      await file.slice(HEAD).arrayBuffer(),
    )
  } catch {
    throw new Error('That passphrase does not open this backup, or the file is damaged.')
  }
}
