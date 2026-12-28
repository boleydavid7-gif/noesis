// A passkey device in software: makes real registrations and sign-ins, signed with real keys, so the server's checks
// are tested against what a browser sends rather than against a stand-in.
import { toBase64Url } from '../../lib/webauthn'

const enc = new TextEncoder()
const sha256 = async (bytes: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
const join = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]))

function head(major: number, value: number): Uint8Array {
  if (value < 24) return Uint8Array.of((major << 5) | value)
  if (value < 256) return Uint8Array.of((major << 5) | 24, value)
  return Uint8Array.of((major << 5) | 25, value >> 8, value & 0xff)
}
/** Just enough CBOR for an attestation object and a COSE key. */
export function cbor(value: unknown): Uint8Array {
  if (typeof value === 'number') return value >= 0 ? head(0, value) : head(1, -1 - value)
  if (typeof value === 'string') return join(head(3, enc.encode(value).length), enc.encode(value))
  if (value instanceof Uint8Array) return join(head(2, value.length), value)
  if (value instanceof Map)
    return join(head(5, value.size), ...[...value].flatMap(([key, item]) => [cbor(key), cbor(item)]))
  throw new Error('cbor')
}

function rawToDer(raw: Uint8Array): Uint8Array {
  const part = (bytes: Uint8Array) => {
    let at = 0
    while (at < bytes.length - 1 && bytes[at] === 0) at += 1
    let value = bytes.slice(at)
    if (value[0] & 0x80) value = Uint8Array.from([0, ...value])
    return Uint8Array.from([0x02, value.length, ...value])
  }
  const body = join(part(raw.slice(0, 32)), part(raw.slice(32)))
  return Uint8Array.from([0x30, body.length, ...body])
}

export type Twist = { origin?: string; rpId?: string; challenge?: string; type?: string; verified?: boolean }

export async function softAuthenticator(site: { origin: string; rpId: string }) {
  const keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  const point = new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey))
  const id = crypto.getRandomValues(new Uint8Array(32))
  let counter = 0
  const client = (type: string, challenge: string, twist: Twist) =>
    Uint8Array.from(
      enc.encode(
        JSON.stringify({
          type: twist.type ?? type,
          challenge: twist.challenge ?? challenge,
          origin: twist.origin ?? site.origin,
          crossOrigin: false,
        }),
      ),
    )
  const flags = (twist: Twist, extra = 0) => 0x01 | (twist.verified === false ? 0 : 0x04) | extra
  const count = () => Uint8Array.of(0, 0, counter >> 8, counter & 0xff)
  return {
    id: toBase64Url(id),
    rewind: () => (counter = 0),
    async register(challenge: string, twist: Twist = {}) {
      const cose = cbor(
        new Map<number, unknown>([
          [1, 2],
          [3, -7],
          [-1, 1],
          [-2, point.slice(1, 33)],
          [-3, point.slice(33)],
        ]),
      )
      const authData = join(
        await sha256(Uint8Array.from(enc.encode(twist.rpId ?? site.rpId))),
        Uint8Array.of(flags(twist, 0x40)),
        count(),
        new Uint8Array(16),
        Uint8Array.of(0, id.length),
        id,
        cose,
      )
      const attestationObject = cbor(
        new Map<string, unknown>([
          ['fmt', 'none'],
          ['attStmt', new Map()],
          ['authData', authData],
        ]),
      )
      return {
        id: toBase64Url(id),
        rawId: toBase64Url(id),
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: toBase64Url(client('webauthn.create', challenge, twist)),
          attestationObject: toBase64Url(attestationObject),
          transports: ['internal'],
          publicKeyAlgorithm: -7,
        },
      }
    },
    async signIn(challenge: string, twist: Twist = {}) {
      counter += 1
      const clientData = client('webauthn.get', challenge, twist)
      const authData = join(
        await sha256(Uint8Array.from(enc.encode(twist.rpId ?? site.rpId))),
        Uint8Array.of(flags(twist)),
        count(),
      )
      const raw = new Uint8Array(
        await crypto.subtle.sign(
          { name: 'ECDSA', hash: 'SHA-256' },
          keys.privateKey,
          Uint8Array.from(join(authData, await sha256(clientData))),
        ),
      )
      return {
        id: toBase64Url(id),
        rawId: toBase64Url(id),
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: toBase64Url(clientData),
          authenticatorData: toBase64Url(authData),
          signature: toBase64Url(rawToDer(raw)),
        },
      }
    },
  }
}
