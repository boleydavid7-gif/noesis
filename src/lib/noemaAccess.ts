// Whether a question may go to Noema, asked before anything is sent: Noema is switched on, the person has said they are
// 18 or over (Google's terms for the service behind it), and there is a session. A guest gets one only by saying yes
// here; nothing makes a session for them otherwise.

import { authHeaders, getCurrentSession, startGuestSession } from './auth'
import { ask as askPerson, type Question } from './ask'
import { noemaHere } from './plus'
import { store } from './profile'
import { readSettings } from './settings'
import { NOT_HERE } from '../noemaRegion'

const ADULT_KEY = 'noesis:noema-adult:v1'

const SENT =
  'Your question, and what you let Noema see, is sent to Google’s Gemini. ' +
  'Google may use it to improve its products, and people may read it, so leave out anything private.'
const GUEST = 'As a guest, an anonymous session counts your free questions. Nothing is added to an online account.'

export const GUEST_QUESTION: Question = {
  title: 'Use Noema as a guest?',
  body: `${SENT}\n\n${GUEST}`,
  confirm: 'Continue',
}

export const adultQuestion = (guest: boolean): Question => ({
  title: 'Are you 18 or over?',
  body: ['Noema is only for people 18 and over.', SENT, ...(guest ? [GUEST] : [])].join('\n\n'),
  confirm: 'I’m 18 or over',
  cancel: 'Not now',
})

const saidAdult = () => store.getItem(ADULT_KEY) === 'yes'

export class NoemaNotAllowed extends Error {}

/** The headers for a Noema request. Throws `NoemaNotAllowed` when the person has not allowed it. */
export async function noemaHeaders(
  ask: (question: Question) => boolean | Promise<boolean> = askPerson,
): Promise<Record<string, string>> {
  if (!noemaHere()) throw new NoemaNotAllowed(NOT_HERE)
  if (!readSettings().ai.enabled) throw new NoemaNotAllowed('Noema is off. Turn it on in Settings.')
  const guest = !(await getCurrentSession().catch(() => null))
  if (!saidAdult()) {
    if (!(await ask(adultQuestion(guest))))
      throw new NoemaNotAllowed('Nothing was sent. Noema is for people 18 and over.')
    store.setItem(ADULT_KEY, 'yes')
  } else if (guest && !(await ask(GUEST_QUESTION)))
    throw new NoemaNotAllowed('Nothing was sent. Sign in to use Noema with your account.')
  if (guest) await startGuestSession()
  return { 'content-type': 'application/json', ...(await authHeaders()) }
}
