import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, FileText, Hash, Maximize, Minus, Plus, Quote, Search, Telescope, X } from 'lucide-react'
import type { BrainNote } from './lib/knowledge'
import {
  MAP_KINDS,
  buildMap,
  filterMap,
  layoutMap,
  neighborToward,
  type MapKind,
  type MapLink,
  type MapNode,
  type Point,
} from './lib/knowledgeMap'
import type { LibraryBook } from './lib/library'
import type { LearningPath } from './lib/pathPlan'

const ICON: Record<MapKind, typeof BookOpen> = {
  book: BookOpen,
  note: FileText,
  highlight: Quote,
  hole: Telescope,
  concept: Hash,
}
const KIND_NAME: Record<MapKind, string> = {
  book: 'Book',
  note: 'Note',
  highlight: 'Highlight',
  hole: 'Rabbit hole',
  concept: 'Tag',
}
const SIZE: Record<MapKind, number> = { book: 13, hole: 12, concept: 9, note: 7.5, highlight: 7.5 }
type View = { x: number; y: number; zoom: number }
type Picked = { node: string } | { link: string } | null
const cut = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text)
const clampZoom = (zoom: number) => Math.max(0.2, Math.min(4, zoom))

function Mark({ kind }: { kind: MapKind }) {
  const size = SIZE[kind]
  if (kind === 'book') return <rect x={-size * 0.75} y={-size} width={size * 1.5} height={size * 2} rx={3} />
  if (kind === 'hole') return <path d={`M0 ${-size}L${size} 0L0 ${size}L${-size} 0Z`} strokeLinejoin="round" />
  if (kind === 'highlight') return <rect x={-size} y={-size * 0.7} width={size * 2} height={size * 1.4} rx={2} />
  return <circle r={size} />
}

export function KnowledgeMap({
  notes,
  books,
  paths,
  onOpenNote,
  onOpenPassage,
  onOpenBook,
  onOpenHole,
  onShowTag,
  onLink,
}: {
  notes: BrainNote[]
  books: LibraryBook[]
  paths: LearningPath[]
  onOpenNote: (id: string) => void
  /** Opens the book where the note was taken. */
  onOpenPassage: (note: BrainNote) => void
  onOpenBook: (id: string) => void
  onOpenHole: (id: string) => void
  onShowTag: (tag: string) => void
  /** Writes a link to `to` into the note `from`, making a suggestion the person's own. */
  onLink: (from: string, to: string) => void
}) {
  const [kinds, setKinds] = useState<MapKind[]>(MAP_KINDS.map((item) => item.id))
  const [suggested, setSuggested] = useState(true)
  const [alone, setAlone] = useState(false)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Picked>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, zoom: 1 })
  const [size, setSize] = useState({ width: 800, height: 560 })
  const stage = useRef<SVGSVGElement | null>(null)
  const places = useRef<Map<string, Point>>(new Map())

  const whole = useMemo(() => buildMap(notes, books, paths), [notes, books, paths])
  const map = useMemo(() => filterMap(whole, { kinds, suggested, alone }), [whole, kinds, suggested, alone])
  const at = useMemo(() => {
    const next = layoutMap(map, places.current)
    places.current = new Map([...places.current, ...next])
    return next
  }, [map])
  const byId = useMemo(() => new Map(map.nodes.map((node) => [node.id, node])), [map])
  const present = MAP_KINDS.filter((item) => whole.nodes.some((node) => node.kind === item.id))

  const node = picked && 'node' in picked ? byId.get(picked.node) : undefined
  const link = picked && 'link' in picked ? map.links.find((item) => item.id === picked.link) : undefined
  const near = useMemo(() => {
    if (link) return new Set([link.a, link.b])
    if (!node) return null
    return new Set([
      node.id,
      ...map.links.flatMap((item) => (item.a === node.id ? [item.b] : item.b === node.id ? [item.a] : [])),
    ])
  }, [node, link, map])
  const words = query.trim().toLowerCase()
  const found = words
    ? map.nodes.filter((item) => `${item.label} ${item.detail}`.toLowerCase().includes(words))
    : null
  const bright = found ? new Set(found.map((item) => item.id)) : near

  const fit = useCallback(() => {
    const points = [...at.values()]
    if (!points.length) return
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    const left = Math.min(...xs) - 60
    const right = Math.max(...xs) + 60
    const top = Math.min(...ys) - 40
    const bottom = Math.max(...ys) + 50
    const zoom = clampZoom(Math.min(size.width / (right - left), size.height / (bottom - top), 1.4))
    setView({ x: size.width / 2 - ((left + right) / 2) * zoom, y: size.height / 2 - ((top + bottom) / 2) * zoom, zoom })
  }, [at, size])
  const fitted = useRef(false)
  useLayoutEffect(() => {
    const element = stage.current
    if (!element) return
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) setSize({ width, height })
    })
    watch.observe(element)
    return () => watch.disconnect()
  }, [])
  // Everything is in view to begin with; after that the view is the person's.
  useEffect(() => {
    if (!fitted.current) fit()
  }, [fit])

  const zoomBy = useCallback((factor: number, about?: Point) => {
    fitted.current = true
    setView((current) => {
      const zoom = clampZoom(current.zoom * factor)
      const point = about ?? { x: size.width / 2, y: size.height / 2 }
      const ratio = zoom / current.zoom
      return { zoom, x: point.x - (point.x - current.x) * ratio, y: point.y - (point.y - current.y) * ratio }
    })
  }, [size])
  const inStage = (event: { clientX: number; clientY: number }): Point => {
    const box = stage.current!.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  useEffect(() => {
    const element = stage.current
    if (!element) return
    // React listens passively, which cannot stop the page from scrolling along.
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      if (event.ctrlKey || !event.shiftKey) zoomBy(Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0016)), inStage(event))
      else setView((current) => ({ ...current, x: current.x - event.deltaY }))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [zoomBy])

  // One finger or the mouse moves the map, two fingers zoom it.
  const fingers = useRef(new Map<number, Point>())
  const moved = useRef(0)
  const down = (event: React.PointerEvent) => {
    if (event.button) return
    if (!fingers.current.size) moved.current = 0
    fingers.current.set(event.pointerId, inStage(event))
  }
  const move = (event: React.PointerEvent) => {
    const before = fingers.current.get(event.pointerId)
    if (!before) return
    const now = inStage(event)
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1]
    moved.current += Math.hypot(now.x - before.x, now.y - before.y)
    if (moved.current > 4 && !stage.current!.hasPointerCapture(event.pointerId))
      stage.current!.setPointerCapture(event.pointerId)
    fingers.current.set(event.pointerId, now)
    if (other) {
      const was = Math.hypot(before.x - other.x, before.y - other.y) || 1
      zoomBy(Math.hypot(now.x - other.x, now.y - other.y) / was, { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 })
    } else if (moved.current > 4) {
      fitted.current = true
      setView((current) => ({ ...current, x: current.x + now.x - before.x, y: current.y + now.y - before.y }))
    }
  }
  const up = (event: React.PointerEvent) => fingers.current.delete(event.pointerId)
  const pick = (next: Picked) => {
    if (moved.current <= 4) setPicked(next)
  }

  const show = (id: string) => {
    setPicked({ node: id })
    const point = at.get(id)
    if (!point) return
    fitted.current = true
    setView((current) => {
      const zoom = Math.max(current.zoom, 0.9)
      return { zoom, x: size.width / 2 - point.x * zoom, y: size.height / 2 - point.y * zoom }
    })
  }
  const open = (item: MapNode) => {
    if (item.kind === 'book') onOpenBook(item.ref)
    else if (item.kind === 'hole') onOpenHole(item.ref)
    else if (item.kind === 'concept') onShowTag(item.ref)
    else onOpenNote(item.ref)
  }
  const keys = (event: React.KeyboardEvent) => {
    if (event.key === '+' || event.key === '=') zoomBy(1.25)
    else if (event.key === '-') zoomBy(0.8)
    else if (event.key === '0') fit()
    else if (event.key === 'Escape' && picked) setPicked(null)
    else if (event.key === 'Enter' && node) open(node)
    else if (event.key.startsWith('Arrow')) {
      const next = node ? neighborToward(at, node.id, event.key) : map.nodes[0]?.id
      if (next) show(next)
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  if (!whole.links.length)
    return (
      <section className="km-empty">
        <Telescope size={26} aria-hidden="true" />
        <h2>Nothing is connected yet</h2>
        <p>Notes you take in a book, tags, [[links]] between notes and rabbit holes appear here as a map.</p>
      </section>
    )

  const labelSize = 12 / Math.max(0.75, Math.min(view.zoom, 1.6))
  const labeled = (item: MapNode) =>
    bright?.has(item.id) || (!bright && (item.kind === 'book' || item.kind === 'hole' ? view.zoom > 0.45 : view.zoom > 1.05))
  return (
    <section className="km" aria-label="Knowledge map">
      <div className="km-bar">
        <label className="field-with-icon km-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === 'Enter' && found?.[0] && show(found[0].id)}
            placeholder="Find on the map"
            aria-label="Find on the map"
          />
        </label>
        <div className="km-kinds" role="group" aria-label="Show">
          {present.map((item) => {
            const Icon = ICON[item.id]
            const on = kinds.includes(item.id)
            return (
              <button
                key={item.id}
                className={`nx-chip km-${item.id}`}
                aria-pressed={on}
                onClick={() => setKinds(on ? kinds.filter((kind) => kind !== item.id) : [...kinds, item.id])}
              >
                <Icon size={14} aria-hidden="true" /> {item.label}
              </button>
            )
          })}
          <button className="nx-chip km-suggested" aria-pressed={suggested} onClick={() => setSuggested(!suggested)}>
            Suggested links
          </button>
          <button className="nx-chip" aria-pressed={alone} onClick={() => setAlone(!alone)}>
            Unconnected
          </button>
        </div>
      </div>
      <div className={`km-body${node || link ? ' km-body-picked' : ''}`}>
        <div className="km-stage">
          <svg
            ref={stage}
            role="application"
            aria-roledescription="map"
            aria-label={`${map.nodes.length} items and ${map.links.length} links. Arrow keys move between items, Enter opens one, plus and minus zoom.`}
            tabIndex={0}
            onKeyDown={keys}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onClick={(event) => event.target === event.currentTarget && pick(null)}
            onDoubleClick={(event) => event.target === event.currentTarget && zoomBy(1.6, inStage(event))}
          >
            <g transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
              {map.links.map((item) => {
                const a = at.get(item.a)!
                const b = at.get(item.b)!
                const on = link?.id === item.id || Boolean(node && (item.a === node.id || item.b === node.id))
                const dim = Boolean(bright) && !on
                return (
                  <g
                    key={item.id}
                    className={`km-link km-link-${item.type}${on ? ' km-on' : ''}${dim ? ' km-dim' : ''}`}
                    onClick={() => pick({ link: item.id })}
                  >
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="km-link-hit" strokeWidth={14 / view.zoom} />
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="km-link-line" />
                  </g>
                )
              })}
              {map.nodes.map((item) => {
                const point = at.get(item.id)!
                const on = node?.id === item.id
                return (
                  <g
                    key={item.id}
                    className={`km-node km-${item.kind}${on ? ' km-on' : ''}${bright && !bright.has(item.id) ? ' km-dim' : ''}`}
                    transform={`translate(${point.x} ${point.y})`}
                    onClick={() => pick({ node: item.id })}
                    onDoubleClick={() => open(item)}
                  >
                    <title>{item.label}</title>
                    <circle className="km-hit" r={Math.max(16, 20 / view.zoom)} />
                    <Mark kind={item.kind} />
                    {labeled(item) ? (
                      <text y={SIZE[item.kind] + labelSize + 3} fontSize={labelSize}>
                        {cut(item.label, on ? 60 : 28)}
                      </text>
                    ) : null}
                  </g>
                )
              })}
            </g>
          </svg>
          <div className="km-zoom" role="group" aria-label="Zoom">
            <button className="icon-button" onClick={() => zoomBy(1.3)} aria-label="Zoom in">
              <Plus size={16} />
            </button>
            <button className="icon-button" onClick={() => zoomBy(1 / 1.3)} aria-label="Zoom out">
              <Minus size={16} />
            </button>
            <button className="icon-button" onClick={fit} aria-label="Fit to view">
              <Maximize size={16} />
            </button>
          </div>
          <p className="km-count" role="status">
            {found
              ? `${found.length} ${found.length === 1 ? 'match' : 'matches'}`
              : `${map.nodes.length} items, ${map.links.length} links`}
            {map.left ? ` · ${map.left} less connected items not shown` : ''}
          </p>
        </div>
        {node || link ? (
          <aside className="km-pane" aria-label="Selected on the map" aria-live="polite">
            <button className="icon-button km-close" onClick={() => setPicked(null)} aria-label="Close">
              <X size={16} />
            </button>
            {node ? (
              <NodePane
                node={node}
                links={map.links}
                nodes={byId}
                note={notes.find((note) => `note:${note.id}` === node.id)}
                onOpen={() => open(node)}
                onOpenPassage={onOpenPassage}
                onShow={show}
                onPickLink={(id) => setPicked({ link: id })}
                hasBook={(note) =>
                  books.some((book) => (note.bookId ? book.id === note.bookId : book.title === note.bookTitle))
                }
              />
            ) : link ? (
              <LinkPane link={link} nodes={byId} onOpen={open} onShow={show} onLink={onLink} />
            ) : null}
          </aside>
        ) : null}
      </div>
    </section>
  )
}

const OPEN: Record<MapKind, string> = {
  book: 'Open book',
  note: 'Open note',
  highlight: 'Open note',
  hole: 'Open rabbit hole',
  concept: 'Show notes',
}

function NodeName({ node, onShow }: { node: MapNode; onShow: (id: string) => void }) {
  const Icon = ICON[node.kind]
  return (
    <button className={`km-name km-${node.kind}`} onClick={() => onShow(node.id)}>
      <Icon size={15} aria-hidden="true" />
      <span>{node.label}</span>
    </button>
  )
}

function NodePane({
  node,
  links,
  nodes,
  note,
  hasBook,
  onOpen,
  onOpenPassage,
  onShow,
  onPickLink,
}: {
  node: MapNode
  links: MapLink[]
  nodes: Map<string, MapNode>
  note?: BrainNote
  hasBook: (note: BrainNote) => boolean
  onOpen: () => void
  onOpenPassage: (note: BrainNote) => void
  onShow: (id: string) => void
  onPickLink: (id: string) => void
}) {
  const mine = links.filter((item) => item.a === node.id || item.b === node.id)
  return (
    <>
      <small className="nx-eyebrow">{KIND_NAME[node.kind]}</small>
      <h2>{node.label}</h2>
      {node.detail && node.detail !== node.label ? <p>{node.detail}</p> : null}
      <div className="km-actions">
        <button className="primary-button" onClick={onOpen}>
          {OPEN[node.kind]}
        </button>
        {note && hasBook(note) ? (
          <button className="secondary-button" onClick={() => onOpenPassage(note)}>
            Open in book
          </button>
        ) : null}
      </div>
      {(['explicit', 'suggested'] as const).map((type) => {
        const list = mine.filter((item) => item.type === type)
        if (!list.length) return null
        return (
          <div key={type} className={`km-links km-links-${type}`}>
            <h3>
              {type === 'explicit' ? 'Links' : 'Suggested'} <small>{list.length}</small>
            </h3>
            <ul>
              {list.map((item) => {
                const other = nodes.get(item.a === node.id ? item.b : item.a)
                return other ? (
                  <li key={item.id}>
                    <NodeName node={other} onShow={onShow} />
                    <button className="km-why" onClick={() => onPickLink(item.id)}>
                      {item.why}
                    </button>
                  </li>
                ) : null
              })}
            </ul>
          </div>
        )
      })}
    </>
  )
}

function LinkPane({
  link,
  nodes,
  onOpen,
  onShow,
  onLink,
}: {
  link: MapLink
  nodes: Map<string, MapNode>
  onOpen: (node: MapNode) => void
  onShow: (id: string) => void
  onLink: (from: string, to: string) => void
}) {
  const a = nodes.get(link.a)
  const b = nodes.get(link.b)
  if (!a || !b) return null
  const both = [a, b]
  const notes = both.every((item) => item.kind === 'note' || item.kind === 'highlight')
  return (
    <>
      <small className="nx-eyebrow">{link.type === 'explicit' ? 'Link' : 'Suggested link'}</small>
      <h2>{link.why}</h2>
      {link.type === 'suggested' ? <p>Found on this device by comparing words. You have not linked these.</p> : null}
      <ul>
        {both.map((item) => (
          <li key={item.id}>
            <NodeName node={item} onShow={onShow} />
            <button className="text-button" onClick={() => onOpen(item)}>
              {OPEN[item.kind]}
            </button>
          </li>
        ))}
      </ul>
      {link.type === 'suggested' && notes ? (
        <div className="km-actions">
          <button className="secondary-button" onClick={() => onLink(a.ref, b.ref)}>
            Link these notes
          </button>
        </div>
      ) : null}
    </>
  )
}
