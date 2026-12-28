// The browsers' own push services: the only places a review reminder is ever sent. The database holds the same list
// (noesis_review_push_service, migration 20261228224401).

const SERVICES = ['push.services.mozilla.com', 'notify.windows.com', 'push.apple.com']

export function isPushService(endpoint: string): boolean {
  try {
    const url = new URL(endpoint)
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return false
    return url.hostname === 'fcm.googleapis.com' || SERVICES.some((host) => url.hostname.endsWith(`.${host}`))
  } catch {
    return false
  }
}
