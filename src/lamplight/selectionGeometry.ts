// Selection geometry ported from ProairetOS Lamplight's selectionGeometry.
export type SelectionPosition = { left: number; top: number; width: number; height: number }

export function visibleSelection(parent: HTMLElement, selector: string): HTMLElement | undefined {
  return Array.from(parent.querySelectorAll<HTMLElement>(selector)).find(item => {
    if (item.closest('[hidden], [inert]')) return false
    const box = item.getBoundingClientRect()
    return box.width > 0 && box.height > 0
  })
}

/** Measure relative to the group's padding box, including scrolling and window scale. */
export function selectionPosition(parent: HTMLElement, selected: Element): SelectionPosition | null {
  const bounds = parent.getBoundingClientRect()
  const item = selected.getBoundingClientRect()
  if (!item.width || !item.height || !bounds.width || !bounds.height) return null
  const xScale = parent.offsetWidth ? bounds.width / parent.offsetWidth : 1
  const yScale = parent.offsetHeight ? bounds.height / parent.offsetHeight : 1
  return {
    left: (item.left - bounds.left) / xScale + parent.scrollLeft - parent.clientLeft,
    top: (item.top - bounds.top) / yScale + parent.scrollTop - parent.clientTop,
    width: item.width / xScale,
    height: item.height / yScale,
  }
}

export function sameSelectionPosition(previous: SelectionPosition | null, next: SelectionPosition | null): boolean {
  return previous === next || Boolean(previous && next &&
    Math.abs(previous.left - next.left) < .25 && Math.abs(previous.top - next.top) < .25 &&
    Math.abs(previous.width - next.width) < .25 && Math.abs(previous.height - next.height) < .25)
}

const attributes = ['aria-current', 'aria-selected', 'aria-checked', 'aria-pressed', 'aria-expanded', 'class', 'dir', 'hidden', 'inert', 'open']

/** Observe each group, coalescing DOM/size changes. Layout corrections do not cause a selection transition. */
export function observeSelection(parent: HTMLElement, measure: () => void): () => void {
  let frame = 0
  let watching = true
  let itemsChanged = true
  const update = () => {
    frame = 0
    if (itemsChanged) {
      itemsChanged = false
      resize?.disconnect()
      resize?.observe(parent)
      for (const item of parent.querySelectorAll('button, a, [role="option"]')) resize?.observe(item)
    }
    measure()
  }
  const schedule = () => { if (watching && !frame) frame = requestAnimationFrame(update) }
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
  const mutation = new MutationObserver(records => {
    if (records.some(record => record.type === 'childList')) itemsChanged = true
    schedule()
  })
  mutation.observe(parent, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes })
  window.addEventListener('resize', schedule)
  document.fonts?.addEventListener?.('loadingdone', schedule)
  void document.fonts?.ready.then(schedule, () => undefined)
  schedule()
  return () => {
    watching = false
    cancelAnimationFrame(frame)
    resize?.disconnect()
    mutation.disconnect()
    window.removeEventListener('resize', schedule)
    document.fonts?.removeEventListener?.('loadingdone', schedule)
  }
}
