// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { indicatorGeometry, selectedChoice } from '../lamplight/selection'
import { selectionPosition, sameSelectionPosition } from '../lamplight/selectionGeometry'

describe('Lamplight selection motion', () => {
  it('measures wrapped choices in both axes, including scroll and scale', () => {
    const group = document.createElement('div')
    const item = document.createElement('button')
    group.append(item)
    Object.defineProperties(group, {
      offsetWidth: { value: 200 },
      offsetHeight: { value: 100 },
      scrollLeft: { value: 8 },
      scrollTop: { value: 12 },
      clientLeft: { value: 1 },
      clientTop: { value: 2 },
    })
    group.getBoundingClientRect = () => new DOMRect(10, 20, 400, 200)
    item.getBoundingClientRect = () => new DOMRect(50, 100, 100, 60)
    const position = selectionPosition(group, item)
    expect(position).toEqual({ left: 27, top: 50, width: 50, height: 30 })
    expect(indicatorGeometry(position!)).toEqual({ left: 40, top: 76, width: 24, height: 2 })
    expect(sameSelectionPosition(position, { ...position!, left: 27.1 })).toBe(true)
  })
  it('uses one selected radio or tab and ignores independent multi-selections', () => {
    const group = document.createElement('div')
    group.setAttribute('role', 'radiogroup')
    group.innerHTML = '<button aria-checked="true">One</button><button aria-checked="false">Two</button>'
    expect(selectedChoice(group)?.textContent).toBe('One')
    group.lastElementChild?.setAttribute('aria-checked', 'true')
    expect(selectedChoice(group)).toBeUndefined()
    group.classList.add('finish-stars')
    group.firstElementChild?.setAttribute('aria-checked', 'false')
    expect(selectedChoice(group)).toBeUndefined()
  })
})
