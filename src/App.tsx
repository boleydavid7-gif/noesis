import { noemaHeaders } from './lib/noemaAccess'
import { ask } from './lib/ask'
import { HISTORY_DB } from './lib/noteHistory'
import { followProfile, holdPage, profileDatabase, store, takeFlash } from './lib/profile'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { MARK_GLYPH } from './lib/markGlyph'
import { createPortal } from 'react-dom'
import {
  ArrowDown,
  ArrowRight,
  MoreHorizontal,
  NotebookPen,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Heart,
  ListFilter,
  BookOpen,
  Brain,
  Compass,
  Cpu,
  FlaskConical,
  Landmark,
  Target,
  CheckCircle2,
  CircleHelp,
  Cloud,
  FileText,
  Highlighter,
  Home,
  Library,
  ListChecks,
  ChevronRight,
  Folder,
  Link2,
  Lightbulb,
  Menu,
  MessageCircleQuestion,
  MoreVertical,
  Pause,
  PanelRight,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  MessageCircleQuestionMark as NoemaIcon,
  Trash2,
  Upload,
  UserRound,
  X,
  FolderOpen,
  LayoutGrid,
  Grid2x2,
  List,
} from 'lucide-react'
import './App.css'
import './design.css'
import './lamplight/tokens.css'
import './lamplight/components.css'
import './lamplight/motion.css'
import './lamplight/noesis.css'
import './lamplight/glide.css'
import './fluent-reader.css'
import './lamplight/elevation.css'
import './workspace.css'
import { pageDirection, useGlide, useScrollBars } from './lamplight/glide'
import {
  persistNote,
  updateNote,
  deleteNote,
  readLocalNotes,
  syncPendingNotes,
  takeCloudNotes,
  onNotesChanged,
  onNoteConflict,
  noteIdNow,
  NOTES_FULL,
  type BrainNote,
  type BrainNoteKind,
  type BrainNoteLocation,
  type HighlightColor,
} from './lib/knowledge'
import { epubBookFromParsed, openEpub, parseEpub, pdfBookFromSource, recapText } from './lib/epub'
import {
  loadBookText,
  INTENTS,
  WANT_SHELF,
  isStarted,
  readLibraryBooks,
  removeLibraryBook,
  saveBookText,
  saveEpubFile,
  loadEpubFile,
  deleteEpubFile,
  filesHere,
  onLibraryChanged,
  shrinkStoredCovers,
  upsertLibraryBook,
  writeLibraryBooks,
  type LibraryBook,
} from './lib/library'
import { LibraryFolderPicker } from './LibraryFolderPicker'
import { Reader, type NoteAction, type ReaderTutorContext, type TutorHandler } from './Reader'
import { useLatest } from './lib/useLatest'
import { applySidebarImage } from './lib/images'
import { moveTo, oneAtATime, tap } from './lib/device'
import { cloudLabel, downloadById, filesInFolder } from './lib/cloudFind'
import {
  chooseLibraryFolder,
  chosenLibraryFolder,
  fileNameOf,
  folderBooks,
  planFolderScan,
  sameFile,
  saveFolderBooks,
} from './lib/libraryFolder'
import { BookCover } from './BookCover'
import { friendlyBookError } from './lib/text'
import { goalProgress } from './lib/goal'
import { resumeLine } from './lib/resume'
import { discoverQuery, interestTerms, libraryPicks } from './lib/readNext'
import { duplicateGroups, resizeCover } from './lib/libraryTools'
import { DRM_FREE_SOURCES } from './lib/drmFree'
import { parseClippings } from './lib/clippings'
import { readDiary, writeDiary } from './lib/diary'
import { foldDuplicates } from './lib/duplicates'
import { bookSource } from './lib/bookSource'
import { dueNotes, revisitDate } from './lib/noteLinks'
import { BOOKMARK_TAG, isBookmark } from './lib/bookmarks'
import { IMPORT_ACCEPT, convertToEpub, isImportable } from './lib/convert'
import { onIncoming } from './lib/incoming'
import { stopReviewPush, syncReviewPush } from './lib/reviewPush'
import { PasskeySignIn, PasskeysPanel } from './Passkeys'
import { notesToZip } from './lib/exportNotes'
import { bookmarkletCode, decodeCollection, encodeCollection, readIncoming, type SharedCollection } from './lib/share'
import { excerpt, searchLibrary, searchPhrase, type LibraryHit } from './lib/librarySearch'
import { onDeviceMeaning } from './lib/meaning'
import { embedOnDevice } from './lib/embeddings'
import { downloadBlob, renderQuoteCard } from './lib/quoteCard'
import { DailyHighlightsCard } from './DailyHighlights'
import { RECAP_QUESTION, readSoFar, recapExcerpt } from './lib/spoilers'
import { ReviewPage } from './ReviewPage'
import { SettingsPage } from './SettingsPage'
import { Onboarding, readIntroStep, saveIntroStep } from './Onboarding'
import { PlusPanel } from './Plus'
import { noemaUsed, refreshPlus, usePlus, type PlusStatus } from './lib/plus'
import type { SettingsSectionId } from './settings/sections'
import { Group, Row, Toggle } from './settings/controls'
import { ContextSidebar } from './ContextSidebar'
import { CommandBar } from './CommandBar'
import { OpdsBrowser } from './OpdsBrowser'
import { WebdavBrowser } from './WebdavBrowser'
import type { Command } from './lib/commands'
import { SecondBrainPage } from './SecondBrainPage'
import { FreeCopyContext } from './lib/freeCopy'
import { HomeQuestions, SharedHoleView, SubjectStarter, SubjectView, type SourceHands } from './Subjects'
import { keepSharedHole, readHoleCode, type SharedHole } from './lib/holeShare'
import { AddExternalBook, Borrowed } from './Borrowed'
import { newLoan, readLoans, writeLoans } from './lib/loans'
import { cleanLink, linkLabel } from './lib/notesBooks'
import { subjectFor, subjectOf, type HoleOrigin } from './lib/subjects'
import { holeCounts } from './lib/rabbitHole'
import type { EditSubject } from './lib/subjectExplore'
import type { LearningPath } from './lib/pathPlan'
import type { StudyInfo } from './StudyPanel'
import { CalendarPanel } from './CalendarPanel'
import { WeatherPanel } from './WeatherPanel'
import {
  addFocusTask,
  focusRemainingSeconds,
  formatTimer,
  readFocusState,
  removeFocusTask,
  writeFocusState,
  type FocusState,
} from './lib/focus'
import { readEvents, toggleDone, writeEvents, type CalendarEvent } from './lib/calendar'
import { applyFocusSync, focusToSync, mergeBundles, sameItems, type SyncBundle } from './lib/syncData'
import { readWeatherSettings, writeWeatherSettings, type WeatherSettings } from './lib/weather'
import { timeAgo } from './lib/time'
import {
  readSettings,
  rootAppearance,
  settingsStamp,
  SURFACE_VARS,
  writeSettings,
  type Settings as AppSettings,
} from './lib/settings'
import { dueCards, readReviewCards, writeReviewCards } from './lib/review'
import { markDeleted, markRemoved, markRestored, readTombstones } from './lib/tombstones'
import { retrievedContext } from './lib/retrieval'
import {
  indexDownloadedBook,
  syncAccountBundle,
  syncAccountLibrary,
  syncAccountPreferences,
  syncAccountSettings,
} from './lib/accountLibrary'
import { backUpAssets } from './lib/assetFiles'
import { CoverFinder } from './CoverFinder'
import { openBookFile } from './lib/bookFiles'
import type { OpenedBackup } from './lib/backup'
import { AccountSafety, BackupRows, GuestCopyRow, GuestOffer } from './DataPanels'
import { PASSWORD_MIN, passwordProblem } from './lib/password'
import { openOutside } from './lib/safeUrl'
import { mergeById } from './lib/merge'
import {
  bindCloudConnectionsToUser,
  accessPage,
  seesFolders,
  withdrawEverywhere,
  cloudConnectionForUser,
  cloudConnectionUsable,
  connectCloudProvider,
  freshCloudConnection,
  consumeCloudOAuthRedirect,
  disconnectCloudProvider,
  listCloudProviders,
  loadCloudProviderConfig,
  readCloudConnections,
  type CloudConnection,
  type CloudProviderId,
  type CloudProviderInfo,
} from './lib/cloudProviders'
import { OtherLibraryError, joinCloudLibrary, syncCloudState, type CloudSyncState } from './lib/cloudSync'
import { writeLocalNotes } from './lib/knowledge'
import {
  getCurrentSession,
  isAnonymousUser,
  sendPasswordReset,
  signInWithPassword,
  signOut,
  signUpWithPassword,
  subscribeToAuth,
  updateProfileName,
  upgradeAnonymousAccount,
  updatePassword,
} from './lib/auth'
import type { User } from '@supabase/supabase-js'

type Note = BrainNote
type Overlay = 'brain' | 'noema' | null
type SelectionOffer = { text: string; top: number; left: number }
type NoteDraft = {
  title: string
  body: string
  source: string
  kind: BrainNoteKind
  location?: BrainNoteLocation
  quote?: string // the passage a note is about, shown above the note
}
type LibrarySort = 'recent' | 'title' | 'progress'
type Resource = {
  id: string
  title: string
  author: string
  year?: number
  coverUrl?: string
  description?: string
  source: string
  sourceUrl: string
  downloadUrl?: string
  readerUrl?: string
  accessType?: 'public' | 'borrow'
  free: boolean
  format: string
  kind: 'book' | 'article'
}
type UtilityOverlay = 'calendar' | 'weather' | null

const PATHS_KEY = 'noesis:paths:v1'
const KEEP_BANNER_KEY = 'noesis:keep-banner:v1'
const PROFILE_NAME_KEY = 'noesis:profile:first-name:v1'
const navItems = [
  { label: 'Home', text: 'Home', icon: Home },
  { label: 'My Library', text: 'Library', icon: Library },
  { label: 'Notes', text: 'Second Brain', icon: Brain },
  { label: 'Review', text: 'Review', icon: RotateCcw },
  { label: 'Learning Paths', text: 'Rabbit Holes', icon: ListChecks },
  { label: 'Explore', text: 'Explore', icon: Search },
  { label: 'Settings', text: 'Settings', icon: Settings },
]

function readPaths(): LearningPath[] {
  try {
    const value = JSON.parse(store.getItem(PATHS_KEY) ?? '[]') as unknown
    return Array.isArray(value) ? (value as LearningPath[]) : []
  } catch {
    return []
  }
}
function writePaths(paths: LearningPath[]) {
  store.setItem(PATHS_KEY, JSON.stringify(paths))
}
function readProfileName(userId?: string): string {
  try {
    return store.getItem(userId ? `${PROFILE_NAME_KEY}:${userId}` : PROFILE_NAME_KEY)?.trim() ?? ''
  } catch {
    return ''
  }
}
function writeProfileName(value: string, userId?: string) {
  try {
    store.setItem(userId ? `${PROFILE_NAME_KEY}:${userId}` : PROFILE_NAME_KEY, value.trim())
  } catch {
    /* local storage can be unavailable in private browsing */
  }
}
function firstNameFromValue(value: unknown): string {
  if (typeof value !== 'string') return ''
  const first = value.trim().split(/\s+/)[0]
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : ''
}
function displayNameFor(user: User | null, preferred = ''): string {
  if (preferred.trim()) return firstNameFromValue(preferred)
  if (!user) return firstNameFromValue(readProfileName())
  const metadata = user.user_metadata as Record<string, unknown> | undefined
  const name = [
    metadata?.first_name,
    metadata?.given_name,
    metadata?.full_name,
    metadata?.name,
    metadata?.display_name,
  ].find((value): value is string => typeof value === 'string' && value.trim().length > 0)
  if (name) return firstNameFromValue(name)
  const emailName =
    user.email
      ?.split('@')[0]
      .replace(/[._-]+/g, ' ')
      .trim() ?? ''
  return firstNameFromValue(emailName)
}
/**
 * Noesis's logo as its app icon, in the manner of a Fluent app icon: the blue tile with a soft light along its top
 * edge, a hairline and a small shadow, and the book and sprout traced from the icon artwork in white.
 */
function NoesisMark({ size = 22 }: { size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return (
    <svg
      className="noesis-mark"
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      aria-hidden="true"
      style={{ flex: 'none' }}
    >
      <defs>
        <linearGradient id={`noesis-tile-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b6da6" />
          <stop offset="0.3" stopColor="#164484" />
          <stop offset="1" stopColor="#001f57" />
        </linearGradient>
        <linearGradient id={`noesis-sheen-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.34" />
          <stop offset="0.08" stopColor="#fff" stopOpacity="0.06" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <filter id={`noesis-lift-${id}`} x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#000c2a" floodOpacity="0.32" />
        </filter>
      </defs>
      <rect width="1024" height="1024" rx="242" fill={`url(#noesis-tile-${id})`} />
      <rect
        x="6"
        y="6"
        width="1012"
        height="1012"
        rx="236"
        fill="none"
        stroke={`url(#noesis-sheen-${id})`}
        strokeWidth="12"
      />
      <rect
        x="2"
        y="2"
        width="1020"
        height="1020"
        rx="240"
        fill="none"
        stroke="#000a24"
        strokeOpacity="0.28"
        strokeWidth="4"
      />
      <path d={MARK_GLYPH} fill="#fff" fillRule="evenodd" filter={`url(#noesis-lift-${id})`} />
    </svg>
  )
}

function App() {
  const [books, setBooks] = useState<LibraryBook[]>(() => readLibraryBooks())
  const [notes, setNotes] = useState<Note[]>(() => readLocalNotes())
  const [paths, setPaths] = useState<LearningPath[]>(() => readPaths())
  const [noteToOpen, setNoteToOpen] = useState<string | undefined>()
  // The first visit's introduction: new people only; someone with books or notes already has it marked done.
  const [introStep, setIntroStep] = useState<number | null>(() => {
    const saved = readIntroStep()
    if (saved === 'done') return null
    if (saved !== null) return saved
    if (readLibraryBooks().length + readLocalNotes().length + readPaths().length > 0) {
      saveIntroStep('done')
      return null
    }
    return 0
  })
  const [now, setNow] = useState(() => new Date())
  const [settings, setSettings] = useState<AppSettings>(() => readSettings())
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('account')
  const [lastSyncedAt, setLastSyncedAt] = useState(() => {
    try {
      return store.getItem('noesis:last-sync') ?? ''
    } catch {
      return ''
    }
  })
  const [activeNav, setActiveNavNow] = useState('Home')
  const shownNav = useRef(activeNav)
  shownNav.current = activeNav
  // Moving between pages slides toward where the new place sits (View Transitions), unless motion is turned down.
  const setActiveNav = useCallback(
    (next: string) => moveTo(() => setActiveNavNow(next), pageDirection(shownNav.current, next)),
    [],
  )
  const mainNav = useRef<HTMLElement>(null)
  const dockNav = useRef<HTMLElement>(null)
  useGlide(mainNav, '.nav-item-active', activeNav)
  useGlide(dockNav, '.mobile-bottom-active', activeNav)
  useScrollBars()
  const [libraryQuery, setLibraryQuery] = useState('')
  const [librarySort, setLibrarySort] = useState<LibrarySort>(() => settings.library.defaultSort)
  const [resourceQuery, setResourceQuery] = useState('')
  const [resources, setResources] = useState<Resource[]>([])
  const [searching, setSearching] = useState(false)
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null)
  const [readerJump, setReaderJump] = useState<BrainNoteLocation | null>(null)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [contextOpen, setContextOpen] = useState(() => {
    try {
      return store.getItem('noesis:context-open') === 'true'
    } catch {
      return false
    }
  })
  const [notice, setNotice] = useState('')
  // A notice can carry one action (Undo); it stays a little longer then.
  const [noticeAction, setNoticeAction] = useState<{ label: string; run: () => void } | null>(null)
  const noticeTimer = useRef<number | undefined>(undefined)
  const [tutorPrompt, setTutorPrompt] = useState('')
  const [tutorReply, setTutorReply] = useState('')
  const [tutorContext, setTutorContext] = useState<ReaderTutorContext | null>(null)
  const [tutorBusy, setTutorBusy] = useState(false)
  const [coverFinderOpen, setCoverFinderOpen] = useState(false)
  const [selectionOffer, setSelectionOffer] = useState<SelectionOffer | null>(null)
  const [noteDraft, setNoteDraft] = useState<NoteDraft>({ title: '', body: '', source: '', kind: 'note' })
  const [authUser, setAuthUser] = useState<User | null>(null)
  const plusStatus = usePlus()
  useEffect(() => {
    void refreshPlus()
  }, [authUser?.id])
  const [authName, setAuthName] = useState('')
  const [profileFirstName, setProfileFirstName] = useState(() => readProfileName())
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authMode, setAuthMode] = useState<'sign-in' | 'sign-up'>(() =>
    readIntroStep() === 'done' ? 'sign-in' : 'sign-up',
  )
  const [recovering, setRecoveringState] = useState(() => sessionStorage.getItem('noesis-recovering') === '1')
  const setRecovering = (on: boolean) => {
    if (!on) sessionStorage.removeItem('noesis-recovering')
    setRecoveringState(on)
  }
  const [shelfFilter, setShelfFilter] = useState('')
  const [commandOpen, setCommandOpen] = useState(false)
  const [showDupes, setShowDupes] = useState(false)
  const [editing, setEditing] = useState<{
    book: LibraryBook
    title: string
    author: string
    cover?: string
    coverCleared: boolean
    link?: string
  } | null>(null)
  const [addingExternal, setAddingExternal] = useState(false)
  const [finishPrompt, setFinishPrompt] = useState<string | null>(null)
  const [finishStars, setFinishStars] = useState(0)
  const [finishLine, setFinishLine] = useState('')
  const [finishReread, setFinishReread] = useState(false)
  const [readerSearch, setReaderSearch] = useState('')

  const [sharedView, setSharedView] = useState<SharedCollection | null>(null)
  const [sharedHoleView, setSharedHoleView] = useState<SharedHole | null>(null)
  const [noemaUseContext, setNoemaUseContext] = useState(true)
  const [tutorOk, setTutorOk] = useState(false)
  const [reviewStartNote, setReviewStartNote] = useState<string | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [justSavedPath, setJustSavedPath] = useState<string | null>(null)
  // A question opened from Home or elsewhere: its subject opens on that question.
  const [openAt, setOpenAt] = useState<{ pathId: string; questionId: string } | null>(null)
  // "Fall in" on a passage while reading: the rabbit hole starts from it.
  const [fallInFrom, setFallInFrom] = useState<HoleOrigin | null>(null)
  const [signOutClear, setSignOutClear] = useState(false)
  const [keepDismissed, setKeepDismissed] = useState(() => {
    try {
      return store.getItem(KEEP_BANNER_KEY) === '1'
    } catch {
      return false
    }
  })
  const [authBusy, setAuthBusy] = useState(false)
  const [cloudConnections, setCloudConnections] = useState<CloudConnection[]>(() => readCloudConnections())
  // Settings › Sync: choosing the library folder in a connected storage, and what the last look found.
  const [pickingFolder, setPickingFolder] = useState<CloudProviderId | null>(null)
  const [libraryFolder, setLibraryFolder] = useState(() => chosenLibraryFolder())
  const [folderSaid, setFolderSaid] = useState('')
  const [folderBusy, setFolderBusy] = useState(false)
  const [cloudProviders, setCloudProviders] = useState<CloudProviderInfo[]>(() => listCloudProviders())
  const [cloudSyncing, setCloudSyncing] = useState(false)
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine)
  const cloudReady = useRef(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const [utilityOverlay, setUtilityOverlay] = useState<UtilityOverlay>(null)
  const [focusState, setFocusState] = useState<FocusState>(() => readFocusState())
  const [focusNow, setFocusNow] = useState(() => Date.now())
  const [weatherSettings, setWeatherSettings] = useState<WeatherSettings>(() => readWeatherSettings())
  const [events, setEvents] = useState<CalendarEvent[]>(() => readEvents())
  // dataVersion bumps when review cards change on this device (to trigger a sync);
  // reviewRemount bumps when a sync brought in different cards (to refresh the page).
  const [dataVersion, setDataVersion] = useState(0)
  const [reviewRemount, setReviewRemount] = useState(0)
  const [calendarSeed, setCalendarSeed] = useState<{ date?: string; adding?: boolean }>({})
  const authUserRef = useLatest(authUser)
  const notesRef = useLatest(notes)
  const authUserId = authUser?.id
  const cloudConnection = cloudConnectionForUser(cloudConnections, authUserId)
  const selectedBook = useMemo(() => books.find((book) => book.id === selectedBookId) ?? null, [books, selectedBookId])
  const studyLink = useMemo(() => (selectedBook ? subjectFor(selectedBook, paths) : null), [selectedBook, paths])
  const studyInfo: StudyInfo | null =
    studyLink && studyLink.questions.length ? { pathTitle: studyLink.path.title, questions: studyLink.questions } : null
  const filteredBooks = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase()
    const inShelf = shelfFilter.startsWith('shelf:')
      ? books.filter((book) => book.shelves?.includes(shelfFilter.slice(6)))
      : shelfFilter.startsWith('series:')
        ? books.filter((book) => book.series === shelfFilter.slice(7))
        : shelfFilter === 'finished'
          ? books.filter((book) => book.finished)
          : shelfFilter === 'favorites'
            ? books.filter((book) => book.favorite)
            : shelfFilter === 'reading'
              ? books.filter((book) => isStarted(book) && !book.finished && book.progress < 98)
              : books
    const matches = q
      ? inShelf.filter((book) => `${book.title} ${book.author}`.toLowerCase().includes(q))
      : [...inShelf]
    if (shelfFilter.startsWith('series:'))
      return matches.sort((a, b) => (a.seriesIndex ?? 999) - (b.seriesIndex ?? 999))
    if (shelfFilter === 'finished') return matches.sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? ''))
    return matches.sort((a, b) =>
      librarySort === 'title'
        ? a.title.localeCompare(b.title)
        : librarySort === 'progress'
          ? b.progress - a.progress
          : b.updated.localeCompare(a.updated),
    )
  }, [books, libraryQuery, librarySort, shelfFilter])
  const allSeries = useMemo(
    () => [...new Set(books.flatMap((book) => (book.series ? [book.series] : [])))].sort((a, b) => a.localeCompare(b)),
    [books],
  )
  const commands = useMemo<Command[]>(() => {
    const go = (label: string) => () => selectNav(label)
    const list: Command[] = [
      { id: 'go-home', label: 'Home', group: 'Go to', run: go('Home') },
      { id: 'go-library', label: 'Library', group: 'Go to', run: go('My Library') },
      { id: 'go-notes', label: 'Second Brain', group: 'Go to', keywords: 'notes highlights', run: go('Notes') },
      {
        id: 'go-paths',
        label: 'Rabbit Holes',
        group: 'Go to',
        keywords: 'learning paths plan study questions',
        run: go('Learning Paths'),
      },
      { id: 'go-review', label: 'Review', group: 'Go to', keywords: 'cards flashcards', run: go('Review') },
      { id: 'go-explore', label: 'Explore', group: 'Go to', keywords: 'find free books search', run: go('Explore') },
      { id: 'go-settings', label: 'Settings', group: 'Go to', run: () => openSettings('account') },
      { id: 'do-note', label: 'Add a note', group: 'Do', keywords: 'capture write', run: () => openNotePanel() },
      { id: 'do-noema', label: 'Ask Noema', group: 'Do', keywords: 'ai help', run: () => openNoemaPanel() },
      {
        id: 'do-import',
        label: 'Add books',
        group: 'Do',
        keywords: 'import epub pdf upload',
        run: () => fileInput.current?.click(),
      },
      {
        id: 'do-timer',
        label: focusState.running ? 'Pause the focus timer' : 'Start the focus timer',
        group: 'Do',
        keywords: 'focus pomodoro',
        run: focusState.running ? pauseFocusTimer : startFocusTimer,
      },
    ]
    for (const book of books)
      list.push({
        id: `book-${book.id}`,
        label: book.title,
        hint: book.author,
        group: 'Books',
        run: () => openSavedBook(book),
      })
    for (const note of notes.slice(0, 300))
      list.push({
        id: `note-${note.id}`,
        label: note.title,
        hint: note.body.slice(0, 80),
        group: 'Notes',
        keywords: note.body,
        run: () => (note.bookId ? openNoteLocation(note) : selectNav('Notes')),
      })
    for (const path of paths)
      list.push({ id: `path-${path.id}`, label: path.title, group: 'Rabbit Holes', run: go('Learning Paths') })
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [books, notes, paths, focusState.running])
  const revisitDue = useMemo(() => dueNotes(notes), [notes])
  const hasFinished = books.some((book) => book.finished)
  const hasFavorites = books.some((book) => book.favorite)
  const hasReading = books.some((book) => isStarted(book) && !book.finished && book.progress < 98)
  const dupes = useMemo(() => duplicateGroups(books), [books])
  const allShelves = useMemo(
    () =>
      [...new Set([WANT_SHELF, ...books.flatMap((book) => book.shelves ?? [])])].sort((a, b) =>
        a === WANT_SHELF ? -1 : b === WANT_SHELF ? 1 : a.localeCompare(b),
      ),
    [books],
  )
  const overallProgress = books.length
    ? Math.round(books.reduce((sum, book) => sum + book.progress, 0) / books.length)
    : 0
  const showKeepBanner =
    !keepDismissed &&
    (paths.length > 0 || notes.length > 0) &&
    !(authUser && !isAnonymousUser(authUser)) &&
    !(selectedBook && activeNav === 'Read') &&
    activeNav !== 'Settings'
  const displayName = displayNameFor(authUser, profileFirstName)
  const focusRemaining = focusRemainingSeconds(focusState, focusNow)
  // Brings calendar, focus steps and review cards from a sync into this device.
  // It only touches state when the items really differ, so a sync that changed
  // nothing never re-renders or restarts anything.
  const applyBundle = useCallback((bundle: SyncBundle) => {
    setEvents((current) => {
      if (sameItems(current, bundle.events)) return current
      writeEvents(bundle.events)
      return bundle.events
    })
    setFocusState((current) => applyFocusSync(current, bundle.focus))
    const incomingPaths = bundle.paths
    if (incomingPaths) {
      setPaths((current) => {
        if (sameItems(current, incomingPaths)) return current
        writePaths(incomingPaths)
        return incomingPaths
      })
    }
    if (!sameItems(readReviewCards(), bundle.cards)) {
      writeReviewCards(bundle.cards)
      setReviewRemount((value) => value + 1)
    }
  }, [])
  const focusSignature = JSON.stringify(focusToSync(focusState))
  // Another tab changed the library: show it here too.
  useEffect(() => onLibraryChanged(() => setBooks(readLibraryBooks())), [])
  // Older versions saved covers at full size; reduce them once so many books fit in browser storage.
  useEffect(() => {
    void shrinkStoredCovers()
      .then((next) => {
        if (next) setBooks(next)
      })
      .catch(() => undefined)
  }, [])
  useEffect(() => {
    if (!authUserId || !online) return
    let canceled = false
    let running = false
    const refresh = async () => {
      if (running || document.visibilityState !== 'visible') return
      running = true
      try {
        for (const connection of readCloudConnections()) {
          if (connection.ownerUserId !== authUserId || !connection.refreshToken) continue
          await freshCloudConnection(connection).catch(() => undefined)
        }
      } finally {
        running = false
        if (!canceled) {
          const saved = readCloudConnections()
          setCloudConnections((current) => JSON.stringify(current) === JSON.stringify(saved) ? current : saved)
        }
      }
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 60_000)
    const onVisible = () => void refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      canceled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [authUserId, online])
  useEffect(() => {
    if (!authUser || isAnonymousUser(authUser) || !settings.backup.autoSync) return
    let canceled = false
    const timer = window.setTimeout(async () => {
      try {
        const merged = await syncAccountBundle({
          events,
          cards: readReviewCards(),
          focus: focusToSync(focusState),
          paths,
        })
        if (canceled) return
        applyBundle(merged)
        markSynced()
      } catch {
        // Book sync reports storage problems; a failed background sync of the
        // calendar just retries on the next change or with Sync now.
      }
    }, 1500)
    return () => {
      canceled = true
      window.clearTimeout(timer)
    }
    // focusState is read through focusSignature so timer ticks do not trigger a sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUserId, events, paths, focusSignature, dataVersion, settings.backup.autoSync, applyBundle])
  // Colors, look and reading preferences follow the account: the newer copy wins on every device.
  useEffect(() => {
    if (!authUser || isAnonymousUser(authUser) || !settings.backup.autoSync) return
    let canceled = false
    const timer = window.setTimeout(async () => {
      try {
        const incoming = await syncAccountSettings(settings, settingsStamp())
        if (canceled || !incoming) return
        writeSettings(incoming.settings, incoming.stamp)
        setSettings(incoming.settings)
      } catch {
        // Settings sync is quiet; it tries again on the next change or sign-in.
      }
    }, 2000)
    return () => {
      canceled = true
      window.clearTimeout(timer)
    }
  }, [authUserId, settings])
  // The small things kept on the device (name, pictures, saved searches, reading diary) and the font follow the account too.
  useEffect(() => {
    if (!authUser || isAnonymousUser(authUser) || !settings.backup.autoSync) return
    let canceled = false
    const run = async () => {
      try {
        const taken = await syncAccountPreferences()
        await backUpAssets()
        if (canceled || taken.length === 0) return
        // Just opened: refresh straight away. Otherwise let the reader choose the moment.
        if (performance.now() < 20000) window.location.reload()
        else showNotice('Your account has newer preferences. Reload to use them.')
      } catch {
        // Quiet: it tries again later.
      }
    }
    const first = window.setTimeout(() => void run(), 4000)
    const onHide = () => {
      if (document.visibilityState === 'hidden') void run()
    }
    document.addEventListener('visibilitychange', onHide)
    const every = window.setInterval(() => void run(), 300_000)
    return () => {
      canceled = true
      window.clearTimeout(first)
      window.clearInterval(every)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [authUserId, settings.backup.autoSync])
  // Review cards live in local storage; recount whenever the page changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const dueCount = useMemo(() => dueCards(readReviewCards()).length, [activeNav, dataVersion, reviewRemount])
  // The Review page appears once there is something to review.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hasCards = useMemo(() => readReviewCards().length > 0, [activeNav, dataVersion, reviewRemount])
  // Someone with nothing yet sees only the first steps.
  const fresh = books.length + paths.length + notes.length === 0
  // Casual readers see reading only. Planning a path switches on the learning side.
  const learner = settings.ui.mode === 'learner' || (settings.ui.mode === 'auto' && paths.length > 0)
  const canShowContext = activeNav !== 'Settings' && activeNav !== 'Read' && !fresh && learner
  useEffect(() => {
    const root = document.documentElement
    const { classes, vars } = rootAppearance(settings)
    for (const name of ['no-scenery', 'reduce-motion', 'compact']) root.classList.toggle(name, classes.includes(name))
    for (const key of [
      ...SURFACE_VARS,
      '--gold-warm',
      '--gold-soft',
      '--accent-light',
      '--accent-fill',
      '--accent-border',
      '--accent-hover',
      '--accent-rgb',
      '--accent-mark',
    ]) {
      root.style.removeProperty(key)
    }
    for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value)
    applySidebarImage(root)
  }, [settings])
  useEffect(() => {
    const count = dueCount
    if (!settings.notifications.reviewReminders || count === 0) return
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    const today = new Date().toDateString()
    try {
      if (store.getItem('noesis:review-notified') === today) return
      store.setItem('noesis:review-notified', today)
    } catch {
      return
    }
    new Notification('Noesis', {
      body: `${count} review ${count === 1 ? 'card is' : 'cards are'} ready.`,
      icon: '/icons/icon-192.png',
    })
  }, [dueCount, settings.notifications.reviewReminders])
  // With Noesis closed: this device's push address and when its next card is due go to the account, and the Worker
  // sends one plain reminder when that time comes (at most once a day).
  useEffect(() => {
    const signedIn = Boolean(authUser && !isAnonymousUser(authUser))
    const next = readReviewCards()
      .map((card) => card.dueAt)
      .sort()[0]
    void syncReviewPush(settings.notifications.reviewReminders && signedIn, next)
  }, [settings.notifications.reviewReminders, authUser, dataVersion, reviewRemount])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    let canceled = false
    void loadCloudProviderConfig().then((providers) => {
      if (!canceled) setCloudProviders(providers)
    })
    return () => {
      canceled = true
    }
  }, [])
  useEffect(() => {
    writeFocusState(focusState)
  }, [focusState])
  useEffect(() => {
    if (!focusState.running) return
    const timer = window.setInterval(() => setFocusNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [focusState.running])
  useEffect(() => {
    if (focusState.running && focusRemaining <= 0)
      setFocusState((current) => ({
        ...current,
        running: false,
        elapsedSeconds: current.durationMinutes * 60,
        startedAt: undefined,
      }))
  }, [focusState.running, focusRemaining])
  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])
  useEffect(() => {
    void consumeCloudOAuthRedirect().then((line) => {
      if (!line) return
      setCloudConnections(readCloudConnections())
      showNotice(line)
    })
    let canceled = false
    void getCurrentSession()
      .then((session) => {
        if (!canceled && !followProfile()) setAuthUser(session?.user ?? null)
      })
      .catch(() => undefined)
    const line = takeFlash()
    if (line) showNotice(line)
    // Someone else signed in (or out), here or in another tab: the page starts again with that person's things.
    const unsubscribe = subscribeToAuth((event, session) => {
      if (followProfile()) return
      setAuthUser(session?.user ?? null)
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
    })
    return () => {
      canceled = true
      unsubscribe()
    }
  }, [])
  useEffect(() => {
    if (!authUser || isAnonymousUser(authUser)) {
      cloudReady.current = false
      return
    }
    const bound = bindCloudConnectionsToUser(authUser.id)
    setCloudConnections((current) => (JSON.stringify(current) === JSON.stringify(bound) ? current : bound))
  }, [authUser, authUserId])
  useEffect(() => {
    if (!authUser || isAnonymousUser(authUser) || !settings.backup.autoSync) return
    let canceled = false
    const restore = async () => {
      try {
        const restored = await syncAccountLibrary(readLibraryBooks())
        if (!canceled) {
          setBooks((current) =>
            JSON.stringify(current) === JSON.stringify(restored) ? current : (writeLibraryBooks(restored), restored),
          )
          markSynced()
        }
      } catch (reason) {
        if (!canceled) {
          const message = reason instanceof Error ? reason.message : ''
          showNotice(
            /Bucket not found|NoSuchBucket/i.test(message)
              ? 'Notes are connected. Run the Noesis storage migration in Supabase to sync uploaded books.'
              : message || 'Your book files could not be synced yet. Notes are still connected.',
          )
        }
      }
    }
    void restore()
    return () => {
      canceled = true
    }
  }, [authUser, authUserId, settings.backup.autoSync])
  useEffect(() => {
    const metadata = authUser?.user_metadata as Record<string, unknown> | undefined
    const metadataName =
      [metadata?.first_name, metadata?.given_name, metadata?.full_name, metadata?.name].find(
        (value): value is string => typeof value === 'string' && value.trim().length > 0,
      ) ?? ''
    setProfileFirstName(
      readProfileName(authUserId) || firstNameFromValue(metadataName) || (authUser ? '' : readProfileName()),
    )
  }, [authUser, authUserId])
  // The kept notes are the ones shown, whoever changed them: this page, a sync, or another tab.
  useEffect(() => {
    const take = () => {
      const kept = readLocalNotes()
      setNotes((current) => (JSON.stringify(current) === JSON.stringify(kept) ? current : kept))
    }
    const full = () => showNotice('Not saved. This device is out of space.')
    const stops = [
      onNotesChanged(take),
      onNoteConflict(({ copyId }) =>
        showNotice('A note was changed on two devices. Both versions are kept.', {
          label: 'Show',
          run: () => {
            setNoteToOpen(copyId)
            setActiveNav('Notes')
          },
        }),
      ),
    ]
    window.addEventListener(NOTES_FULL, full)
    return () => {
      stops.forEach((stop) => stop())
      window.removeEventListener(NOTES_FULL, full)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Back online, or back to the app: what waited goes up, and what other devices wrote comes in.
  useEffect(() => {
    let last = Date.now()
    const again = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return
      const waiting = readLocalNotes().some((note) => !note.synced)
      if (!waiting && Date.now() - last < 60_000) return
      last = Date.now()
      void syncPendingNotes(readLocalNotes())
    }
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      window.removeEventListener('online', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [])
  useEffect(() => {
    let canceled = false
    const hydrate = async () => {
      // For a guest this sends nothing: their notes stay here (see knowledge.ts).
      const value = await syncPendingNotes(notesRef.current)
      if (!canceled) setNotes(value)
    }
    void hydrate()
    return () => {
      canceled = true
    }
  }, [authUserId, notesRef])
  useEffect(() => {
    const user = authUserRef.current
    const connection = cloudConnection
    if (!user || isAnonymousUser(user) || !connection || !cloudConnectionUsable(connection) || !settings.backup.autoSync) {
      cloudReady.current = false
      return
    }
    let canceled = false
    const run = async () => {
      setCloudSyncing(true)
      try {
        const merged = await syncCloudState(connection, {
          books,
          notes,
          paths,
          bundle: { events, cards: readReviewCards(), focus: focusToSync(focusState) },
        })
        if (canceled) return
        if (merged.bundle) applyBundle(merged.bundle)
        // What changed here while the sync ran stays: the result is joined to what is kept now.
        const kept = readLibraryBooks()
        setBooks((current) => (JSON.stringify(current) === JSON.stringify(kept) ? current : kept))
        takeCloudNotes(merged.notes)
        setPaths((current) =>
          JSON.stringify(current) === JSON.stringify(merged.paths)
            ? current
            : (writePaths(merged.paths as LearningPath[]), merged.paths as LearningPath[]),
        )
        markSynced()
      } catch (reason) {
        if (!canceled && reason instanceof OtherLibraryError)
          showNotice(reason.message, { label: 'Settings', run: () => openSettings('backup') })
        else if (!canceled)
          showNotice(
            reason instanceof Error ? reason.message : 'Cloud sync failed. Reconnect the provider and try again.',
          )
      } finally {
        if (!canceled) setCloudSyncing(false)
      }
    }
    if (!cloudReady.current) {
      cloudReady.current = true
      void run()
      return () => {
        canceled = true
      }
    }
    const timer = window.setTimeout(() => void run(), 1400)
    return () => {
      canceled = true
      window.clearTimeout(timer)
    }
    // focusState is read through focusSignature so timer ticks do not trigger a sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authUserId,
    authUserRef,
    cloudConnection,
    books,
    notes,
    paths,
    events,
    focusSignature,
    dataVersion,
    settings.backup.autoSync,
    applyBundle,
  ])
  useEffect(() => {
    let timer: number | undefined
    const update = () => {
      if (timer) window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const selection = window.getSelection()
        const text = selection?.toString().trim() ?? ''
        const node = selection?.anchorNode
        const element = node instanceof Element ? node : node?.parentElement
        if (
          !text ||
          text.length < 2 ||
          !element ||
          element.closest('[data-overlay], input, textarea, select, [contenteditable="true"]')
        ) {
          setSelectionOffer(null)
          return
        }
        const rect = selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : null
        if (!rect) return
        setSelectionOffer({
          text: text.slice(0, 20_000),
          left: Math.min(Math.max(rect.left + rect.width / 2, 110), window.innerWidth - 110),
          top: rect.bottom + 10 < window.innerHeight - 50 ? rect.bottom + 10 : Math.max(8, rect.top - 52),
        })
      }, 20)
    }
    document.addEventListener('selectionchange', update)
    document.addEventListener('keyup', update)
    return () => {
      if (timer) window.clearTimeout(timer)
      document.removeEventListener('selectionchange', update)
      document.removeEventListener('keyup', update)
    }
  }, [])
  const closeUtility = useCallback(() => setUtilityOverlay(null), [])
  // Shortcuts from the installed app's icon: "Continue reading", Library, Second Brain.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const page = params.get('page')
    const bookId = params.get('book')
    const linked = bookId ? readLibraryBooks().find((book) => book.id === bookId) : undefined
    if (linked) {
      // From Noesis Notes: "Open in Noesis".
      setSelectedBookId(linked.id)
      setActiveNav('Read')
    } else if (params.get('continue') === '1') {
      const current = readLibraryBooks()
        .filter((book) => isStarted(book) && book.progress < 100)
        .sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))[0]
      if (current) {
        setSelectedBookId(current.id)
        setActiveNav('Read')
      }
    } else if (page === 'library') setActiveNav('My Library')
    else if (page === 'notes') setActiveNav('Notes')
    else if (page === 'review') setActiveNav('Review')
    if (params.has('continue') || params.has('page') || params.has('book'))
      window.history.replaceState(null, '', window.location.pathname)
  }, [])
  // Back from Stripe (/?plus=started|canceled|manage): open Noesis Plus in Settings, and once Stripe's webhook has
  // landed (a few seconds at most), say so.
  useEffect(() => {
    const back = new URLSearchParams(window.location.search).get('plus')
    if (!back) return
    window.history.replaceState(null, '', window.location.pathname)
    setSettingsSection('plus')
    setActiveNav('Settings')
    if (back !== 'started') return void refreshPlus()
    let tries = 0
    const timer = window.setInterval(async () => {
      tries += 1
      const status = await refreshPlus()
      if (status.plus || tries >= 10) {
        window.clearInterval(timer)
        if (status.plus) showNotice('Noesis Plus is on.')
      }
    }, 2_000)
    return () => window.clearInterval(timer)
    // showNotice is stable in practice; this runs once on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Something shared into Noesis from another app or a web page.
  useEffect(() => {
    const incoming = readIncoming(window.location.search)
    if (incoming) {
      setNoteDraft({
        title: incoming.title,
        body: incoming.text,
        source: incoming.url || incoming.title || 'Shared',
        kind: 'note',
      })
      setOverlay('brain')
    }
    const shared = window.location.hash.match(/^#share=(.+)$/)
    if (shared) void decodeCollection(shared[1]).then((collection) => collection && setSharedView(collection))
    // A rabbit hole someone shared opens on Rabbit Holes, to read and keep.
    const hole = window.location.hash.match(/^#hole=(.+)$/)
    if (hole)
      void readHoleCode(hole[1]).then((found) => {
        if (!found) return
        setSharedHoleView(found)
        setActiveNav('Learning Paths')
      })
    if (incoming || shared || hole) window.history.replaceState(null, '', window.location.pathname)
  }, [])
  // Ctrl or Cmd + K opens the quick search from anywhere.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // Escape closes whichever popup is open.
  useEffect(() => {
    if (!overlay) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOverlay(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [overlay])
  function updateEvents(next: CalendarEvent[]) {
    markRemoved('event', events, next)
    setEvents(next)
    writeEvents(next)
  }
  function updateWeather(next: WeatherSettings) {
    setWeatherSettings(next)
    writeWeatherSettings(next)
  }
  function updateSettings(next: AppSettings) {
    setSettings(next)
    writeSettings(next)
  }
  function markSynced() {
    const stamp = new Date().toISOString()
    setLastSyncedAt(stamp)
    try {
      store.setItem('noesis:last-sync', stamp)
    } catch {
      // Storage can be unavailable; the time then only lasts for this session.
    }
  }
  function openSettings(section: SettingsSectionId) {
    setSettingsSection(section)
    setMobileNavOpen(false)
    setSelectedBookId(null)
    setActiveNav('Settings')
  }
  function showNotice(message: string, action?: { label: string; run: () => void }) {
    setNotice(message)
    setNoticeAction(action ?? null)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(
      () => {
        setNotice('')
        setNoticeAction(null)
      },
      action ? 7000 : 3800,
    )
  }
  function updateFocusState(updater: (current: FocusState) => FocusState) {
    const next = updater(focusState)
    // Removed steps are remembered so another device does not bring them back,
    // and a changed title, session name or length is stamped so the newest wins.
    markRemoved('focus', focusState.tasks, next.tasks)
    const metaChanged =
      next.title !== focusState.title ||
      next.session !== focusState.session ||
      next.durationMinutes !== focusState.durationMinutes
    setFocusState(metaChanged ? { ...next, metaUpdated: new Date().toISOString() } : next)
  }
  function startFocusTimer() {
    updateFocusState((current) => ({
      ...current,
      running: focusRemainingSeconds(current) > 0,
      startedAt: Date.now(),
      elapsedSeconds: current.durationMinutes * 60 - focusRemainingSeconds(current),
    }))
  }
  function pauseFocusTimer() {
    updateFocusState((current) => ({
      ...current,
      running: false,
      startedAt: undefined,
      elapsedSeconds: current.durationMinutes * 60 - focusRemainingSeconds(current),
    }))
  }
  function resetFocusTimer() {
    updateFocusState((current) => ({ ...current, running: false, startedAt: undefined, elapsedSeconds: 0 }))
  }
  function setFocusDuration(minutes: number) {
    updateFocusState((current) => ({
      ...current,
      durationMinutes: Math.max(1, minutes),
      elapsedSeconds: 0,
      startedAt: undefined,
      running: false,
    }))
  }
  function toggleFocusTask(index: number) {
    updateFocusState((current) => ({
      ...current,
      tasks: current.tasks.map((task, taskIndex) =>
        taskIndex === index ? { ...task, done: !task.done, updated: new Date().toISOString() } : task,
      ),
    }))
  }
  function selectNav(label: string) {
    if (label === 'Learning Paths' && settings.ui.mode !== 'learner')
      updateSettings({ ...settings, ui: { mode: 'learner' } })
    setMobileNavOpen(false)
    setUtilityOverlay(null)
    if (label === 'Second Brain' || label === 'Notes') {
      setOverlay(null)
      setActiveNav('Notes')
      setSelectedBookId(null)
      return
    }
    if (label === 'Ask Noema') {
      setOverlay('noema')
      return
    }
    setActiveNav(label)
    setSelectedBookId(label === 'Read' ? selectedBookId : null)
  }
  function openNotePanel(seed = '', action: NoteAction = seed ? 'highlight' : 'note', location?: BrainNoteLocation) {
    const labels: Record<NoteAction, { title: string; kind: BrainNoteKind }> = {
      highlight: { title: 'Saved highlight', kind: 'highlight' },
      note: { title: '', kind: 'note' },
      question: { title: 'Question', kind: 'question' },
      reflect: { title: 'Reflection', kind: 'idea' },
      connect: { title: 'Connection', kind: 'connection' },
    }
    const choice = labels[action]
    const sourceLocation =
      location ??
      (selectedBook
        ? {
            bookId: selectedBook.id,
            bookTitle: selectedBook.title,
            author: selectedBook.author,
            chapter: selectedBook.chapter,
            chapterIndex: selectedBook.chapterIndex,
            href: selectedBook.currentHref,
            cfi: selectedBook.cfi,
          }
        : undefined)
    const source = sourceLocation?.bookTitle
      ? `${sourceLocation.bookTitle}${sourceLocation.chapter ? ` · ${sourceLocation.chapter}` : ''}${sourceLocation.page ? ` · p. ${sourceLocation.page}` : ''}`
      : 'Noesis'
    // A note about a passage keeps the passage as its quote, and the reader writes beneath it.
    const aboutPassage = action === 'note' && seed.trim().length > 0
    setNoteDraft({
      title: choice.title,
      body: aboutPassage ? '' : seed,
      quote: aboutPassage ? seed.trim().slice(0, 1200) : undefined,
      source,
      kind: choice.kind,
      location: sourceLocation,
    })
    setUtilityOverlay(null)
    setOverlay('brain')
  }
  // "Where was I?": a spoiler-free recap of what's been read so far.
  async function recap(book: LibraryBook | null) {
    if (!book) return
    setNoemaUseContext(true)
    openNoemaPanel(RECAP_QUESTION)
    setTutorBusy(true)
    setTutorReply('Reading back through the book…')
    // The text up to the reader's place comes straight from the book file, so this works from
    // Home without opening the book and without the saved text index.
    let readText: string | undefined
    if (book.format === 'epub') {
      try {
        const data = await openBookFile(book).catch(() => null)
        if (data) {
          const epub = await openEpub(data)
          readText = await recapText(epub, {
            href: book.currentHref,
            chapterProgress: book.chapterProgress ?? 0,
            progress: book.progress,
          })
          epub.destroy()
        }
      } catch {
        readText = undefined
      }
    }
    await askNoema(RECAP_QUESTION, undefined, { book, recap: true, readText })
  }
  function saveHighlight(text: string, color: HighlightColor, location: BrainNoteLocation) {
    tap()
    const saved = addNote({
      title:
        text.trim().split(/\s+/).slice(0, 7).join(' ') + (text.trim().split(/\s+/).length > 7 ? '…' : '') ||
        'Highlight',
      body: text,
      source: location.bookTitle
        ? `${location.bookTitle}${location.chapter ? ` · ${location.chapter}` : ''}`
        : 'Noesis',
      kind: 'highlight',
      tags: [],
      location,
      color,
      quiet: true,
    })
    showNotice('Highlighted', {
      label: 'Undo',
      run: () => void saved.then((note) => removeNote(note, true)),
    })
  }
  function changeHighlight(noteId: string, color: HighlightColor | null) {
    const note = notes.find((item) => item.id === noteId)
    if (!note) return
    if (color === null) {
      removeNote(note, true)
      showNotice('Highlight removed', { label: 'Undo', run: () => restoreNote(note) })
    } else void editNote({ ...note, color, updated: new Date().toISOString(), synced: undefined })
  }
  // Puts a removed note back as it was (Undo).
  function restoreNote(note: Note) {
    markRestored('note', note.id)
    const back = { ...note, updated: new Date().toISOString(), synced: undefined }
    setNotes((current) => (current.some((item) => item.id === note.id) ? current : [back, ...current]))
    void persistNote(back)
  }
  function saveWord(word: string, definition: string, location: BrainNoteLocation) {
    void addNote({
      title: word,
      body: definition,
      source: location.bookTitle ?? 'Noesis',
      kind: 'note',
      tags: ['word'],
      location,
    })
  }
  // Opens a book at a passage found by searching the whole library.
  function openAtPassage(bookId: string, phrase: string) {
    setReaderSearch(phrase)
    setReaderJump(null)
    setSelectedBookId(bookId)
    setActiveNav('Read')
  }
  async function askAboutHits(question: string, hits: LibraryHit[]) {
    const extra = hits
      .slice(0, 6)
      .map((hit) => `From “${hit.title}” by ${hit.author}:\n${hit.text.slice(0, 900)}`)
      .join('\n\n')
    if (!settings.ai.useReadingText) {
      showNotice('Noema may not see your books. You can change that in Settings, Noema.')
      return
    }
    setNoemaUseContext(false)
    openNoemaPanel(question)
    await askNoema(question, undefined, {
      extra: `Answer using only these passages from the learner's own books, and name the book each idea comes from.\n\n${extra}`,
    })
  }
  async function exportNotes() {
    try {
      downloadBlob(await notesToZip(notes, readDiary()), 'noesis-notes.zip')
      showNotice('Exported your notes as Markdown files.')
    } catch {
      showNotice('Could not export your notes.')
    }
  }
  async function shareNotes(items: Note[]) {
    const quotes = items
      .filter((note) => note.body.trim())
      .slice(0, 25)
      .map((note) => ({
        text: (note.quote || note.body).trim(),
        source: note.bookTitle ? `${note.bookTitle}${note.author ? `, ${note.author}` : ''}` : note.source,
      }))
    const link = `${window.location.origin}/#share=${await encodeCollection({ title: 'Passages from Noesis', quotes })}`
    try {
      await navigator.clipboard.writeText(link)
      showNotice(`Link copied. It carries ${quotes.length} ${quotes.length === 1 ? 'passage' : 'passages'}.`)
    } catch {
      // Some browsers only copy straight after a tap.
      if (await ask({ title: 'Copy this link', body: link, confirm: 'Copy', cancel: 'Close' }))
        await navigator.clipboard.writeText(link).catch(() => showNotice('This browser did not allow copying.'))
    }
  }
  // Kindle's "My Clippings.txt".
  async function importClippings(file: File) {
    const contents = await file.text()
    const clips = parseClippings(contents)
    if (clips.length === 0) {
      showNotice('No highlights found. Choose “My Clippings.txt” from your Kindle.')
      return
    }
    const key = (title: string, body: string, quote = '') => `${title}|${body.trim()}|${quote.trim()}`
    const have = new Set(notes.map((note) => key(note.bookTitle ?? '', note.body, note.quote)))
    const fresh = clips.filter((clip) => !have.has(key(clip.bookTitle, clip.body, clip.quote)))
    const created: Note[] = fresh.map((clip) => ({
      id: `local-${crypto.randomUUID()}`,
      kind: clip.kind === 'note' ? 'note' : 'highlight',
      title: clip.bookTitle.slice(0, 60),
      body: clip.body,
      quote: clip.quote,
      chapter: clip.chapter,
      source: [clip.bookTitle, clip.author, clip.location].filter(Boolean).join(' · '),
      createdAt: clip.addedAt ?? new Date().toISOString(),
      bookTitle: clip.bookTitle,
      author: clip.author || undefined,
      bookId: books.find((book) => book.title.toLowerCase() === clip.bookTitle.toLowerCase())?.id,
      tags: [clip.from ?? 'kindle'],
    }))
    const next = [...created, ...notes]
    setNotes(next)
    writeLocalNotes(next)
    if (authUser && !isAnonymousUser(authUser)) void syncPendingNotes(next).then(setNotes)
    showNotice(
      created.length === clips.length
        ? `Brought in ${created.length} highlights and notes.`
        : `Brought in ${created.length}. ${clips.length - created.length} were already here.`,
    )
  }
  function openTopicNote(title: string, source: string) {
    setNoteDraft({ title, body: '', source, kind: 'note' })
    setUtilityOverlay(null)
    setOverlay('brain')
  }
  function openNoemaPanel(seed = '', context?: ReaderTutorContext) {
    setTutorPrompt(seed)
    setTutorContext(context ?? null)
    setTutorReply('')
    setUtilityOverlay(null)
    setOverlay('noema')
  }
  // Reads one book file into the library. Returns null for files that are not books or are already here.
  async function importOne(file: File): Promise<LibraryBook | 'duplicate' | null> {
    const name = file.name.toLowerCase()
    const isEpub = name.endsWith('.epub')
    const isPdf = name.endsWith('.pdf')
    if (!isImportable(name)) return null
    if (readLibraryBooks().some((item) => item.fileName === file.name && item.fileSize === file.size))
      return 'duplicate'
    // Other formats are turned into EPUB first, so every reading tool works on them.
    const data = isEpub || isPdf ? await file.arrayBuffer() : await convertToEpub(file)
    const parsed = isPdf ? null : await parseEpub(data, file.name)
    const book = parsed
      ? epubBookFromParsed(`epub-${crypto.randomUUID()}`, file.name, file.size, parsed)
      : pdfBookFromSource(
          `pdf-${crypto.randomUUID()}`,
          file.name,
          file.size,
          file.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' '),
          'Imported PDF',
        )
    await saveEpubFile(book.id, data)
    if (settings.library.indexText && parsed?.text) await saveBookText(book.id, parsed.text)
    setBooks(upsertLibraryBook(book))
    return book
  }
  async function importFiles(files: File[]) {
    const usable = files.filter((file) => isImportable(file.name))
    if (usable.length === 0) {
      showNotice(
        'Noesis reads EPUB, PDF, Kindle (DRM-free), Word, text, Markdown, web pages, FictionBook and comic (CBZ) files.',
      )
      return
    }
    const added: LibraryBook[] = []
    let already = 0
    let failed = 0
    const problems: string[] = []
    for (const [index, file] of usable.entries()) {
      if (usable.length > 1) showNotice(`Adding ${index + 1} of ${usable.length}…`)
      try {
        const result = await importOne(file)
        if (result === 'duplicate') already += 1
        else if (result) added.push(result)
      } catch (reason) {
        failed += 1
        const why = friendlyBookError(reason, 'Could not read that file.')
        if (usable.length === 1) showNotice(why)
        else problems.push(`${file.name.replace(/\.[^.]+$/, '')}: ${why}`)
      }
    }
    const nextBooks = readLibraryBooks()
    setBooks(nextBooks)
    if (added.length > 0 && settings.backup.autoSync && authUser && !isAnonymousUser(authUser)) {
      void syncAccountLibrary(nextBooks)
        .then((synced) => {
          setBooks(synced)
          markSynced()
        })
        .catch(() => undefined)
    }
    if (usable.length === 1) {
      if (added[0]) {
        setSelectedBookId(added[0].id)
        setActiveNav('Read')
        showNotice(`${added[0].title} was added to your library.`)
      } else if (already) showNotice('That book is already in your library.')
      return
    }
    setActiveNav('My Library')
    showNotice(
      [
        `Added ${added.length} ${added.length === 1 ? 'book' : 'books'}.`,
        already ? `${already} already in your library.` : '',
        failed ? `${failed} could not be read. ${problems.slice(0, 2).join(' ')}` : '',
      ]
        .filter(Boolean)
        .join(' '),
    )
  }
  // Books opened with Noesis on a computer, or shared into it, are imported like chosen files.
  const importFilesRef = useLatest(importFiles)
  useEffect(() => onIncoming((files) => void importFilesRef.current(files)), [])
  async function handleImport(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    event.target.value = ''
    await importFiles(files)
  }
  function updateBookProgress(
    id: string,
    progress: number,
    cfi?: string,
    href?: string,
    chapter?: string,
    chapterIndex?: number,
    chapterProgress?: number,
  ) {
    const before = books.find((book) => book.id === id)
    if (before && !before.finished && !before.reviewAsked && progress >= 99) {
      setFinishStars(0)
      setFinishLine('')
      setFinishReread(false)
      setFinishPrompt(id)
    }
    setBooks((current) => {
      const next = current.map((book) =>
        book.id === id
          ? {
              ...book,
              progress,
              cfi: cfi ?? book.cfi,
              currentHref: href ?? book.currentHref,
              chapter: chapter ?? book.chapter,
              chapterIndex: chapterIndex ?? book.chapterIndex,
              chapterProgress: chapterProgress ?? book.chapterProgress,
              finished: book.finished ?? (progress >= 99 ? new Date().toISOString() : undefined),
              updated: new Date().toISOString(),
            }
          : book,
      )
      const changed = next.find((book) => book.id === id)
      if (changed) upsertLibraryBook(changed)
      return next
    })
  }
  function closeFinishPrompt(save: boolean) {
    const book = books.find((item) => item.id === finishPrompt)
    setFinishPrompt(null)
    if (!book) return
    setBooks(
      upsertLibraryBook({
        ...book,
        reviewAsked: true,
        review:
          save && finishStars > 0
            ? {
                stars: finishStars,
                line: finishLine.trim().slice(0, 140),
                reread: finishReread,
                at: new Date().toISOString(),
              }
            : book.review,
        updated: new Date().toISOString(),
      }),
    )
  }
  function setBookSeries(book: LibraryBook, series: string, index?: number) {
    const name = series.trim().slice(0, 60)
    setBooks(
      upsertLibraryBook({
        ...book,
        series: name || undefined,
        seriesIndex: name && index && index > 0 ? Math.round(index) : undefined,
        updated: new Date().toISOString(),
      }),
    )
  }
  function toggleFavorite(book: LibraryBook) {
    setBooks(
      upsertLibraryBook({ ...book, favorite: book.favorite ? undefined : true, updated: new Date().toISOString() }),
    )
  }
  // Read is the reader's own mark; finishing a book sets it too.
  function setBookRead(book: LibraryBook, read: boolean) {
    setBooks(
      upsertLibraryBook({
        ...book,
        finished: read ? (book.finished ?? new Date().toISOString()) : undefined,
        reviewAsked: read ? true : book.reviewAsked,
        updated: new Date().toISOString(),
      }),
    )
  }
  function setBookShelves(book: LibraryBook, shelves: string[]) {
    const changed: LibraryBook = {
      ...book,
      shelves: shelves.length ? shelves : undefined,
      updated: new Date().toISOString(),
    }
    setBooks(upsertLibraryBook(changed))
  }
  // A bookmark is a saved place with the words found there. Pressing again at the same place takes it off.
  function toggleBookmark(location: BrainNoteLocation, excerpt: string, existing?: Note) {
    if (existing) {
      removeNote(existing)
      return
    }
    const label = location.chapter || 'Bookmark'
    void addNote({
      title: label,
      body: excerpt || label,
      source: `${location.bookTitle ?? 'Noesis'}${location.chapter ? ` · ${location.chapter}` : ''}${location.page ? ` · p. ${location.page}` : ''}`,
      kind: 'note',
      tags: [BOOKMARK_TAG],
      location,
      quiet: true,
    })
    showNotice('Bookmarked.')
  }
  async function saveNote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = noteDraft.body.trim()
    if (body.length < 2) {
      showNotice('Write a note or highlight first.')
      return
    }
    setNoteDraft({ title: '', body: '', source: '', kind: 'note' })
    setOverlay(null)
    await addNote({ ...noteDraft, body, tags: [] })
  }
  async function addNote(fields: {
    title: string
    body: string
    source: string
    kind: BrainNoteKind
    tags: string[]
    location?: BrainNoteLocation
    quote?: string
    color?: HighlightColor
    notebook?: string
    revisit?: string
    quiet?: boolean
  }): Promise<Note> {
    const note: Note = {
      id: `local-${crypto.randomUUID()}`,
      kind: fields.kind,
      title: fields.title.trim() || (fields.kind === 'highlight' ? 'Highlight' : 'Quick note'),
      body: fields.body.trim(),
      source: fields.source.trim() || 'Noesis',
      createdAt: new Date().toISOString(),
      tags: fields.tags.length ? fields.tags : undefined,
      quote: fields.quote,
      color: fields.color,
      notebook: fields.notebook,
      revisit: fields.revisit,

      ...fields.location,
    }
    setNotes((current) => [note, ...current])
    const destination = await persistNote(note)
    if (!fields.quiet) showNotice(destination === 'remote' ? 'Saved to your Second Brain.' : 'Saved on this device.')
    return { ...note, id: noteIdNow(note.id) }
  }
  // Keeps one of Noema's answers as a note, optionally going straight on to review questions for it.
  async function keepNoemaAnswer(makeCards: boolean) {
    const topic = tutorPrompt.match(/“([^”]{3,80})”/)?.[1]
    const passage = tutorContext?.selectedText?.trim()
    const location = tutorContext
      ? (({ visibleText, selectedText, ...place }) => {
          void visibleText
          void selectedText
          return place
        })(tutorContext)
      : undefined
    const note = await addNote({
      title: topic ?? (tutorPrompt.trim().slice(0, 60) || 'From Noema'),
      body: tutorReply,
      source: tutorContext?.bookTitle ? `Noema · ${tutorContext.bookTitle}` : 'Noema',
      kind: 'note',
      tags: [],
      location,
      quote: passage ? passage.slice(0, 600) : undefined,
    })
    if (makeCards) {
      setReviewStartNote(note.id)
      setOverlay(null)
      selectNav('Review')
    }
  }
  async function editNote(note: Note) {
    setNotes((current) => current.map((item) => (item.id === note.id ? note : item)))
    const destination = await updateNote(note)
    showNotice(destination === 'remote' ? 'Note updated.' : 'Note updated on this device.')
  }
  function removeNote(note: Note, quiet = false) {
    markDeleted('note', note.id)
    setNotes((current) => current.filter((item) => item.id !== note.id))
    void deleteNote(note.id)
    if (!quiet) showNotice('Note deleted.', { label: 'Undo', run: () => restoreNote(note) })
  }
  async function askNoema(
    prompt: string,
    readingContext?: ReaderTutorContext,
    options?: { book?: LibraryBook; recap?: boolean; extra?: string; readText?: string },
  ) {
    const activeBook = options?.book ?? selectedBook
    const question = prompt.trim()
    if (!question) return
    if (!settings.ai.enabled) {
      setTutorPrompt(question)
      setTutorOk(false)
      setTutorReply('Noema is turned off. You can turn it back on in Settings → AI Companion.')
      return
    }
    const activeContext = noemaUseContext ? (readingContext ?? tutorContext) : null
    if (readingContext) setTutorContext(readingContext)
    setTutorPrompt(question)
    setTutorReply('')
    setTutorOk(false)
    setTutorBusy(true)
    let bookText = ''
    if (noemaUseContext && settings.ai.useReadingText && activeBook?.format === 'epub')
      bookText = (await loadBookText(activeBook.id).catch(() => '')) || ''
    const spoilerSafe = settings.ai.avoidSpoilers && activeBook?.format === 'epub' && activeBook.progress < 99
    if (spoilerSafe && activeBook) bookText = readSoFar(bookText, activeBook.progress)
    if (options?.recap && !settings.ai.useReadingText) {
      setTutorOk(false)
      setTutorReply('Noema may not see your books. You can change that in Settings, Noema.')
      setTutorBusy(false)
      return
    }
    if (options?.recap && !options.readText && !bookText.trim()) {
      setTutorOk(false)
      setTutorReply(
        'Noesis has no text for this book yet. Open the book and read a little, then try again. For older books, go to Settings → Library and rebuild the search index.',
      )
      setTutorBusy(false)
      return
    }
    const contextText = settings.ai.shareNotes
      ? notes
          .filter((note) => !isBookmark(note))
          .slice(0, 30)
          .map((note) => `${note.title} (${note.source}): ${note.body}`)
          .join('\n\n')
      : ''
    const position =
      activeContext && settings.ai.useReadingText
        ? [
            `Reading position: ${activeContext.chapter ?? 'Current chapter'}${activeContext.page ? ` · page ${activeContext.page}` : ''}`,
            activeContext.selectedText ? `Selected passage:\n${activeContext.selectedText.slice(0, 8_000)}` : '',
            activeContext.visibleText ? `Visible reading text:\n${activeContext.visibleText}` : '',
          ]
            .filter(Boolean)
            .join('\n\n')
        : ''
    const additionalBookText =
      activeBook?.format === 'epub' && bookText
        ? `Additional book context:\n${
            options?.recap
              ? (settings.ai.useReadingText && options.readText) || recapExcerpt(bookText)
              : retrievedContext(
                  bookText,
                  `${question} ${activeContext?.selectedText ?? ''}`,
                  activeContext?.visibleText ? 10_000 : 24_000,
                )
          }`
        : ''
    const bookContext =
      activeBook && noemaUseContext
        ? [
            `Title: ${activeBook.title}`,
            spoilerSafe
              ? `Spoiler rule: the reader is ${Math.round(activeBook.progress)}% through the book. Use only the text supplied, and never reveal or hint at anything that comes later.`
              : '',
            `Author: ${activeBook.author}`,
            activeBook.intent ? `Why the reader chose this book: ${activeBook.intent}` : '',
            `Current location: ${activeContext?.chapter ?? activeBook.chapter}`,
            `Format: ${activeBook.format}`,
            activeContext?.bookTitle ? `Reader source: ${activeContext.bookTitle}` : '',
            position,
            activeBook.description ? `Catalog description: ${activeBook.description}` : '',
            activeBook.accessType
              ? `Access: ${activeBook.accessType === 'borrow' ? 'borrowed from an external library' : 'public hosted reader'}`
              : '',
            activeBook.sourceName ? `Provider: ${activeBook.sourceName}` : '',
            additionalBookText,
            activeBook.format === 'web' || activeBook.format === 'resource'
              ? 'The full text may be inside a cross-origin or protected reader. Use only supplied notes or pasted passages and do not claim to have read unavailable text.'
              : '',
          ]
            .filter(Boolean)
            .join('\n')
        : position
    try {
      const response = await fetch('/api/tutor', {
        method: 'POST',
        headers: await noemaHeaders(),
        body: JSON.stringify({
          question,
          book: [bookContext, options?.extra].filter(Boolean).join('\n\n'),
          context: contextText,
          length: settings.ai.length,
        }),
      })
      const result = (await response.json()) as { ok?: boolean; text?: string; error?: string }
      if (!response.ok || !result.ok) throw new Error(result.error || 'Noema could not answer right now.')
      setTutorReply(result.text ?? 'Noema returned an empty answer.')
      setTutorOk(Boolean(result.text))
      showNotice(
        activeContext?.visibleText || activeContext?.selectedText
          ? 'Noema answered from the page you are reading.'
          : 'Noema answered using your current context.',
      )
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Noema could not answer right now.'
      setTutorReply(message)
      showNotice(message)
    } finally {
      setTutorBusy(false)
      noemaUsed()
    }
  }
  async function searchResources(event?: React.FormEvent, override?: string) {
    event?.preventDefault()
    const query = (override ?? resourceQuery).trim()
    if (!query) return
    setSearching(true)
    setResources([])
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`)
      const result = (await response.json()) as { ok?: boolean; results?: Resource[]; error?: string }
      if (!response.ok || !result.ok) throw new Error(result.error || 'Search is unavailable.')
      setResources(result.results ?? [])
      if ((result.results ?? []).length === 0) showNotice('No free resources matched that search.')
    } catch (reason) {
      showNotice(reason instanceof Error ? reason.message : 'Search is unavailable.')
    } finally {
      setSearching(false)
    }
  }
  async function addResource(resource: Resource) {
    if (resource.readerUrl) {
      const book: LibraryBook = {
        id: `web-${resource.id}`,
        title: resource.title,
        author: resource.author,
        progress: 0,
        chapter: resource.accessType === 'borrow' ? 'Borrowed from Internet Archive' : 'Internet Archive reader',
        updated: new Date().toISOString(),
        cover: resource.title,
        coverUrl: resource.coverUrl,
        description: resource.description,
        format: 'web',
        sourceUrl: resource.sourceUrl,
        readerUrl: resource.readerUrl,
        sourceName: resource.source,
        accessType: resource.accessType,
      }
      setBooks(upsertLibraryBook(book))
      setSelectedBookId(book.id)
      setActiveNav('Read')
      showNotice(`${resource.title} was added with its official reader.`)
      return
    }
    if (resource.downloadUrl) {
      try {
        const response = await fetch(`/api/resource?url=${encodeURIComponent(resource.downloadUrl)}`)
        if (!response.ok) throw new Error('The source could not be downloaded.')
        const data = await response.arrayBuffer()
        const type = response.headers.get('content-type') || ''
        const isPdf = type.includes('pdf') || resource.downloadUrl.toLowerCase().includes('.pdf')
        const filename = `${resource.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.${isPdf ? 'pdf' : 'epub'}`
        const parsed = isPdf ? null : await parseEpub(data, filename)
        const book = parsed
          ? epubBookFromParsed(`epub-${crypto.randomUUID()}`, filename, data.byteLength, parsed)
          : pdfBookFromSource(
              `pdf-${crypto.randomUUID()}`,
              filename,
              data.byteLength,
              resource.title,
              resource.author,
              resource.sourceUrl,
              resource.coverUrl,
            )
        await saveEpubFile(book.id, data)
        if (settings.library.indexText && parsed?.text) await saveBookText(book.id, parsed.text)
        setBooks(upsertLibraryBook(book))
        setSelectedBookId(book.id)
        setActiveNav('Read')
        showNotice(`${resource.title} was imported into your library.`)
        return
      } catch (reason) {
        showNotice(`${friendlyBookError(reason, 'The download failed.')} You can still open the source page.`)
      }
    }
    const book: LibraryBook = {
      id: `resource-${resource.id}`,
      title: resource.title,
      author: resource.author,
      progress: 0,
      chapter: resource.kind === 'article' ? 'Academic article' : 'External resource',
      updated: new Date().toISOString(),
      cover: resource.title,
      coverUrl: resource.coverUrl,
      description: resource.description,
      format: 'resource',
      sourceUrl: resource.sourceUrl,
      sourceName: resource.source,
    }
    setBooks(upsertLibraryBook(book))
    showNotice(`${resource.title} was saved as a source link.`)
  }
  function openSavedBook(book: LibraryBook) {
    // An external e-book is read where it lives: its cover opens the link.
    if (book.format === 'external') {
      if (!openOutside(book.externalUrl)) {
        setEditing({ book, title: book.title, author: book.author, cover: undefined, coverCleared: false, link: '' })
        showNotice('Add a link to where you read it.')
      }
      return
    }
    setReaderJump(null)
    setSelectedBookId(book.id)
    setActiveNav('Read')
  }
  function openNoteLocation(note: Note) {
    const book = note.bookId
      ? books.find((item) => item.id === note.bookId)
      : books.find((item) => note.bookTitle && item.title === note.bookTitle)
    if (!book) {
      showNotice('The original book is not on this device.')
      return
    }
    setReaderJump({
      bookId: book.id,
      bookTitle: book.title,
      author: book.author,
      chapter: note.chapter,
      chapterIndex: note.chapterIndex,
      page: note.page,
      href: note.href,
      cfi: note.cfi,
    })
    setSelectedBookId(book.id)
    setActiveNav('Read')
    setOverlay(null)
    setUtilityOverlay(null)
  }
  // Changes one subject from its latest saved state, so work finishing in the background never undoes an edit.
  const editSubject: EditSubject = useCallback((pathId, change) => {
    setPaths((current) => {
      const next = current.map((path) =>
        path.id === pathId ? { ...path, subject: change(subjectOf(path)), updated: new Date().toISOString() } : path,
      )
      writePaths(next)
      return next
    })
  }, [])
  function deletePath(id: string) {
    const next = paths.filter((path) => path.id !== id)
    markDeleted('path', id)
    setPaths(next)
    writePaths(next)
    showNotice('Rabbit hole removed.')
  }
  function savePlannedPath(path: LearningPath) {
    const next = [path, ...paths]
    setPaths(next)
    writePaths(next)
    setJustSavedPath(path.id)
  }
  function goSignIn(mode: 'sign-in' | 'sign-up' = 'sign-in') {
    setAuthMode(mode)
    openSettings('account')
  }
  async function saveNewPassword(event: React.FormEvent) {
    event.preventDefault()
    const problem = await passwordProblem(newPassword)
    if (problem) {
      showNotice(problem)
      return
    }
    try {
      await updatePassword(newPassword)
      setRecovering(false)
      setNewPassword('')
      showNotice('Password updated.')
    } catch (reason) {
      showNotice(reason instanceof Error ? reason.message : 'Could not update your password.')
    }
  }
  function editBook(book: LibraryBook) {
    setEditing({
      book,
      title: book.title,
      author: book.author,
      cover: undefined,
      coverCleared: false,
      link: book.externalUrl ?? '',
    })
  }
  async function deleteBook(book: LibraryBook) {
    if (
      settings.library.confirmDelete &&
      !(await ask({
        title: `Remove “${book.title}”?`,
        body: 'The book leaves your library and its file is deleted from this device. Your notes stay.',
        confirm: 'Remove',
        danger: true,
      }))
    )
      return
    setBooks(removeLibraryBook(book.id))
    if (selectedBookId === book.id) setSelectedBookId(null)
    showNotice(`${book.title} was removed.`)
  }
  async function clearLocalData() {
    const yes = await ask({
      title: 'Delete everything on this device?',
      body:
        authUserId && !isAnonymousUser(authUser)
          ? 'This account’s books, notes, review cards and settings are deleted from this device. What is synced to your account or your cloud storage is kept.'
          : 'Your books, notes, review cards and settings are deleted. They are nowhere else, unless you exported a backup.',
      confirm: 'Delete',
      danger: true,
    })
    if (yes) wipeLocalData()
  }
  function wipeLocalData() {
    try {
      for (const key of store.keys()) store.removeItem(key)
    } catch {
      // Nothing more to clear if storage is unavailable.
    }
    indexedDB.deleteDatabase(profileDatabase('noesis-vectors'))
    indexedDB.deleteDatabase(profileDatabase(HISTORY_DB))
    const request = indexedDB.deleteDatabase(profileDatabase('noesis-library'))
    const reload = () => window.location.assign('/')
    request.onsuccess = reload
    request.onerror = reload
    request.onblocked = reload
  }
  /** Adds a checked backup to what is here: the newer copy of each thing stays, and nothing is removed. */
  async function restorePayload({ payload, saveFiles }: OpenedBackup): Promise<string> {
    const files = await saveFiles()
    payload.books.forEach((book) => markRestored('book', book.id))
    payload.notes.forEach((note) => markRestored('note', note.id))
    payload.paths.forEach((path) => markRestored('path', path.id))
    const nextBooks = mergeById(readLibraryBooks(), payload.books)
    const had = new Map(readLocalNotes().map((note) => [note.id, note.rev]))
    // A newer copy from the backup is an edit like any other: it goes up over the version this device last saw.
    const nextNotes = mergeById(
      readLocalNotes(),
      payload.notes.map((note) => ({ ...note, synced: undefined, rev: had.get(note.id) })),
    )
    const nextPaths = mergeById(readPaths(), payload.paths as LearningPath[])
    writeLibraryBooks(nextBooks)
    writeLocalNotes(nextNotes, 'restore')
    writePaths(nextPaths)
    setBooks(nextBooks)
    setNotes(nextNotes)
    setPaths(nextPaths)
    if (payload.bundle) {
      for (const event of payload.bundle.events) markRestored('event', event.id)
      for (const card of payload.bundle.cards) markRestored('card', card.id)
      applyBundle(
        mergeBundles({ events, cards: readReviewCards(), focus: focusToSync(focusState) }, payload.bundle, readTombstones()),
      )
    }
    setDataVersion((value) => value + 1)
    return `Restored ${payload.books.length} books, ${files} with their files, and ${payload.notes.length} notes.`
  }
  async function connectCloud(id: CloudProviderId, readsFolders = false) {
    if (!authUser || isAnonymousUser(authUser)) {
      showNotice('Sign in to Noesis before connecting a personal cloud provider.')
      openSettings('account')
      return
    }
    try {
      // Connecting again keeps the reach the connection had; more is only asked for with a library folder.
      const held = readCloudConnections().some((item) => item.provider === id && item.readsFolders)
      await connectCloudProvider(id, authUser.id, { readsFolders: readsFolders || held })
      setCloudConnections(readCloudConnections())
      showNotice('Connected.')
    } catch (reason) {
      showNotice(reason instanceof Error ? reason.message : 'Cloud connection failed.')
    }
  }
  async function disconnectCloud(id: CloudProviderId) {
    const { connections, gone } = await disconnectCloudProvider(id)
    setCloudConnections(connections)
    cloudReady.current = false
    const label = cloudLabel(id)
    showNotice(
      `${label} disconnected on this device. Your files stay there.`,
      gone && id === 'google-drive'
        ? {
            label: 'Remove on all devices',
            run: () =>
              void withdrawEverywhere(gone).then((done) =>
                done
                  ? showNotice('Noesis no longer has access to your Google Drive.')
                  : openOutside(accessPage['google-drive']),
              ),
          }
        : id === 'onedrive'
          ? { label: 'Manage access', run: () => void openOutside(accessPage.onedrive) }
          : undefined,
    )
  }
  /**
   * The library folder (Settings › Sync): new files come in once each, files the library already has are linked,
   * newer files replace older ones, and a book removed from Noesis is not brought back. One tab or window at a time.
   */
  async function syncLibraryFolder(ask = false): Promise<string> {
    const folder = chosenLibraryFolder()
    if (!folder) return 'Choose a library folder first.'
    const connection = cloudConnectionForUser(
      readCloudConnections().filter((item) => item.provider === folder.provider),
      authUserId,
    )
    const label = cloudLabel(folder.provider)
    if (!connection || !cloudConnectionUsable(connection)) return `Connect ${label} on this device to read the folder.`
    if (!seesFolders(connection)) return `Allow Noesis to read ${label} to use a folder in it.`
    const run = async (): Promise<string> => {
      const files = await filesInFolder(connection, folder)
      const known = folderBooks()
      const plan = planFolderScan(files, known, readLibraryBooks())
      for (const { path, bookId } of plan.link) {
        const item = files.find((each) => each.path === path)!
        known[path] = { bookId, size: item.size }
        const book = readLibraryBooks().find((each) => each.id === bookId)
        if (book && !book.fromFolder)
          upsertLibraryBook({ ...book, fromFolder: path, fileSize: book.fileSize ?? item.size })
      }
      saveFolderBooks(known)
      let added = 0
      for (const path of plan.add) {
        const item = files.find((each) => each.path === path)!
        const name = fileNameOf(path)
        // The library as it is now (another device's sync may have just brought this book): linked, never added twice.
        const already = readLibraryBooks().find((book) => sameFile(book, name, item.size))
        if (already) {
          known[path] = { bookId: already.id, size: item.size }
          saveFolderBooks(known)
          continue
        }
        try {
          const bytes = await downloadById(connection, item)
          const result = await importOne(new File([bytes], name))
          const book =
            result === 'duplicate' ? readLibraryBooks().find((each) => sameFile(each, name, item.size)) : result
          if (book) {
            upsertLibraryBook({ ...(readLibraryBooks().find((each) => each.id === book.id) ?? book), fromFolder: path })
            known[path] = { bookId: book.id, size: item.size }
            if (result !== 'duplicate') added += 1
          } else known[path] = { bookId: '', size: item.size }
        } catch {
          // Not a readable book: remembered, so it is not tried at every look.
          known[path] = { bookId: '', size: item.size }
        }
        saveFolderBooks(known)
      }
      // The same file at a second path is the same book.
      for (const { path, as } of plan.same) if (known[as]) known[path] = known[as]
      saveFolderBooks(known)
      let replaced = 0
      for (const { path, bookId } of plan.replace) {
        const item = files.find((each) => each.path === path)!
        const book = readLibraryBooks().find((each) => each.id === bookId)
        if (!book) continue
        try {
          // A book kept online only stays that way; only where its file is gets noted.
          if ((await filesHere()).has(bookId)) {
            const bytes = await downloadById(connection, item)
            await saveEpubFile(bookId, bytes)
            void indexDownloadedBook(book, bytes)
          }
          const now = readLibraryBooks().find((each) => each.id === bookId) ?? book
          upsertLibraryBook({
            ...now,
            fileSize: item.size,
            foundIn: { provider: connection.provider, id: item.id },
            updated: new Date().toISOString(),
          })
          known[path] = { bookId, size: item.size }
          saveFolderBooks(known)
          replaced += 1
        } catch {
          // Left as it was; the next look tries again.
        }
      }
      setBooks(readLibraryBooks())
      const words = [
        added ? `${added === 1 ? 'One book' : `${added} books`} added from ${folder.name}` : '',
        replaced ? `${replaced === 1 ? 'one' : replaced} updated` : '',
      ]
        .filter(Boolean)
        .join(', ')
      if (words) showNotice(`${words[0].toUpperCase()}${words.slice(1)}.`)
      return words ? `${words[0].toUpperCase()}${words.slice(1)}.` : `Nothing new in ${folder.name}.`
    }
    void ask
    try {
      return await oneAtATime('noesis-library-folder', run)
    } catch (reason) {
      return reason instanceof Error ? reason.message : `${label} could not be reached.`
    }
  }
  const syncLibraryFolderRef = useLatest(syncLibraryFolder)
  // One book added on two devices (or brought in from the library folder on each before they synced) has two ids;
  // after any sync the copies are folded into one, and everything that pointed at a copy points at the one kept.
  const folding = useRef(false)
  useEffect(() => {
    if (folding.current) return
    const { books: folded, moved } = foldDuplicates(readLibraryBooks())
    const drops = Object.keys(moved)
    if (!drops.length) return
    folding.current = true
    void (async () => {
      try {
        // A copy's file goes to the one kept when that one has none on this device.
        for (const [drop, keep] of Object.entries(moved)) {
          const kept = await loadEpubFile(keep).catch(() => null)
          const bytes = kept ? null : await loadEpubFile(drop).catch(() => null)
          if (bytes) await saveEpubFile(keep, bytes)
          if (kept || bytes) await deleteEpubFile(drop).catch(() => undefined)
        }
        const to = (id?: string) => (id && moved[id]) || id
        const stamp = new Date().toISOString()
        writeLibraryBooks(folded)
        for (const drop of drops) markDeleted('book', drop)
        const nextNotes = readLocalNotes().map((note) =>
          note.bookId && moved[note.bookId] ? { ...note, bookId: to(note.bookId), updated: stamp } : note,
        )
        writeLocalNotes(nextNotes)
        writeReviewCards(
          readReviewCards().map((card) =>
            card.bookId && moved[card.bookId] ? { ...card, bookId: to(card.bookId) } : card,
          ),
        )
        writeLoans(
          readLoans().map((loan) => (loan.bookId && moved[loan.bookId] ? { ...loan, bookId: to(loan.bookId) } : loan)),
        )
        writeDiary(
          readDiary().map((entry) => (moved[entry.bookId] ? { ...entry, bookId: moved[entry.bookId] } : entry)),
        )
        const map = folderBooks()
        for (const path of Object.keys(map))
          if (moved[map[path].bookId]) map[path] = { ...map[path], bookId: moved[map[path].bookId] }
        saveFolderBooks(map)
        const nextPaths = readPaths().map((path) =>
          path.bookIds.some((id) => moved[id])
            ? { ...path, bookIds: [...new Set(path.bookIds.map((id) => moved[id] ?? id))], updated: stamp }
            : path,
        )
        writePaths(nextPaths)
        setBooks(folded)
        setNotes(nextNotes)
        setPaths(nextPaths)
        if (selectedBookId && moved[selectedBookId]) setSelectedBookId(moved[selectedBookId])
      } finally {
        folding.current = false
      }
    })()
  }, [books, selectedBookId])
  // The library folder is looked through a moment after opening and on coming back to Noesis (at most once a minute).
  useEffect(() => {
    if (!authUserId) return
    let last = 0
    const look = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 60_000 || !chosenLibraryFolder()) return
      last = Date.now()
      void syncLibraryFolderRef.current()
    }
    const first = window.setTimeout(look, 5000)
    document.addEventListener('visibilitychange', look)
    return () => {
      window.clearTimeout(first)
      document.removeEventListener('visibilitychange', look)
    }
  }, [authUserId])
  async function lookAtFolder() {
    setFolderBusy(true)
    setFolderSaid('')
    try {
      setFolderSaid(await syncLibraryFolder(true))
    } finally {
      setFolderBusy(false)
    }
  }
  /** Settings › Clear the library: every book removed (on every device, once synced), then a fresh look at the folder. */
  async function clearLibrary() {
    const all = readLibraryBooks()
    if (!all.length) return
    if (
      !(await ask({
        title: `Remove all ${all.length} books?`,
        body: `Your notes stay. ${chosenLibraryFolder() ? 'The library folder is then read again, each book once.' : ''}`.trim(),
        confirm: 'Remove all',
        danger: true,
      }))
    )
      return
    for (const book of all) removeLibraryBook(book.id)
    saveFolderBooks({})
    setBooks([])
    setSelectedBookId(null)
    showNotice(`${all.length === 1 ? 'One book' : `${all.length} books`} removed.`)
    if (chosenLibraryFolder()) window.setTimeout(() => void syncLibraryFolderRef.current(), 1500)
  }
  async function handleAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = authEmail.trim()
    if (!email || !authPassword) {
      showNotice('Enter your email and password.')
      return
    }
    setAuthBusy(true)
    try {
      const problem = authMode === 'sign-up' ? await passwordProblem(authPassword) : null
      if (problem) {
        showNotice(problem)
        return
      }
      if (authMode === 'sign-up' && isAnonymousUser(authUser)) {
        const session = await upgradeAnonymousAccount(email, authPassword, authName)
        if (followProfile('Your account is ready.')) return
        setAuthUser(session?.user ?? authUser)
        showNotice('Check your email to confirm the account.')
      } else if (authMode === 'sign-up') {
        const result = await signUpWithPassword(email, authPassword, authName)
        if (result.session && followProfile('Account created.')) return
        showNotice('Account created. Check your email to confirm it.')
      } else {
        const session = await signInWithPassword(email, authPassword)
        if (followProfile('Signed in.')) return
        setAuthUser(session.user)
      }
      setAuthPassword('')
    } catch (reason) {
      showNotice(reason instanceof Error ? reason.message : 'Authentication failed.')
    } finally {
      setAuthBusy(false)
    }
  }
  async function saveFirstName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = profileFirstName.trim()
    writeProfileName(value, authUserId)
    if (authUser && !isAnonymousUser(authUser)) {
      try {
        setAuthUser(await updateProfileName(value))
      } catch (reason) {
        showNotice(reason instanceof Error ? reason.message : 'Your first name could not be saved.')
        return
      }
    }
    setProfileFirstName(value)
    showNotice(value ? 'Your first name was saved.' : 'Your first name was cleared.')
  }
  async function handleResetPassword() {
    const email = authEmail.trim()
    if (!email) {
      showNotice('Enter your email first, then choose password reset.')
      return
    }
    try {
      await sendPasswordReset(email)
      showNotice('Password reset instructions sent.')
    } catch (reason) {
      showNotice(reason instanceof Error ? reason.message : 'Could not send password reset instructions.')
    }
  }
  async function handleSignOut() {
    if (
      signOutClear &&
      !(await ask({
        title: 'Sign out and remove local data?',
        body: 'Books and notes on this device are deleted. Anything not synced or exported is lost.',
        confirm: 'Sign out and remove',
        danger: true,
      }))
    )
      return
    holdPage(true)
    await stopReviewPush()
    const told = await signOut()
    if (signOutClear) {
      wipeLocalData()
      return
    }
    holdPage(false)
    followProfile(
      told
        ? 'Signed out. Your books and notes are kept on this device for when you sign in again.'
        : 'Signed out on this device. You are offline, so the server will hear of it later.',
    )
  }
  function focusPage() {
    const completed = focusState.tasks.filter((task) => task.done).length
    return (
      <Page title={focusState.title} subtitle="">
        <div className="focus-workspace">
          <section className="focus-plan panel-card">
            <div className="focus-panel-heading">
              <div>
                <h3>Today’s focus</h3>
              </div>
              <button className="text-button" type="button" onClick={resetFocusTimer}>
                Reset timer
              </button>
            </div>
            <label className="focus-title-field">
              Focus title
              <input
                value={focusState.title}
                onChange={(event) => updateFocusState((current) => ({ ...current, title: event.target.value }))}
              />
            </label>
            <label className="focus-title-field">
              Session name
              <input
                value={focusState.session}
                maxLength={40}
                onChange={(event) => updateFocusState((current) => ({ ...current, session: event.target.value }))}
              />
            </label>
            <div className="focus-task-editor">
              {focusState.tasks.map((task, index) => (
                <label className="focus-task-editor-row" key={`${task.label}-${index}`}>
                  <input type="checkbox" checked={task.done} onChange={() => toggleFocusTask(index)} />
                  <input
                    value={task.label}
                    onChange={(event) =>
                      updateFocusState((current) => ({
                        ...current,
                        tasks: current.tasks.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, label: event.target.value, updated: new Date().toISOString() }
                            : item,
                        ),
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="focus-item-remove"
                    onClick={() => updateFocusState((current) => removeFocusTask(current, index))}
                    aria-label={`Remove: ${task.label}`}
                  >
                    <X size={13} />
                  </button>
                </label>
              ))}
            </div>
            <form
              className="focus-add focus-add-wide"
              onSubmit={(event) => {
                event.preventDefault()
                const field = event.currentTarget.elements.namedItem('step') as HTMLInputElement
                updateFocusState((current) => addFocusTask(current, field.value))
                field.value = ''
              }}
            >
              <input name="step" placeholder="Add a focus step" maxLength={120} aria-label="Add a focus step" />
              <button type="submit" className="secondary-button">
                <Plus size={14} /> Add
              </button>
            </form>
            <small className="focus-completion">
              {completed} of {focusState.tasks.length} steps complete
            </small>
          </section>
          <section className="focus-timer-panel panel-card">
            <div className="focus-panel-heading">
              <div>
                <h3>Timer</h3>
              </div>
              <select
                value={focusState.durationMinutes}
                onChange={(event) => setFocusDuration(Number(event.target.value))}
                aria-label="Focus duration"
              >
                <option value="15">15 minutes</option>
                <option value="25">25 minutes</option>
                <option value="30">30 minutes</option>
                <option value="45">45 minutes</option>
                <option value="60">60 minutes</option>
              </select>
            </div>
            <div className={`focus-timer-display ${focusState.running ? 'focus-timer-running' : ''}`}>
              {formatTimer(focusRemaining)}
            </div>
            <p className="focus-timer-status">
              {focusState.running
                ? 'In progress'
                : focusRemaining < focusState.durationMinutes * 60
                  ? 'Paused'
                  : 'Ready'}
            </p>
            <div className="focus-timer-actions">
              <button
                className="primary-button"
                type="button"
                onClick={focusState.running ? pauseFocusTimer : startFocusTimer}
              >
                {focusState.running ? <Pause size={15} /> : <Play size={15} />}
                {focusState.running
                  ? 'Pause'
                  : focusRemaining < focusState.durationMinutes * 60
                    ? 'Resume'
                    : 'Start focus'}
              </button>
              <button className="secondary-button" type="button" onClick={resetFocusTimer}>
                <RotateCcw size={15} /> Reset
              </button>
            </div>
          </section>
        </div>
      </Page>
    )
  }
  function homePage() {
    const current =
      books
        .filter((book) => isStarted(book) && !book.finished && book.progress < 100)
        .sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))[0] ??
      books
        .filter((book) => !book.finished && book.progress < 100)
        .sort((a, b) => (b.added ?? b.updated ?? '').localeCompare(a.added ?? a.updated ?? ''))[0]
    const started = current ? isStarted(current) : false
    return (
      <div className="reading-home fluent-home">
        {current ? (
          <section className="current-reading" aria-labelledby="current-reading-heading">
            <div className="section-heading">
              <h2 id="current-reading-heading">{started ? 'Continue reading' : 'Ready to read'}</h2>
              <button className="text-button" onClick={() => selectNav('My Library')}>
                Library <ChevronRight size={14} />
              </button>
            </div>
            <article className="current-reading-card">
              <button
                className="current-reading-cover"
                onClick={() => openSavedBook(current)}
                aria-label={`Open ${current.title}`}
              >
                <BookCover book={current} />
              </button>
              <div className="current-reading-details">
                <h3>{current.title}</h3>
                <p className="current-reading-author">{current.author}</p>
                <p className="current-reading-location">{started ? resumeLine(current) : 'Not started'}</p>
                <div className="current-reading-progress">
                  <div
                    className="progress-track"
                    role="progressbar"
                    aria-label="Reading progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(current.progress)}
                  >
                    <span style={{ width: `${current.progress}%` }} />
                  </div>
                  <span aria-hidden="true">{Math.round(current.progress)}%</span>
                </div>
                <div className="current-reading-actions">
                  <button className="primary-button" onClick={() => openSavedBook(current)}>
                    {started ? 'Continue reading' : 'Start reading'} <ArrowRight size={16} />
                  </button>
                  {current.format === 'epub' && started ? (
                    <button className="secondary-button" onClick={() => void recap(current)}>
                      Where was I?
                    </button>
                  ) : null}
                  <button className="icon-button" onClick={() => openNotePanel('', 'note')} aria-label="Add a note">
                    <NotebookPen size={16} />
                  </button>
                </div>
              </div>
            </article>
          </section>
        ) : null}
        {!fresh && books.length > 0 ? (
          <ReadingShelfSection books={books} onOpen={openSavedBook} onImport={() => fileInput.current?.click()} />
        ) : null}
        {dueCount > 0 ? (
          <button className="due-card panel-card" onClick={() => selectNav('Review')}>
            <RotateCcw size={16} />
            <span>
              {dueCount} review {dueCount === 1 ? 'card is' : 'cards are'} due
            </span>
            <ArrowRight size={15} />
          </button>
        ) : null}
        {learner && revisitDue.length > 0 ? (
          <RevisitCard
            notes={revisitDue}
            onOpen={(note) => (note.bookId ? openNoteLocation(note) : selectNav('Notes'))}
            onDone={(note) =>
              void editNote({ ...note, revisit: undefined, updated: new Date().toISOString(), synced: undefined })
            }
            onLater={(note) =>
              void editNote({ ...note, revisit: revisitDate(7), updated: new Date().toISOString(), synced: undefined })
            }
          />
        ) : null}
        {settings.library.resurface && notes.length > 0 ? (
          <DailyHighlightsCard
            notes={notes}
            count={settings.library.dailyCount}
            onOpenInBook={openNoteLocation}
            onMakeCard={(note) => {
              setReviewStartNote(note.id)
              selectNav('Review')
            }}
            onQuoteCard={(note, text) => {
              const source = note.bookTitle ? `${note.bookTitle}${note.author ? ` · ${note.author}` : ''}` : note.source
              void renderQuoteCard(text, source)
                .then((blob) => downloadBlob(blob, 'noesis-quote.png'))
                .catch((reason) => showNotice(reason instanceof Error ? reason.message : 'Could not make the card.'))
            }}
            onNotice={showNotice}
          />
        ) : null}
        {settings.library.goal.enabled ? (
          <div className="home-extras">
            <GoalCard books={books} goal={settings.library.goal} onEdit={() => openSettings('library')} />
          </div>
        ) : null}
        {learner ? (
          <ReadNextCard
            books={books}
            notes={notes}
            onOpenBook={openSavedBook}
            onFind={(query) => {
              setResourceQuery(query)
              selectNav('Explore')
              void searchResources(undefined, query)
            }}
          />
        ) : null}
        {books.length + paths.length + notes.length === 0 ? (
          <section className="start-card panel-card">
            <h2>Get started</h2>
            <div className="start-choices">
              <button
                className="start-choice"
                onClick={() => {
                  updateSettings({ ...settings, ui: { mode: 'reader' } })
                  fileInput.current?.click()
                }}
              >
                <BookOpen size={20} />
                <strong>Add a book</strong>
                <span>Import an EPUB, PDF or document.</span>
              </button>
              <button className="start-choice" onClick={() => selectNav('Learning Paths')}>
                <ListChecks size={20} />
                <strong>Learn something</strong>
                <span>Start a rabbit hole from a question</span>
              </button>
            </div>
            {authUser && !isAnonymousUser(authUser) ? null : (
              <button className="text-button" onClick={() => goSignIn('sign-up')}>
                Create an account to keep your books on every device
              </button>
            )}
          </section>
        ) : null}
        {fresh ? null : (
          <>
            {learner ? (
              <HomeQuestions
                paths={paths}
                library={books}
                onOpenBook={openSavedBook}
                onOpenQuestion={(pathId, questionId) => {
                  setOpenAt({ pathId, questionId })
                  selectNav('Learning Paths')
                }}
                onFindBook={(title) => {
                  setResourceQuery(title)
                  selectNav('Explore')
                  void searchResources(undefined, title)
                }}
              />
            ) : null}
            <Borrowed books={books} onOpenBook={openSavedBook} compact />
            {learner ? (
              <FreeCopyContext.Provider value={addResource}>
                <PathSection
                  paths={paths}
                  books={books}
                  onOpen={() => selectNav('Learning Paths')}
                  onDelete={deletePath}
                  onUpdate={(updated) => {
                    const next = paths.map((path) => (path.id === updated.id ? updated : path))
                    setPaths(next)
                    writePaths(next)
                  }}
                  onAsk={(prompt) => {
                    openNoemaPanel(prompt)
                    void askNoema(prompt)
                  }}
                  onNote={openTopicNote}
                  onOpenBook={(id) => {
                    const found = books.find((book) => book.id === id)
                    if (found) openSavedBook(found)
                  }}
                />
              </FreeCopyContext.Provider>
            ) : null}
            {notes.length > 0 ? (
              <NotesSection
                notes={notes}
                onOpen={() => setOverlay('brain')}
                onViewAll={() => selectNav('Notes')}
                onOpenNote={openNoteLocation}
              />
            ) : null}
            {learner ? null : null}
            <SuggestedSection
              resources={resources}
              onExplore={() => selectNav('Explore')}
              onClear={() => {
                const before = resources
                setResources([])
                showNotice('Suggestions cleared', { label: 'Undo', run: () => setResources(before) })
              }}
            />
          </>
        )}
      </div>
    )
  }
  function readPage() {
    return (
      <Page title="Read" subtitle="">
        <section className="reader-landing panel-card">
          <BookOpen size={22} />
          <strong>{books.length ? 'Choose a title' : 'Your reader is empty'}</strong>
          <button className="primary-button" onClick={() => fileInput.current?.click()}>
            <Upload size={14} /> Add book
          </button>
        </section>
        <BookSection books={books} onOpen={openSavedBook} />
      </Page>
    )
  }
  function libraryPage() {
    return (
      <Page title="My library" subtitle="">
        <div
          className="library-drop"
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes('Files')) event.preventDefault()
          }}
          onDrop={(event) => {
            if (!event.dataTransfer.files.length) return
            event.preventDefault()
            void importFiles([...event.dataTransfer.files])
          }}
        >
          <div className="page-toolbar library-command-bar" role="group" aria-label="Library commands">
            <div className="page-toolbar-actions">
              <button className="primary-button" onClick={() => fileInput.current?.click()}>
                <Plus size={16} /> Add books
              </button>
              {learner ? (
                <button className="secondary-button" onClick={() => folderInput.current?.click()}>
                  <Folder size={15} /> Add folder
                </button>
              ) : null}
            </div>
            <div className="field-with-icon">
              <Search size={15} />
              <input
                value={libraryQuery}
                onChange={(event) => setLibraryQuery(event.target.value)}
                placeholder="Search your library"
                aria-label="Search your library"
              />
            </div>
          </div>
          {dupes.length > 0 ? (
            <div className="dupes-banner panel-card">
              <span>
                {dupes.length} {dupes.length === 1 ? 'book looks' : 'books look'} like duplicates.
              </span>
              <button className="text-button" onClick={() => setShowDupes((value) => !value)}>
                {showDupes ? 'Hide' : 'Review'}
              </button>
            </div>
          ) : null}
          {showDupes
            ? dupes.map((group) => (
                <div className="dupes-group panel-card" key={group.map((book) => book.id).join('-')}>
                  <strong>{group[0].title}</strong>
                  {group.map((book) => (
                    <div className="dupes-row" key={book.id}>
                      <span className="dupes-what">
                        <strong>{bookSource(book, chosenLibraryFolder()?.provider)}</strong>
                        <small>
                          {[
                            book.fileName,
                            book.fileSize ? `${(book.fileSize / 1_048_576).toFixed(1)} MB` : '',
                            `${Math.round(book.progress)}% read`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      </span>
                      <button className="text-button" onClick={() => deleteBook(book)}>
                        Remove this copy
                      </button>
                    </div>
                  ))}
                </div>
              ))
            : null}
          <Borrowed books={books} onOpenBook={openSavedBook} />
          <BookSection
            title="On this device"
            views
            sort={
              <select
                className="library-sort"
                value={librarySort}
                onChange={(event) => setLibrarySort(event.target.value as LibrarySort)}
                aria-label="Sort library"
              >
                <option value="recent">Recently added</option>
                <option value="title">Title</option>
                <option value="progress">Progress</option>
              </select>
            }
            filters={
              <>
                {books.length > 1 ? (
                  <div className="shelf-chips" role="tablist" aria-label="Collections">
                    {[
                      { key: '', label: 'All books' },
                      ...(hasFavorites ? [{ key: 'favorites', label: 'Favorites' }] : []),
                      ...(hasReading ? [{ key: 'reading', label: 'Reading' }] : []),
                      ...allShelves
                        .filter(
                          (name) => name !== WANT_SHELF || books.some((book) => book.shelves?.includes(WANT_SHELF)),
                        )
                        .map((name) => ({ key: `shelf:${name}`, label: name })),
                      ...allSeries.map((name) => ({ key: `series:${name}`, label: `${name} (series)` })),
                      ...(hasFinished ? [{ key: 'finished', label: 'Read' }] : []),
                    ].map((chip) => (
                      <button
                        key={chip.key || 'all'}
                        role="tab"
                        aria-selected={shelfFilter === chip.key}
                        className={shelfFilter === chip.key ? 'shelf-chip shelf-chip-on' : 'shelf-chip'}
                        onClick={() => setShelfFilter(chip.key)}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                {shelfFilter.startsWith('series:')
                  ? (() => {
                      const next = filteredBooks.find((book) => !book.finished && book.progress < 99)
                      return next ? (
                        <div className="series-next panel-card">
                          <span>
                            Next in this series: <strong>{next.title}</strong>
                            {next.seriesIndex ? ` (#${next.seriesIndex})` : ''}
                          </span>
                          <button className="secondary-button" onClick={() => openSavedBook(next)}>
                            {next.progress > 0 ? 'Continue' : 'Start'}
                          </button>
                        </div>
                      ) : null
                    })()
                  : null}
              </>
            }
            books={filteredBooks.filter((book) => book.format !== 'external')}
            onOpen={openSavedBook}
            onDelete={deleteBook}
            shelves={allShelves}
            onShelves={setBookShelves}
            onSeries={setBookSeries}
            onEdit={editBook}
            detailPane
            onFavorite={toggleFavorite}
            onRead={setBookRead}
            onIntent={
              learner
                ? (book, intent) =>
                    setBooks(
                      upsertLibraryBook({ ...book, intent: intent || undefined, updated: new Date().toISOString() }),
                    )
                : undefined
            }
          />
          {addingExternal ? (
            <AddExternalBook
              onCancel={() => setAddingExternal(false)}
              onSave={(details) => {
                const stamp = new Date().toISOString()
                const book: LibraryBook = {
                  id: `external-${crypto.randomUUID()}`,
                  title: details.title,
                  author: details.author || 'Unknown author',
                  progress: 0,
                  chapter: details.store ?? 'External e-book',
                  updated: stamp,
                  added: stamp,
                  cover: details.title,
                  format: 'external',
                  externalUrl: details.link,
                  store: details.store,
                }
                setBooks(upsertLibraryBook(book))
                if (details.due)
                  writeLoans([
                    ...readLoans(),
                    newLoan({
                      title: book.title,
                      author: details.author || undefined,
                      kind: 'ebook',
                      due: details.due,
                      lender: details.store,
                      bookId: book.id,
                    }),
                  ])
                setAddingExternal(false)
                showNotice(`${book.title} was added.`)
              }}
            />
          ) : null}
          <BookSection
            title="External e-books"
            books={filteredBooks.filter((book) => book.format === 'external')}
            onOpen={openSavedBook}
            onDelete={deleteBook}
            onEdit={editBook}
            shelves={allShelves}
            onShelves={setBookShelves}
            onSeries={setBookSeries}
            onFavorite={toggleFavorite}
            onRead={setBookRead}
            onImport={() => setAddingExternal(true)}
            importLabel="Add an external e-book"
            emptyText="Kindle, Apple Books and other e-books"
          />
          {learner ? (
            <LibraryDeepSearch
              books={books}
              onOpen={openAtPassage}
              onAsk={askAboutHits}
              byMeaning={settings.ai.onDevice}
            />
          ) : null}
        </div>
      </Page>
    )
  }
  function pathsPage() {
    return (
      <Page title="Rabbit Holes" subtitle="">
        <FreeCopyContext.Provider value={addResource}>
          {sharedHoleView ? (
            <SharedHoleView
              shared={sharedHoleView}
              onDismiss={() => setSharedHoleView(null)}
              onKeep={() => {
                const kept = keepSharedHole(sharedHoleView)
                savePlannedPath(kept)
                setSharedHoleView(null)
                const first = kept.subject?.questions.find((q) => !q.parentId)
                if (first) setOpenAt({ pathId: kept.id, questionId: first.id })
                showNotice('Kept in your rabbit holes.')
              }}
            />
          ) : null}
          <SubjectStarter
            onStart={(path, questionId) => {
              savePlannedPath(path)
              setOpenAt({ pathId: path.id, questionId })
            }}
            from={fallInFrom}
            onClearFrom={() => setFallInFrom(null)}
            signedIn={Boolean(authUser)}
            onSignIn={() => goSignIn('sign-in')}
          />
          <PathSection
            key={openAt ? `${openAt.pathId}:${openAt.questionId}` : (justSavedPath ?? 'paths')}
            initialQuestion={openAt}
            paths={paths}
            books={books}
            editable
            initialOpen={openAt?.pathId ?? justSavedPath}
            onDelete={deletePath}
            onAssign={(pathId, bookId) => {
              const next = paths.map((path) =>
                path.id === pathId && bookId && !path.bookIds.includes(bookId)
                  ? { ...path, bookIds: [...path.bookIds, bookId], updated: new Date().toISOString() }
                  : path,
              )
              setPaths(next)
              writePaths(next)
            }}
            onAsk={(prompt) => {
              openNoemaPanel(prompt)
              void askNoema(prompt)
            }}
            onNote={openTopicNote}
            onNotice={showNotice}
            onEdit={editSubject}
            onOpenHole={(pathId, questionId) => setOpenAt({ pathId, questionId })}
            sources={{
              fallIn: (origin) => {
                setFallInFrom(origin)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              },
              keep: (passage, title, url) =>
                void addNote({ title, body: passage, quote: passage, source: url, kind: 'highlight', tags: [] }),
            }}
            onOpenBook={(id) => {
              const found = books.find((book) => book.id === id)
              if (found) openSavedBook(found)
            }}
            onUpdate={(updated) => {
              const next = paths.map((path) => (path.id === updated.id ? updated : path))
              setPaths(next)
              writePaths(next)
            }}
          />
        </FreeCopyContext.Provider>
      </Page>
    )
  }
  function notesPage() {
    return (
      <Page title="Second Brain" subtitle="">
        <SecondBrainPage
          diary={readDiary()}
          books={books}
          bookmarklet={bookmarkletCode(window.location.origin)}
          onExport={() => void exportNotes()}
          onShare={(items) => void shareNotes(items)}
          onImportClippings={(file) => void importClippings(file)}
          embed={settings.ai.onDevice ? embedOnDevice : undefined}
          notes={notes}
          paths={paths}
          openId={noteToOpen}
          onDelete={removeNote}
          onOpenBook={(id) => {
            const book = books.find((item) => item.id === id)
            if (book) openSavedBook(book)
          }}
          onOpenHole={(pathId) => {
            setOpenAt({ pathId, questionId: '' })
            setActiveNav('Learning Paths')
          }}
          onOpenNote={openNoteLocation}
          onFallIn={(note) => {
            setFallInFrom({
              kind: 'note',
              title: note.bookTitle || note.title,
              quote: (note.quote || note.body).slice(0, 1_200),
              noteId: note.id,
              bookId: note.bookId,
            })
            setActiveNav('Learning Paths')
          }}
        />
      </Page>
    )
  }
  function progressPage() {
    const readCount = books.filter((book) => isStarted(book)).length
    return (
      <Page title="Progress" subtitle="">
        <div className="metric-grid">
          <Metric label="Overall progress" value={`${overallProgress}%`} detail="Across your library" />
          <Metric label="Books started" value={`${readCount}`} detail={`of ${books.length} saved titles`} />
          <Metric label="Notes saved" value={`${notes.length}`} detail="In your Second Brain" />
          <Metric label="Rabbit Holes" value={`${paths.length}`} detail="Created by you" />
        </div>
        <div className="progress-list panel-card">
          <h3>Reading progress</h3>
          {books.length === 0 ? (
            <div className="empty-state">No books yet</div>
          ) : (
            books.map((book) => (
              <div className="progress-book" key={book.id}>
                <BookCover book={book} compact />
                <div>
                  <strong>{book.title}</strong>
                  <span>{book.author}</span>
                  <div className="progress-track">
                    <span style={{ width: `${book.progress}%` }} />
                  </div>
                </div>
                <b>{Math.round(book.progress)}%</b>
              </div>
            ))
          )}
        </div>
      </Page>
    )
  }
  function explorePage() {
    const localMatches = resourceQuery.trim()
      ? books.filter((book) => `${book.title} ${book.author}`.toLowerCase().includes(resourceQuery.toLowerCase()))
      : []
    return (
      <Page title="Explore" subtitle="">
        <form className="explore-search panel-card" onSubmit={searchResources}>
          <Search size={18} />
          <input
            value={resourceQuery}
            onChange={(event) => setResourceQuery(event.target.value)}
            placeholder="Search books, articles and papers"
            aria-label="Search books, articles and papers"
          />
          <button className="primary-button" type="submit" disabled={searching}>
            {searching ? 'Searching…' : 'Search'}
          </button>
        </form>
        {localMatches.length > 0 ? (
          <section className="resource-section">
            <BookSection title="In your library" books={localMatches} onOpen={openSavedBook} />
          </section>
        ) : null}
        {resources.length === 0 && !searching ? null : (
          <section className="resource-section">
            <div className="section-heading">
              <div>
                <h2>Search results</h2>
                <p role="status">
                  {searching ? 'Searching…' : `${resources.length} ${resources.length === 1 ? 'result' : 'results'}`}
                </p>
              </div>
            </div>
            <div className="resource-grid">
              {resources.map((resource) => (
                <article className="resource-card panel-card" key={`${resource.source}-${resource.id}`}>
                  <div className="resource-cover">
                    {resource.coverUrl ? (
                      <img src={resource.coverUrl} alt="" />
                    ) : resource.kind === 'article' ? (
                      <FileText size={22} />
                    ) : (
                      <BookOpen size={22} />
                    )}
                  </div>
                  <div>
                    <span className="resource-source">
                      {resource.source} · {resource.format}
                    </span>
                    <h3>{resource.title}</h3>
                    <p>
                      {resource.author}
                      {resource.year ? ` · ${resource.year}` : ''}
                    </p>
                    <div className="resource-actions">
                      <button
                        className="secondary-button"
                        onClick={() => openOutside(resource.sourceUrl)}
                      >
                        Open source
                      </button>
                      <button className="primary-button" onClick={() => void addResource(resource)}>
                        <Plus size={14} />{' '}
                        {resource.readerUrl ? 'Read in Noesis' : resource.downloadUrl ? 'Import' : 'Save link'}
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
        <details className="settings-more explore-own">
          <summary>Connect your own book server or cloud folder</summary>
          <OpdsBrowser onImport={(file) => importFiles([file])} />
          <WebdavBrowser onImport={(file) => importFiles([file])} />
        </details>
        <section className="resource-section drm-sources" aria-label="More places for DRM-free books">
          <div className="section-heading">
            <div>
              <h2>DRM-free books</h2>
            </div>
          </div>
          <ul>
            {DRM_FREE_SOURCES.map((source) => (
              <li key={source.name}>
                <a
                  href={source.url(resourceQuery.trim())}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label={`${source.name}: ${source.note}. Opens in a new tab.`}
                >
                  <span className="drm-source-text">
                    <strong>{source.name}</strong>
                    <small>{source.note}</small>
                  </span>
                  <em>{source.always ? 'No DRM' : 'Check each book'}</em>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      </Page>
    )
  }
  async function syncEverything() {
    if (!authUser || isAnonymousUser(authUser)) {
      showNotice('Sign in first to sync your library.')
      openSettings('account')
      return
    }
    setCloudSyncing(true)
    try {
      let current = books
      try {
        current = await syncAccountLibrary(readLibraryBooks())
        setBooks(current)
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : ''
        showNotice(
          /Bucket not found|NoSuchBucket/i.test(message)
            ? 'Run the Noesis storage migration in Supabase to sync uploaded books.'
            : message || 'Your book files could not be synced.',
        )
      }
      let bundle: SyncBundle = { events, cards: readReviewCards(), focus: focusToSync(focusState), paths }
      try {
        bundle = await syncAccountBundle(bundle)
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : ''
        showNotice(message || 'Your calendar and review cards could not be synced.')
      }
      const accountPaths = bundle.paths ?? paths
      let state: CloudSyncState = {
        books: current,
        notes: await syncPendingNotes(readLocalNotes()),
        paths: accountPaths as unknown[],
        bundle: { ...bundle, paths: undefined },
      }
      const savedConnections = readCloudConnections().filter((item) => item.ownerUserId === authUserId)
      const needsReconnect = savedConnections.some((item) => !cloudConnectionUsable(item))
      for (const connection of savedConnections.filter(cloudConnectionUsable)) {
        const fresh = await freshCloudConnection(connection)
        try {
          state = await syncCloudState(fresh, state)
        } catch (reason) {
          if (!(reason instanceof OtherLibraryError)) throw reason
          const label = cloudLabel(connection.provider)
          if (
            !(await ask({
              title: `Combine with the library in ${label}?`,
              body: `${label} already holds a Noesis library that is not from this account. Combine them only if it is yours too.`,
              confirm: 'Combine',
              cancel: 'Leave apart',
            }))
          )
            continue
          joinCloudLibrary(connection)
          state = await syncCloudState(fresh, state)
        }
      }
      setBooks(readLibraryBooks())
      setPaths(state.paths as LearningPath[])
      takeCloudNotes(state.notes)
      writePaths(state.paths as LearningPath[])
      if (state.bundle) applyBundle(state.bundle)
      markSynced()
      const waiting = readLocalNotes().filter((note) => !note.synced).length
      showNotice(
        needsReconnect
          ? 'Account synced. Reconnect cloud storage to finish syncing.'
          : waiting
            ? `${waiting === 1 ? 'One note' : `${waiting} notes`} could not be synced yet. Noesis will try again.`
            : 'Everything is up to date.',
      )
    } catch (reason) {
      showNotice(reason instanceof Error ? reason.message : 'Sync failed. Try again in a moment.')
    } finally {
      const saved = readCloudConnections()
      setCloudConnections((current) => JSON.stringify(current) === JSON.stringify(saved) ? current : saved)
      setCloudSyncing(false)
    }
  }
  const backupData = () => ({
    books,
    notes,
    paths,
    bundle: { events, cards: readReviewCards(), focus: focusToSync(focusState) },
  })
  function backupSection() {
    const signedIn = Boolean(authUser && !isAnonymousUser(authUser))
    const needsReconnect = signedIn && cloudConnections.some((item) => item.ownerUserId === authUserId && !cloudConnectionUsable(item))
    const protectedNow = signedIn && Boolean(lastSyncedAt) && online && !needsReconnect
    const headline = !online
      ? 'You are offline'
      : !signedIn
        ? 'Sign in to sync your library'
        : cloudSyncing
          ? 'Syncing…'
          : needsReconnect
            ? 'Cloud needs attention'
            : protectedNow
              ? 'Up to date'
              : 'Ready to sync'
    const detail = !online
      ? 'Changes stay on this device until you reconnect.'
      : !signedIn
        ? 'Your library list and notes then follow you to other devices.'
        : needsReconnect
          ? 'Reconnect storage to resume cloud sync.'
          : !cloudConnections.some((item) => item.ownerUserId === authUserId && cloudConnectionUsable(item)) &&
            books.some((book) => (book.format === 'epub' || book.format === 'pdf') && !book.cloudAt && !book.fromFolder)
          ? 'Your library list, notes and settings sync. Book files are only on this device until you connect cloud storage.'
          : lastSyncedAt
            ? `Last sync: ${timeAgo(lastSyncedAt)}${settings.backup.autoSync ? '' : ' · automatic sync is off'}`
            : settings.backup.autoSync
              ? 'Your first sync will run shortly.'
              : 'Automatic sync is off. Use Sync now.'
    return (
      <>
        {/* Signed out, the sign-in form just above says it all. */}
        {!signedIn && online ? null : (
          <section className={`sync-status panel-card${protectedNow ? '' : ' sync-status-warn'}`}>
            <div className="sync-status-heading" role="status">
              {protectedNow ? (
                <CheckCircle2 size={20} className="sync-status-icon" aria-hidden="true" />
              ) : (
                <Cloud size={20} className="sync-status-icon" aria-hidden="true" />
              )}
              <h3>{headline}</h3>
            </div>
            <button className="secondary-button sync-status-action" onClick={() => void syncEverything()} disabled={cloudSyncing || !online}>
              <RotateCcw size={15} aria-hidden="true" /> {cloudSyncing ? 'Syncing…' : 'Sync now'}
            </button>
            <p className="sync-status-detail">{detail}</p>
          </section>
        )}
        <Group title="Sync preferences">
          <Row title="Automatic sync">
            <Toggle checked={settings.backup.autoSync} onChange={(value) => updateSettings({ ...settings, backup: { ...settings.backup, autoSync: value } })} label="Automatic sync" />
          </Row>
        </Group>
        {storageGroup()}
        <Group title="Library folder" icon={<FolderOpen size={18} />}>
          {pickingFolder ? (
            (() => {
              const connection = cloudConnectionForUser(
                cloudConnections.filter((item) => item.provider === pickingFolder),
                authUser?.id,
              )
              return connection ? (
                <LibraryFolderPicker
                  connection={connection}
                  onClose={() => setPickingFolder(null)}
                  onChosen={(folder) => {
                    const changed =
                      !libraryFolder || libraryFolder.provider !== folder.provider || libraryFolder.id !== folder.id
                    chooseLibraryFolder(folder)
                    if (changed) saveFolderBooks({})
                    setLibraryFolder(folder)
                    setPickingFolder(null)
                    void lookAtFolder()
                  }}
                />
              ) : null
            })()
          ) : libraryFolder ? (
            <>
              <Row title={libraryFolder.name} detail={folderSaid || cloudLabel(libraryFolder.provider)}>
                <button
                  className="secondary-button"
                  onClick={() => void lookAtFolder()}
                  disabled={folderBusy || !online}
                >
                  <RotateCcw size={14} /> {folderBusy ? 'Scanning…' : 'Scan now'}
                </button>
              </Row>
              <div className="setting-actions">
                {(() => {
                  const here = cloudConnections
                    .filter(
                      (item) => item.ownerUserId === authUserId && cloudConnectionUsable(item) && seesFolders(item),
                    )
                    .map((item) => item.provider)
                  const target = here.includes(libraryFolder.provider) ? libraryFolder.provider : here[0]
                  return target ? (
                    <button className="text-button" onClick={() => setPickingFolder(target)}>
                      Change folder
                    </button>
                  ) : null
                })()}
                <button
                  className="text-button"
                  onClick={() => {
                    chooseLibraryFolder(undefined)
                    saveFolderBooks({})
                    setLibraryFolder(undefined)
                    setFolderSaid('')
                  }}
                >
                  Remove folder
                </button>
              </div>
            </>
          ) : (
            <>
              {cloudConnections
                .filter((item) => item.ownerUserId === authUserId && cloudConnectionUsable(item) && !seesFolders(item))
                .map((connection) => (
                  <Row
                    key={connection.provider}
                    title={`A folder in ${cloudLabel(connection.provider)}`}
                    detail={`${cloudLabel(connection.provider)} requires read access to your files. Write access remains limited to the Noesis folder.`}
                  >
                    <button className="secondary-button" onClick={() => void connectCloud(connection.provider, true)}>
                      Allow
                    </button>
                  </Row>
                ))}
              {cloudConnections
                .filter((item) => item.ownerUserId === authUserId && cloudConnectionUsable(item) && seesFolders(item))
                .map((connection) => (
                  <Row key={connection.provider} title={`A folder in ${cloudLabel(connection.provider)}`}>
                    <button className="primary-button" onClick={() => setPickingFolder(connection.provider)}>
                      <FolderOpen size={14} /> Choose
                    </button>
                  </Row>
                ))}
            </>
          )}
        </Group>
        <Group title="Local backups" icon={<RotateCcw size={18} />}>
          <BackupRows data={backupData} onRestore={restorePayload} onNotice={showNotice} />
        </Group>
      </>
    )
  }
  function storageGroup() {
    const signedIn = Boolean(authUser && !isAnonymousUser(authUser))
    return (
      <Group title="Cloud storage" icon={<Cloud size={18} />} className="storage-settings">
        {cloudProviders.map((provider) => {
          const connection = signedIn
            ? cloudConnectionForUser(
                cloudConnections.filter((item) => item.provider === provider.id),
                authUser?.id,
              )
            : undefined
          const usable = Boolean(connection && cloudConnectionUsable(connection))
          const detail = !provider.configured
            ? 'Not available yet'
            : !connection
              ? ''
              : !usable
                ? 'Reconnect required'
                : (
                    <>
                      <span className="storage-connected">
                        <CheckCircle2 size={13} aria-hidden="true" /> Connected
                      </span>
                      <span className="storage-access">
                        {provider.id !== 'dropbox' && connection.readsFolders
                          ? 'Can read all your files. Changes only the Noesis folder.'
                          : 'Can access only the Noesis folder.'}
                      </span>
                    </>
                  )
          return (
            <Row key={provider.id} title={provider.label} detail={detail}>
              {connection && usable ? (
                <span className="setting-buttons storage-provider-actions">
                  <button
                    className="secondary-button"
                    onClick={() =>
                      void (async () => {
                        await syncEverything()
                        if (chosenLibraryFolder()?.provider === provider.id) await lookAtFolder()
                      })()
                    }
                    disabled={cloudSyncing || folderBusy || !online}
                  >
                    <RotateCcw size={14} /> {cloudSyncing || folderBusy ? 'Syncing…' : 'Sync'}
                  </button>
                  <button className="text-button storage-disconnect" onClick={() => void disconnectCloud(provider.id)}>
                    Disconnect
                  </button>
                </span>
              ) : (
                <button
                  className="primary-button"
                  onClick={() => void connectCloud(provider.id)}
                  disabled={!signedIn || !provider.configured || !online}
                >
                  {connection ? 'Reconnect' : 'Connect'}
                </button>
              )}
            </Row>
          )
        })}
        {!signedIn ? <p className="setting-note">Sign in to connect.</p> : null}
      </Group>
    )
  }
  function authForm() {
    const anonymous = isAnonymousUser(authUser)
    return (
      <form className="auth-form panel-card" onSubmit={handleAuth}>
        <div className="auth-tabs" role="group" aria-label="Account action">
          <button
            type="button"
            className={authMode === 'sign-in' ? 'auth-tab-active' : ''}
            aria-pressed={authMode === 'sign-in'}
            onClick={() => setAuthMode('sign-in')}
          >
            Sign in
          </button>
          <button
            type="button"
            className={authMode === 'sign-up' ? 'auth-tab-active' : ''}
            aria-pressed={authMode === 'sign-up'}
            onClick={() => setAuthMode('sign-up')}
          >
            Create account
          </button>
        </div>
        {authMode === 'sign-up' ? (
          <label>
            Name
            <input
              autoComplete="name"
              value={authName}
              onChange={(event) => setAuthName(event.target.value)}
              placeholder="Your name"
            />
          </label>
        ) : null}
        <label>
          Email
          <input
            type="email"
            autoComplete={authMode === 'sign-in' ? 'email webauthn' : 'email'}
            value={authEmail}
            onChange={(event) => setAuthEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete={authMode === 'sign-in' ? 'current-password' : 'new-password'}
            value={authPassword}
            onChange={(event) => setAuthPassword(event.target.value)}
            placeholder={authMode === 'sign-up' ? `At least ${PASSWORD_MIN} characters` : ''}
          />
        </label>
        <button className="primary-button" type="submit" disabled={authBusy}>
          {authBusy
            ? 'Working…'
            : authMode === 'sign-in'
              ? 'Sign in'
              : anonymous
                ? 'Save this account'
                : 'Create account'}
        </button>
        {authMode === 'sign-in' ? (
          <button type="button" className="text-button auth-reset" onClick={() => void handleResetPassword()}>
            Forgot password?
          </button>
        ) : null}
        {authMode === 'sign-in' ? (
          <PasskeySignIn onSignedIn={() => showNotice('Signed in.')} onNotice={showNotice} />
        ) : null}
        <p className="auth-footnote">
          {authMode === 'sign-in' && books.length + notes.length + paths.length > 0
            ? 'You can choose whether to add existing local data to your account.'
            : authMode === 'sign-up'
              ? 'New passwords are checked against known data breaches without sending the password.'
              : ''}
        </p>
      </form>
    )
  }
  function accountSection() {
    const anonymous = isAnonymousUser(authUser)
    return (
      <>
        <section className="profile-settings panel-card">
          <div>
            <h3>Profile</h3>
          </div>
          <form className="profile-name-form" onSubmit={saveFirstName}>
            <label>
              First name
              <input
                value={profileFirstName}
                onChange={(event) => setProfileFirstName(event.target.value)}
                autoComplete="given-name"
              />
            </label>
            <button className="primary-button" type="submit">
              Save
            </button>
          </form>
        </section>
        {authUser && !anonymous ? (
          <section className="account-signed panel-card">
            <div className="account-avatar">
              <UserRound size={22} />
            </div>
            <div>
              <span className="eyebrow">Signed in</span>
              <h3>{displayName || authUser.email}</h3>
              <p>{authUser.email}</p>
            </div>
            <div className="account-signout">
              <button className="secondary-button" onClick={() => void handleSignOut()}>
                Sign out
              </button>
              <label className="account-signout-clear">
                <input
                  type="checkbox"
                  checked={signOutClear}
                  onChange={(event) => setSignOutClear(event.target.checked)}
                />
                Remove local books and notes when signing out
              </label>
            </div>
          </section>
        ) : null}
        {authUser && !anonymous ? (
          <>
            <PasskeysPanel onNotice={showNotice} />
            <AccountSafety
              email={authUser.email}
              plus={Boolean(plusStatus.plus)}
              onDeleted={wipeLocalData}
              onNotice={showNotice}
            />
          </>
        ) : (
          authForm()
        )}
      </>
    )
  }
  const page =
    selectedBook && activeNav === 'Read' ? (
      <Reader
        book={selectedBook}
        notes={notes}
        onFallIn={(text) => {
          setFallInFrom({
            kind: 'book',
            title: selectedBook.title,
            quote: text.slice(0, 1_200),
            bookId: selectedBook.id,
          })
          setActiveNav('Learning Paths')
        }}
        onClose={() => {
          setSelectedBookId(null)
          setReaderJump(null)
          setActiveNav('My Library')
        }}
        onProgress={(progress, cfi, href, chapter, chapterIndex, chapterProgress) =>
          updateBookProgress(selectedBook.id, progress, cfi, href, chapter, chapterIndex, chapterProgress)
        }
        onNote={openNotePanel}
        onOpenNote={openNoteLocation}
        learner={learner}
        study={studyInfo}
        onTopicNote={(topic, location) => {
          const source = studyLink?.path.title ?? ''
          setNoteDraft({
            title: topic,
            body: '',
            source: `${selectedBook.title}${location.chapter ? ` · ${location.chapter}` : ''}${source ? ` — ${source}` : ''}`,
            kind: 'note',
            location,
          })
          setUtilityOverlay(null)
          setOverlay('brain')
        }}
        onAsk={(prompt, context) => {
          openNoemaPanel(prompt, context)
          // A passage you chose is asked about straight away; anything else waits for you to press Ask.
          if (context?.selectedText) void askNoema(prompt, context)
        }}
        onRecap={() => void recap(selectedBook)}
        onSaveWord={saveWord}
        onHighlight={saveHighlight}
        onHighlightEdit={changeHighlight}
        initialSearch={readerSearch}
        onBookmark={toggleBookmark}
        onRemoveNote={(note) => removeNote(note)}
        onCopied={showNotice}
        reading={{ ...settings.reading, ...(selectedBook.look as Partial<AppSettings['reading']> | undefined) }}
        ownLook={Boolean(selectedBook.look)}
        onOwnLook={(on) =>
          setBooks(
            upsertLibraryBook({
              ...selectedBook,
              look: on
                ? {
                    fontSize: settings.reading.fontSize,
                    theme: settings.reading.theme,
                    font: settings.reading.font,
                    lineHeight: settings.reading.lineHeight,
                  }
                : undefined,
              updated: new Date().toISOString(),
            }),
          )
        }
        onReadingChange={(patch) => {
          // A book with its own look keeps page-look changes to itself; everything else changes the defaults.
          const own: Record<string, unknown> = {}
          const rest: Record<string, unknown> = {}
          for (const [key, value] of Object.entries(patch))
            (selectedBook.look && ['fontSize', 'theme', 'font', 'lineHeight'].includes(key) ? own : rest)[key] = value
          if (Object.keys(own).length)
            setBooks(
              upsertLibraryBook({
                ...selectedBook,
                look: { ...selectedBook.look, ...own },
                updated: new Date().toISOString(),
              }),
            )
          if (Object.keys(rest).length) updateSettings({ ...settings, reading: { ...settings.reading, ...rest } })
        }}
        initialLocation={readerJump}
      />
    ) : activeNav === 'Home' ? (
      homePage()
    ) : activeNav === 'Focus' ? (
      focusPage()
    ) : activeNav === 'My Library' ? (
      libraryPage()
    ) : activeNav === 'Learning Paths' ? (
      pathsPage()
    ) : activeNav === 'Read' ? (
      readPage()
    ) : activeNav === 'Notes' ? (
      notesPage()
    ) : activeNav === 'Review' ? (
      <Page title="Review" subtitle="">
        <ReviewPage
          key={reviewRemount}
          notes={notes}
          startWith={reviewStartNote}
          onStarted={() => setReviewStartNote(null)}
          onNotice={showNotice}
          onChanged={() => setDataVersion((value) => value + 1)}
        />
      </Page>
    ) : activeNav === 'Progress' ? (
      progressPage()
    ) : activeNav === 'Explore' ? (
      explorePage()
    ) : activeNav === 'Settings' ? (
      <SettingsPage
        section={settingsSection}
        onSection={setSettingsSection}
        settings={settings}
        onChange={updateSettings}
        account={accountSection()}
        backup={backupSection()}
        books={books}
        onClearLibrary={clearLibrary}
        dueCount={dueCount}
        signedInEmail={authUser && !isAnonymousUser(authUser) ? (authUser.email ?? undefined) : undefined}
        guestCopy={<GuestCopyRow onNotice={showNotice} />}
        onClearLocal={clearLocalData}
        onIntro={() => setIntroStep(0)}
        onNotice={showNotice}
        plus={<PlusPanel onSignIn={() => goSignIn('sign-up')} onNotice={showNotice} />}
      />
    ) : (
      <div className="empty-state">Choose a page from the navigation.</div>
    )
  return (
    <div
      className={`app-shell fluent-reader-shell${selectedBook && activeNav === 'Read' ? ' fluent-reading-workspace' : ''}`}
    >
      <aside
        className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}${settings.appearance.scenery ? ' sidebar-with-picture' : ''}`}
      >
        {settings.appearance.scenery ? <div className="sidebar-image" aria-hidden="true" /> : null}
        <div className="sidebar-content">
          <div className="brand-row brand-lockup">
            <NoesisMark size={32} />
            <strong>Noesis</strong>
            <button
              className="icon-button sidebar-close"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          </div>
          <nav ref={mainNav} className="main-nav nx-glide-host" aria-label="Main navigation">
            <span className="nx-glide" aria-hidden="true" />
            {navItems
              .filter(({ label }) => {
                if (label === 'Review') return hasCards || activeNav === 'Review'
                if (label === 'Learning Paths') return learner || activeNav === 'Learning Paths'
                if (label === 'Notes') return learner || notes.length > 0 || activeNav === 'Notes'
                return true
              })
              .map(({ label, text, icon: Icon }) => (
                <button
                  key={label}
                  className={`nav-item ${activeNav === label || (label === 'My Library' && activeNav === 'Read') ? 'nav-item-active' : ''}`}
                  onClick={() => selectNav(label)}
                  title={text}
                  aria-current={
                    activeNav === label || (label === 'My Library' && activeNav === 'Read') ? 'page' : undefined
                  }
                >
                  <Icon size={17} />
                  <span>{text}</span>
                  {label === 'Review' && dueCount > 0 ? <b className="nav-badge">{dueCount}</b> : null}
                </button>
              ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-search">
              <Search size={16} />
              <input
                value={libraryQuery}
                onChange={(event) => setLibraryQuery(event.target.value)}
                placeholder="Search your library"
                aria-label="Search your library"
              />
            </div>
            <div className="quick-icon-row">
              <button
                className="quick-icon"
                onClick={() => openNotePanel()}
                aria-label="Open Second Brain"
                title="Second Brain"
              >
                <Brain size={16} />
              </button>
              <button
                className="quick-icon"
                onClick={() => fileInput.current?.click()}
                aria-label="Add a book file"
                title="Add book"
              >
                <Plus size={16} />
              </button>
              <button
                className="quick-icon"
                onClick={() => selectNav('Learning Paths')}
                aria-label="Start a rabbit hole"
                title="Start a rabbit hole"
              >
                <ListChecks size={16} />
              </button>
            </div>
          </div>
        </div>
      </aside>
      {mobileNavOpen ? (
        <button className="mobile-scrim" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />
      ) : null}
      <main className="main-column">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation"
          >
            <Menu size={20} />
          </button>
          <span className="topbar-mark" aria-hidden="true">
            <NoesisMark size={24} />
          </span>
          <div className="greeting">
            <h1>{navItems.find((item) => item.label === activeNav)?.text ?? activeNav}</h1>
          </div>
          <div className="topbar-actions">
            {canShowContext ? (
              <button
                className="icon-button context-toggle"
                aria-label={contextOpen ? 'Hide daily context' : 'Show daily context'}
                aria-expanded={contextOpen}
                title={contextOpen ? 'Hide daily context' : 'Show daily context'}
                onClick={() => {
                  const next = !contextOpen
                  setContextOpen(next)
                  try {
                    store.setItem('noesis:context-open', String(next))
                  } catch {
                    // Keep the choice for this visit.
                  }
                }}
              >
                <PanelRight size={17} />
              </button>
            ) : null}
            <button
              className="icon-button compact-tool-button"
              onClick={() => setOverlay('brain')}
              aria-label="Open Second Brain"
              title="Second Brain"
            >
              <Brain size={17} />
            </button>
            <button
              className="icon-button compact-tool-button"
              onClick={() => openNoemaPanel()}
              aria-label="Ask Noema"
              title="Ask Noema"
            >
              <NoemaIcon size={17} />
            </button>
            <button
              className="icon-button compact-tool-button"
              onClick={() => setCommandOpen(true)}
              aria-label="Search everything"
              title="Search everything (Ctrl+K)"
            >
              <Search size={17} />
            </button>
            <button className="account-top-button" onClick={() => openSettings('account')} aria-label="Open account">
              {displayName?.slice(0, 1).toUpperCase() || <UserRound size={16} />}
            </button>
          </div>
        </header>
        {authUser && !isAnonymousUser(authUser) ? <GuestOffer onNotice={showNotice} /> : null}
        {showKeepBanner ? (
          <div className="keep-banner" role="status">
            <span>Your library is only on this device. Create an account to sync it, or export a backup.</span>
            <button className="secondary-button" onClick={() => goSignIn('sign-up')}>
              Create account
            </button>
            <button
              className="text-button"
              onClick={() => {
                setKeepDismissed(true)
                try {
                  store.setItem(KEEP_BANNER_KEY, '1')
                } catch {
                  // The banner may come back next visit.
                }
              }}
            >
              Not now
            </button>
          </div>
        ) : null}
        <div className="page-content">{page}</div>
        <nav ref={dockNav} className="mobile-bottom-nav nx-glide-host" aria-label="Mobile navigation">
          <span className="nx-glide" aria-hidden="true" />
          <button className={activeNav === 'Home' ? 'mobile-bottom-active' : ''} onClick={() => selectNav('Home')}>
            <Home size={17} />
            <span>Home</span>
          </button>
          <button
            className={activeNav === 'My Library' ? 'mobile-bottom-active' : ''}
            onClick={() => selectNav('My Library')}
          >
            <Library size={17} />
            <span>Library</span>
          </button>
          <button
            className={activeNav === 'Learning Paths' ? 'mobile-bottom-active' : ''}
            onClick={() => selectNav('Learning Paths')}
          >
            <ListChecks size={17} />
            <span>Rabbit Holes</span>
          </button>
          <button className={activeNav === 'Notes' ? 'mobile-bottom-active' : ''} onClick={() => selectNav('Notes')}>
            <Brain size={17} />
            <span>Second Brain</span>
          </button>
          <button onClick={() => openNoemaPanel()}>
            <NoemaIcon size={17} />
            <span>Noema</span>
          </button>
        </nav>
        <input
          ref={fileInput}
          aria-label="Add books"
          tabIndex={-1}
          className="visually-hidden"
          type="file"
          accept={IMPORT_ACCEPT}
          multiple
          onChange={handleImport}
        />
        <input
          ref={folderInput}
          aria-label="Add a folder of books"
          tabIndex={-1}
          className="visually-hidden"
          type="file"
          multiple
          onChange={handleImport}
          {...{ webkitdirectory: '', directory: '' }}
        />
        {selectionOffer && !overlay ? (
          <div
            className="selection-action"
            style={{ top: selectionOffer.top, left: selectionOffer.left }}
            onMouseDown={(event) => event.preventDefault()}
          >
            <button
              onClick={() => {
                openNotePanel(selectionOffer.text, 'highlight')
                setSelectionOffer(null)
              }}
            >
              <Highlighter size={14} /> Highlight
            </button>
            <button
              onClick={() => {
                openNotePanel(selectionOffer.text, 'note')
                setSelectionOffer(null)
              }}
            >
              <FileText size={14} /> Note
            </button>
            <button
              onClick={() => {
                openNotePanel(selectionOffer.text, 'question')
                setSelectionOffer(null)
              }}
            >
              <MessageCircleQuestion size={14} /> Question
            </button>
            <button
              onClick={() => {
                openNotePanel(selectionOffer.text, 'reflect')
                setSelectionOffer(null)
              }}
            >
              <Lightbulb size={14} /> Reflect
            </button>
            <button
              onClick={() => {
                openNotePanel(selectionOffer.text, 'connect')
                setSelectionOffer(null)
              }}
            >
              <Link2 size={14} /> Connect
            </button>
            <button
              onClick={() => {
                const book = selectedBook && activeNav === 'Read' ? selectedBook : null
                setFallInFrom({
                  kind: book ? 'book' : 'note',
                  title: book ? book.title : 'A passage',
                  quote: selectionOffer.text.slice(0, 1_200),
                  bookId: book?.id,
                })
                setSelectionOffer(null)
                window.getSelection()?.removeAllRanges()
                setActiveNav('Learning Paths')
              }}
            >
              <ArrowDown size={14} /> Fall in
            </button>
          </div>
        ) : null}
        {createPortal(
          <>
            {commandOpen ? <CommandBar commands={commands} onClose={() => setCommandOpen(false)} /> : null}
            {editing ? (
              <div className="brain-backdrop" data-overlay onMouseDown={() => setEditing(null)}>
                <form
                  className="recovery-panel panel-card"
                  onMouseDown={(event) => event.stopPropagation()}
                  onSubmit={(event) => {
                    event.preventDefault()
                    const { book, title, author, cover, coverCleared, link } = editing
                    const externalUrl = link?.trim() ? cleanLink(link) : undefined
                    if (link?.trim() && !externalUrl) {
                      showNotice("That link doesn't look like a web address.")
                      return
                    }
                    try {
                      setBooks(
                        upsertLibraryBook({
                          ...book,
                          title: title.trim() || book.title,
                          author: author.trim() || book.author,
                          coverDataUrl: coverCleared ? undefined : (cover ?? book.coverDataUrl),
                          coverUrl: coverCleared || cover ? undefined : book.coverUrl,
                          externalUrl,
                          updated: new Date().toISOString(),
                        }),
                      )
                    } catch (reason) {
                      showNotice(
                        `Could not save these details${reason instanceof Error && reason.message ? `: ${reason.message}` : '.'}`,
                      )
                      return
                    }
                    setCoverFinderOpen(false)
                    setEditing(null)
                    showNotice('Book details saved.')
                  }}
                >
                  <h2>Edit book</h2>
                  <label>
                    Title
                    <input
                      value={editing.title}
                      onChange={(event) => setEditing({ ...editing, title: event.target.value })}
                    />
                  </label>
                  <label>
                    Author
                    <input
                      value={editing.author}
                      onChange={(event) => setEditing({ ...editing, author: event.target.value })}
                    />
                  </label>
                  <div className="edit-cover">
                    <BookCover
                      book={{
                        ...editing.book,
                        coverDataUrl: editing.coverCleared ? undefined : (editing.cover ?? editing.book.coverDataUrl),
                        coverUrl: editing.coverCleared || editing.cover ? undefined : editing.book.coverUrl,
                      }}
                      compact
                    />
                    <span>
                      <label className="secondary-button edit-cover-pick">
                        Choose a cover
                        <input
                          type="file"
                          accept="image/*"
                          hidden
                          onChange={(event) => {
                            const file = event.target.files?.[0]
                            event.target.value = ''
                            if (!file) return
                            resizeCover(file)
                              .then((cover) =>
                                setEditing((current) => current && { ...current, cover, coverCleared: false }),
                              )
                              .catch((reason) =>
                                showNotice(reason instanceof Error ? reason.message : 'Could not use that picture.'),
                              )
                          }}
                        />
                      </label>
                      <button type="button" className="secondary-button" onClick={() => setCoverFinderOpen(true)}>
                        Find a cover online
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setEditing({ ...editing, cover: undefined, coverCleared: true })}
                      >
                        Remove cover
                      </button>
                    </span>
                  </div>
                  {editing.book.format === 'external' || editing.link ? (
                    <label>
                      Where you read it
                      <span className="edit-link-row">
                        <input
                          type="url"
                          inputMode="url"
                          value={editing.link ?? ''}
                          onChange={(event) => setEditing({ ...editing, link: event.target.value })}
                          placeholder="The book's page in Kindle or a store"
                        />
                        {editing.link ? (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => setEditing({ ...editing, link: '' })}
                          >
                            Remove link
                          </button>
                        ) : null}
                      </span>
                    </label>
                  ) : null}
                  <div className="recovery-actions">
                    <button className="primary-button" type="submit">
                      Save
                    </button>
                    <button type="button" className="text-button" onClick={() => setEditing(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
                {coverFinderOpen ? (
                  <CoverFinder
                    title={editing.title.trim() || editing.book.title}
                    author={editing.author.trim() || editing.book.author}
                    onPick={(cover) => {
                      setEditing((current) => current && { ...current, cover, coverCleared: false })
                      setCoverFinderOpen(false)
                    }}
                    onClose={() => setCoverFinderOpen(false)}
                  />
                ) : null}
              </div>
            ) : null}
            {finishPrompt ? (
              <div className="brain-backdrop" data-overlay onMouseDown={() => closeFinishPrompt(false)}>
                <form
                  className="recovery-panel panel-card finish-panel"
                  onMouseDown={(event) => event.stopPropagation()}
                  onSubmit={(event) => {
                    event.preventDefault()
                    closeFinishPrompt(true)
                  }}
                >
                  <h2>You finished {books.find((book) => book.id === finishPrompt)?.title ?? 'the book'}</h2>
                  <div className="finish-stars" role="radiogroup" aria-label="Your rating">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={finishStars === value}
                        aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                        className={value <= finishStars ? 'finish-star finish-star-on' : 'finish-star'}
                        onClick={() => setFinishStars(value)}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                  <label>
                    In a line
                    <input
                      value={finishLine}
                      onChange={(event) => setFinishLine(event.target.value)}
                      maxLength={140}
                      placeholder="What stayed with you?"
                    />
                  </label>
                  <label className="finish-reread">
                    <input
                      type="checkbox"
                      checked={finishReread}
                      onChange={(event) => setFinishReread(event.target.checked)}
                    />
                    I’d read this again
                  </label>
                  <div className="recovery-actions">
                    <button className="primary-button" type="submit" disabled={finishStars === 0}>
                      Save
                    </button>
                    <button type="button" className="text-button" onClick={() => closeFinishPrompt(false)}>
                      Not now
                    </button>
                  </div>
                </form>
              </div>
            ) : null}
            {sharedView ? (
              <div className="brain-backdrop" data-overlay onMouseDown={() => setSharedView(null)}>
                <section className="noema-panel shared-panel" onMouseDown={(event) => event.stopPropagation()}>
                  <button className="icon-button noema-close" onClick={() => setSharedView(null)} aria-label="Close">
                    <X size={18} />
                  </button>
                  <h2>{sharedView.title}</h2>
                  <div className="shared-quotes">
                    {sharedView.quotes.map((quote, index) => (
                      <blockquote key={index}>
                        {quote.text}
                        <small>{quote.source}</small>
                      </blockquote>
                    ))}
                  </div>
                  <button
                    className="primary-button"
                    onClick={() => {
                      const created: Note[] = sharedView.quotes.map((quote) => ({
                        id: `local-${crypto.randomUUID()}`,
                        kind: 'highlight',
                        title: quote.source.slice(0, 60) || 'Shared passage',
                        body: quote.text,
                        source: quote.source || 'Shared with me',
                        createdAt: new Date().toISOString(),
                        tags: ['shared'],
                      }))
                      const next = [...created, ...notes]
                      setNotes(next)
                      writeLocalNotes(next)
                      setSharedView(null)
                      showNotice(
                        `Saved ${created.length} ${created.length === 1 ? 'passage' : 'passages'} to your notes.`,
                      )
                    }}
                  >
                    Save to my notes
                  </button>
                </section>
              </div>
            ) : null}
            {recovering ? (
              <div className="brain-backdrop" data-overlay>
                <form className="recovery-panel panel-card" onSubmit={(event) => void saveNewPassword(event)}>
                  <h2>Choose a new password</h2>
                  <label>
                    New password
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder={`At least ${PASSWORD_MIN} characters`}
                      autoFocus
                    />
                  </label>
                  <div className="recovery-actions">
                    <button className="primary-button" type="submit">
                      Save password
                    </button>
                    <button type="button" className="text-button" onClick={() => setRecovering(false)}>
                      Skip
                    </button>
                  </div>
                </form>
              </div>
            ) : null}
            {overlay === 'brain' ? (
              <BrainOverlay
                notes={notes}
                draft={noteDraft}
                setDraft={setNoteDraft}
                onClose={() => setOverlay(null)}
                onSave={saveNote}
                onOpenNote={openNoteLocation}
                onOpenPage={() => selectNav('Notes')}
              />
            ) : null}
            {overlay === 'noema' ? (
              <NoemaOverlay
                context={tutorContext}
                prompt={tutorPrompt}
                reply={tutorReply}
                busy={tutorBusy}
                canKeep={tutorOk}
                onKeep={(makeCards) => void keepNoemaAnswer(makeCards)}
                useContext={noemaUseContext}
                setUseContext={setNoemaUseContext}
                setPrompt={setTutorPrompt}
                onAsk={askNoema}
                onClose={() => setOverlay(null)}
                allowance={plusStatus.noema}
                plusOn={Boolean(plusStatus.plus)}
                onPlus={() => {
                  setOverlay(null)
                  openSettings('plus')
                }}
              />
            ) : null}
            {utilityOverlay === 'calendar' ? (
              <CalendarPanel
                now={now}
                events={events}
                onChange={updateEvents}
                initialDate={calendarSeed.date}
                startAdding={calendarSeed.adding}
                onClose={closeUtility}
              />
            ) : null}
            {utilityOverlay === 'weather' ? (
              <WeatherPanel settings={weatherSettings} onChange={updateWeather} onClose={closeUtility} />
            ) : null}
          </>,
          document.body,
        )}
        <footer className="legal-footer">
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
        </footer>
        {notice ? (
          <div className="toast-notice" role="status">
            <span>{notice}</span>
            {noticeAction ? (
              <button
                className="toast-action"
                onClick={() => {
                  noticeAction.run()
                  setNotice('')
                  setNoticeAction(null)
                }}
              >
                {noticeAction.label}
              </button>
            ) : null}
          </div>
        ) : null}
      </main>
      {canShowContext && contextOpen ? (
        <ContextSidebar
          now={now}
          focus={focusState}
          remaining={focusRemaining}
          onFocusChange={updateFocusState}
          onToggleTimer={focusState.running ? pauseFocusTimer : startFocusTimer}
          onOpenFocus={() => selectNav('Focus')}
          events={events}
          onToggleEvent={(eventId, date) =>
            updateEvents(events.map((item) => (item.id === eventId ? toggleDone(item, date) : item)))
          }
          onOpenCalendar={(date, adding) => {
            setCalendarSeed({ date, adding })
            setUtilityOverlay('calendar')
          }}
          weather={weatherSettings}
          onWeatherChange={updateWeather}
          onOpenWeather={() => setUtilityOverlay('weather')}
          onAddNote={() => openNotePanel()}
          onAskNoema={() => openNoemaPanel()}
        />
      ) : null}
      {introStep !== null ? (
        <Onboarding
          start={introStep}
          mark={<NoesisMark size={88} />}
          signedIn={Boolean(authUser && !isAnonymousUser(authUser))}
          email={authUser?.email ?? undefined}
          account={authForm()}
          plus={(toAccount) => <PlusPanel onSignIn={toAccount} onNotice={showNotice} />}
          plusOn={Boolean(plusStatus.plus)}
          storage={storageGroup()}
          onDone={() => setIntroStep(null)}
        />
      ) : null}
    </div>
  )
}

function Page({ subtitle, children }: { title?: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="page-view">
      {subtitle ? (
        <div className="page-heading">
          <p>{subtitle}</p>
        </div>
      ) : null}
      {children}
    </div>
  )
}
function SuggestedSection({
  resources,
  onExplore,
  onClear,
}: {
  resources: Resource[]
  onExplore: () => void
  onClear: () => void
}) {
  return (
    <section className="section-block suggested-section">
      <div className="section-heading">
        <div>
          <h2>Suggested for you</h2>
        </div>
        <div className="suggested-head-actions">
          {resources.length > 0 ? (
            <button className="text-button" onClick={onClear}>
              Clear
            </button>
          ) : null}
          <button className="text-button" onClick={onExplore}>
            Explore <ArrowRight size={15} />
          </button>
        </div>
      </div>
      {resources.length === 0 ? (
        <button className="suggested-empty panel-card" onClick={onExplore}>
          <Search size={18} />
          <span>Find a book or article</span>
          <ArrowRight size={16} />
        </button>
      ) : (
        <div className="suggested-grid">
          {resources.slice(0, 5).map((resource) => (
            <button className="suggested-card" key={`${resource.source}-${resource.id}`} onClick={onExplore}>
              <div className="suggested-cover">
                {resource.coverUrl ? (
                  <img src={resource.coverUrl} alt="" />
                ) : resource.kind === 'article' ? (
                  <FileText size={19} />
                ) : (
                  <BookOpen size={19} />
                )}
              </div>
              <strong>{resource.title}</strong>
              <span>{resource.author}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
// Lets the reader put a book on shelves of their own making.
// Searches the text inside every book, on the device. Noema is only asked when you press the button.
function LibraryDeepSearch({
  books,
  onOpen,
  onAsk,
  byMeaning,
}: {
  books: LibraryBook[]
  onOpen: (bookId: string, phrase: string) => void
  onAsk: (question: string, hits: LibraryHit[]) => void
  byMeaning: boolean
}) {
  const [step, setStep] = useState('')
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<LibraryHit[] | null>(null)
  const [busy, setBusy] = useState(false)
  const searchable = books.filter((book) => book.format === 'epub')
  if (searchable.length === 0) return null
  async function run(event: React.FormEvent) {
    event.preventDefault()
    if (query.trim().length < 3) return
    setBusy(true)
    try {
      setHits(await searchLibrary(searchable, query, loadBookText, 8, byMeaning ? onDeviceMeaning : undefined, setStep))
    } finally {
      setBusy(false)
      setStep('')
    }
  }
  return (
    <section className="deep-search panel-card">
      <form onSubmit={(event) => void run(event)}>
        <div className="field-with-icon">
          <Search size={15} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Ask your library"
            aria-label="Search inside your books"
          />
        </div>
        <button className="secondary-button" type="submit" disabled={busy || query.trim().length < 3}>
          {busy ? 'Searching…' : 'Search inside books'}
        </button>
        {busy && step ? <small className="deep-search-step">{step}</small> : null}
      </form>
      {hits ? (
        hits.length === 0 ? (
          <p className="context-empty">Nothing in your books matches that.</p>
        ) : (
          <>
            <ul className="deep-search-hits">
              {hits.map((hit, index) => (
                <li key={`${hit.bookId}-${index}`}>
                  <strong>
                    {hit.title} <small>{hit.author}</small>
                  </strong>
                  <p>{excerpt(hit.text, query)}</p>
                  <button className="text-button" onClick={() => onOpen(hit.bookId, searchPhrase(hit.text, query))}>
                    Open in book
                  </button>
                </li>
              ))}
            </ul>
            <button className="text-button" onClick={() => onAsk(query.trim(), hits)}>
              <NoemaIcon size={13} /> Ask Noema about these passages
            </button>
          </>
        )
      ) : null}
    </section>
  )
}

function ShelfPicker({
  book,
  all,
  onChange,
  onSeries,
  onEdit,
  onRead,
  onDelete,
}: {
  onRead?: (book: LibraryBook, read: boolean) => void
  onDelete?: (book: LibraryBook) => void
  onEdit?: (book: LibraryBook) => void
  book: LibraryBook
  all: string[]
  onChange: (book: LibraryBook, shelves: string[]) => void
  onSeries?: (book: LibraryBook, series: string, index?: number) => void
}) {
  const [seriesName, setSeriesName] = useState(book.series ?? '')
  const [seriesNo, setSeriesNo] = useState(book.seriesIndex ? String(book.seriesIndex) : '')
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const root = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!open) return
    const away = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])
  const mine = book.shelves ?? []
  const toggle = (name: string) =>
    onChange(book, mine.includes(name) ? mine.filter((item) => item !== name) : [...mine, name])
  return (
    <div className="shelf-picker" ref={root}>
      <button
        className="book-shelf-button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`More for ${book.title}`}
        aria-expanded={open}
      >
        <MoreHorizontal size={15} />
      </button>
      {open ? (
        <div className="shelf-picker-pop">
          {onRead ? (
            <button className="text-button shelf-edit" onClick={() => onRead(book, !book.finished)}>
              {book.finished ? 'Mark as not read' : 'Mark as read'}
            </button>
          ) : null}
          {onEdit ? (
            <button
              className="text-button shelf-edit"
              onClick={() => {
                setOpen(false)
                onEdit(book)
              }}
            >
              Edit title, author and cover
            </button>
          ) : null}
          {onDelete ? (
            <button
              className="text-button shelf-edit shelf-remove"
              onClick={() => {
                setOpen(false)
                onDelete(book)
              }}
            >
              Remove from library
            </button>
          ) : null}
          {all.map((name) => (
            <label key={name}>
              <input type="checkbox" checked={mine.includes(name)} onChange={() => toggle(name)} /> {name}
            </label>
          ))}
          <form
            onSubmit={(event) => {
              event.preventDefault()
              const name = draft.trim().slice(0, 30)
              if (name && !mine.includes(name)) onChange(book, [...mine, name])
              setDraft('')
            }}
          >
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="New collection"
              maxLength={30}
              aria-label="New collection name"
            />
          </form>
          {onSeries ? (
            <form
              className="series-form"
              onSubmit={(event) => {
                event.preventDefault()
                onSeries(book, seriesName, Number(seriesNo) || undefined)
              }}
            >
              <label>Series</label>
              <input
                value={seriesName}
                onChange={(event) => setSeriesName(event.target.value)}
                placeholder="Series name"
                maxLength={60}
                aria-label="Series name"
              />
              <input
                value={seriesNo}
                onChange={(event) => setSeriesNo(event.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                placeholder="Book no."
                inputMode="numeric"
                aria-label="Number in series"
              />
              <button className="text-button" type="submit">
                Save series
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

// How the books on this device are shown: covers in a grid, large covers, or a list. Kept on this device.
type BookView = 'grid' | 'large' | 'list'
const BOOK_VIEW_KEY = 'noesis:library-view:v1'
const BOOK_VIEWS: Array<{ id: BookView; label: string; Icon: typeof LayoutGrid }> = [
  { id: 'grid', label: 'Grid', Icon: LayoutGrid },
  { id: 'large', label: 'Large', Icon: Grid2x2 },
  { id: 'list', label: 'List', Icon: List },
]
function readBookView(): BookView {
  try {
    const value = store.getItem(BOOK_VIEW_KEY)
    return value === 'large' || value === 'list' ? value : 'grid'
  } catch {
    return 'grid'
  }
}
function writeBookView(view: BookView) {
  try {
    store.setItem(BOOK_VIEW_KEY, view)
  } catch {
    // Storage blocked: the choice lasts for this visit.
  }
}

function BookSection({
  books,
  onOpen,
  onImport,
  onDelete,
  shelves,
  onShelves,
  onSeries,
  onEdit,
  detailPane,
  onIntent,
  onFavorite,
  onRead,
  views = false,
  sort,
  filters,
  title = 'My library',
  importLabel = 'Import',
  emptyText = 'No books yet. Import a book file, or look in Explore.',
}: {
  views?: boolean
  sort?: React.ReactNode
  filters?: React.ReactNode
  title?: string
  importLabel?: string
  emptyText?: string
  detailPane?: boolean
  onFavorite?: (book: LibraryBook) => void
  onRead?: (book: LibraryBook, read: boolean) => void
  onIntent?: (book: LibraryBook, intent: string) => void
  books: LibraryBook[]
  onOpen: (book: LibraryBook) => void
  onImport?: () => void
  onDelete?: (book: LibraryBook) => void
  shelves?: string[]
  onShelves?: (book: LibraryBook, shelves: string[]) => void
  onSeries?: (book: LibraryBook, series: string, index?: number) => void
  onEdit?: (book: LibraryBook) => void
}) {
  const wide = useWideScreen()
  const [detailsOpen, setDetailsOpen] = useState(() => {
    try {
      return store.getItem('noesis:library-details') === 'true'
    } catch {
      return false
    }
  })
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [chosenView, setChosenView] = useState<BookView>(readBookView)
  const view: BookView = views ? chosenView : 'grid'
  const choose = (next: BookView) => {
    setChosenView(next)
    writeBookView(next)
  }
  // On a wide screen a click shows the book's details beside the shelf; Open reads it.
  const split = Boolean(detailPane) && wide && detailsOpen
  const preview = split ? (books.find((book) => book.id === previewId) ?? books[0]) : undefined
  const open = (book: LibraryBook) => (split && book.format !== 'external' ? setPreviewId(book.id) : onOpen(book))
  const actions = (book: LibraryBook) => (
    <>
      {onFavorite ? (
        <button
          className={'book-fav' + (book.favorite ? ' book-fav-on' : '')}
          onClick={() => onFavorite(book)}
          aria-label={book.favorite ? `Remove ${book.title} from favorites` : `Add ${book.title} to favorites`}
          aria-pressed={Boolean(book.favorite)}
        >
          <Heart size={14} fill={book.favorite ? 'currentColor' : 'none'} />
        </button>
      ) : null}
      {onShelves ? (
        <ShelfPicker
          book={book}
          all={shelves ?? []}
          onChange={onShelves}
          onSeries={onSeries}
          onEdit={onEdit}
          onRead={onRead}
          onDelete={onDelete}
        />
      ) : null}
      {onDelete && !onShelves ? (
        <button className="book-delete" onClick={() => onDelete(book)} aria-label={`Remove ${book.title}`}>
          <Trash2 size={13} />
        </button>
      ) : null}
    </>
  )
  return (
    <section className={'section-block library-section' + (split ? ' library-split' : '')}>
      <div className="section-heading">
        <div>
          <h2>{title}</h2>
          {views ? (
            <p className="library-count">
              {books.length} {books.length === 1 ? 'title' : 'titles'}
            </p>
          ) : null}
        </div>
        <div className="section-tools">
          {books.length > 1 ? sort : null}
          {views && books.length ? (
            <div className="view-switch" role="radiogroup" aria-label="View">
              {BOOK_VIEWS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={view === id}
                  aria-label={label}
                  title={label}
                  onClick={() => choose(id)}
                >
                  <Icon size={16} />
                </button>
              ))}
            </div>
          ) : null}
          {detailPane && wide && books.length > 0 ? (
            <button
              className="icon-button library-details-toggle"
              aria-label={split ? 'Hide book details' : 'Show book details'}
              aria-pressed={split}
              title={split ? 'Hide book details' : 'Show book details'}
              onClick={() => {
                const next = !detailsOpen
                setDetailsOpen(next)
                try {
                  store.setItem('noesis:library-details', String(next))
                } catch {
                  // Keep the choice for this visit.
                }
              }}
            >
              <PanelRight size={16} />
            </button>
          ) : null}
          {onImport ? (
            <button className="text-button" onClick={onImport}>
              {importLabel} {importLabel === 'Import' ? <Upload size={14} /> : <Plus size={14} />}
            </button>
          ) : null}
        </div>
      </div>
      {filters}
      {books.length === 0 ? (
        <div className="empty-state">{emptyText}</div>
      ) : (
        <div className="library-split-body">
          {view === 'list' ? (
            <ul className="book-list">
              {books.map((book) => (
                <li className={'book-row' + (preview?.id === book.id ? ' book-row-selected' : '')} key={book.id}>
                  <button
                    className="book-row-main"
                    onClick={() => open(book)}
                    aria-pressed={split ? preview?.id === book.id : undefined}
                    onDoubleClick={() => {
                      if (split) onOpen(book)
                    }}
                  >
                    <span className="book-row-cover">
                      <BookCover book={book} compact />
                    </span>
                    <span className="book-row-text">
                      <strong>{book.title}</strong>
                      <span>{book.author}</span>
                      {book.format === 'external' ? null : (
                        <span className="book-row-progress" aria-hidden="true">
                          <span style={{ width: `${Math.round(book.progress)}%` }} />
                        </span>
                      )}
                    </span>
                    <span className="book-row-state">
                      {book.finished ? (
                        <>
                          <Check size={13} /> Read
                        </>
                      ) : book.progress > 0 ? (
                        `${Math.round(book.progress)}%`
                      ) : (
                        'New'
                      )}
                    </span>
                  </button>
                  <span className="book-row-actions">{actions(book)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className={'book-grid' + (view === 'large' ? ' book-grid-large' : '')}>
              {books.map((book) => (
                <div
                  className={'book-card-wrap' + (preview?.id === book.id ? ' book-card-selected' : '')}
                  key={book.id}
                >
                  <button
                    className="book-card"
                    onClick={() => open(book)}
                    aria-pressed={split ? preview?.id === book.id : undefined}
                    onDoubleClick={() => {
                      if (split) onOpen(book)
                    }}
                    title={
                      book.format === 'external' && book.externalUrl
                        ? `Open at ${linkLabel(book.externalUrl)}`
                        : undefined
                    }
                  >
                    <div className="book-card-cover">
                      <BookCover book={book} compact />
                      {book.cloudAt ? (
                        <span
                          className="book-cloud-mark"
                          title="Synced to your cloud"
                          aria-label="Synced to your cloud"
                        >
                          <Cloud size={12} />
                        </span>
                      ) : null}
                      {book.finished ? (
                        <span className="book-read-mark" title="Read" aria-label="Read">
                          <Check size={13} />
                        </span>
                      ) : null}
                      {book.format === 'external' ? (
                        <span className="book-card-badge">
                          {book.store ?? 'External'} <ExternalLink size={10} />
                        </span>
                      ) : book.accessType === 'borrow' ? (
                        <span className="book-card-badge">Borrowed</span>
                      ) : book.format === 'resource' ? (
                        <span className="book-card-badge">Source</span>
                      ) : null}
                    </div>
                    <div className="book-card-title">{book.title}</div>
                    <div className="book-card-author">{book.author}</div>
                    {book.format !== 'external' ? (
                      <div className="catalog-reading-status">
                        {book.finished
                          ? 'Read'
                          : book.progress > 0
                            ? `${Math.round(book.progress)}% read`
                            : 'Not started'}
                        {book.progress > 0 && !book.finished ? (
                          <div className="book-card-progress" aria-hidden="true">
                            <span style={{ width: `${Math.round(book.progress)}%` }} />
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    {book.review ? (
                      <div className="book-card-review" title={book.review.line}>
                        {'★'.repeat(book.review.stars)}
                        {'☆'.repeat(5 - book.review.stars)}
                        {book.review.line ? <span> {book.review.line}</span> : null}
                      </div>
                    ) : null}
                  </button>
                  {actions(book)}
                </div>
              ))}
            </div>
          )}
          {preview ? (
            <aside className="book-detail panel-card" aria-label="Book details">
              <div className="book-detail-cover">
                <BookCover book={preview} compact />
              </div>
              <h3>{preview.title}</h3>
              <p className="book-detail-author">{preview.author}</p>
              <div className="progress-track">
                <span style={{ width: `${Math.round(preview.progress)}%` }} />
              </div>
              <small>
                {Math.round(preview.progress)}% read
                {preview.chapter ? ` · ${preview.chapter}` : ''}
              </small>
              {preview.series ? (
                <small>
                  {preview.series}
                  {preview.seriesIndex ? ` · book ${preview.seriesIndex}` : ''}
                </small>
              ) : null}
              {preview.shelves?.length ? <small>On: {preview.shelves.join(', ')}</small> : null}
              <small>{bookSource(preview, chosenLibraryFolder()?.provider)}</small>
              {onIntent ? (
                <label className="book-detail-intent">
                  Why this book?
                  <select value={preview.intent ?? ''} onChange={(event) => onIntent(preview, event.target.value)}>
                    <option value="">No reason set</option>
                    {INTENTS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {preview.description ? <p className="book-detail-about">{preview.description.slice(0, 420)}</p> : null}
              <div className="book-detail-actions">
                {onFavorite ? (
                  <button className="secondary-button" onClick={() => onFavorite(preview)}>
                    <Heart size={14} fill={preview.favorite ? 'currentColor' : 'none'} />{' '}
                    {preview.favorite ? 'Favorite' : 'Add to favorites'}
                  </button>
                ) : null}
                {onRead ? (
                  <button className="secondary-button" onClick={() => onRead(preview, !preview.finished)}>
                    <Check size={14} /> {preview.finished ? 'Marked as read' : 'Mark as read'}
                  </button>
                ) : null}
                <button className="primary-button" onClick={() => onOpen(preview)}>
                  {preview.format === 'external' && preview.externalUrl
                    ? `Open at ${linkLabel(preview.externalUrl)}`
                    : preview.progress > 0
                      ? 'Continue reading'
                      : 'Start reading'}
                </button>
                {onEdit ? (
                  <button className="secondary-button" onClick={() => onEdit(preview)}>
                    Edit details
                  </button>
                ) : null}
              </div>
            </aside>
          ) : null}
        </div>
      )}
    </section>
  )
}
function useWideScreen() {
  const query = '(min-width: 1280px)'
  const [wide, setWide] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const list = window.matchMedia(query)
    const change = () => setWide(list.matches)
    list.addEventListener('change', change)
    return () => list.removeEventListener('change', change)
  }, [])
  return wide
}
function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <article className="metric-card panel-card">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  )
}
function ReadNextCard({
  books,
  notes,
  onOpenBook,
  onFind,
}: {
  books: LibraryBook[]
  notes: Note[]
  onOpenBook: (book: LibraryBook) => void
  onFind: (query: string) => void
}) {
  const terms = useMemo(() => interestTerms(notes, books), [notes, books])
  const picks = useMemo(() => libraryPicks(books, terms), [books, terms])
  const query = discoverQuery(terms)
  if (!query) return null
  return (
    <section className="read-next-card panel-card" aria-label="What to read next">
      <strong>What to read next</strong>
      {picks.length > 0 ? (
        <ul>
          {picks.map(({ book, because }) => (
            <li key={book.id}>
              <button className="text-button" onClick={() => onOpenBook(book)}>
                {book.title}
              </button>
              <small> · matches your notes on {because.join(', ')}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="brain-rail-empty">Nothing yet</p>
      )}
      <button className="text-button" onClick={() => onFind(query)}>
        Find free books about {query}
      </button>
    </section>
  )
}

function RevisitCard({
  notes,
  onOpen,
  onDone,
  onLater,
}: {
  notes: Note[]
  onOpen: (note: Note) => void
  onDone: (note: Note) => void
  onLater: (note: Note) => void
}) {
  return (
    <section className="revisit-card panel-card" aria-label="Notes you asked to see again">
      <strong>You asked to see these again</strong>
      <ul>
        {notes.slice(0, 3).map((note) => (
          <li key={note.id}>
            <span>
              <b>{note.title}</b>
              <small>{note.body.length > 110 ? `${note.body.slice(0, 110)}…` : note.body}</small>
            </span>
            <span className="revisit-actions">
              <button className="text-button" onClick={() => onOpen(note)}>
                Open
              </button>
              <button className="text-button" onClick={() => onLater(note)}>
                In a week
              </button>
              <button className="text-button" onClick={() => onDone(note)}>
                Done
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function GoalCard({
  books,
  goal,
  onEdit,
}: {
  books: LibraryBook[]
  goal: { target: number; period: 'month' | 'year' }
  onEdit: () => void
}) {
  const { done, target, percent } = goalProgress(books, goal)
  return (
    <section className="goal-card panel-card" aria-label="Reading goal">
      <strong>
        {done} of {target} {target === 1 ? 'book' : 'books'} this {goal.period}
      </strong>
      <div className="progress-track">
        <span style={{ width: `${percent}%` }} />
      </div>
      <button className="text-button" onClick={onEdit}>
        Change goal
      </button>
    </section>
  )
}

const SHELF_OPTIONS: Array<{ id: ShelfMode; label: string; detail: string; icon: typeof Clock }> = [
  { id: 'added', label: 'Recently added', detail: 'Newest books in your library', icon: Clock },
  { id: 'reading', label: 'Recently reading', detail: 'Books you’ve opened recently', icon: BookOpen },
]

// A small menu for choosing which books the Home shelf shows.
function ShelfMenu({ mode, onChange }: { mode: ShelfMode; onChange: (mode: ShelfMode) => void }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!open) return
    const away = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  const current = SHELF_OPTIONS.find((option) => option.id === mode) ?? SHELF_OPTIONS[0]
  return (
    <div className="shelf-menu" ref={root}>
      <button
        className={`shelf-menu-button${open ? ' shelf-menu-button-open' : ''}`}
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Choose which books to show"
      >
        <ListFilter size={18} />
        <span>{current.label}</span>
        <ChevronDown size={16} className="shelf-menu-chevron" />
      </button>
      {open ? (
        <ul className="shelf-menu-list" role="listbox">
          {SHELF_OPTIONS.map((option) => (
            <li key={option.id} role="option" aria-selected={option.id === mode}>
              <button
                className={option.id === mode ? 'shelf-menu-item shelf-menu-item-on' : 'shelf-menu-item'}
                onClick={() => {
                  onChange(option.id)
                  setOpen(false)
                }}
              >
                <option.icon size={20} />
                <span>
                  <strong>{option.label}</strong>
                  <small>{option.detail}</small>
                </span>
                {option.id === mode ? <Check size={16} /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
const SHELF_KEY = 'noesis:home-shelf:v1'
type ShelfMode = 'reading' | 'added'

function ReadingShelfSection({
  books,
  onOpen,
  onImport,
}: {
  books: LibraryBook[]
  onOpen: (book: LibraryBook) => void
  onImport: () => void
}) {
  const [mode, setMode] = useState<ShelfMode>(() => {
    try {
      return store.getItem(SHELF_KEY) === 'reading' ? 'reading' : 'added'
    } catch {
      return 'added'
    }
  })
  const change = (next: ShelfMode) => {
    setMode(next)
    try {
      store.setItem(SHELF_KEY, next)
    } catch {
      // The choice just won't be remembered.
    }
  }
  const shelf =
    mode === 'reading'
      ? books.filter((book) => isStarted(book)).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))
      : [...books].sort((a, b) => (b.added ?? b.updated ?? '').localeCompare(a.added ?? a.updated ?? ''))
  return (
    <section className="section-block shelf-section">
      <div className="section-heading">
        <div>
          <ShelfMenu mode={mode} onChange={change} />
        </div>
        <button className="text-button" onClick={onImport}>
          Add book <Plus size={14} />
        </button>
      </div>
      {books.length === 0 ? (
        <button className="empty-state" onClick={onImport}>
          No books yet
        </button>
      ) : shelf.length === 0 ? (
        <div className="empty-state">No books started yet.</div>
      ) : (
        <div className="bookshelf-row">
          {shelf.slice(0, 4).map((book) => (
            <button className="shelf-book" key={book.id} onClick={() => onOpen(book)}>
              <div className="shelf-cover">
                <BookCover book={book} compact />
                <span className="shelf-progress" style={{ width: `${Math.max(4, book.progress)}%` }} />
              </div>
              <strong>{book.title}</strong>
              <span>{book.author}</span>
              <small>{Math.round(book.progress)}% read</small>
            </button>
          ))}
          <button className="shelf-book shelf-add" onClick={onImport}>
            <div className="shelf-cover shelf-add-cover">
              <Plus size={22} />
            </div>
            <strong>Add a book</strong>
          </button>
        </div>
      )}
    </section>
  )
}
function pathIcon(title: string) {
  const text = title.toLowerCase()
  if (/psych|mind|brain|cogni|neuro/.test(text)) return Brain
  if (/comput|network|program|code|python|cyber|software|data|\bit\b|tech/.test(text)) return Cpu
  if (/focus|product|habit|growth|goal|career/.test(text)) return Target
  if (/financ|money|invest|econom|business/.test(text)) return Landmark
  if (/science|biolog|chem|physic|math|medic|mcat/.test(text)) return FlaskConical
  if (/write|novel|story|read|book|liter/.test(text)) return BookOpen
  return Compass
}

function PathSection({
  paths,
  books,
  onOpen,
  editable = false,
  onDelete,
  onAssign,
  onUpdate,
  onAsk,
  onNote,
  onOpenBook,
  onNotice,
  initialOpen = null,
  initialQuestion = null,
  onEdit,
  onOpenHole,
  sources,
}: {
  sources?: SourceHands
  onEdit?: EditSubject
  onOpenHole?: (pathId: string, questionId: string) => void
  initialQuestion?: { pathId: string; questionId: string } | null
  onOpenBook?: (id: string) => void
  paths: LearningPath[]
  books: LibraryBook[]
  initialOpen?: string | null
  onOpen?: () => void
  editable?: boolean
  onDelete?: (id: string) => void
  onAssign?: (pathId: string, bookId: string) => void
  onUpdate?: (path: LearningPath) => void
  onAsk?: (prompt: string) => void
  onNote?: (title: string, source: string) => void
  onNotice?: (message: string) => void
}) {
  const [selected, setSelected] = useState<string | null>(initialOpen)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const detailRef = useRef<HTMLElement | null>(null)
  // A path that was just saved opens straight away and scrolls into view.
  useEffect(() => {
    if (!initialOpen) return
    const timer = window.setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80)
    return () => window.clearTimeout(timer)
  }, [initialOpen])
  const active = paths.find((path) => path.id === selected) ?? null
  // What a tile says: how many questions, and how many of them in the reader's own words.
  const tileLine = (path: LearningPath) => {
    const counts = holeCounts(subjectOf(path))
    return `${counts.questions} ${counts.questions === 1 ? 'question' : 'questions'}${counts.explained ? ` · ${counts.explained} in your words` : ''}`
  }
  const readingFor = (path: LearningPath) =>
    books
      .filter((book) => path.bookIds.includes(book.id) && book.progress > 0 && book.progress < 98)
      .sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))[0]
  return (
    <section className="section-block path-section">
      <div className="section-heading">
        <div>
          <h2>Rabbit Holes</h2>
        </div>
        {onOpen ? (
          <button className="text-button" onClick={onOpen}>
            View all <ArrowRight size={15} />
          </button>
        ) : null}
      </div>
      {paths.length === 0 ? (
        <div className="empty-state">No rabbit holes yet</div>
      ) : (
        <div className="path-tiles">
          {paths.map((path) => {
            const reading = readingFor(path)
            const Icon = pathIcon(path.title)
            return (
              <button
                key={path.id}
                className={`path-tile${selected === path.id ? ' path-tile-active' : ''}`}
                onClick={() => setSelected(selected === path.id ? null : path.id)}
                aria-expanded={selected === path.id}
              >
                <span className="path-tile-body">
                  <span className="path-tile-icon">
                    <Icon size={16} />
                  </span>
                  <strong>{path.title}</strong>
                  <small>{tileLine(path)}</small>
                  {reading ? <small className="path-tile-next">Reading: {reading.title}</small> : null}
                </span>
                <ArrowRight size={14} className="path-tile-arrow" />
              </button>
            )
          })}
          {onOpen ? (
            <button className="path-tile path-tile-new" onClick={onOpen}>
              <Plus size={20} />
              <strong>Start a rabbit hole</strong>
            </button>
          ) : null}
        </div>
      )}
      {active ? (
        <article className="path-detail panel-card" ref={detailRef}>
          <div className="path-detail-head">
            <div>
              <h3>{active.title}</h3>
              <p>{active.description}</p>
            </div>
            {onDelete ? (
              <div className="path-remove">
                {confirmRemove === active.id ? (
                  <>
                    <span>Remove this rabbit hole?</span>
                    <button
                      className="secondary-button"
                      onClick={() => {
                        setSelected(null)
                        setConfirmRemove(null)
                        onDelete(active.id)
                      }}
                    >
                      Yes, remove
                    </button>
                    <button className="text-button" onClick={() => setConfirmRemove(null)}>
                      Keep
                    </button>
                  </>
                ) : (
                  <button className="text-button" onClick={() => setConfirmRemove(active.id)}>
                    <Trash2 size={13} /> Remove
                  </button>
                )}
              </div>
            ) : null}
          </div>
          {onUpdate ? (
            <SubjectView
              path={active}
              holes={paths}
              onOpenHole={onOpenHole}
              sources={sources}
              initialQuestion={initialQuestion?.pathId === active.id ? initialQuestion.questionId : undefined}
              onEdit={onEdit}
              library={books}
              onChange={onUpdate}
              onOpenBook={onOpenBook}
              onAsk={onAsk}
              onNote={onNote}
              onNotice={onNotice ?? (() => undefined)}
            />
          ) : null}
          {editable && books.length > 0 ? (
            <select
              className="path-book-select"
              defaultValue=""
              onChange={(event) => {
                if (event.target.value) onAssign?.(active.id, event.target.value)
                event.target.value = ''
              }}
            >
              <option value="">Add a book from your library…</option>
              {books
                .filter((book) => !active.bookIds.includes(book.id))
                .map((book) => (
                  <option key={book.id} value={book.id}>
                    {book.title}
                  </option>
                ))}
            </select>
          ) : null}
        </article>
      ) : null}
    </section>
  )
}
function NotesSection({
  notes,
  expanded = false,
  onOpen,
  onViewAll,
  onOpenNote,
}: {
  notes: Note[]
  expanded?: boolean
  onOpen: (seed?: string) => void
  onViewAll?: () => void
  onOpenNote?: (note: Note) => void
}) {
  return (
    <section className="section-block notes-section">
      <div className="section-heading">
        <div>
          <h2>My notes</h2>
        </div>
        <div className="section-actions">
          {onViewAll ? (
            <button className="text-button" onClick={onViewAll}>
              View all <ArrowRight size={14} />
            </button>
          ) : null}
          <button className="text-button" onClick={() => onOpen()}>
            Add note <Plus size={14} />
          </button>
        </div>
      </div>
      {notes.length === 0 ? (
        <div className="empty-state">No notes yet</div>
      ) : (
        <div className="notes-grid">
          {notes.slice(0, expanded ? 100 : 6).map((note) => (
            <article key={note.id} className={`note-card note-${note.kind}`}>
              <div className="note-icon">
                {note.kind === 'highlight' ? (
                  <Highlighter size={16} />
                ) : note.kind === 'idea' ? (
                  <Lightbulb size={16} />
                ) : note.kind === 'connection' ? (
                  <Link2 size={16} />
                ) : (
                  <CircleHelp size={16} />
                )}
              </div>
              <p>{note.body}</p>
              <span>
                {note.bookTitle
                  ? `${note.bookTitle}${note.chapter ? ` · ${note.chapter}` : ''}${note.page ? ` · p. ${note.page}` : ''}`
                  : note.source}
              </span>
              <div className="note-footer">
                <em>{note.title}</em>
                <button
                  className="icon-button tiny"
                  onClick={() => (note.bookId && onOpenNote ? onOpenNote(note) : onOpen(note.body))}
                  aria-label={note.bookId ? 'Open in book' : 'Open note'}
                >
                  {note.bookId ? <BookOpen size={15} /> : <MoreVertical size={15} />}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
function BrainOverlay({
  notes,
  draft,
  setDraft,
  onClose,
  onSave,
  onOpenNote,
  onOpenPage,
}: {
  notes: Note[]
  draft: NoteDraft
  setDraft: React.Dispatch<React.SetStateAction<NoteDraft>>
  onClose: () => void
  onSave: (event: React.FormEvent<HTMLFormElement>) => void
  onOpenNote: (note: Note) => void
  onOpenPage: () => void
}) {
  const [filter, setFilter] = useState<'all' | BrainNoteKind>('all')
  const labels: Array<{ id: 'all' | BrainNoteKind; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'highlight', label: 'Highlights' },
    { id: 'note', label: 'Notes' },
    { id: 'idea', label: 'Ideas' },
    { id: 'question', label: 'Questions' },
    { id: 'connection', label: 'Connections' },
  ]
  const filtered = filter === 'all' ? notes : notes.filter((note) => note.kind === filter)
  return (
    <div className="brain-backdrop" data-overlay onMouseDown={onClose}>
      <section className="brain-panel" onMouseDown={(event) => event.stopPropagation()}>
        <div className="brain-panel-head">
          <div>
            <h2>Quick note</h2>
          </div>
          <div className="brain-head-actions">
            <button className="text-button" onClick={onOpenPage}>
              Open full page <ArrowRight size={14} />
            </button>
            <button className="icon-button" onClick={onClose} aria-label="Close Second Brain">
              <X size={18} />
            </button>
          </div>
        </div>
        <form className="brain-form" onSubmit={onSave}>
          <label>
            Capture as
            <select
              value={draft.kind}
              onChange={(event) => setDraft((value) => ({ ...value, kind: event.target.value as BrainNoteKind }))}
            >
              <option value="highlight">Highlight</option>
              <option value="note">Note</option>
              <option value="question">Question</option>
              <option value="idea">Reflection</option>
              <option value="connection">Connection</option>
            </select>
          </label>
          <label>
            Title
            <input
              value={draft.title}
              onChange={(event) => setDraft((value) => ({ ...value, title: event.target.value }))}
            />
          </label>
          {draft.quote ? <blockquote className="reader-note-quote">{draft.quote}</blockquote> : null}
          <label>
            Note
            <textarea
              value={draft.body}
              onChange={(event) => setDraft((value) => ({ ...value, body: event.target.value }))}
              rows={5}
            />
          </label>
          <label>
            {draft.location?.bookId ? 'Detected source' : 'Source'}
            <input
              value={draft.source}
              onChange={(event) => setDraft((value) => ({ ...value, source: event.target.value }))}
              placeholder="Book, chapter, or link"
              readOnly={Boolean(draft.location?.bookId)}
            />
          </label>
          {draft.location?.bookId ? <p className="brain-source-hint">Linked to the page you’re reading.</p> : null}
          <button className="primary-button" type="submit">
            <Plus size={16} /> Save to Second Brain
          </button>
        </form>
        <div className="brain-list">
          <div className="brain-list-heading">
            <h3>Knowledge shelf</h3>
            <span>{filtered.length}</span>
          </div>
          <div className="brain-filter-row" role="tablist" aria-label="Second Brain sections">
            {labels.map((item) => (
              <button
                key={item.id}
                className={filter === item.id ? 'brain-filter-active' : ''}
                onClick={() => setFilter(item.id)}
                role="tab"
                aria-selected={filter === item.id}
              >
                {item.label}
              </button>
            ))}
          </div>
          {filtered.length > 0 ? (
            filtered.slice(0, 40).map((note) => (
              <article className="brain-list-item" key={note.id}>
                <div>
                  <strong>{note.title}</strong>
                  <p>{note.body}</p>
                  <small>
                    {note.bookTitle
                      ? `${note.bookTitle}${note.chapter ? ` · ${note.chapter}` : ''}${note.page ? ` · p. ${note.page}` : ''}`
                      : note.source}
                  </small>
                  <div className="brain-list-actions">
                    {note.bookId ? (
                      <button className="brain-open-note" onClick={() => onOpenNote(note)}>
                        <BookOpen size={11} /> Open in book
                      </button>
                    ) : null}
                    <span className={note.synced ? 'sync-state synced' : 'sync-state'}>
                      {note.synced ? 'Synced' : 'Local'}
                    </span>
                  </div>
                </div>
              </article>
            ))
          ) : (
            <p className="brain-rail-empty">Nothing here yet.</p>
          )}
        </div>
      </section>
    </div>
  )
}
function NoemaOverlay({
  context,
  prompt,
  reply,
  busy,
  canKeep,
  onKeep,
  useContext: contextOn,
  setUseContext,
  setPrompt,
  onAsk,
  onClose,
  allowance,
  plusOn,
  onPlus,
}: {
  context: ReaderTutorContext | null
  prompt: string
  reply: string
  busy: boolean
  canKeep: boolean
  onKeep: (makeCards: boolean) => void
  useContext: boolean
  setUseContext: (value: boolean) => void
  setPrompt: (value: string) => void
  onAsk: TutorHandler
  onClose: () => void
  allowance: PlusStatus['noema']
  plusOn: boolean
  onPlus: () => void
}) {
  const hasPassage = Boolean(context?.selectedText || context?.visibleText)
  const explainPrompt = context?.selectedText ? 'Explain the selected passage' : 'Explain the current page'
  const actions = [
    {
      icon: <FileText size={20} />,
      title: context?.selectedText ? 'Explain this passage' : hasPassage ? 'Explain this page' : 'Explain',
      detail: 'Clear, structured explanation',
      ask: explainPrompt,
    },
    {
      icon: <ListChecks size={20} />,
      title: 'Summarize',
      detail: 'Key ideas, briefly',
      ask: 'Summarize the ideas on this page',
    },
    {
      icon: <Brain size={20} />,
      title: 'Test my understanding',
      detail: 'Questions with feedback',
      ask: 'Test my understanding of what I am reading',
    },
    {
      icon: <Folder size={20} />,
      title: 'Connect to my notes',
      detail: 'Link it to what you saved',
      ask: 'Connect this passage to my saved notes',
    },
  ]
  return (
    <div className="brain-backdrop" data-overlay onMouseDown={onClose}>
      <section
        className="noema-panel"
        role="dialog"
        aria-label="Noema"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button className="icon-button noema-close" onClick={onClose} aria-label="Close Noema">
          <X size={18} />
        </button>
        <div className="noema-head">
          <div className="noema-title-row">
            <NoemaIcon size={22} aria-hidden="true" />
            <h2>Noema</h2>
          </div>
        </div>
        <div className="noema-actions">
          {actions.map((action) => (
            <button key={action.title} className="noema-action" onClick={() => onAsk(action.ask)} disabled={busy}>
              <span className="noema-action-icon">{action.icon}</span>
              <span className="noema-action-text">
                <strong>{action.title}</strong>
                <small>{action.detail}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
        <div className="noema-input">
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                onAsk(prompt)
              }
            }}
            placeholder="Ask about your book or notes…"
            rows={3}
            aria-label="Ask Noema"
          />
        </div>
        {context ? (
          <div className="noema-context-toggle">
            <Toggle checked={contextOn} onChange={setUseContext} label="Use this page as context" />
            <span>Use this page as context</span>
            <small>{[context.bookTitle, context.chapter].filter(Boolean).join(' · ')}</small>
          </div>
        ) : null}
        {context?.selectedText ? (
          <blockquote className="noema-quote">
            {context.selectedText.length > 220 ? `${context.selectedText.slice(0, 220)}…` : context.selectedText}
          </blockquote>
        ) : null}
        <button className="noema-ask" onClick={() => onAsk(prompt)} disabled={busy}>
          {busy ? 'Thinking…' : 'Ask Noema'}
        </button>
        {allowance ? (
          <p className="noema-allowance">
            {Math.max(0, allowance.limit - allowance.used)} of {allowance.limit} questions left this month
            {!plusOn ? (
              <button type="button" className="text-button" onClick={onPlus}>
                Noesis Plus
              </button>
            ) : null}
          </p>
        ) : null}
        {reply ? (
          <div className="tutor-reply">
            <strong>{prompt}</strong>
            <p>{reply}</p>
            {canKeep ? (
              <div className="tutor-reply-actions">
                <button className="secondary-button" onClick={() => onKeep(false)}>
                  Save as note
                </button>
                <button className="secondary-button" onClick={() => onKeep(true)}>
                  Make review cards
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  )
}

export default App
