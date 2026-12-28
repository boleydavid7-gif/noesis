// Noesis's sidebar pictures in the manner of Windows 11's wallpapers: the scenes of noesis.mjs (cities, a cabin,
// forests, beaches, a reef, a winter night, the lake), the northern lights and desert dunes, redrawn as smooth layers. Each layer is a soft gradient
// lit from the scene's one light, carries a thin luminous rim along its top and lets a little of what is behind it
// through; lights are blooms (layered radial glows) with no rings; shapes are rounded. Drawn at twice the size and
// scaled down, and seeded, so it redraws the same.
// Run: node scripts/scenes/fluent.mjs [name]   (Playwright's Chromium at /opt/pw-browsers/chromium or CHROMIUM=path;
// ffmpeg). Writes public/noesis-sidebar.webp and public/scenes/*-tall.webp.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pub = join(dirname(fileURLToPath(import.meta.url)), '../../public')

function rng(seed) {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32
}

const f1 = (n) => n.toFixed(1)

/** One picture being drawn: its size, the gradients it needs and the body. */
function canvas(w, h) {
  let n = 0
  const defs = []
  const id = (kind) => `${kind}${++n}`
  const c = {
    w,
    h,
    defs,
    /** A vertical gradient between two heights. */
    vgrad(y0, y1, stops) {
      const g = id('v')
      defs.push(
        `<linearGradient id="${g}" x1="0" y1="${f1(y0)}" x2="0" y2="${f1(y1)}" gradientUnits="userSpaceOnUse">${stops
          .map(([o, col, a = 1]) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${a}"/>`)
          .join('')}</linearGradient>`,
      )
      return `url(#${g})`
    },
    /** A horizontal gradient: the side toward the light is lighter. */
    hgrad(x0, x1, stops) {
      const g = id('h')
      defs.push(
        `<linearGradient id="${g}" x1="${f1(x0)}" y1="0" x2="${f1(x1)}" y2="0" gradientUnits="userSpaceOnUse">${stops
          .map(([o, col, a = 1]) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${a}"/>`)
          .join('')}</linearGradient>`,
      )
      return `url(#${g})`
    },
    radial(cx, cy, r, stops) {
      const g = id('r')
      defs.push(
        `<radialGradient id="${g}" cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" gradientUnits="userSpaceOnUse">${stops
          .map(([o, col, a = 1]) => `<stop offset="${o}" stop-color="${col}" stop-opacity="${a}"/>`)
          .join('')}</radialGradient>`,
      )
      return `url(#${g})`
    },
  }
  return c
}

const FILTERS = `<filter id="rim" filterUnits="userSpaceOnUse" x="-500" y="-500" width="3000" height="4000"><feGaussianBlur stdDeviation="1.4"/></filter>
<filter id="soft" filterUnits="userSpaceOnUse" x="-500" y="-500" width="3000" height="4000"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="glide" filterUnits="userSpaceOnUse" x="-500" y="-500" width="3000" height="4000"><feGaussianBlur stdDeviation="10"/></filter>
<filter id="haze" filterUnits="userSpaceOnUse" x="-500" y="-500" width="3000" height="4000"><feGaussianBlur stdDeviation="22"/></filter>`

function svg(c, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${c.w}" height="${c.h}" viewBox="0 0 ${c.w} ${c.h}"><defs>${FILTERS}${c.defs.join('')}</defs>${body}</svg>`
}

/** A smooth line through points (Catmull-Rom as cubic curves). */
function smoothThrough(pts) {
  let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    d += ` C${f1(p1[0] + (p2[0] - p0[0]) / 6)},${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)},${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])},${f1(p2[1])}`
  }
  return d
}

/** A gentle ridge: a few slow waves and, if asked, rounded peaks. Returns y for x. */
function ridge(c, base, amp, seed, peaks = []) {
  const r = rng(seed)
  const waves = Array.from({ length: 3 }, (_, i) => ({ f: (0.5 + r()) * (i + 1), p: r() * 7, a: amp / (i + 1.2) }))
  return (x) => {
    let y = base
    for (const v of waves) y += Math.sin((x / c.w) * Math.PI * 2 * v.f + v.p) * v.a
    for (const [px, height, width] of peaks) {
      const d = (x / c.w - px) / width
      y -= height * Math.exp(-d * d * 2.2)
    }
    return y * c.h
  }
}

function topPoints(c, f, n = 18) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const x = -c.w * 0.05 + (c.w * 1.1 * i) / n
    return [x, f(x)]
  })
}

/** A layer of land: a gradient from its lit crest to its foot, a luminous rim on top, a little see-through. */
function layer(c, f, { top, foot, rim, rimOpacity = 0.5, opacity = 0.96, depth = 0.25 }) {
  const pts = topPoints(c, f)
  const line = smoothThrough(pts)
  const crest = Math.min(...pts.map((p) => p[1]))
  const fill = c.vgrad(crest, crest + c.h * depth, [
    [0, top],
    [1, foot],
  ])
  const area = `${line} L${f1(c.w * 1.05)},${c.h} L${f1(-c.w * 0.05)},${c.h} Z`
  return `<path d="${area}" fill="${fill}" opacity="${opacity}"/>${
    rim
      ? `<path d="${line}" fill="none" stroke="${rim}" stroke-width="2.4" opacity="${rimOpacity}" filter="url(#rim)"/>`
      : ''
  }`
}

/** The one light: a disc and layered glows, no rings. */
function light(c, x, y, r, core, glow, strength = 1) {
  const cx = c.w * x
  const cy = c.h * y
  return `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * 9)}" fill="${c.radial(cx, cy, r * 9, [
    [0, glow, 0.38 * strength],
    [0.4, glow, 0.12 * strength],
    [1, glow, 0],
  ])}"/>
  <circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * 3)}" fill="${c.radial(cx, cy, r * 3, [
    [0, glow, 0.55 * strength],
    [1, glow, 0],
  ])}"/>
  ${
    r
      ? `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="${c.radial(cx - r * 0.3, cy - r * 0.3, r * 1.4, [
          [0, '#ffffff'],
          [1, core],
        ])}" filter="url(#rim)"/>`
      : ''
  }`
}

/** A soft band of mist with no edges. */
function mist(c, y, height, color, opacity) {
  return `<rect x="${f1(-c.w * 0.2)}" y="${f1(c.h * y - (c.h * height) / 2)}" width="${f1(c.w * 1.4)}" height="${f1(c.h * height)}" rx="${f1((c.h * height) / 2)}" fill="${color}" opacity="${opacity}" filter="url(#haze)"/>`
}

function sky(c, stops) {
  return `<rect width="${c.w}" height="${c.h}" fill="${c.vgrad(0, c.h, stops)}"/>`
}

function stars(c, seed, n, maxY) {
  const r = rng(seed)
  let s = ''
  for (let i = 0; i < n; i++)
    s += `<circle cx="${f1(r() * c.w)}" cy="${f1(r() * c.h * maxY)}" r="${(0.6 + r() * 1.1).toFixed(2)}" fill="#fff" opacity="${(0.15 + r() * 0.5).toFixed(2)}"/>`
  return s
}

/** Pines as smooth rounded cones along a ridge, shaded toward the light. */
function pines(c, f, seed, size, count, { lit, shade, lightX = 0.6, span = [0, 1] }) {
  const r = rng(seed)
  const fill = c.hgrad(0, c.w, [
    [0, shade],
    [lightX, lit],
    [1, shade],
  ])
  let d = ''
  for (let i = 0; i < count; i++) {
    const x = c.w * (span[0] + r() * (span[1] - span[0]))
    const s = c.h * size * (0.6 + r() * 0.8)
    const y = f(x) + s * 0.2
    const half = s * 0.3
    const top = y - s * 1.7
    d += `M${f1(x - half)},${f1(y)} C${f1(x - half * 0.9)},${f1(y - s * 0.6)} ${f1(x - half * 0.25)},${f1(top + s * 0.35)} ${f1(x)},${f1(top)} C${f1(x + half * 0.25)},${f1(top + s * 0.35)} ${f1(x + half * 0.9)},${f1(y - s * 0.6)} ${f1(x + half)},${f1(y)} Z `
  }
  return `<path d="${d}" fill="${fill}"/>`
}

/** Towers with rounded tops, glass-shaded toward the light, a few lit windows. */
function towers(
  c,
  seed,
  base,
  { height, minW, maxW, body, edge, lightX = 0.6, windows = 0, windowColor = '#ffd38a', opacity = 1, round = 0.35 },
) {
  const r = rng(seed)
  let x = -c.w * 0.04
  let out = ''
  let win = ''
  const yb = c.h * base
  while (x < c.w * 1.04) {
    const bw = c.w * (minW + r() * (maxW - minW))
    const bh = c.h * height * (0.35 + r() * 0.8)
    const top = yb - bh
    const rad = Math.min(bw * round, bw / 2)
    const toward = x + bw / 2 < c.w * lightX
    const fill = c.hgrad(
      x,
      x + bw,
      toward
        ? [
            [0, body],
            [1, edge],
          ]
        : [
            [0, edge],
            [1, body],
          ],
    )
    out += `<path d="M${f1(x)},${f1(c.h)} L${f1(x)},${f1(top + rad)} Q${f1(x)},${f1(top)} ${f1(x + rad)},${f1(top)} L${f1(x + bw - rad)},${f1(top)} Q${f1(x + bw)},${f1(top)} ${f1(x + bw)},${f1(top + rad)} L${f1(x + bw)},${f1(c.h)} Z" fill="${fill}" opacity="${opacity}"/>`
    if (windows) {
      const cell = c.h * 0.008
      const cols = Math.max(1, Math.floor((bw - cell * 2) / (cell * 2.6)))
      const rows = Math.floor((bh - cell * 3) / (cell * 3))
      for (let cx = 0; cx < cols; cx++)
        for (let ry = 0; ry < rows; ry++)
          if (r() < windows)
            win += `<rect x="${f1(x + cell * 1.4 + cx * cell * 2.6)}" y="${f1(top + rad + cell + ry * cell * 3)}" width="${f1(cell)}" height="${f1(cell * 1.4)}" rx="${f1(cell * 0.4)}" opacity="${(0.45 + r() * 0.55).toFixed(2)}"/>`
    }
    x += bw + c.w * 0.006
  }
  return `${out}<g fill="${windowColor}">${win}</g><g fill="${windowColor}" filter="url(#soft)" opacity="0.6">${win}</g>`
}

/** Still water: a gradient, the light lying on it as a soft, faint glow that fades quickly, a hairline at the
 * shore. Kept quiet on purpose: the light in the sky is the one bright thing. */
function water(c, y, { top, foot, glow, glowX = 0.6, glowWidth = 0.12, line = '#ffffff' }) {
  const y0 = c.h * y
  const gx = c.w * glowX
  const depth = c.h - y0
  return `<rect x="0" y="${f1(y0)}" width="${c.w}" height="${f1(depth)}" fill="${c.vgrad(y0, c.h, [
    [0, top],
    [1, foot],
  ])}"/>
  ${
    glow
      ? `<ellipse cx="${f1(gx)}" cy="${f1(y0)}" rx="${f1(c.w * glowWidth * 1.6)}" ry="${f1(depth * 0.1)}" fill="${glow}" opacity="0.14" filter="url(#haze)"/>
  <rect x="${f1(gx - c.w * glowWidth * 0.3)}" y="${f1(y0)}" width="${f1(c.w * glowWidth * 0.6)}" height="${f1(depth * 0.42)}" rx="${f1(c.w * glowWidth * 0.3)}" fill="${c.vgrad(
    y0,
    y0 + depth * 0.42,
    [
      [0, glow, 0.28],
      [0.5, glow, 0.08],
      [1, glow, 0],
    ],
  )}" filter="url(#haze)"/>`
      : ''
  }
  <rect x="0" y="${f1(y0)}" width="${c.w}" height="1.5" fill="${line}" opacity="0.18"/>`
}

/** Lights repeated on still water: soft vertical streaks, brightest at the shore. */
function streaks(c, y, seed, n, color, at) {
  const r = rng(seed)
  const y0 = c.h * y
  let s = ''
  for (let i = 0; i < n; i++) {
    const x = at !== undefined ? c.w * (at + (r() - 0.5) * 0.06) : r() * c.w
    const len = (c.h - y0) * (0.06 + r() * 0.2)
    const wid = 1.5 + r() * 2.5
    s += `<rect x="${f1(x)}" y="${f1(y0 + 3)}" width="${f1(wid)}" height="${f1(len)}" rx="${f1(wid / 2)}" fill="${c.vgrad(
      y0,
      y0 + len,
      [
        [0, color, 0.55],
        [1, color, 0],
      ],
    )}"/>`
  }
  return `<g filter="url(#rim)">${s}</g><g filter="url(#soft)" opacity="0.6">${s}</g>`
}

/** A small cabin with rounded roof edges, a lit window and its glow. */
function cabin(c, x, y, s, { wall, roof, glow, snow }) {
  const X = c.w * x
  const Y = c.h * y
  const glowR = 90 * s
  return `<circle cx="${f1(X)}" cy="${f1(Y - 20 * s)}" r="${f1(glowR)}" fill="${c.radial(X, Y - 20 * s, glowR, [
    [0, glow, 0.45],
    [1, glow, 0],
  ])}"/>
  <g transform="translate(${f1(X)},${f1(Y)}) scale(${s})">
    <rect x="-34" y="-30" width="68" height="30" rx="4" fill="${wall}"/>
    <path d="M-44,-26 Q-44,-30 -40,-33 L-4,-60 Q0,-63 4,-60 L40,-33 Q44,-30 44,-26 Z" fill="${roof}"/>
    ${snow ? `<path d="M-46,-27 Q-46,-33 -40,-37 L-4,-64 Q0,-67 4,-64 L40,-37 Q46,-33 46,-27 Q30,-31 0,-52 Q-30,-31 -46,-27 Z" fill="${snow}"/>` : ''}
    <rect x="-6" y="-22" width="16" height="12" rx="2.5" fill="${glow}"/>
    <rect x="-6" y="-22" width="16" height="12" rx="2.5" fill="${glow}" filter="url(#soft)"/>
    <rect x="-26" y="-20" width="11" height="20" rx="2" fill="${glow}" opacity="0.6"/>
  </g>`
}

// ---------- Scenes ----------

const cityNight = (c) =>
  svg(
    c,
    `${sky(c, [
      [0, '#070b1c'],
      [0.55, '#14204a'],
      [0.78, '#2a3a74'],
    ])}
  ${stars(c, 3, 60, 0.45)}
  ${light(c, 0.64, 0.14, 26, '#f6f1dc', '#a9c4ff', 0.9)}
  ${towers(c, 11, 0.72, { height: 0.42, minW: 0.12, maxW: 0.22, body: '#1d2b5c', edge: '#2f4590', windows: 0.05, opacity: 0.85, round: 0.12 })}
  ${towers(c, 17, 0.76, { height: 0.3, minW: 0.14, maxW: 0.26, body: '#101834', edge: '#22336a', windows: 0.14, round: 0.18 })}
  ${mist(c, 0.73, 0.05, '#5b78c9', 0.35)}
  ${water(c, 0.76, { top: '#1a2550', foot: '#070b1c' })}
  ${streaks(c, 0.76, 19, 26, '#ffd38a')}
  ${streaks(c, 0.76, 23, 4, '#c9d8ff', 0.64)}`,
  )

const desert = (c) => {
  // Dunes, each a smooth crest lit on the sun's side with a soft shade falling away from it.
  const dune = (base, amp, seed, peaks, top, foot, rimOpacity) => {
    const f = ridge(c, base, amp, seed, peaks)
    return layer(c, f, { top, foot, rim: '#fff4dc', rimOpacity, depth: 0.14 })
  }
  return svg(
    c,
    `${sky(c, [
      [0, '#4f86b8'],
      [0.35, '#9cc4d8'],
      [0.55, '#f2dcc0'],
      [0.62, '#f8e6cc'],
    ])}
  ${light(c, 0.66, 0.3, 24, '#fffaf0', '#fff0d0', 1)}
  ${mist(c, 0.56, 0.06, '#fff4e4', 0.5)}
  ${dune(0.58, 0.02, 171, [[0.3, 0.05, 0.25]], '#e8c49a', '#d7a77a', 0.6)}
  ${dune(0.66, 0.025, 173, [[0.72, 0.06, 0.22]], '#dcae7e', '#c48d60', 0.55)}
  ${dune(0.75, 0.025, 177, [[0.2, 0.07, 0.24]], '#cf9a66', '#a86f48', 0.5)}
  ${dune(0.86, 0.02, 179, [[0.65, 0.06, 0.3]], '#b9784c', '#7e4a32', 0.45)}`,
  )
}

const aurora = (c) => {
  const far = ridge(c, 0.56, 0.02, 141, [
    [0.25, 0.1, 0.14],
    [0.7, 0.14, 0.12],
  ])
  const mid = ridge(c, 0.68, 0.02, 143)
  const near = ridge(c, 0.82, 0.015, 147)
  // Curtains of light: a band whose lower edge sways across the sky, made of fine vertical rays that fade upward.
  const curtain = (yLeft, yRight, amp, phase, height, colors, opacity, seed) => {
    const r = rng(seed)
    const pts = Array.from({ length: 9 }, (_, i) => {
      const x = -c.w * 0.1 + (c.w * 1.2 * i) / 8
      return [x, c.h * (yLeft + ((yRight - yLeft) * i) / 8 + amp * Math.sin(i * 0.85 + phase))]
    })
    const line = smoothThrough(pts)
    const back = smoothThrough(pts.map(([x, yy]) => [x, yy - c.h * height]).reverse()).replace(/^M/, 'L')
    const lo = Math.max(...pts.map((pt) => pt[1]))
    const hi = Math.min(...pts.map((pt) => pt[1])) - c.h * height
    const glow = c.vgrad(hi, lo, [
      [0, colors[0], 0],
      [0.7, colors[1], 0.5],
      [1, colors[2], 0.95],
    ])
    // A few wide, soft pillars give it the curtain's folds; everything is blurred, so no line shows.
    let pillars = ''
    for (let i = 0; i < 6; i++) {
      const x = c.w * (r() * 1.1 - 0.05)
      const wid = c.w * (0.05 + r() * 0.08)
      pillars += `<rect x="${f1(x)}" y="${f1(hi)}" width="${f1(wid)}" height="${f1(lo - hi)}" rx="${f1(wid / 2)}" fill="${glow}" opacity="${(0.35 + r() * 0.4).toFixed(2)}"/>`
    }
    return `<g opacity="${opacity}" filter="url(#haze)"><path d="${line} ${back} Z" fill="${glow}"/>${pillars}</g>
    <g opacity="${opacity * 0.45}" filter="url(#glide)"><path d="${line} ${back} Z" fill="${glow}"/></g>`
  }
  return svg(
    c,
    `${sky(c, [
      [0, '#050b1a'],
      [0.45, '#0c1e30'],
      [0.62, '#123a44'],
    ])}
  ${stars(c, 149, 80, 0.55)}
  ${curtain(0.22, 0.36, 0.02, 0.6, 0.14, ['#6a4cff', '#7a6cf0', '#a8b4ff'], 0.6, 161)}
  ${curtain(0.46, 0.3, 0.035, 1.8, 0.2, ['#2fd6a8', '#3ee6b4', '#c8fff0'], 0.9, 163)}
  ${curtain(0.5, 0.44, 0.02, 3.1, 0.1, ['#2fb7d6', '#48d8c8', '#e0fff8'], 0.55, 167)}
  ${mist(c, 0.55, 0.08, '#3ee6b4', 0.12)}
  ${layer(c, far, { top: '#2a4a5c', foot: '#16293a', rim: '#9effe0', rimOpacity: 0.18, opacity: 0.95 })}
  ${pines(c, mid, 151, 0.035, 34, { lit: '#163040', shade: '#0b1a26', lightX: 0.5 })}
  ${layer(c, mid, { top: '#13283a', foot: '#0b1824', rim: undefined })}
  ${pines(c, near, 153, 0.07, 8, { lit: '#0e2030', shade: '#060f18', lightX: 0.5, span: [0, 0.32] })}
  ${pines(c, near, 157, 0.07, 7, { lit: '#0e2030', shade: '#060f18', lightX: 0.5, span: [0.7, 1] })}
  ${layer(c, near, { top: '#0b1a26', foot: '#050c14', rim: undefined })}`,
  )
}

const sunriseCity = (c) =>
  svg(
    c,
    `${sky(c, [
      [0, '#5f7fc0'],
      [0.4, '#a9bfe6'],
      [0.62, '#f4d6b0'],
      [0.72, '#fbe7c6'],
    ])}
  ${light(c, 0.62, 0.6, 30, '#fffaf0', '#ffe0b0', 1)}
  ${towers(c, 43, 0.72, { height: 0.38, minW: 0.08, maxW: 0.14, body: '#9fb3dc', edge: '#d6e2f6', opacity: 0.7, round: 0.22 })}
  ${towers(c, 47, 0.8, { height: 0.24, minW: 0.12, maxW: 0.24, body: '#6f86b8', edge: '#a7bbe0', windows: 0.04, windowColor: '#fff2d6', round: 0.2 })}
  ${mist(c, 0.76, 0.06, '#ffffff', 0.4)}
  ${water(c, 0.8, { top: '#8aa0cc', foot: '#3c4f80', glow: '#ffe6c0', glowX: 0.62, glowWidth: 0.12 })}`,
  )

const cabinScene = (c) => {
  const far = ridge(c, 0.5, 0.03, 5, [
    [0.72, 0.14, 0.12],
    [0.3, 0.08, 0.15],
  ])
  const mid = ridge(c, 0.62, 0.02, 9)
  const near = ridge(c, 0.74, 0.015, 13)
  return svg(
    c,
    `${sky(c, [
      [0, '#3a3c7a'],
      [0.35, '#8a78b6'],
      [0.55, '#f2b39a'],
      [0.62, '#fbd2a6'],
    ])}
  ${light(c, 0.64, 0.5, 0, '#fff', '#ffcf9a', 1.1)}
  ${layer(c, far, { top: '#c2a6d6', foot: '#7d6ea8', rim: '#ffe1c4', rimOpacity: 0.7, opacity: 0.9 })}
  ${mist(c, 0.6, 0.06, '#f6d0c0', 0.4)}
  ${layer(c, mid, { top: '#6d6aa0', foot: '#4a4a7a', rim: '#f4c8b8', rimOpacity: 0.45 })}
  ${pines(c, mid, 61, 0.035, 26, { lit: '#5a5f92', shade: '#373b66', lightX: 0.64 })}
  ${layer(c, near, { top: '#3d4468', foot: '#232843', rim: '#c9a8c8', rimOpacity: 0.3 })}
  ${cabin(c, 0.34, 0.735, 1.05, { wall: '#2b2f4c', roof: '#1c1f36', glow: '#ffcc80' })}
  ${pines(c, near, 67, 0.05, 9, { lit: '#2c3356', shade: '#181c32', lightX: 0.64, span: [0.55, 1] })}`,
  )
}

const forest = (c) => {
  const far = ridge(c, 0.5, 0.02, 21)
  const mid = ridge(c, 0.6, 0.02, 25)
  const near = ridge(c, 0.82, 0.02, 29)
  const path = `M${f1(c.w * 0.46)},${f1(c.h * 0.6)} C${f1(c.w * 0.4)},${f1(c.h * 0.7)} ${f1(c.w * 0.62)},${f1(c.h * 0.78)} ${f1(c.w * 0.42)},${f1(c.h * 0.9)} C${f1(c.w * 0.3)},${f1(c.h * 0.97)} ${f1(c.w * 0.36)},${f1(c.h)} ${f1(c.w * 0.3)},${f1(c.h)} L${f1(c.w * 0.62)},${f1(c.h)} C${f1(c.w * 0.62)},${f1(c.h * 0.96)} ${f1(c.w * 0.58)},${f1(c.h * 0.92)} ${f1(c.w * 0.6)},${f1(c.h * 0.86)} C${f1(c.w * 0.64)},${f1(c.h * 0.76)} ${f1(c.w * 0.48)},${f1(c.h * 0.7)} ${f1(c.w * 0.5)},${f1(c.h * 0.6)} Z`
  return svg(
    c,
    `${sky(c, [
      [0, '#1f3e3a'],
      [0.3, '#5f8f7a'],
      [0.5, '#d6e6bf'],
    ])}
  ${light(c, 0.5, 0.4, 16, '#fffbe6', '#f6f0c0', 1.2)}
  ${layer(c, far, { top: '#8fb39a', foot: '#6a9480', rim: '#fbf6d6', rimOpacity: 0.6, opacity: 0.8 })}
  ${pines(c, far, 71, 0.03, 40, { lit: '#7ca58c', shade: '#5f8a74', lightX: 0.5 })}
  ${mist(c, 0.58, 0.05, '#f4f3d6', 0.4)}
  ${layer(c, mid, { top: '#4f7a64', foot: '#2f5444', rim: '#eaf0c8', rimOpacity: 0.4 })}
  ${pines(c, mid, 73, 0.06, 22, { lit: '#3f6b55', shade: '#24443a', lightX: 0.5 })}
  <path d="${path}" fill="${c.vgrad(c.h * 0.6, c.h, [
    [0, '#f2f2d2'],
    [1, '#9fbfa6'],
  ])}" opacity="0.85"/>
  ${pines(c, near, 79, 0.11, 6, { lit: '#24443a', shade: '#142a24', lightX: 0.5, span: [0, 0.3] })}
  ${pines(c, near, 83, 0.11, 6, { lit: '#24443a', shade: '#142a24', lightX: 0.5, span: [0.72, 1] })}
  ${layer(c, ridge(c, 0.95, 0.015, 89), { top: '#183027', foot: '#0f1f1a', rim: '#cfe0b8', rimOpacity: 0.2 })}`,
  )
}

const mistyPines = (c) => {
  const rows = [0.42, 0.52, 0.62, 0.74, 0.88]
  const tones = [
    ['#b9c6bf', '#a3b2ab'],
    ['#93a69c', '#7e9388'],
    ['#6c8478', '#566e63'],
    ['#465e53', '#33483f'],
    ['#26382f', '#18261f'],
  ]
  let body = sky(c, [
    [0, '#8f9d98'],
    [0.4, '#c6cfc9'],
    [0.6, '#dde2dc'],
  ])
  body += light(c, 0.6, 0.2, 0, '#fff', '#ffffff', 0.9)
  rows.forEach((y, i) => {
    const f = ridge(c, y, 0.015, 100 + i * 7)
    body += layer(c, f, {
      top: tones[i][0],
      foot: tones[i][1],
      rim: '#ffffff',
      rimOpacity: 0.25 - i * 0.04,
      opacity: 0.95,
    })
    body += pines(c, f, 200 + i * 11, 0.025 + i * 0.014, 30 - i * 4, {
      lit: tones[i][0],
      shade: tones[i][1],
      lightX: 0.6,
    })
    body += mist(c, y + 0.02, 0.05, '#eef1ec', 0.5 - i * 0.06)
  })
  return svg(c, body)
}

const moonBeach = (c) => {
  const dune = ridge(c, 0.86, 0.03, 51, [[0.2, 0.05, 0.25]])
  return svg(
    c,
    `${sky(c, [
      [0, '#070d22'],
      [0.45, '#162a5a'],
      [0.6, '#2a4686'],
    ])}
  ${stars(c, 5, 70, 0.5)}
  ${light(c, 0.62, 0.24, 30, '#fbf6e2', '#b9cdff', 1)}
  ${water(c, 0.6, { top: '#22407a', foot: '#0b1838', glow: '#dfe8ff', glowX: 0.62, glowWidth: 0.1, line: '#cfe0ff' })}
  ${Array.from({ length: 5 }, (_, i) => `<path d="M${f1(-20)},${f1(c.h * (0.8 + i * 0.012))} Q${f1(c.w / 2)},${f1(c.h * (0.79 + i * 0.012))} ${f1(c.w + 20)},${f1(c.h * (0.8 + i * 0.012))}" stroke="#cfe0ff" stroke-width="1.4" fill="none" opacity="${(0.18 - i * 0.03).toFixed(2)}"/>`).join('')}
  ${layer(c, dune, { top: '#b9b0a0', foot: '#5e5a62', rim: '#e8eeff', rimOpacity: 0.5, depth: 0.12 })}`,
  )
}

const sunsetBeach = (c) => {
  const dune = ridge(c, 0.86, 0.025, 57, [[0.25, 0.05, 0.3]])
  const grass = rng(91)
  let blades = ''
  for (let i = 0; i < 26; i++) {
    const x = c.w * (0.02 + grass() * 0.45)
    const y = dune(x) + 4
    const len = c.h * (0.03 + grass() * 0.04)
    const lean = (grass() - 0.4) * len * 0.6
    blades += `M${f1(x)},${f1(y)} Q${f1(x + lean * 0.3)},${f1(y - len * 0.6)} ${f1(x + lean)},${f1(y - len)} `
  }
  return svg(
    c,
    `${sky(c, [
      [0, '#2c1d4a'],
      [0.3, '#7d3f75'],
      [0.55, '#ea8d5c'],
      [0.62, '#f8c07a'],
    ])}
  ${light(c, 0.64, 0.62, 30, '#fff3d4', '#ffb46a', 1.2)}
  ${water(c, 0.62, { top: '#c9705c', foot: '#3a1f3e', glow: '#ffc07a', glowX: 0.64, glowWidth: 0.12, line: '#ffe0b8' })}
  ${layer(c, dune, { top: '#e1a77a', foot: '#7a4a4a', rim: '#ffe2bd', rimOpacity: 0.6, depth: 0.12 })}
  <path d="${blades}" stroke="#5a3242" stroke-width="2" fill="none" stroke-linecap="round" opacity="0.8"/>`,
  )
}

const winterFire = (c) => {
  const peak = ridge(c, 0.52, 0.02, 63, [
    [0.62, 0.17, 0.16],
    [0.28, 0.09, 0.18],
  ])
  const hill = ridge(c, 0.64, 0.02, 67)
  const ground = ridge(c, 0.74, 0.015, 69)
  return svg(
    c,
    `${sky(c, [
      [0, '#080d22'],
      [0.4, '#16244c'],
      [0.6, '#2c3f72'],
    ])}
  ${stars(c, 7, 70, 0.4)}
  ${light(c, 0.64, 0.1, 20, '#f8f4e4', '#b9cdff', 0.9)}
  ${layer(c, peak, { top: '#dce6fa', foot: '#7c90bf', rim: '#ffffff', rimOpacity: 0.8, opacity: 0.95, depth: 0.3 })}
  ${pines(c, hill, 81, 0.035, 34, { lit: '#2a3f6a', shade: '#16233f', lightX: 0.64 })}
  ${layer(c, hill, { top: '#c6d3ee', foot: '#8ea0c8', rim: '#ffffff', rimOpacity: 0.5 })}
  ${cabin(c, 0.42, 0.705, 1.05, { wall: '#3a2a2a', roof: '#2a2030', glow: '#ffbe6a', snow: '#f2f6ff' })}
  ${pines(c, ground, 87, 0.05, 10, { lit: '#22355c', shade: '#121d36', lightX: 0.64, span: [0, 0.3] })}
  ${pines(c, ground, 89, 0.05, 8, { lit: '#22355c', shade: '#121d36', lightX: 0.64, span: [0.62, 1] })}
  ${layer(c, ground, { top: '#eef3ff', foot: '#b5c3e2', rim: '#ffffff', rimOpacity: 0.6 })}
  <ellipse cx="${f1(c.w * 0.42)}" cy="${f1(c.h * 0.77)}" rx="${f1(c.w * 0.2)}" ry="${f1(c.h * 0.03)}" fill="#ffbe6a" opacity="0.25" filter="url(#haze)"/>`,
  )
}

const reef = (c) => {
  const r = rng(97)
  let rays = ''
  for (let i = 0; i < 7; i++) {
    const x = c.w * (0.05 + i * 0.15 + r() * 0.05)
    const wid = c.w * (0.04 + r() * 0.06)
    rays += `<path d="M${f1(x)},0 L${f1(x + wid)},0 L${f1(x + wid * 2.4 + c.w * 0.1)},${f1(c.h * 0.8)} L${f1(x + c.w * 0.1)},${f1(c.h * 0.8)} Z" fill="${c.vgrad(
      0,
      c.h * 0.8,
      [
        [0, '#ffffff', 0.22],
        [1, '#ffffff', 0],
      ],
    )}"/>`
  }
  let fish = ''
  for (let i = 0; i < 14; i++) {
    const x = c.w * (0.25 + r() * 0.55)
    const y = c.h * (0.28 + r() * 0.22)
    const s = 5 + r() * 4
    fish += `<path d="M${f1(x)},${f1(y)} q${f1(s)},${f1(-s * 0.7)} ${f1(s * 2.2)},0 q${f1(-s * 1.2)},${f1(s * 0.7)} ${f1(-s * 2.2)},0 Z M${f1(x + s * 2.1)},${f1(y)} l${f1(s * 0.8)},${f1(-s * 0.5)} l0,${f1(s)} Z"/>`
  }
  const coral = (x, y, s, col, seed) => {
    const q = rng(seed)
    let d = ''
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (q() - 0.5) * 1.6
      const len = s * (0.6 + q() * 0.6)
      const ex = x + Math.cos(a) * len
      const ey = y + Math.sin(a) * len
      d += `M${f1(x)},${f1(y)} Q${f1(x + (ex - x) * 0.2)},${f1(y + (ey - y) * 0.6)} ${f1(ex)},${f1(ey)} `
    }
    return `<path d="${d}" stroke="${col}" stroke-width="${f1(s * 0.11)}" stroke-linecap="round" fill="none"/>`
  }
  const floor = ridge(c, 0.88, 0.02, 99)
  return svg(
    c,
    `${sky(c, [
      [0, '#5fd0d0'],
      [0.35, '#1f8a99'],
      [0.75, '#0e4a62'],
      [1, '#062a3c'],
    ])}
  ${rays}
  <g fill="#bfeff0" opacity="0.7">${fish}</g>
  ${layer(c, floor, { top: '#2a6a74', foot: '#0d3444', rim: '#a8f0f0', rimOpacity: 0.3, depth: 0.12 })}
  ${coral(c.w * 0.25, c.h * 0.9, c.h * 0.1, '#f08a6a', 3)}
  ${coral(c.w * 0.72, c.h * 0.89, c.h * 0.12, '#f4a07a', 5)}
  ${coral(c.w * 0.5, c.h * 0.92, c.h * 0.07, '#5fc6c0', 7)}
  <ellipse cx="${f1(c.w * 0.1)}" cy="${f1(c.h * 0.93)}" rx="${f1(c.w * 0.09)}" ry="${f1(c.h * 0.03)}" fill="${c.vgrad(
    c.h * 0.9,
    c.h * 0.96,
    [
      [0, '#e48aa0'],
      [1, '#9a4a6a'],
    ],
  )}"/>
  <ellipse cx="${f1(c.w * 0.9)}" cy="${f1(c.h * 0.94)}" rx="${f1(c.w * 0.1)}" ry="${f1(c.h * 0.03)}" fill="${c.vgrad(
    c.h * 0.91,
    c.h * 0.97,
    [
      [0, '#c86f8f'],
      [1, '#7a3a5a'],
    ],
  )}"/>`,
  )
}

/** The default: the lake at the blue hour with mountains and pines, as the reading view shows it. */
const lake = (c) => {
  const far = ridge(c, 0.5, 0.03, 111, [
    [0.4, 0.12, 0.14],
    [0.8, 0.08, 0.12],
  ])
  const mid = ridge(c, 0.6, 0.02, 113)
  return svg(
    c,
    `${sky(c, [
      [0, '#081428'],
      [0.35, '#1d3a72'],
      [0.55, '#5f86c4'],
      [0.62, '#a9c4ea'],
    ])}
  ${light(c, 0.62, 0.44, 22, '#f4f8ff', '#cfe0ff', 1.1)}
  ${layer(c, far, { top: '#4f6fa8', foot: '#2f4a80', rim: '#e2ecff', rimOpacity: 0.6, opacity: 0.9 })}
  ${mist(c, 0.6, 0.05, '#c8daf6', 0.35)}
  ${layer(c, mid, { top: '#24406e', foot: '#152a4e', rim: '#d6e4ff', rimOpacity: 0.35 })}
  ${pines(c, mid, 117, 0.035, 34, { lit: '#1e3a66', shade: '#0f2140', lightX: 0.64 })}
  ${water(c, 0.66, { top: '#3f639e', foot: '#08142c', glow: '#dbe8ff', glowX: 0.62, glowWidth: 0.14, line: '#e2ecff' })}`,
  )
}

const FILES = [
  ['noesis-sidebar.webp', lake, 512, 1280],
  ['scenes/city-night-tall.webp', cityNight, 560, 1120],
  ['scenes/cabin-tall.webp', cabinScene, 560, 1120],
  ['scenes/winter-fire-tall.webp', winterFire, 560, 1120],
  ['scenes/desert-tall.webp', desert, 560, 1120],
  ['scenes/reef-tall.webp', reef, 560, 1120],
  ['scenes/moon-beach-tall.webp', moonBeach, 560, 1120],
  ['scenes/aurora-tall.webp', aurora, 560, 1120],
  ['scenes/misty-pines-tall.webp', mistyPines, 560, 1120],
  ['scenes/sunset-beach-tall.webp', sunsetBeach, 560, 1120],
  ['scenes/sunrise-city-tall.webp', sunriseCity, 560, 1120],
  ['scenes/forest-tall.webp', forest, 560, 1120],
]

const only = process.argv[2]
const out = process.env.OUT ?? pub
const { chromium } = await import('playwright').catch(() => import('/opt/node-tools/node_modules/playwright/index.mjs'))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/opt/pw-browsers/chromium' })
const page = await browser.newPage({ deviceScaleFactor: 2 })
const tmp = mkdtempSync(join(tmpdir(), 'noesis-fluent-'))
for (const [file, draw, w, h] of FILES) {
  if (only && !file.includes(only)) continue
  await page.setViewportSize({ width: w, height: h })
  await page.setContent(`<html><body style="margin:0">${draw(canvas(w, h))}</body></html>`)
  const png = join(tmp, 'x.png')
  await page.screenshot({ path: png })
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    png,
    '-vf',
    `scale=${w}:${h}:flags=lanczos`,
    '-quality',
    '86',
    join(out, file),
  ])
  console.log('drawn', file)
}
rmSync(tmp, { recursive: true, force: true })
await browser.close()
