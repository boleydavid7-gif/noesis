// New passwords: long enough, and not one already known from a leak.

export const PASSWORD_MIN = 10

/**
 * How many times a password turns up in known leaks (Have I Been Pwned), or null when that could not be checked. Only
 * the first five characters of the password's SHA-1 hash leave the device; the answer covers hundreds of passwords
 * and the match is made here.
 */
export async function timesLeaked(password: string, fetcher: typeof fetch = fetch): Promise<number | null> {
  try {
    const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password))
    const hash = [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
    const response = await fetcher(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { 'Add-Padding': 'true' },
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(5_000),
    })
    if (!response.ok) return null
    const line = (await response.text()).split('\n').find((each) => each.startsWith(`${hash.slice(5)}:`))
    return line ? Number(line.split(':')[1]) || 0 : 0
  } catch {
    return null
  }
}

/** What is wrong with a new password, or null when it will do. */
export async function passwordProblem(password: string, fetcher?: typeof fetch): Promise<string | null> {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`
  return (await timesLeaked(password, fetcher)) ? 'This password has appeared in a data leak. Choose another.' : null
}
