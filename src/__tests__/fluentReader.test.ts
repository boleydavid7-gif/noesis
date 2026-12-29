import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { noesisScheme, noesisVars } from '../lamplight/noesis'

// Read actual source; Vitest's CSS stub otherwise returns an empty string for ?raw styles.
const shell = readFileSync(resolve(process.cwd(), 'src/fluent-reader.css'), 'utf8')
const legacy = readFileSync(resolve(process.cwd(), 'src/App.css'), 'utf8')
const design = readFileSync(resolve(process.cwd(), 'src/design.css'), 'utf8')
const finish = readFileSync(resolve(process.cwd(), 'src/lamplight/noesis.css'), 'utf8')
const tokens = readFileSync(resolve(process.cwd(), 'src/lamplight/tokens.css'), 'utf8')
const app = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8')
const reader = readFileSync(resolve(process.cwd(), 'src/Reader.tsx'), 'utf8')
const phone = readFileSync(resolve(process.cwd(), 'src/readerPhone.css'), 'utf8')

describe('Fluent reader design contracts', () => {
  it('only uses defined Lamplight and shared control tokens', () => {
    const vars = new Set(Object.keys(noesisVars(noesisScheme('gold', 'midnight'))))
    for (const css of [tokens, finish, shell, legacy, design]) {
      for (const match of css.matchAll(/(--[\w-]+)\s*:/g)) vars.add(match[1])
    }
    const missing = [...new Set([...shell.matchAll(/var\((--(?:ll|nx)-[\w-]+)\s*\)/g)].map((m) => m[1]))].filter(
      (key) => !vars.has(key),
    )
    expect(missing).toEqual([])
  })

  it('keeps the top and Home image-free while allowing sidebar artwork', () => {
    expect([legacy, design, finish, shell, app].join('\n')).not.toMatch(/\/noesis-(hero|header)\.(jpg|webp)/)
    expect(app).not.toContain('noesisWallpaper(')
    expect(legacy).not.toContain('.no-scenery .app-shell')
    expect(app).toContain('applySidebarImage(root)')
    expect(shell).toContain('.sidebar-with-picture .sidebar-image')
  })

  it('keeps phone reader breakpoints aligned and provides the reading tools panel', () => {
    expect(reader).toContain("PHONE_READER = '(max-width: 900px)'")
    expect(phone).not.toContain('max-width: 899px')
    expect(reader).toContain('aria-controls="reader-context-panel"')
    expect(reader).toContain('id="reader-context-panel"')
    expect(shell).toContain('.reader-workspace-grid:not(.reader-rail-off) .reader-context-rail')
  })
})

describe('shared settings layout', () => {
  it('keeps short actions inline and provides an explicit wide-control layout', () => {
    const controls = readFileSync(resolve(process.cwd(), 'src/settings/controls.tsx'), 'utf8')
    const settings = readFileSync(resolve(process.cwd(), 'src/SettingsPage.tsx'), 'utf8')
    expect(controls).toContain('wide = false')
    expect(controls).toContain('setting-row-wide')
    expect(shell).toContain('@container (max-width: 540px)')
    expect(shell).toContain('.settings-panel .setting-row-wide')
    expect(settings).toContain('<Row wide title="Accent color">')
    expect(settings).toContain('<Row title="Privacy policy">')
    expect(app).toContain('<Row title="Automatic sync">')
  })

  it('says in Settings when a connected cloud lets Noesis read every file, and that accounts hold no book files', () => {
    const settings = readFileSync(resolve(process.cwd(), 'src/SettingsPage.tsx'), 'utf8')
    const privacy = readFileSync(resolve(process.cwd(), 'public/privacy.html'), 'utf8')
    expect(app).toMatch(/connection\.readsFolders\s*\?\s*'Can read all your files\./)
    expect(settings).toContain('Book files are not kept here.')
    expect(privacy).toContain('<strong>Not</strong> your book files.')
  })
})
