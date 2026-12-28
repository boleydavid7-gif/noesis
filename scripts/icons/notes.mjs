/*
 * Noesis Notes's icon, made to sit beside Noesis's (the owner's artwork): the same Fluent-style tile with a light along
 * its top edge, in green so the two apps are told apart, and one white glyph: a page with a folded corner and ruled
 * lines, with Noesis's sprout (traced from the artwork, src/lib/markGlyph.ts) growing from its top.
 *
 * Run: node scripts/icons/notes.mjs  (Playwright's Chromium at /opt/pw-browsers/chromium, or CHROMIUM=path)
 * Writes public/notes/favicon.svg and public/notes/icons/*.png.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../public/notes')
const sprout = readFileSync(join(here, '../../src/lib/markGlyph.ts'), 'utf8').match(/'(M[^']+)'/)[1]

export const NOTES_TILE = { top: '#3f8f7c', mid: '#16594b', bottom: '#033328' }

export function notesIconSvg(shape = 'square', inset = 1) {
  const rx = shape === 'rounded' ? 242 : 0
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="notes-tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${NOTES_TILE.top}"/><stop offset="0.3" stop-color="${NOTES_TILE.mid}"/><stop offset="1" stop-color="${NOTES_TILE.bottom}"/></linearGradient>
    <linearGradient id="notes-sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".08" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <clipPath id="notes-sprout"><path d="M0 0 H1024 V505 H600 V560 H545 V660 H510 V560 H460 V505 H0 Z"/></clipPath>
    <mask id="notes-lines" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
      <rect width="1024" height="1024" fill="#fff"/>
      <path d="M372 590 H652 M372 680 H652 M372 770 H560" stroke="#000" stroke-width="30" stroke-linecap="round"/>
      <path d="M652 430 V482 C652 498 664 510 680 510 H732" fill="none" stroke="#000" stroke-width="22" stroke-linejoin="round"/>
    </mask>
    <filter id="notes-lift" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#00140f" flood-opacity=".32"/></filter>
  </defs>
  <rect width="1024" height="1024" rx="${rx}" fill="url(#notes-tile)"/>
  ${shape === 'rounded' ? `<rect x="6" y="6" width="1012" height="1012" rx="236" fill="none" stroke="url(#notes-sheen)" stroke-width="12"/>` : `<rect width="1024" height="1024" fill="url(#notes-sheen)" opacity=".25"/>`}
  <g filter="url(#notes-lift)" transform="translate(512 527) scale(${inset}) translate(-512 -527)">
    <path mask="url(#notes-lines)" d="M332 420 H652 L742 510 V820 C742 844 724 862 700 862 H332 C308 862 290 844 290 820 V462 C290 438 308 420 332 420 Z" fill="#fff"/>
    <g transform="translate(470 440) scale(.55) translate(-525 -650)"><path clip-path="url(#notes-sprout)" d="${sprout}" fill="#fff" fill-rule="evenodd"/></g>
  </g>
</svg>
`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { chromium } = await import('playwright').catch(
    () => import('/opt/node-tools/node_modules/playwright/index.mjs'),
  )
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' })
  const page = await browser.newPage()
  const png = async (svg, size, file) => {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{width:${size}px;height:${size}px;display:block}</style>${svg}`,
    )
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } }))
  }
  const rounded = notesIconSvg('rounded')
  mkdirSync(root, { recursive: true })
  writeFileSync(join(root, 'favicon.svg'), rounded)
  for (const size of [64, 192, 512]) await png(rounded, size, join(root, 'icons', `icon-${size}.png`))
  // A launcher crops to a circle of 80%, so the glyph sits smaller there.
  await png(notesIconSvg('square', 0.86), 512, join(root, 'icons', 'icon-maskable-512.png'))
  await png(notesIconSvg('square'), 180, join(root, 'icons', 'apple-touch-icon.png'))
  await browser.close()
  console.log('Noesis Notes icons written')
}
