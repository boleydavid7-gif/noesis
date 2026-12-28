// Which addresses Noesis opens. Books, notes and catalogs can arrive from files, a shared link or another device, so
// an address inside them is checked before it becomes a link, a frame or a request.

const INSIDE = ['localhost', 'local', 'internal', 'intranet', 'lan', 'home', 'corp', 'private', 'arpa']

/**
 * A public https address by name: no numeric or IPv6 hosts, no names reserved for private networks and no login in
 * the address. Only the usual port, unless `ports` (a person's own book server may sit on 8443).
 */
export function publicAddress(value: string | URL, options: { ports?: boolean } = {}): URL | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  if (url.port && !(options.ports && Number(url.port) >= 1024)) return null
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (!host.includes('.') || host.startsWith('[')) return null
  const last = host.slice(host.lastIndexOf('.') + 1)
  // A real top-level domain is never a number, which also rules out 127.0.0.1 in all its spellings.
  if (!/^[a-z][a-z0-9-]+$/.test(last) || INSIDE.includes(last)) return null
  // Names that spell a private address for whoever looks them up (127.0.0.1.nip.io and the like).
  if (/(^|\.)(nip|sslip|xip)\.io$/.test(host) || /(^|\.)(localtest\.me|lvh\.me)$/.test(host)) return null
  return url
}

/** A web address that is fine to open in a new tab: http or https and nothing else (no javascript:, data:, blob:). */
export function webLink(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 4_000) return undefined
  try {
    const url = new URL(value.trim())
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
      ? url.toString()
      : undefined
  } catch {
    return undefined
  }
}

/** Opens an outside address in its own tab, with no way back to this one. */
export function openOutside(value: unknown): boolean {
  const url = webLink(value)
  if (!url) return false
  window.open(url, '_blank', 'noopener,noreferrer')
  return true
}

/** A reader Noesis shows inside itself: the Internet Archive's, the only one it adds. Anything else opens in a tab. */
export function readerFrame(value: unknown): string | undefined {
  const url = publicAddress(typeof value === 'string' ? value : '')
  return url && /(^|\.)archive\.org$/.test(url.hostname) ? url.toString() : undefined
}

/** Whether a login for `home` may be sent to `address`: the very same server, over https (or this same computer). */
export function sameServer(home: string, address: string): boolean {
  try {
    const [from, to] = [new URL(home), new URL(address, home)]
    const secure = to.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(to.hostname)
    return secure && from.origin === to.origin
  } catch {
    return false
  }
}
