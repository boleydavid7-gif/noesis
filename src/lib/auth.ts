import { createClient, type AuthChangeEvent, type Session, type SupabaseClient, type User } from '@supabase/supabase-js'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from './config'
import { sessionKey } from './profile'

let client: SupabaseClient | null = null

export function getAuthClient(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  }
  return client
}

export async function getCurrentSession(): Promise<Session | null> {
  const result = await getAuthClient().auth.getSession()
  if (result.error) throw new Error(result.error.message)
  return result.data.session
}

export async function signInWithPassword(email: string, password: string): Promise<Session> {
  const result = await getAuthClient().auth.signInWithPassword({ email, password })
  if (result.error || !result.data.session) throw new Error(result.error?.message ?? 'Could not sign in.')
  return result.data.session
}

export async function signUpWithPassword(
  email: string,
  password: string,
  displayName = '',
): Promise<{ session: Session | null; user: User | null }> {
  const result = await getAuthClient().auth.signUp({
    email,
    password,
    options: displayName.trim() ? { data: { full_name: displayName.trim() } } : undefined,
  })
  if (result.error) throw new Error(result.error.message)
  return { session: result.data.session, user: result.data.user }
}

export async function upgradeAnonymousAccount(
  email: string,
  password: string,
  displayName = '',
): Promise<Session | null> {
  const result = await getAuthClient().auth.updateUser({
    email,
    password,
    data: displayName.trim() ? { full_name: displayName.trim() } : undefined,
  })
  if (result.error) throw new Error(result.error.message)
  return (await getCurrentSession()) ?? (result.data.user ? null : null)
}

export async function updateProfileName(firstName: string): Promise<User> {
  const value = firstName.trim()
  const result = await getAuthClient().auth.updateUser({
    data: { first_name: value || null, given_name: value || null, full_name: value || null, name: value || null },
  })
  if (result.error || !result.data.user) throw new Error(result.error?.message ?? 'Could not save your name.')
  return result.data.user
}

export async function sendPasswordReset(email: string): Promise<void> {
  const result = await getAuthClient().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/` })
  if (result.error) throw new Error(result.error.message)
}

export async function updatePassword(password: string): Promise<void> {
  const result = await getAuthClient().auth.updateUser({ password })
  if (result.error) throw new Error(result.error.message)
}

/**
 * Signs out here; other devices stay signed in. The session is ended on the server too. Without a connection the
 * sign-in is still taken off this device, and false says the server has not heard.
 */
export async function signOut(): Promise<boolean> {
  const result = await getAuthClient()
    .auth.signOut({ scope: 'local' })
    .catch(() => ({ error: true }))
  if (!result.error) return true
  await getAuthClient()
    .auth.stopAutoRefresh()
    .catch(() => undefined)
  localStorage.removeItem(sessionKey())
  return false
}

/** Ends every other session of this account. Each is refused as soon as it next renews, within the hour. */
export async function signOutElsewhere(): Promise<void> {
  const result = await getAuthClient().auth.signOut({ scope: 'others' })
  if (result.error) throw new Error(result.error.message)
}

/** A guest session, made only when the person chooses to use Noema without an account. */
export async function startGuestSession(): Promise<Session> {
  const result = await getAuthClient().auth.signInAnonymously()
  if (result.error || !result.data.session) throw new Error('Guest use is not available right now. Sign in instead.')
  return result.data.session
}

/** Deletes the account, its files and its subscription. The caller has just checked the password. */
export async function deleteAccount(): Promise<void> {
  const response = await fetch('/api/account/delete', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ confirm: 'delete' }),
  })
  const body = (await response.json().catch(() => ({}))) as { error?: string }
  if (!response.ok) throw new Error(body.error ?? 'The account could not be deleted. Try again soon.')
  await signOut()
}

export function subscribeToAuth(callback: (event: AuthChangeEvent, session: Session | null) => void): () => void {
  const { data } = getAuthClient().auth.onAuthStateChange(callback)
  return () => data.subscription.unsubscribe()
}

export function isAnonymousUser(user: User | null): boolean {
  return Boolean(user?.is_anonymous)
}

export async function authHeaders(): Promise<Record<string, string>> {
  try {
    const token = (await getCurrentSession())?.access_token
    return token ? { authorization: `Bearer ${token}` } : {}
  } catch {
    return {}
  }
}
