// The one menu in Noesis: beside its button or the pointer on a wide screen, a sheet from the bottom on a phone.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, MoreHorizontal } from 'lucide-react'
import { leave } from './lib/device'

export type MenuItem =
  | 'line'
  | {
      label: string
      detail?: string
      icon?: ReactNode
      run?: () => void
      href?: string
      /** Given for a choice: true for the one that is on. */
      checked?: boolean
      disabled?: boolean
      danger?: boolean
    }
  | { heading: string }

export type MenuPlace = { x: number; y: number; right?: number; top?: number }

export function Menu({
  title,
  items,
  place,
  onClose,
}: {
  title: string
  items: MenuItem[]
  place: MenuPlace
  onClose: () => void
}) {
  const box = useRef<HTMLDivElement | null>(null)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  const close = useRef(onClose)
  close.current = () => leave(box.current, onClose)
  const onCloseNow = useRef(onClose)
  onCloseNow.current = onClose
  useLayoutEffect(() => {
    const menu = box.current
    if (!menu) return
    const { offsetWidth: width, offsetHeight: height } = menu
    const left = place.right !== undefined ? place.right - width : place.x
    const below = place.y + height <= window.innerHeight - 8
    const above = (place.top ?? place.y) - height
    setAt({
      left: Math.max(8, Math.min(left, window.innerWidth - width - 8)),
      top: below ? place.y : above >= 8 ? above : Math.max(8, window.innerHeight - height - 8),
    })
  }, [place])
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const buttons = () => [...(box.current?.querySelectorAll<HTMLElement>('[role^=menuitem]:not([disabled])') ?? [])]
    ;(buttons().find((item) => item.getAttribute('aria-checked') === 'true') ?? buttons()[0])?.focus({
      preventScroll: true,
    })
    const key = (event: KeyboardEvent) => {
      const all = buttons()
      const index = all.indexOf(document.activeElement as HTMLElement)
      const to = {
        ArrowDown: index + 1,
        ArrowUp: index - 1,
        Home: 0,
        End: all.length - 1,
      }[event.key]
      if (to !== undefined) {
        event.preventDefault()
        all[(to + all.length) % all.length]?.focus()
      } else if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault()
        event.stopPropagation()
        close.current()
      }
    }
    const away = () => onCloseNow.current()
    document.addEventListener('keydown', key, true)
    window.addEventListener('resize', away)
    return () => {
      document.removeEventListener('keydown', key, true)
      window.removeEventListener('resize', away)
      if (before?.isConnected && (document.activeElement === document.body || !document.activeElement))
        before.focus({ preventScroll: true })
    }
  }, [])
  return createPortal(
    <div
      className="nx-menu-layer"
      data-overlay
      onPointerDown={(event) => event.target === event.currentTarget && close.current()}

      onContextMenu={(event) => {
        event.preventDefault()
        if (event.target === event.currentTarget) close.current()
      }}
    >
      <div
        ref={box}
        className="nx-menu"
        role="menu"
        aria-label={title}
        style={at ? { left: at.left, top: at.top } : { visibility: 'hidden' }}
      >
        <p className="nx-menu-title" aria-hidden="true">
          {title}
        </p>
        {items.map((item, index) => {
          if (item === 'line') return <hr key={index} />
          if ('heading' in item)
            return (
              <small className="nx-menu-heading" key={index}>
                {item.heading}
              </small>
            )
          const inside = (
            <>
              <span className="nx-menu-icon" aria-hidden="true">
                {item.checked ? <Check size={16} /> : item.icon}
              </span>
              <span>
                {item.label}
                {item.detail ? <small>{item.detail}</small> : null}
              </span>
            </>
          )
          const look = `nx-menu-item${item.danger ? ' nx-menu-danger' : ''}${item.checked ? ' nx-menu-on' : ''}`
          return item.href ? (
            <a
              key={index}
              role="menuitem"
              className={look}
              href={item.href}
              onClick={onClose}
              {...(/^https?:/.test(item.href) ? { target: '_blank', rel: 'noreferrer noopener' } : {})}
            >
              {inside}
            </a>
          ) : (
            <button
              key={index}
              type="button"
              role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={item.checked}
              disabled={item.disabled}
              className={look}
              onClick={() => {
                onClose()
                item.run?.()
              }}
            >
              {inside}
            </button>
          )
        })}
      </div>
    </div>,
    document.body,
  )
}

/** Where a menu opens for an element: under it, from its left or right edge, whichever has the room. */
export function placeBy(element: Element): MenuPlace {
  const box = element.getBoundingClientRect()
  const fromRight = box.left > window.innerWidth / 2
  return { x: box.left, y: box.bottom + 4, top: box.top - 4, right: fromRight ? box.right : undefined }
}

export function MenuButton({
  label,
  items,
  children,
  className = 'icon-button',
}: {
  label: string
  items: MenuItem[] | (() => MenuItem[])
  children?: ReactNode
  className?: string
}) {
  const [place, setPlace] = useState<MenuPlace | null>(null)
  return (
    <>
      <button
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={place !== null}
        aria-label={children ? undefined : label}
        title={children ? undefined : label}
        onClick={(event) => {
          event.stopPropagation()
          setPlace(placeBy(event.currentTarget))
        }}
      >
        {children ?? <MoreHorizontal size={18} />}
      </button>
      {place ? (
        <Menu
          title={label}
          items={typeof items === 'function' ? items() : items}
          place={place}
          onClose={() => setPlace(null)}
        />
      ) : null}
    </>
  )
}
