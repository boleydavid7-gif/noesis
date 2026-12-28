// The Worker's account helpers that need the Supabase service role (a Worker secret, never in the app): registering
// and signing in with a passkey, deleting an account, and sending review reminders on a schedule.

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server'
import { cancelForDeletion, personFrom, type Person, type PlusEnv } from './workerPlus'
import { isPushService } from './lib/pushService'
import { fromBase64Url, toBase64Url } from './lib/webauthn'
import { vapidAuthorization, vapidKey } from './lib/vapid'
import { reply, serviceRole, type Fetcher } from './workerSafe'

export type AccountEnv = PlusEnv & {
  VAPID_PUBLIC_KEY?: string
  VAPID_PRIVATE_KEY?: string
  VAPID_SUBJECT?: string
}

const NOT_READY = 'Passkeys are not set up on the server yet.'
const refuse = () => reply({ error: 'That passkey did not sign in. Try again, or sign in with your email.' }, 401)

// ES256 and RS256: what platform authenticators make, and what the table allows.
const ALGORITHMS = [-7, -257]
type Purpose = 'register' | 'authenticate'
type Call = NonNullable<ReturnType<typeof serviceRole>>

/** The site a passkey here belongs to: exactly the host that was asked, and exactly its origin. */
function site(request: Request): { rpID: string; origin: string } {
  const url = new URL(request.url)
  return { rpID: url.hostname, origin: url.origin }
}

async function keepChallenge(call: Call, challenge: string, purpose: Purpose, user?: string): Promise<boolean> {
  await call(`/rest/v1/noesis_passkey_challenges?expires_at=lt.${new Date().toISOString()}`, { method: 'DELETE' })
  const made = await call('/rest/v1/noesis_passkey_challenges', {
    method: 'POST',
    body: JSON.stringify({ challenge, purpose, user_id: user ?? null }),
  })
  return made.ok
}

/** Takes a challenge once: it must be unexpired, made for this purpose and (registering) for this person. */
async function takeChallenge(call: Call, clientDataJSON: string, purpose: Purpose, user?: string): Promise<string> {
  let challenge = ''
  try {
    challenge = String(JSON.parse(new TextDecoder().decode(fromBase64Url(clientDataJSON))).challenge ?? '')
  } catch {
    return ''
  }
  if (!challenge) return ''
  const owner = user ? `user_id=eq.${encodeURIComponent(user)}` : 'user_id=is.null'
  const taken = await call(
    `/rest/v1/noesis_passkey_challenges?challenge=eq.${encodeURIComponent(challenge)}&purpose=eq.${purpose}&${owner}&expires_at=gte.${new Date().toISOString()}`,
    { method: 'DELETE', headers: { prefer: 'return=representation' } },
  )
  return taken.ok && ((await taken.json()) as unknown[]).length === 1 ? challenge : ''
}

const text = (value: unknown, max = 8_000): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max

async function registerBegin(request: Request, call: Call, person: Person): Promise<Response> {
  const { rpID } = site(request)
  const held = await call(
    `/rest/v1/noesis_passkeys?user_id=eq.${encodeURIComponent(person.id)}&key_format=eq.cose&select=credential_id`,
  )
  if (!held.ok) return reply({ error: NOT_READY }, 503)
  const rows = (await held.json()) as Array<{ credential_id: string }>
  if (rows.length >= 20) return reply({ error: 'This account has 20 passkeys. Remove one first.' }, 409)
  const options = await generateRegistrationOptions({
    rpName: 'Noesis',
    rpID,
    userID: new TextEncoder().encode(person.id),
    userName: person.email!,
    userDisplayName: person.email!,
    attestationType: 'none',
    excludeCredentials: rows.map((row) => ({ id: row.credential_id })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    supportedAlgorithmIDs: ALGORITHMS,
  })
  if (!(await keepChallenge(call, options.challenge, 'register', person.id))) return reply({ error: NOT_READY }, 503)
  return reply({ options })
}

async function registerFinish(
  request: Request,
  call: Call,
  person: Person,
  body: Record<string, unknown>,
): Promise<Response> {
  const response = body.response as RegistrationResponseJSON | undefined
  const failed = () => reply({ error: 'That passkey could not be verified. Try again.' }, 400)
  if (!response || !text(response.id, 1400) || !text(response.response?.clientDataJSON)) return failed()
  if (!text(response.response?.attestationObject, 40_000)) return failed()
  const challenge = await takeChallenge(call, response.response.clientDataJSON, 'register', person.id)
  if (!challenge) return failed()
  const { rpID, origin } = site(request)
  try {
    const { verified, registrationInfo } = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserPresence: true,
      requireUserVerification: true,
      supportedAlgorithmIDs: ALGORITHMS,
    })
    if (!verified || !registrationInfo) return failed()
    const { credential } = registrationInfo
    const saved = await call('/rest/v1/noesis_passkeys', {
      method: 'POST',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify({
        credential_id: credential.id,
        user_id: person.id,
        public_key: toBase64Url(credential.publicKey),
        key_format: 'cose',
        algorithm: response.response.publicKeyAlgorithm === -257 ? -257 : -7,
        rp_id: rpID,
        counter: credential.counter,
        transports: (credential.transports ?? []).slice(0, 8),
        backed_up: registrationInfo.credentialBackedUp,
        label: text(body.label, 100) ? body.label : 'Passkey',
      }),
    })
    if (saved.status === 409) return reply({ error: 'That passkey is already on an account.' }, 409)
    return saved.ok ? reply({ ok: true }) : reply({ error: 'The passkey could not be saved. Try again.' }, 502)
  } catch {
    return failed()
  }
}

async function signInBegin(request: Request, call: Call): Promise<Response> {
  const options = await generateAuthenticationOptions({ rpID: site(request).rpID, userVerification: 'required' })
  if (!(await keepChallenge(call, options.challenge, 'authenticate'))) return reply({ error: NOT_READY }, 503)
  return reply({ options })
}

async function signInFinish(request: Request, call: Call, body: Record<string, unknown>): Promise<Response> {
  const response = body.response as AuthenticationResponseJSON | undefined
  if (!response || !text(response.id, 1400)) return reply({ error: 'Bad request' }, 400)
  const { clientDataJSON, authenticatorData, signature } = response.response ?? {}
  if (!text(clientDataJSON) || !text(authenticatorData) || !text(signature)) return reply({ error: 'Bad request' }, 400)
  const challenge = await takeChallenge(call, clientDataJSON, 'authenticate')
  if (!challenge) return refuse()

  const where = `/rest/v1/noesis_passkeys?credential_id=eq.${encodeURIComponent(response.id)}`
  const { rpID, origin } = site(request)
  const found = await call(
    `${where}&key_format=eq.cose&rp_id=eq.${encodeURIComponent(rpID)}&select=user_id,public_key,counter,transports`,
  )
  const passkey = found.ok
    ? ((await found.json()) as Array<{ user_id: string; public_key: string; counter: number; transports: string[] }>)[0]
    : undefined
  if (!passkey) return refuse()
  let counter: number
  try {
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: response.id,
        publicKey: fromBase64Url(passkey.public_key),
        counter: Number(passkey.counter),
        transports: passkey.transports,
      },
    })
    if (!verified) return refuse()
    counter = authenticationInfo.newCounter
  } catch {
    return refuse()
  }

  const user = await call(`/auth/v1/admin/users/${encodeURIComponent(passkey.user_id)}`)
  const email = user.ok ? ((await user.json()) as { email?: string }).email : undefined
  if (!email) return refuse()
  const kept = await call(where, {
    method: 'PATCH',
    body: JSON.stringify({ last_used_at: new Date().toISOString(), counter }),
  })
  if (!kept.ok) return reply({ error: 'Could not make a sign-in. Try again.' }, 502)
  // A one-time sign-in for the passkey's owner, made without sending any email; the app exchanges it for a session.
  const link = await call('/auth/v1/admin/generate_link', {
    method: 'POST',
    body: JSON.stringify({ type: 'magiclink', email }),
  })
  const made = link.ok ? ((await link.json()) as { hashed_token?: string; properties?: { hashed_token?: string } }) : {}
  const tokenHash = made.hashed_token ?? made.properties?.hashed_token
  if (!tokenHash) return reply({ error: 'Could not make a sign-in. Try again.' }, 500)
  return reply({ token_hash: tokenHash })
}

/**
 * POST /api/passkey/register-begin, register-finish (signed in), begin and finish (signing in). SimpleWebAuthn checks
 * the challenge, origin, relying party, signature, user verification and counter.
 */
export async function handlePasskey(
  request: Request,
  env: AccountEnv,
  step: string,
  fetcher: Fetcher = fetch,
): Promise<Response> {
  if (request.method !== 'POST') return reply({ error: 'Not allowed' }, 405)
  const call = serviceRole(env, fetcher)
  if (!call) return reply({ error: NOT_READY }, 503)
  try {
    if (step === 'begin') return await signInBegin(request, call)
    if (step !== 'finish' && step !== 'register-begin' && step !== 'register-finish')
      return reply({ error: 'Not found' }, 404)
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown> | null
    if (step === 'finish') return await signInFinish(request, call, body ?? {})
    const person = await personFrom(request, env, fetcher)
    if (!person || person.anonymous || !person.email) return reply({ error: 'Sign in with your email first.' }, 401)
    return step === 'register-begin'
      ? await registerBegin(request, call, person)
      : await registerFinish(request, call, person, body ?? {})
  } catch {
    return reply({ error: 'Could not reach the account server. Try again.' }, 502)
  }
}

// ---- Deleting an account ----------------------------------------------------------------------------------------

const BUCKET = 'noesis-backups'
const RECENT_MINUTES = 10

/** When the person behind this token last proved who they are (its `amr` entries), in seconds. */
export function signedInAt(request: Request): number {
  try {
    const payload = request.headers.get('authorization')!.split('.')[1]
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as {
      amr?: Array<{ timestamp?: number }>
    }
    return Math.max(0, ...(claims.amr ?? []).map((entry) => Number(entry.timestamp) || 0))
  } catch {
    return 0
  }
}

/** Every file under a folder of the account's storage, folders inside it included. */
async function filesUnder(call: Call, folder: string, depth = 0): Promise<string[] | null> {
  const names: string[] = []
  for (let offset = 0; ; offset += 1000) {
    const listed = await call(`/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      body: JSON.stringify({ prefix: folder, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
    })
    if (!listed.ok) return null
    const entries = (await listed.json()) as Array<{ name: string; id: string | null }>
    for (const entry of entries) {
      // A folder has no id of its own.
      if (entry.id !== null) names.push(`${folder}/${entry.name}`)
      else if (depth < 5) {
        const inside = await filesUnder(call, `${folder}/${entry.name}`, depth + 1)
        if (!inside) return null
        names.push(...inside)
      }
    }
    if (entries.length < 1000) return names
  }
}

/**
 * POST /api/account/delete {confirm: "delete"}: ends the subscription, removes the account's files, then the account
 * itself, whose notes, passkeys, reminders and counts go with it. It stops at the first step that fails, so an
 * account is never left half gone with a subscription still running.
 */
export async function deleteAccount(request: Request, env: AccountEnv, fetcher: Fetcher = fetch): Promise<Response> {
  const call = serviceRole(env, fetcher)
  if (!call) return reply({ error: 'Accounts can’t be deleted here yet. Email support instead.' }, 503)
  const body = (await request.json().catch(() => ({}))) as { confirm?: unknown } | null
  if (body?.confirm !== 'delete') return reply({ error: 'Confirm that the account should be deleted.' }, 400)
  const person = await personFrom(request, env, fetcher)
  if (!person) return reply({ error: 'Sign in first.' }, 401)
  // The token was checked by personFrom, so what it says about the sign-in can be read from it.
  if (!person.anonymous && Date.now() / 1000 - signedInAt(request) > RECENT_MINUTES * 60)
    return reply({ error: 'Enter your password again to delete the account.', reauth: true }, 403)
  try {
    const ended = await cancelForDeletion(env, person.id, fetcher)
    if (!ended)
      return reply({ error: 'Your subscription could not be ended, so nothing was deleted. Try again soon.' }, 502)
    const files = await filesUnder(call, person.id)
    if (!files) return reply({ error: 'Your files could not be read. Nothing was deleted. Try again soon.' }, 502)
    for (let at = 0; at < files.length; at += 500) {
      const removed = await call(`/storage/v1/object/${BUCKET}`, {
        method: 'DELETE',
        body: JSON.stringify({ prefixes: files.slice(at, at + 500) }),
      })
      if (!removed.ok) return reply({ error: 'Some files could not be deleted. Try again soon.' }, 502)
    }
    const gone = await call(`/auth/v1/admin/users/${encodeURIComponent(person.id)}`, { method: 'DELETE' })
    if (!gone.ok) return reply({ error: 'The account could not be deleted. Try again soon.' }, 502)
    return reply({ ok: true, files: files.length })
  } catch {
    return reply({ error: 'The account could not be deleted. Try again soon.' }, 502)
  }
}

const DAY_MS = 24 * 60 * 60_000

/**
 * Every 15 minutes (the Worker's cron): an empty push to each device whose next review card has come due, at most
 * once a day. The service worker shows "Review cards are ready."
 */
export async function sendReviewReminders(
  env: AccountEnv,
  now = new Date(),
): Promise<{ sent: number; removed: number }> {
  const call = serviceRole(env)
  const publicKey = env.VAPID_PUBLIC_KEY?.trim()
  const privateKey = env.VAPID_PRIVATE_KEY?.trim()
  if (!call || !publicKey || !privateKey) return { sent: 0, removed: 0 }
  const key = await vapidKey(publicKey, privateKey)
  const subject = env.VAPID_SUBJECT?.trim() || 'mailto:noesis@example.com'
  const due = await call(
    `/rest/v1/noesis_review_push?select=endpoint,last_sent_at,next_review_at&next_review_at=lte.${now.toISOString()}&limit=500`,
  )
  if (!due.ok) return { sent: 0, removed: 0 }
  const rows = (await due.json()) as Array<{ endpoint: string; last_sent_at: string | null; next_review_at: string }>
  let sent = 0
  let removed = 0
  for (const row of rows) {
    if (row.last_sent_at && now.getTime() - Date.parse(row.last_sent_at) < DAY_MS - 60 * 60_000) continue
    if (row.last_sent_at && Date.parse(row.last_sent_at) >= Date.parse(row.next_review_at)) continue
    const where = `/rest/v1/noesis_review_push?endpoint=eq.${encodeURIComponent(row.endpoint)}`
    // The address came from a device, so only the browsers' own push services are ever called.
    if (!isPushService(row.endpoint)) {
      await call(where, { method: 'DELETE' })
      removed += 1
      continue
    }
    try {
      const response = await fetch(row.endpoint, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
        headers: {
          authorization: await vapidAuthorization(row.endpoint, key, publicKey, subject, now.getTime()),
          ttl: '43200',
          urgency: 'normal',
          'content-length': '0',
        },
      })
      if (response.status === 404 || response.status === 410) {
        await call(where, { method: 'DELETE' })
        removed += 1
        continue
      }
      if (response.ok) {
        await call(where, { method: 'PATCH', body: JSON.stringify({ last_sent_at: now.toISOString() }) })
        sent += 1
      }
    } catch {
      // Tried again on the next run.
    }
  }
  return { sent, removed }
}
