import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { Group, Row, Segmented, Toggle } from './settings/controls'
import { LibraryChooser } from './PublicLibrary'
import { clearCustomFont, customFontName, saveCustomFont } from './lib/customFont'
import { canEmbedOnDevice } from './lib/embeddings'
import { SCENES, IMAGE_PRESETS, readImages, saveImage, applySidebarImage, shrinkPicture } from './lib/images'
import { SETTINGS_SECTIONS, normalizeSection, type SettingsSectionId } from './settings/sections'
import {
  ACCENTS,
  FONT_STACKS,
  READER_COLORS,
  SURFACES,
  SURFACE_SWATCH,
  updateSetting,
  appearanceScheme,
  setCustomColor,
  type AccentName,
  type Settings,
  type SurfaceName,
} from './lib/settings'
import { formatBytes, rebuildTextIndex } from './lib/reindex'
import type { LibraryBook } from './lib/library'

type Props = {
  section: SettingsSectionId
  onSection: (section: SettingsSectionId) => void
  settings: Settings
  onChange: (settings: Settings) => void
  account: ReactNode
  backup: ReactNode
  books: LibraryBook[]
  learner: boolean
  dueCount: number
  signedInEmail?: string
  onClearLocal: () => void
  guestCopy?: React.ReactNode
  onNotice: (message: string) => void
  onIntro?: () => void
  plus: ReactNode
}

export function SettingsPage(props: Props) {
  const { onSection, settings, onChange, onNotice } = props
  const section = normalizeSection(props.section)
  const [query, setQuery] = useState('')
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return SETTINGS_SECTIONS
    return SETTINGS_SECTIONS.filter((item) =>
      `${item.title} ${item.subtitle} ${item.keywords}`.toLowerCase().includes(needle),
    )
  }, [query])
  const set = <S extends keyof Settings, K extends keyof Settings[S]>(sectionKey: S, key: K, value: Settings[S][K]) =>
    onChange(updateSetting(settings, sectionKey, key, value))
  const active = SETTINGS_SECTIONS.find((item) => item.id === section) ?? SETTINGS_SECTIONS[0]

  return (
    <div className="settings-page">
      <div className="settings-head">
        <label className="settings-search">
          <Search size={15} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search settings…"
            aria-label="Search settings"
          />
        </label>
      </div>
      <div className="settings-layout">
        <nav className="settings-menu panel-card" aria-label="Settings sections">
          {visible.length === 0 ? <p className="settings-none">No settings match “{query}”.</p> : null}
          {visible.map((item) => (
            <button
              key={item.id}
              type="button"
              className={item.id === active.id ? 'settings-menu-active' : ''}
              onClick={() => onSection(item.id)}
              aria-current={item.id === active.id ? 'page' : undefined}
            >
              <item.icon size={20} />
              <span>
                <strong>{item.title}</strong>
              </span>
            </button>
          ))}
        </nav>
        <div className="settings-panel">
          <header className="settings-panel-head">
            <active.icon size={26} />
            <div>
              <h2>{active.title}</h2>
            </div>
          </header>
          {section === 'account' ? (
            <>
              {props.account}
              <h4 className="settings-subhead" id="settings-backup">
                Backup and sync
              </h4>
              {props.backup}
              <h4 className="settings-subhead">Privacy</h4>
              <PrivacySection
                email={props.signedInEmail}
                onClearLocal={props.onClearLocal}
                guestCopy={props.guestCopy}
              />
              <h4 className="settings-subhead">About</h4>
              <AboutSection onIntro={props.onIntro} />
            </>
          ) : null}
          {section === 'reading' ? <ReadingSection settings={settings} set={set} learner={props.learner} /> : null}
          {section === 'appearance' ? <AppearanceSection settings={settings} set={set} onChange={onChange} /> : null}
          {section === 'library' ? (
            <>
              <LibrarySection settings={settings} set={set} books={props.books} onNotice={onNotice} />
              <NotificationsSection settings={settings} set={set} dueCount={props.dueCount} onNotice={onNotice} />
            </>
          ) : null}
          {section === 'ai' ? <AiSection settings={settings} set={set} /> : null}
          {section === 'plus' ? <div className="settings-plus">{props.plus}</div> : null}
        </div>
      </div>
    </div>
  )
}

type SetFn = <S extends keyof Settings, K extends keyof Settings[S]>(section: S, key: K, value: Settings[S][K]) => void

function ReadingSection({ settings, set, learner }: { settings: Settings; set: SetFn; learner: boolean }) {
  const reading = settings.reading
  const [fontName, setFontName] = useState(() => customFontName())
  const [fontNote, setFontNote] = useState('')
  const colors = READER_COLORS[reading.theme]
  return (
    <>
      <Group title="How you use Noesis">
        <Row wide title="Mode" detail="Reading and learning adds rabbit holes and a study panel">
          <Segmented
            label="Mode"
            value={learner ? 'learner' : 'reader'}
            onChange={(value) => set('ui', 'mode', value)}
            options={[
              { value: 'reader', label: 'Reading' },
              { value: 'learner', label: 'Reading and learning' },
            ]}
          />
        </Row>
      </Group>
      <Group title="Your public library">
        <div className="library-settings">
          <LibraryChooser />
        </div>
      </Group>
      <Group title="Text">
        <Row wide title="Text size" detail={`${reading.fontSize}%`}>
          <input
            type="range"
            min={85}
            max={140}
            step={5}
            value={reading.fontSize}
            onChange={(event) => set('reading', 'fontSize', Number(event.target.value))}
            aria-label="Text size"
          />
        </Row>
        <Row wide title="Font">
          <Segmented
            label="Font"
            value={reading.font}
            onChange={(value) => set('reading', 'font', value)}
            options={[
              { value: 'book', label: "Book's own" },
              { value: 'serif', label: 'Serif' },
              { value: 'sans', label: 'Sans' },
              { value: 'easy', label: 'Easy-read' },
              ...(fontName ? [{ value: 'custom' as const, label: 'Yours' }] : []),
            ]}
          />
        </Row>
        <Row title="Your own font" detail={fontNote || (fontName ? fontName : 'TTF, OTF or WOFF2')}>
          <div className="image-picker-options">
            <label className="image-option">
              {fontName ? 'Change' : 'Add a font'}
              <input
                type="file"
                accept=".ttf,.otf,.woff,.woff2"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (!file) return
                  saveCustomFont(file).then(
                    (name) => {
                      setFontName(name)
                      setFontNote('')
                      set('reading', 'font', 'custom')
                    },
                    (reason) => setFontNote(reason instanceof Error ? reason.message : 'That font could not be added.'),
                  )
                }}
              />
            </label>
            {fontName ? (
              <button
                type="button"
                className="image-option"
                onClick={() => {
                  clearCustomFont()
                  setFontName('')
                  if (reading.font === 'custom') set('reading', 'font', 'book')
                }}
              >
                Remove
              </button>
            ) : null}
          </div>
        </Row>
        <Row wide title="Line spacing" detail={reading.lineHeight.toFixed(2)}>
          <input
            type="range"
            min={1.3}
            max={2.2}
            step={0.05}
            value={reading.lineHeight}
            onChange={(event) => set('reading', 'lineHeight', Number(event.target.value))}
            aria-label="Line spacing"
          />
        </Row>
      </Group>
      <Group title="Page">
        <Row wide title="Page color">
          <Segmented
            label="Page color"
            value={reading.theme}
            onChange={(value) => set('reading', 'theme', value)}
            options={[
              { value: 'paper', label: 'Paper' },
              { value: 'sepia', label: 'Sepia' },
              { value: 'night', label: 'Night' },
              { value: 'contrast', label: 'High contrast' },
            ]}
          />
        </Row>
        <Row wide title="Listening speed">
          <Segmented
            label="Listening speed"
            value={String(reading.speechRate)}
            onChange={(value) => set('reading', 'speechRate', Number(value))}
            options={[
              { value: '0.8', label: 'Slow' },
              { value: '1', label: 'Normal' },
              { value: '1.3', label: 'Fast' },
            ]}
          />
        </Row>
        <details className="settings-more">
          <summary>More page options</summary>
          <Row wide title="Letter spacing">
            <Segmented
              label="Letter spacing"
              value={reading.letterSpacing}
              onChange={(value) => set('reading', 'letterSpacing', value)}
              options={[
                { value: 'normal', label: 'Normal' },
                { value: 'wide', label: 'Wide' },
              ]}
            />
          </Row>
          <Row title="Pause at the end of a chapter">
            <Toggle
              checked={reading.chapterEnd}
              onChange={(value) => set('reading', 'chapterEnd', value)}
              label="Pause at the end of a chapter"
            />
          </Row>
          <Row title="Keep the screen on">
            <Toggle
              checked={reading.keepAwake}
              onChange={(value) => set('reading', 'keepAwake', value)}
              label="Keep the screen on"
            />
          </Row>
          <Row title="Tap to turn pages">
            <Toggle
              checked={reading.tapZones}
              onChange={(value) => set('reading', 'tapZones', value)}
              label="Tap to turn pages"
            />
          </Row>
          <Row wide title="Page width">
            <Segmented
              label="Page width"
              value={reading.lineWidth}
              onChange={(value) => set('reading', 'lineWidth', value)}
              options={[
                { value: 'full', label: 'Full' },
                { value: 'comfortable', label: 'Medium' },
                { value: 'narrow', label: 'Narrow' },
              ]}
            />
          </Row>
          <Row wide title="Paragraphs">
            <Segmented
              label="Paragraphs"
              value={reading.paragraphs}
              onChange={(value) => set('reading', 'paragraphs', value)}
              options={[
                { value: 'book', label: 'Book’s own' },
                { value: 'indent', label: 'Indented' },
                { value: 'space', label: 'Spaced' },
              ]}
            />
          </Row>
          <Row title="Justified text">
            <Toggle
              checked={reading.justify}
              onChange={(value) => set('reading', 'justify', value)}
              label="Justified text"
            />
          </Row>
          <Row title="Drop caps">
            <Toggle
              checked={reading.dropCap}
              onChange={(value) => set('reading', 'dropCap', value)}
              label="Drop caps"
            />
          </Row>
        </details>
        <div
          className="reading-preview"
          style={{
            background: colors.background,
            color: colors.color,
            fontSize: `${reading.fontSize}%`,
            lineHeight: reading.lineHeight,
            fontFamily: FONT_STACKS[reading.font] ?? "Georgia, 'Times New Roman', serif",
          }}
        >
          We suffer more often in imagination than in reality.
        </div>
      </Group>
    </>
  )
}

function AppearanceSection({ settings, set, onChange }: { settings: Settings; set: SetFn; onChange: (settings: Settings) => void }) {
  const appearance = settings.appearance
  const scheme = appearanceScheme(settings)
  return (
    <Group title="Look and feel">
      <Row wide title="Accent color">
        <div className="swatches" role="radiogroup" aria-label="Accent color">
          {(Object.keys(ACCENTS) as AccentName[]).map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={appearance.accent === name}
              aria-label={ACCENTS[name].label}
              title={ACCENTS[name].label}
              className={appearance.accent === name ? 'swatch swatch-on' : 'swatch'}
              style={{ background: ACCENTS[name].main }}
              onClick={() => set('appearance', 'accent', name)}
            />
          ))}
        </div>
      </Row>
      <Row wide title="Custom accent">
        <ColorSelector label="Custom accent" hue={appearance.ownHue} active={appearance.accent === 'own'}
          color={appearance.accent === 'own' ? scheme.lamp : `hsl(${appearance.ownHue} 55% 65%)`}
          onChange={(hue) => onChange(setCustomColor(settings, 'accent', hue))} />
      </Row>
      <Row wide title="Color strength">
        <div className="segmented" role="radiogroup" aria-label="Color strength">
          {(['subtle', 'medium', 'strong'] as const).map((level) => (
            <button
              key={level}
              type="button"
              role="radio"
              aria-checked={appearance.strength === level}
              className={appearance.strength === level ? 'image-option image-option-on' : 'image-option'}
              onClick={() => set('appearance', 'strength', level)}
            >
              {level.charAt(0).toUpperCase() + level.slice(1)}
            </button>
          ))}
        </div>
      </Row>
      <Row wide title="App color">
        <div className="swatches" role="radiogroup" aria-label="App colors">
          {(Object.keys(SURFACES) as SurfaceName[]).map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={appearance.surface === name}
              aria-label={SURFACES[name].label}
              title={SURFACES[name].label}
              className={appearance.surface === name ? 'swatch swatch-on' : 'swatch'}
              style={{ background: SURFACE_SWATCH[name] }}
              onClick={() => set('appearance', 'surface', name)}
            />
          ))}
        </div>
      </Row>
      <Row wide title="Custom app color">
        <ColorSelector label="Custom app color" hue={appearance.ownSurfaceHue} active={appearance.surface === 'own'}
          color={appearance.surface === 'own' ? scheme.page : `hsl(${appearance.ownSurfaceHue} 25% 22%)`}
          onChange={(hue) => onChange(setCustomColor(settings, 'surface', hue))} />
      </Row>
      <Row title="Sidebar picture">
        <Toggle
          checked={appearance.scenery}
          onChange={(value) => set('appearance', 'scenery', value)}
          label="Show sidebar picture"
        />
      </Row>
      {appearance.scenery ? <SidebarImagePicker /> : null}
      <details className="settings-more">
        <summary>More</summary>
        <Row title="Reduce motion">
          <Toggle
            checked={appearance.reduceMotion}
            onChange={(value) => set('appearance', 'reduceMotion', value)}
            label="Reduce motion"
          />
        </Row>
        <Row title="Compact layout">
          <Toggle
            checked={appearance.compact}
            onChange={(value) => set('appearance', 'compact', value)}
            label="Compact layout"
          />
        </Row>
      </details>
    </Group>
  )
}

function ColorSelector({ label, hue, active, color, onChange }: {
  label: string
  hue: number
  active: boolean
  color: string
  onChange: (hue: number) => void
}) {
  return (
    <div className="custom-color-selector">
      <button type="button" className={active ? 'custom-color-sample custom-color-sample-on' : 'custom-color-sample'}
        aria-label={`Use ${label.toLowerCase()}`} aria-pressed={active}
        style={{ backgroundColor: color }} onClick={() => onChange(hue)} />
      <input type="range" min={0} max={359} step={1} value={hue}
        aria-label={label} aria-valuetext={`${hue} degrees`}
        className="hue-strip" onChange={(event) => onChange(event.currentTarget.valueAsNumber)} />
      <output className="custom-color-value">{hue}°</output>
    </div>
  )
}

function SidebarImagePicker() {
  const [current, setCurrent] = useState(() => readImages().sidebar)
  const [note, setNote] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const choose = (value: string | null) => {
    if (!saveImage('sidebar', value)) {
      setNote('That picture is too large to keep on this device. Try a smaller one.')
      return
    }
    setNote('')
    setCurrent(value ?? undefined)
    applySidebarImage()
  }
  return (
    <Row wide title="Choose picture">
      <div className="image-picker sidebar-picture-picker">
        <div className="image-picker-options">
          <button type="button" className={!current ? 'image-option image-option-on' : 'image-option'} aria-pressed={!current} onClick={() => choose(null)}>
            Original
          </button>
          {SCENES.map((scene) => (
            <button
              key={scene.id}
              type="button"
              aria-label={scene.label}
              title={scene.label}
              className={current === scene.id ? 'image-option image-option-on' : 'image-option'}
              aria-pressed={current === scene.id}
              style={{ background: `center bottom / cover url("${scene.sidebar}")`, minWidth: 56, height: 64 }}
              onClick={() => choose(scene.id)}
            />
          ))}
          {IMAGE_PRESETS.map((preset) => (
            <button key={preset.id} type="button" aria-label={preset.label} title={preset.label}
              className={current === preset.id ? 'image-option image-option-on' : 'image-option'}
              aria-pressed={current === preset.id} style={{ background: preset.css }} onClick={() => choose(preset.id)} />
          ))}
          <button type="button" className={current?.startsWith('data:') ? 'image-option image-option-on' : 'image-option'}
            aria-pressed={Boolean(current?.startsWith('data:'))}
            onClick={() => input.current?.click()}>Upload</button>
          <input ref={input} type="file" accept="image/*" hidden onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) void shrinkPicture(file).then(choose, () => setNote('That file could not be read as a picture.'))
          }} />
        </div>
        {note ? <small role="status">{note}</small> : null}
      </div>
    </Row>
  )
}

function LibrarySection({
  settings,
  set,
  books,
  onNotice,
}: {
  settings: Settings
  set: SetFn
  books: LibraryBook[]
  onNotice: (message: string) => void
}) {
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  useEffect(() => {
    let canceled = false
    void navigator.storage
      ?.estimate?.()
      .then((estimate) => {
        if (!canceled && estimate.usage !== undefined) setUsage({ used: estimate.usage, quota: estimate.quota ?? 0 })
      })
      .catch(() => undefined)
    return () => {
      canceled = true
    }
  }, [progress])
  const bookBytes = books.reduce((sum, book) => sum + (book.fileSize ?? 0), 0)
  const epubCount = books.filter((book) => book.format === 'epub').length

  async function rebuild() {
    setProgress({ done: 0, total: epubCount })
    try {
      const result = await rebuildTextIndex(books, (done, total) => setProgress({ done, total }))
      onNotice(
        `Search index rebuilt for ${result.indexed} ${result.indexed === 1 ? 'book' : 'books'}${result.skipped ? ` (${result.skipped} skipped)` : ''}.`,
      )
    } catch {
      onNotice('The search index could not be rebuilt.')
    } finally {
      setProgress(null)
    }
  }

  return (
    <>
      <Group title="Library">
        <Row wide title="Sort library by">
          <Segmented
            label="Default sort"
            value={settings.library.defaultSort}
            onChange={(value) => set('library', 'defaultSort', value)}
            options={[
              { value: 'recent', label: 'Recent' },
              { value: 'title', label: 'Title' },
              { value: 'progress', label: 'Progress' },
            ]}
          />
        </Row>
        <Row title="Search inside books">
          <Toggle
            checked={settings.library.indexText}
            onChange={(value) => set('library', 'indexText', value)}
            label="Index book text"
          />
        </Row>
        <Row title="Daily highlights">
          <Toggle
            checked={settings.library.resurface}
            onChange={(value) => set('library', 'resurface', value)}
            label="Daily highlights on Home"
          />
        </Row>
        {settings.library.resurface ? (
          <Row title="Highlights a day">
            <Segmented
              label="Highlights a day"
              value={String(settings.library.dailyCount)}
              onChange={(value) => set('library', 'dailyCount', Number(value))}
              options={[
                { value: '3', label: '3' },
                { value: '5', label: '5' },
                { value: '10', label: '10' },
              ]}
            />
          </Row>
        ) : null}
        <Row title="Reading goal">
          <Toggle
            checked={settings.library.goal.enabled}
            onChange={(value) => set('library', 'goal', { ...settings.library.goal, enabled: value })}
            label="Reading goal"
          />
        </Row>
        {settings.library.goal.enabled ? (
          <Row wide title="Books to finish">
            <span className="setting-goal">
              <input
                type="number"
                min={1}
                max={365}
                value={settings.library.goal.target}
                onChange={(event) =>
                  set('library', 'goal', {
                    ...settings.library.goal,
                    target: Math.max(1, Math.min(365, Number(event.target.value) || 1)),
                  })
                }
                aria-label="Books to finish"
              />
              <Segmented
                label="Goal period"
                value={settings.library.goal.period}
                onChange={(value) => set('library', 'goal', { ...settings.library.goal, period: value })}
                options={[
                  { value: 'month', label: 'a month' },
                  { value: 'year', label: 'a year' },
                ]}
              />
            </span>
          </Row>
        ) : null}
        <Row title="Confirm before removing a book">
          <Toggle
            checked={settings.library.confirmDelete}
            onChange={(value) => set('library', 'confirmDelete', value)}
            label="Confirm before removing a book"
          />
        </Row>
      </Group>
      <Group title="On this device">
        <Row
          title="Storage used"
          detail={
            usage
              ? `${formatBytes(usage.used)}${usage.quota ? ` of ${formatBytes(usage.quota)} available` : ''} · books: ${formatBytes(bookBytes)}`
              : `Books: ${formatBytes(bookBytes)}`
          }
        >
          <span className="setting-pill">
            {books.length} {books.length === 1 ? 'book' : 'books'}
          </span>
        </Row>
        <Row title="Rebuild search index">
          <button
            className="secondary-button"
            onClick={() => void rebuild()}
            disabled={progress !== null || epubCount === 0}
          >
            {progress ? `Indexing ${progress.done}/${progress.total}…` : 'Rebuild'}
          </button>
        </Row>
      </Group>
    </>
  )
}

function AiSection({ settings, set }: { settings: Settings; set: SetFn }) {
  const [status, setStatus] = useState<'checking' | 'ready' | 'missing' | 'offline'>('checking')
  useEffect(() => {
    let canceled = false
    void fetch('/api/health', { cache: 'no-store' })
      .then((response) => response.json() as Promise<{ geminiConfigured?: boolean }>)
      .then((body) => {
        if (!canceled) setStatus(body.geminiConfigured ? 'ready' : 'missing')
      })
      .catch(() => {
        if (!canceled) setStatus('offline')
      })
    return () => {
      canceled = true
    }
  }, [])
  const ai = settings.ai
  return (
    <>
      <Group title="Noema">
        <Row
          title="Status"
          detail={
            status === 'checking'
              ? 'Checking…'
              : status === 'ready'
                ? 'Noema is connected.'
                : status === 'missing'
                  ? 'Noema is not configured on this server yet.'
                  : 'Could not reach the server.'
          }
        >
          <span className={`setting-pill${status === 'ready' ? ' setting-pill-good' : ''}`}>
            {status === 'ready' ? 'Ready' : status === 'checking' ? '…' : 'Unavailable'}
          </span>
        </Row>
        <Row
          title="Noema"
          detail="When you ask, your question is sent through Noesis to Google’s Gemini. When off, nothing is."
        >
          <Toggle checked={ai.enabled} onChange={(value) => set('ai', 'enabled', value)} label="Enable Noema" />
        </Row>
        <Row wide title="Answer length">
          <Segmented
            label="Answer length"
            value={ai.length}
            onChange={(value) => set('ai', 'length', value)}
            options={[
              { value: 'concise', label: 'Concise' },
              { value: 'balanced', label: 'Balanced' },
              { value: 'detailed', label: 'Detailed' },
            ]}
          />
        </Row>
      </Group>
      <Group title="What Noema can see">
        <Row
          title="Text from my books"
          detail="The page you are on, what you select and related passages. When off, only the title, author, description and your place are sent."
        >
          <Toggle
            checked={ai.useReadingText}
            onChange={(value) => set('ai', 'useReadingText', value)}
            label="Share text from my books"
          />
        </Row>
        {canEmbedOnDevice() ? (
          <Row title="Find related passages" detail="Finds relevant text, even without matching words. Runs on this device after a one-time 25 MB download.">
            <Toggle
              checked={ai.onDevice}
              onChange={(value) => set('ai', 'onDevice', value)}
              label="Find related passages"
            />
          </Row>
        ) : null}
        <Row title="Avoid spoilers">
          <Toggle
            checked={ai.avoidSpoilers}
            onChange={(value) => set('ai', 'avoidSpoilers', value)}
            label="Avoid spoilers"
          />
        </Row>
        <Row title="My notes" detail="Up to 30 recent notes go with each question.">
          <Toggle checked={ai.useNotes} onChange={(value) => set('ai', 'useNotes', value)} label="Share my notes" />
        </Row>
      </Group>
    </>
  )
}

function NotificationsSection({
  settings,
  set,
  dueCount,
  onNotice,
}: {
  settings: Settings
  set: SetFn
  dueCount: number
  onNotice: (message: string) => void
}) {
  const supported = typeof Notification !== 'undefined'
  const [permission, setPermission] = useState<NotificationPermission>(supported ? Notification.permission : 'denied')

  async function toggle(value: boolean) {
    if (!value) {
      set('notifications', 'reviewReminders', false)
      return
    }
    if (!supported) {
      onNotice('This browser does not support notifications.')
      return
    }
    const result = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
    setPermission(result)
    if (result === 'granted') set('notifications', 'reviewReminders', true)
    else onNotice('Notifications are blocked. Allow them in your browser settings for this site, then try again.')
  }

  return (
    <Group title="Reminders">
      <Row
        title="Review reminders"
        detail={
          !supported
            ? 'Not supported in this browser.'
            : permission === 'denied'
              ? 'Blocked in browser settings.'
              : 'Once a day at most.'
        }
      >
        <Toggle
          checked={settings.notifications.reviewReminders && permission === 'granted'}
          onChange={(value) => void toggle(value)}
          label="Review reminders"
          disabled={!supported}
        />
      </Row>
      <Row title="Cards due now">
        <span className="setting-pill">{dueCount}</span>
      </Row>
      <Row title="Send a test notification">
        <button
          className="secondary-button"
          disabled={!supported || permission !== 'granted'}
          onClick={() =>
            new Notification('Noesis', { body: 'Notifications are working.', icon: '/icons/icon-192.png' })
          }
        >
          Test
        </button>
      </Row>
    </Group>
  )
}

function PrivacySection({
  email,
  onClearLocal,
  guestCopy,
}: {
  email?: string
  onClearLocal: () => void
  guestCopy?: React.ReactNode
}) {
  return (
    <>
      <Group title="Where things are kept">
        <Row title="On this device" detail="Books, notes and settings, kept apart for each account. Not encrypted by Noesis; your device’s own encryption applies." />
        <Row
          title="Your Noesis account"
          detail={
            email
              ? 'Library list, notes, highlights, rabbit holes, cards and settings. Private to your account, encrypted in transit, and not end-to-end encrypted. Book files are not kept here.'
              : 'Nothing. You are not signed in.'
          }
        />
        <Row
          title="Your cloud storage"
          detail="If you connect one: book files and a copy of your library and notes, in a Noesis folder. Encrypted in transit, readable by you and your provider."
        />
        <Row
          title="Encrypted backup"
          detail="The one copy only your passphrase opens."
        >
          <button className="secondary-button" onClick={() => document.getElementById('settings-backup')?.scrollIntoView({ block: 'start' })}>
            Back up
          </button>
        </Row>
      </Group>
      <Group title="Your data">
        <Row title="Privacy policy">
          <a className="secondary-button" href="/privacy" target="_blank" rel="noreferrer">
            Open
          </a>
        </Row>
        <Row title="Terms of service">
          <a className="secondary-button" href="/terms" target="_blank" rel="noreferrer">
            Read terms
          </a>
        </Row>
      </Group>
      <Group title="Remove data">
        <Row title="Delete data on this device" detail={email ? 'What is synced to your account or cloud storage is kept.' : 'There is no other copy unless you exported one.'}>
          <button className="secondary-button setting-danger" onClick={onClearLocal}>
            Delete
          </button>
        </Row>
        {guestCopy}
        {email ? (
          <Row title="Delete my account">
            <button className="secondary-button setting-danger" onClick={() => document.getElementById('settings-security')?.scrollIntoView({ block: 'center' })}>
              Open
            </button>
          </Row>
        ) : null}
      </Group>
    </>
  )
}

type SoundCredit = { name: string; title: string; author: string; license: string; url: string }

function AboutSection({ onIntro }: { onIntro?: () => void }) {
  const [credits, setCredits] = useState<SoundCredit[]>([])
  useEffect(() => {
    let canceled = false
    void fetch('/audio/ambient/credits.json')
      .then((response) => (response.ok ? response.json() : []))
      .then((list: unknown) => {
        if (!canceled && Array.isArray(list)) setCredits(list as SoundCredit[])
      })
      .catch(() => undefined)
    return () => {
      canceled = true
    }
  }, [])
  return (
    <Group title="Noesis">
      <Row title="Version" detail={`Built ${__BUILD_DATE__}`}>
        <span className="setting-pill">{__APP_VERSION__}</span>
      </Row>
      {onIntro ? (
        <Row title="Introduction">
          <button className="secondary-button" onClick={onIntro}>
            Show
          </button>
        </Row>
      ) : null}
      <Row title="Made by" detail="Proairetos">
        <a className="secondary-button" href="mailto:boleydavid7@gmail.com">
          Contact
        </a>
      </Row>
      {credits.length > 0 ? (
        <Row wide title="Sounds">
          <span className="setting-links setting-credits">
            {credits.map((credit) => (
              <a key={credit.name} href={credit.url} target="_blank" rel="noreferrer">
                {credit.title} · {credit.author} · {credit.license}
              </a>
            ))}
          </span>
        </Row>
      ) : null}
      <Row title="Legal">
        <span className="setting-links">
          <a href="/privacy" target="_blank" rel="noreferrer">
            Privacy
          </a>
          <a href="/terms" target="_blank" rel="noreferrer">
            Terms
          </a>
        </span>
      </Row>
    </Group>
  )
}
