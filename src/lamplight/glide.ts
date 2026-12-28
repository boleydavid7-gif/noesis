import { useEffect, useLayoutEffect, type RefObject } from 'react'
import { observeSelection, selectionPosition, sameSelectionPosition, visibleSelection, type SelectionPosition } from './selectionGeometry'
import { useRef } from 'react'

/*
 * Noesis's motion between places, the premium cut of Lamplight 1.3.
 *
 * One light marks where you are, in the dock and in the sidebar, and it travels: when the place changes it slides
 * to the new one on a lively spring instead of jumping (`useGlide`). Pages slide in the direction of travel
 * (`pageDirection`, read by `moveTo`). On phones the top bar is clear over the page and takes its mica once the page
 * scrolls, its large title settling into the bar; the dock steps aside while reading down and comes back on the way
 * up (`useScrollBars`). A scroll frame reads only the scroll position.
 */

/** Places a `.nx-glide` light under the host's current item, and moves it whenever `key` or the host's size changes. */
export function useGlide(host: RefObject<HTMLElement | null>, active: string, key: unknown): void {
  const previous = useRef<{ item?: HTMLElement; position: SelectionPosition | null }>({ position: null })
  const measure = useRef<(() => void) | null>(null)
  useLayoutEffect(() => {
    const element = host.current
    if (!element) return
    previous.current = { position: null }
    const place = () => {
      const on = visibleSelection(element, active)
      const position = on ? selectionPosition(element, on) : null
      const last = previous.current
      if (!position) {
        element.style.setProperty('--glide-on', '0')
        element.classList.remove('nx-glide-ready')
        previous.current = { position: null }
        return
      }
      if (on === last.item && sameSelectionPosition(last.position, position)) return
      element.classList.toggle('nx-glide-ready', Boolean(last.position) && on !== last.item)
      for (const [name, value] of Object.entries({ x: position.left, y: position.top, w: position.width, h: position.height })) {
        element.style.setProperty('--glide-' + name, value + 'px')
      }
      element.style.setProperty('--glide-on', '1')
      previous.current = { item: on, position }
    }
    measure.current = place
    place()
    const stop = observeSelection(element, place)
    return () => { measure.current = null; stop() }
  }, [host, active])
  useLayoutEffect(() => { measure.current?.() }, [key])
}

/** The order of places, so a page can slide in from the side it lies on. */
const ORDER = ['Home', 'My Library', 'Read', 'Notes', 'Review', 'Learning Paths', 'Explore', 'Settings']

export type Direction = 'forward' | 'back'

export function pageDirection(from: string, to: string): Direction | undefined {
  const a = ORDER.indexOf(from)
  const b = ORDER.indexOf(to)
  if (a < 0 || b < 0 || a === b) return undefined
  return b > a ? 'forward' : 'back'
}

const PHONE = '(max-width: 900px)'

/** The top bar takes its mica over this much scroll, a little at a time, so it grows in instead of switching on. */
export const BAR_FADE_PX = 56

/** `#rgb`, `#rrggbb` or `rgb(r, g, b)` as three numbers; anything else is left alone. */
export function parseColor(value: string): [number, number, number] | undefined {
  const text = value.trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text)
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
  }
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(text)
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : undefined
}

/** A color between two others, as `#rrggbb`: the browser's own bar takes it, so the status area blends with the page. */
export function mixColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const part = (i: number) =>
    Math.round(a[i] + (b[i] - a[i]) * Math.min(1, Math.max(0, t)))
      .toString(16)
      .padStart(2, '0')
  return `#${part(0)}${part(1)}${part(2)}`
}

/** 0 at the top of the page, 1 once it has scrolled `BAR_FADE_PX`; eased so the start is gentle. */
export function barProgress(y: number): number {
  const t = Math.min(1, Math.max(0, y / BAR_FADE_PX))
  return t * t * (3 - 2 * t)
}

/** Phone bars that answer the scroll: the top bar's mica and settled title, and the dock stepping aside. */
export function useScrollBars(): void {
  useEffect(() => {
    const root = document.documentElement
    const phone = window.matchMedia?.(PHONE)
    let frame = 0
    let lastY = window.scrollY
    let tucked = false
    let shown = -1
    const update = () => {
      frame = 0
      const y = window.scrollY
      const room = document.documentElement.scrollHeight - window.innerHeight
      root.classList.toggle('nx-scrolled', y > 24)
      // Written on the bar itself, and only when it changed enough to see: on the root it would restyle the whole page.
      const progress = Math.round(barProgress(y) * 50) / 50
      if (progress !== shown) {
        const bar = document.querySelector<HTMLElement>('.topbar')
        if (bar) {
          bar.style.setProperty('--nx-bar', String(progress))
          shown = progress
          // The strip behind the status area is the browser's own: it takes the page's color at the top and the bar's once scrolled.
          const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
          const page = parseColor(getComputedStyle(document.body).backgroundColor)
          const mica = parseColor(getComputedStyle(root).getPropertyValue('--ll-mica')) ?? page
          if (meta && page && mica) meta.content = mixColor(page, mica, progress)
        }
      }
      if (!phone?.matches || y < 80 || y > room - 40) tucked = false
      else if (y - lastY > 8) tucked = true
      else if (lastY - y > 8) tucked = false
      if (Math.abs(y - lastY) > 8 || y < 80) lastY = y
      root.classList.toggle('nx-tucked', tucked)
    }
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    window.addEventListener('scroll', soon, { passive: true })
    window.addEventListener('resize', soon)
    update()
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', soon)
      window.removeEventListener('resize', soon)
      root.classList.remove('nx-scrolled', 'nx-tucked')
      document.querySelector<HTMLElement>('.topbar')?.style.removeProperty('--nx-bar')
      const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      if (meta) meta.content = '#060d14'
    }
  }, [])
}
