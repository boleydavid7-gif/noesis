// Whether a question may go to Noema, asked before anything is sent: Noema is switched on, and there is a session.
// A guest gets one only by saying yes here; nothing makes a session for them otherwise.

import { authHeaders, getCurrentSession, startGuestSession } from './auth'
import { readSettings } from './settings'

export const GUEST_QUESTION =
  'Use Noema as a guest?\n\n' +
  'Noema works online. Your question, and what you let Noema see, is sent to Google’s Gemini. ' +
  'Google may use it to improve its products, and people may read it, so leave out anything private. ' +
  'Noesis makes an anonymous session on this device to count your free questions. ' +
  'Nothing is added to an online account.'

export class NoemaNotAllowed extends Error {}

/** The headers for a Noema request. Throws `NoemaNotAllowed` when the person has not allowed it. */
export async function noemaHeaders(
  ask: (question: string) => boolean = (question) => window.confirm(question),
): Promise<Record<string, string>> {
  if (!readSettings().ai.enabled) throw new NoemaNotAllowed('Noema is off. Turn it on in Settings.')
  if (!(await getCurrentSession().catch(() => null))) {
    if (!ask(GUEST_QUESTION)) throw new NoemaNotAllowed('Nothing was sent. Sign in to use Noema with your account.')
    await startGuestSession()
  }
  return { 'content-type': 'application/json', ...(await authHeaders()) }
}
