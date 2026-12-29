import { observeSelection, sameSelectionPosition, selectionPosition, type SelectionPosition } from './selectionGeometry'

// ProairetOS companion selection lines: only exclusive selection groups get a shared marker.
const CHOICE = ':scope > button[aria-selected="true"], :scope > button[aria-checked="true"], :scope > button[aria-pressed="true"], :scope > button[aria-current="page"]'
const GROUPS = [
  ['.settings-menu', ':scope > button[aria-current="page"]'],
  ['.auth-tabs', ':scope > .auth-tab-active'],
  ['.reader-chapter-list', 'button.reader-chapter-active'],
  ['.brain-page-list ul', ':scope > li > button.brain-page-item-active'],
  ['.book-list', ':scope > li > button.book-row-main[aria-pressed="true"]'],
  ['.book-grid', ':scope > .book-card-wrap > button.book-card[aria-pressed="true"]'],
  ['.note-versions ul', ':scope > li > button[aria-pressed="true"]'],
  ['.path-tiles', ':scope > .path-tile-active'],
  ['.shelf-menu-list', ':scope > li[aria-selected="true"] > button'],
  ['.reader-ambient-pop:not(.reader-controls-pop)', ':scope > button.reader-ambient-on'],
  ['.image-picker-options', CHOICE],
  ['.daily-often', CHOICE],
  ['.brain-page-colors', CHOICE],
  ['.reader-pick-colors', CHOICE],
  ['.brain-tag-chips', CHOICE],
  ['.pick-filter', CHOICE],
  ['.hole-tabs', CHOICE],
  ['[data-nx-selection-group]', CHOICE],
  ['[role="tablist"]', CHOICE],
  ['[role="radiogroup"]:not(.finish-stars)', CHOICE],
] as const

const GROUP_SELECTOR = GROUPS.map(([selector]) => selector).join(', ')

export function selectedChoice(group: HTMLElement): HTMLElement | undefined {
  const rule = GROUPS.find(([selector]) => group.matches(selector))?.[1]
  if (!rule) return undefined
  const selected = [...group.querySelectorAll<HTMLElement>(rule)]
    .filter(item => !item.closest('[hidden], [inert]'))
  // More than one active item is not a single-selection group.
  if (selected.length !== 1) return undefined
  return selected[0]
}

export function indicatorGeometry(position: SelectionPosition) {
  const width = Math.min(24, position.width * .6)
  return { left: position.left + (position.width - width) / 2, top: position.top + position.height - 4, width, height: 2 }
}

function bindGroup(group: HTMLElement): () => void {
  // Keep existing absolute/sticky positioning (notably the reader's popovers).
  if (getComputedStyle(group).position === 'static' || !getComputedStyle(group).position) group.setAttribute('data-nx-selection-anchor', '')
  let previous: SelectionPosition | null = null
  let item: HTMLElement | undefined
  const measure = () => {
    const selected = selectedChoice(group)
    const position = selected ? selectionPosition(group, selected) : null
    if (!position) {
      group.removeAttribute('data-nx-selection-state')
      item?.removeAttribute('data-nx-selection-item')
      item = undefined
      previous = null
      return
    }
    const changed = selected !== item
    if (!changed && sameSelectionPosition(previous, position)) return
    item?.removeAttribute('data-nx-selection-item')
    selected?.setAttribute('data-nx-selection-item', '')
    group.setAttribute('data-nx-selection-state', changed && previous ? 'moving' : 'still')
    const rect = indicatorGeometry(position)
    for (const [key, value] of Object.entries(rect)) group.style.setProperty('--nx-selection-' + key, value + 'px')
    previous = position
    item = selected
  }
  const stop = observeSelection(group, measure)
  measure()
  return () => {
    stop()
    item?.removeAttribute('data-nx-selection-item')
    group.removeAttribute('data-nx-selection-state')
    group.removeAttribute('data-nx-selection-anchor')
    for (const key of ['left', 'top', 'width', 'height']) group.style.removeProperty('--nx-selection-' + key)
  }
}

/** Shared by Noesis and standalone Notes. React owns the selection; this only paints the moving line. */
export function startSelectionIndicators(root: HTMLElement = document.body): () => void {
  const groups = new Map<HTMLElement, () => void>()
  let frame = 0
  const reconcile = () => {
    frame = 0
    for (const group of root.querySelectorAll<HTMLElement>(GROUP_SELECTOR)) {
      if (!groups.has(group)) groups.set(group, bindGroup(group))
    }
    for (const [group, stop] of groups) {
      if (root.contains(group) && group.matches(GROUP_SELECTOR)) continue
      stop()
      groups.delete(group)
    }
  }
  const observer = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(reconcile)
  })
  observer.observe(root, { childList: true, subtree: true })
  reconcile()
  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    for (const stop of groups.values()) stop()
    groups.clear()
  }
}
