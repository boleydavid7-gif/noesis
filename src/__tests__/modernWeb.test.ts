import { describe, expect, it } from 'vitest'
import { toBase64Url } from '../lib/webauthn'
import { vapidAuthorization, vapidKey } from '../lib/vapid'
import { deviceLabel } from '../lib/passkeys'

const enc = new TextEncoder()

const ecKeys = () =>
  crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as Promise<CryptoKeyPair>

describe('passkeys', () => {
  it('names devices', () => {
    expect(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone')
  })
})

describe('review reminders', () => {
  it('signs a VAPID token the push service can check with the public key', async () => {
    const keys = await ecKeys()
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))
    const jwk = await crypto.subtle.exportKey('jwk', keys.privateKey)
    const publicKey = toBase64Url(pub)
    const key = await vapidKey(publicKey, jwk.d as string)
    const header = await vapidAuthorization(
      'https://fcm.googleapis.com/fcm/send/abc',
      key,
      publicKey,
      'mailto:me@example.com',
      1_700_000_000_000,
    )
    const [, token, k] = header.match(/^vapid t=([^,]+), k=(.+)$/) ?? []
    expect(k).toBe(publicKey)
    const [head, body, signature] = token.split('.')
    const claims = JSON.parse(atob(body.replace(/-/g, '+').replace(/_/g, '/')))
    expect(claims.aud).toBe('https://fcm.googleapis.com')
    expect(claims.exp).toBe(1_700_000_000 + 12 * 3600)
    const sig = Uint8Array.from(
      atob(signature.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (signature.length % 4)) % 4)),
      (c) => c.charCodeAt(0),
    )
    expect(
      await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        keys.publicKey,
        sig,
        enc.encode(`${head}.${body}`),
      ),
    ).toBe(true)
  })
})

describe('books that arrive from outside', () => {
  it('wait until the app takes them, then go straight to it', async () => {
    const { onIncoming, startIncoming } = await import('../lib/incoming')
    let consumer: ((params: { files: { getFile: () => Promise<File> }[] }) => void) | undefined
    ;(globalThis as unknown as { window: unknown }).window = {
      launchQueue: { setConsumer: (fn: typeof consumer) => (consumer = fn) },
    }
    startIncoming()
    consumer?.({ files: [{ getFile: async () => new File(['a'], 'Early.epub') }] })
    await new Promise((resolve) => setTimeout(resolve, 0))
    const taken: string[] = []
    const stop = onIncoming((files) => taken.push(...files.map((file) => file.name)))
    expect(taken).toEqual(['Early.epub'])
    consumer?.({ files: [{ getFile: async () => new File(['b'], 'Later.pdf') }] })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(taken).toEqual(['Early.epub', 'Later.pdf'])
    stop()
  })
})
