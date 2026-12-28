// Whose books and notes this page shows.
//
// Everything Noesis keeps on a device belongs to one profile: the guest's (nobody signed in) or one account's. Each
// profile has its own names in localStorage and its own IndexedDB databases, so signing out leaves an account's things
// where they are and out of sight, and the next account starts with its own. Nothing is copied between profiles unless
// the person asks for it (`guestData.ts`).
//
// A page works for one profile from start to finish. Which one is read from the sign-in Supabase keeps on the device,
// without the network, so it is right offline too. When the sign-in changes, the page is loaded again
// (`followProfile`), and until then every sync refuses to run (`ownsPage`).
//
// This separates accounts inside the app. It is not encryption: someone with access to the browser's own storage can
// still read what is in it.

import { SUPABASE_URL } from './config'

export const GUEST = 'guest'

/**
 * Data from before profiles sits under the plain names (`noesis:…`, `noesis-library`). It is never moved: this says
 * which profile the plain names belong to, the account signed in when profiles arrived or else the guest.
 */
const OWNER_KEY = 'noesis-plain-owner'

/** What belongs to the device rather than to a person: whether the first pages were seen. */
const DEVICE_KEYS = new Set(['noesis:intro:v1'])

const area = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function sessionKey(url = SUPABASE_URL): string {
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`
}

/** The account signed in on this device, from its saved session; the guest when there is none or it is anonymous. */
export function signedInProfile(): string {
  try {
    const saved = JSON.parse(area()?.getItem(sessionKey()) ?? 'null') as {
      user?: { id?: unknown; is_anonymous?: unknown }
    } | null
    const id = saved?.user?.id
    return typeof id === 'string' && /^[\w-]{1,64}$/.test(id) && !saved?.user?.is_anonymous ? id : GUEST
  } catch {
    return GUEST
  }
}

let active: string | undefined

/** The profile this page works for. It does not change while the page is open. */
export function activeProfile(): string {
  active ??= signedInProfile()
  return active
}

/** For tests: works as this profile from here on, or decides again when none is given. */
export function setProfileForTests(profile?: string): void {
  active = profile
}

export function plainOwner(): string {
  const storage = area()
  if (!storage) return GUEST
  const known = storage.getItem(OWNER_KEY)
  if (known) return known
  // Profiles already exist but the note of who had the plain names is gone: nobody signed in may claim them.
  const later = Object.keys(storage).some((key) => key.startsWith('noesis@'))
  const owner = later ? GUEST : activeProfile()
  try {
    storage.setItem(OWNER_KEY, owner)
  } catch {
    // Storage full or blocked: decided the same way next time.
  }
  return owner
}

const prefix = (profile: string) => (profile === plainOwner() ? 'noesis:' : `noesis@${profile}:`)

/** The name a profile's own copy of `noesis:…` is kept under. */
export function profileKey(key: string, profile = activeProfile()): string {
  if (!key.startsWith('noesis:') || DEVICE_KEYS.has(key)) return key
  return prefix(profile) + key.slice('noesis:'.length)
}

export function profileDatabase(name: string, profile = activeProfile()): string {
  return profile === plainOwner() ? name : `${name}@${profile}`
}

/** localStorage, for one profile. The rest of Noesis uses this and never localStorage itself. */
export function storeFor(profile?: string) {
  const who = () => profile ?? activeProfile()
  return {
    getItem: (key: string): string | null => area()?.getItem(profileKey(key, who())) ?? null,
    setItem: (key: string, value: string): void => area()?.setItem(profileKey(key, who()), value),
    removeItem: (key: string): void => area()?.removeItem(profileKey(key, who())),
    /** This profile's keys, by their ordinary names. */
    keys: (): string[] => {
      const start = prefix(who())
      return Object.keys(area() ?? {})
        .filter((key) => key.startsWith(start) && !DEVICE_KEYS.has(key))
        .map((key) => `noesis:${key.slice(start.length)}`)
    },
  }
}
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export const store = storeFor()

/** Whether this account is the one the page works for. Every sync asks before it reads or sends anything. */
export function ownsPage(userId: string | undefined | null): boolean {
  return Boolean(userId) && userId !== GUEST && userId === activeProfile()
}

const FLASH = 'noesis-flash'

let held = false
/** While signing out or deleting an account, the page finishes that before it is loaded again. */
export function holdPage(on: boolean): void {
  held = on
}

/**
 * Loads the page again when the sign-in on the device is no longer the one this page works for. Returns true when it
 * did, and whoever asked should do nothing more.
 */
export function followProfile(message?: string): boolean {
  if (signedInProfile() === activeProfile()) return false
  if (held) return true
  try {
    if (message) sessionStorage.setItem(FLASH, message)
  } catch {
    // The page still loads again; it just does not say why.
  }
  window.location.reload()
  return true
}

/** The line to show after such a reload, once. */
export function takeFlash(): string | null {
  try {
    const message = sessionStorage.getItem(FLASH)
    sessionStorage.removeItem(FLASH)
    return message
  } catch {
    return null
  }
}
