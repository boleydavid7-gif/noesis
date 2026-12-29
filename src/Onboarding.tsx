import { store } from './lib/profile'
import { useNoemaHere } from './lib/plus'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  BookOpen,
  Brain,
  CalendarClock,
  Check,
  ChevronLeft,
  Cloud,
  ExternalLink,
  Gem,
  HardDrive,
  Highlighter,
  Library,
  MessageCircleQuestion,
  NotebookPen,
  Smartphone,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import './onboarding.css'

// The first visit: what Noesis is, in a few plain pages, then an account, Noesis Plus (optional) and (optionally)
// the person's own storage.
// The step is kept so a storage sign-in that leaves the page comes back to the same place.
export const INTRO_KEY = 'noesis:intro:v1'

export function readIntroStep(): number | 'done' | null {
  try {
    const value = store.getItem(INTRO_KEY)
    if (value === 'done') return 'done'
    if (value && /^\d+$/.test(value)) return Number(value)
  } catch {
    // Storage blocked: show it from the start.
  }
  return null
}

export function saveIntroStep(step: number | 'done') {
  try {
    store.setItem(INTRO_KEY, String(step))
  } catch {
    // Storage blocked: it shows again next time.
  }
}

type Row = { icon: LucideIcon; tone: string; title: string; text: string }
type Page = { title: string; lead: string; rows?: Row[] }

const PAGES: Page[] = [
  {
    title: 'Welcome to Noesis',
    lead: 'Read, take notes and explore what interests you.',
  },
  {
    title: 'Your library',
    lead: 'Bring your books together in one place.',
    rows: [
      {
        icon: BookOpen,
        tone: 'blue',
        title: 'EPUB and PDF',
        text: 'Import books and documents from your device.',
      },
      {
        icon: ExternalLink,
        tone: 'teal',
        title: 'Books from other apps',
        text: 'Add links to your Kindle, Kobo and Apple Books titles.',
      },
      {
        icon: CalendarClock,
        tone: 'orange',
        title: 'Library loans',
        text: 'Track due dates and renewals.',
      },
    ],
  },
  {
    title: 'Make reading your own',
    lead: 'Save ideas as you read and return to them anytime.',
    rows: [
      {
        icon: Highlighter,
        tone: 'yellow',
        title: 'Highlights and notes',
        text: 'Save passages and add your own thoughts.',
      },
      { icon: Brain, tone: 'indigo', title: 'Second Brain', text: 'Organize and search your saved ideas.' },
      {
        icon: NotebookPen,
        tone: 'green',
        title: 'Noesis Notes',
        text: 'Take notes from print books and other sources.',
      },
    ],
  },
  {
    title: 'Explore your interests',
    lead: 'Follow a question and discover more at your own pace.',
    rows: [
      {
        icon: MessageCircleQuestion,
        tone: 'pink',
        title: 'Discover resources',
        text: 'Find relevant books, articles and videos.',
      },
      {
        icon: ArrowDown,
        tone: 'indigo',
        title: 'Rabbit Holes',
        text: 'Explore related questions and build on what you learn.',
      },
      {
        icon: Library,
        tone: 'teal',
        title: 'Libraries near you',
        text: 'Find books at your local library.',
      },
      {
        icon: Sparkles,
        tone: 'blue',
        title: 'Noema',
        text: 'Ask about what you read. Google’s AI answers, and Google may use what you send.',
      },
    ],
  },
  {
    title: 'Your data, your choice',
    lead: 'Start without an account or sign in to sync.',
    rows: [
      {
        icon: Smartphone,
        tone: 'green',
        title: 'On this device',
        text: 'Books and notes stay here, and work offline.',
      },
      {
        icon: Cloud,
        tone: 'blue',
        title: 'Account sync',
        text: 'Syncs your library list, progress and notes. Not the book files.',
      },
      {
        icon: HardDrive,
        tone: 'orange',
        title: 'Cloud storage',
        text: 'Keeps book files in your own Google Drive, OneDrive or Dropbox.',
      },
    ],
  },
]
const ACCOUNT = PAGES.length
const PLUS = PAGES.length + 1
const STORAGE = PAGES.length + 2
export const INTRO_STEPS = PAGES.length + 3

export function Onboarding({
  start = 0,
  mark,
  signedIn,
  email,
  account,
  plus,
  plusOn = false,
  storage,
  onDone,
}: {
  start?: number
  mark: ReactNode
  signedIn: boolean
  email?: string
  account: ReactNode
  /** The Plus panel; given a way back to the account page for starting without an account. */
  plus: (toAccount: () => void) => ReactNode
  plusOn?: boolean
  storage: ReactNode
  onDone: () => void
}) {
  const [step, setStep] = useState(() => Math.min(Math.max(start, 0), INTRO_STEPS - 1))
  const [back, setBack] = useState(false)
  const body = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const hasNoema = useNoemaHere()
  const go = (to: number) => {
    // Plus is more of Noema: its page is passed over where Noema is not offered.
    const next = !hasNoema && to === PLUS ? to + (to < step ? -1 : 1) : to
    if (next >= INTRO_STEPS) return finish()
    const clamped = Math.max(0, next)
    setBack(clamped < step)
    setStep(clamped)
    saveIntroStep(clamped)
  }
  const finish = () => {
    saveIntroStep('done')
    onDone()
  }
  useEffect(() => {
    body.current?.scrollTo({ top: 0 })
    body.current?.focus({ preventScroll: true })
  }, [step])
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement | null)?.closest('input, textarea, select')
      if (event.key === 'Escape') finish()
      else if (!typing && event.key === 'ArrowRight') go(step + 1)
      else if (!typing && event.key === 'ArrowLeft') go(step - 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const page = PAGES[step]
  const primary =
    step === 0
      ? 'Get started'
      : step === ACCOUNT
        ? signedIn
          ? 'Continue'
          : 'Not now'
        : step === PLUS
          ? plusOn
            ? 'Continue'
            : 'Not now'
          : step === STORAGE
            ? 'Start reading'
            : 'Continue'

  return (
    <div className="intro" role="dialog" aria-modal="true" aria-label="Welcome to Noesis">
      <div className="intro-bar">
        {step > 0 ? (
          <button className="intro-back" onClick={() => go(step - 1)} aria-label="Back">
            <ChevronLeft size={22} />
          </button>
        ) : (
          <span />
        )}
        <div className="intro-dots" role="img" aria-label={`Step ${step + 1} of ${INTRO_STEPS}`}>
          {Array.from({ length: INTRO_STEPS }, (_, index) =>
            index === PLUS && !hasNoema ? null : (
              <span key={index} className={index === step ? 'intro-dot intro-dot-on' : 'intro-dot'} />
            ),
          )}
        </div>
        {step < STORAGE ? (
          <button className="intro-skip" onClick={finish}>
            Skip
          </button>
        ) : (
          <span />
        )}
      </div>
      <div
        className="intro-body"
        ref={body}
        tabIndex={-1}
        onTouchStart={(event) => {
          const point = event.touches[0]
          touch.current = { x: point.clientX, y: point.clientY }
        }}
        onTouchEnd={(event) => {
          const from = touch.current
          touch.current = null
          if (!from || (event.target as HTMLElement).closest('input, textarea, select, form')) return
          const point = event.changedTouches[0]
          const dx = point.clientX - from.x
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(point.clientY - from.y) * 1.5) go(step + (dx < 0 ? 1 : -1))
        }}
      >
        <div key={step} className={'intro-page' + (back ? ' intro-page-back' : '') + (step === STORAGE ? ' intro-page-storage' : '')}>
          {page ? (
            <>
              {step === 0 ? <div className="intro-mark">{mark}</div> : null}
              <h1 className={step === 0 ? 'intro-title intro-title-big' : 'intro-title'}>{page.title}</h1>
              <p className="intro-lead">{page.lead}</p>
              {page.rows ? (
                <ul className="intro-rows">
                  {page.rows.filter((row) => hasNoema || row.title !== 'Noema').map((row) => (
                    <li key={row.title}>
                      <span className={`intro-tile intro-tile-${row.tone}`} aria-hidden="true">
                        <row.icon size={19} strokeWidth={2.2} />
                      </span>
                      <span className="intro-row-text">
                        <strong>{row.title}</strong>
                        <span>{row.text}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : step === ACCOUNT ? (
            <>
              <span className="intro-tile intro-tile-blue intro-tile-big" aria-hidden="true">
                <Cloud size={30} />
              </span>
              <h1 className="intro-title">Sign in to Noesis</h1>
              <p className="intro-lead">Sync your library list and notes across devices, or continue without an account.</p>
              {signedIn ? (
                <div className="intro-done">
                  <Check size={20} />
                  <span>Signed in{email ? ` as ${email}` : ''}.</span>
                </div>
              ) : (
                <div className="intro-account">{account}</div>
              )}
            </>
          ) : step === PLUS ? (
            <>
              <span className="intro-tile intro-tile-yellow intro-tile-big" aria-hidden="true">
                <Gem size={30} />
              </span>
              <h1 className="intro-title">Noesis Plus</h1>
              <p className="intro-lead">Get more access to Noema with Plus. Reading, notes and account sync remain free.</p>
              <div className="intro-plus">{plus(() => go(ACCOUNT))}</div>
            </>
          ) : (
            <>
              <span className="intro-tile intro-tile-orange intro-tile-big" aria-hidden="true">
                <HardDrive size={30} />
              </span>
              <h1 className="intro-title">Connect your cloud storage</h1>
              <p className="intro-lead">
                Keep your book files in your own storage and open them on every device. You can connect later in Settings.
              </p>
              <div className="intro-storage">{storage}</div>
              <a className="intro-sibling" href="https://proairetos.com/" target="_blank" rel="noopener">
                <img src="/partners/proairetos.png" alt="" width={40} height={40} />
                <span className="intro-row-text">
                  <strong>Proairetos</strong>
                  <span className="intro-sibling-about">
                    Plan your days and manage everyday responsibilities.
                  </span>
                </span>
                <span className="intro-sibling-open">Open <ExternalLink size={14} aria-hidden="true" /></span>
              </a>
            </>
          )}
        </div>
      </div>
      <div className="intro-foot">
        <button
          className={
            (step === ACCOUNT && !signedIn) || (step === PLUS && !plusOn) ? 'intro-secondary' : 'intro-primary'
          }
          onClick={() => go(step + 1)}
        >
          {primary}
        </button>
      </div>
    </div>
  )
}
