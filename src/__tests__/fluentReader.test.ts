import { describe, expect, it } from 'vitest'
import { noesisScheme, noesisVars } from '../lamplight/noesis'
import shell from '../fluent-reader.css?raw'
import legacy from '../App.css?raw'
import design from '../design.css?raw'
import finish from '../lamplight/noesis.css?raw'
import tokens from '../lamplight/tokens.css?raw'
import app from '../App.tsx?raw'
import reader from '../Reader.tsx?raw'
import phone from '../readerPhone.css?raw'

describe('Fluent reader design contracts', () => {
  it('only uses defined Lamplight and shared control tokens', () => {
    const vars = new Set(Object.keys(noesisVars(noesisScheme('gold', 'midnight'))))
    for (const css of [tokens, finish, shell, legacy, design]) {
      for (const match of css.matchAll(/(--[\w-]+)\s*:/g)) vars.add(match[1])
    }
    const missing = [...new Set([...shell.matchAll(/var\((--(?:ll|nx)-[\w-]+)\s*\)/g)].map((m) => m[1]))]
      .filter((key) => !vars.has(key))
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
