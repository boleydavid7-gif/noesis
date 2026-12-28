// Passkeys: sign in with Face ID, a fingerprint or the device's PIN. The passkey belongs to this site and lives in
// the device's password manager; the account keeps only its public key (table `noesis_passkeys`), and the Worker
// checks both a new passkey and each use of one before it counts (`/api/passkey/*`). The browser side is SimpleWebAuthn.

import {
  WebAuthnAbortService,
  WebAuthnError,
  browserSupportsWebAuthnAutofill,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser'
import { authHeaders, getAuthClient } from './auth'
import { isNativeApp } from './nativeApi'

export class PasskeyCancelled extends Error {
  constructor() {
    super('The passkey was not used.')
    this.name = 'PasskeyCancelled'
  }
}

/** Passkeys belong to the website's address, so the store apps, which run from another one, do not offer them. */
export function passkeysHere(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof window.PublicKeyCredential === 'function' &&
    !isNativeApp()
  )
}

export async function passkeyAutofillHere(): Promise<boolean> {
  return passkeysHere() && browserSupportsWebAuthnAutofill().catch(() => false)
}

let serverReady: Promise<boolean> | null = null
/** Whether the Worker has passkeys set up (the service role secret). */
export function passkeysOnServer(): Promise<boolean> {
  serverReady ??= fetch('/api/config')
    .then((response) => (response.ok ? response.json() : {}))
    .then((config: { passkeys?: boolean }) => Boolean(config.passkeys))
    .catch(() => false)
  return serverReady
}

function asked<T>(promise: Promise<T>): Promise<T> {
  return promise.catch((cause: unknown) => {
    const name = cause instanceof Error ? cause.name : ''
    const code = cause instanceof WebAuthnError ? cause.code : ''
    if (code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' || name === 'InvalidStateError')
      throw new Error('This device already has a passkey for your account.')
    if (code === 'ERROR_CEREMONY_ABORTED' || name === 'NotAllowedError' || name === 'AbortError')
      throw new PasskeyCancelled()
    throw new Error('This device could not use a passkey here.')
  })
}

async function step<T>(name: string, body: unknown, headers: Record<string, string> = {}): Promise<T> {
  const response = await fetch(`/api/passkey/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
  const result = (await response.json().catch(() => ({}))) as T & { error?: string }
  if (!response.ok) throw new Error(result.error ?? 'Passkeys are not available right now.')
  return result
}

export function deviceLabel(agent = typeof navigator === 'undefined' ? '' : navigator.userAgent): string {
  if (/iPhone/.test(agent)) return 'iPhone'
  if (/iPad/.test(agent)) return 'iPad'
  if (/Android/.test(agent)) return 'Android'
  if (/Macintosh/.test(agent)) return 'Mac'
  if (/Windows/.test(agent)) return 'Windows'
  return 'This device'
}

export type PasskeyRow = {
  credential_id: string
  label: string | null
  created_at: string
  last_used_at: string | null
}

export async function listPasskeys(): Promise<PasskeyRow[]> {
  const { data, error } = await getAuthClient()
    .from('noesis_passkeys')
    .select('credential_id, label, created_at, last_used_at')
    .order('created_at')
  if (error)
    throw new Error(
      /relation|schema cache/.test(error.message) ? 'Passkeys are not set up on the server yet.' : error.message,
    )
  return (data ?? []) as PasskeyRow[]
}

export async function removePasskey(id: string): Promise<void> {
  const { error } = await getAuthClient().from('noesis_passkeys').delete().eq('credential_id', id)
  if (error) throw new Error(error.message)
}

export type NewPasskey = PublicKeyCredentialCreationOptionsJSON
export type PasskeyRequest = PublicKeyCredentialRequestOptionsJSON

/** What the server wants of a new passkey, asked for before the tap. Good for two minutes and one use. */
export async function newPasskeyOptions(): Promise<NewPasskey> {
  return (await step<{ options: NewPasskey }>('register-begin', {}, await authHeaders())).options
}

/** Makes a passkey on this device for the signed-in learner. Call it straight from a tap (Safari needs that). */
export async function addPasskey(options: NewPasskey): Promise<void> {
  const response = await asked(startRegistration({ optionsJSON: options }))
  await step('register-finish', { response, label: deviceLabel() }, await authHeaders())
}

/** A sign-in challenge from the Worker, fetched before the tap. */
export async function passkeyChallenge(): Promise<PasskeyRequest> {
  return (await step<{ options: PasskeyRequest }>('begin', {})).options
}

/** Stops waiting for a passkey picked from the keyboard's suggestions. */
export const stopPasskeyAutofill = () => WebAuthnAbortService.cancelCeremony()

/** Signs in with a passkey (asked outright, or picked from the keyboard's suggestions when `conditional`). */
export async function signInWithPasskey(
  options: PasskeyRequest,
  { conditional = false }: { conditional?: boolean } = {},
): Promise<void> {
  const response = await asked(startAuthentication({ optionsJSON: options, useBrowserAutofill: conditional }))
  const { token_hash } = await step<{ token_hash: string }>('finish', { response })
  const { error } = await getAuthClient().auth.verifyOtp({ token_hash, type: 'magiclink' })
  if (error) throw new Error('That passkey did not sign in. Try again, or sign in with your email.')
}
