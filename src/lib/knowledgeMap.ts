// How everything a person keeps hangs together: books, notes, highlights, rabbit holes and the ideas they share.
// Made on the device from what is already there, with no AI and nothing sent. A link is explicit when the person made
// it (a note taken in a book, a [[link]], a tag, a rabbit hole's book) and suggested when only the words are alike.

import { isBookmark } from './bookmarks'
import type { BrainNote } from './knowledge'
import type { LibraryBook } from './library'
import { linkTitles } from './noteLinks'
import type { LearningPath } from './pathPlan'
import { tokenize } from './retrieval'
import { subjectOf } from './subjects'

export type MapKind = 'book' | 'note' | 'highlight' | 'hole' | 'concept'
export const MAP_KINDS: Array<{ id: MapKind; label: string }> = [
  { id: 'book', label: 'Books' },
  { id: 'note', label: 'Notes' },
  { id: 'highlight', label: 'Highlights' },
  { id: 'hole', label: 'Rabbit holes' },
  { id: 'concept', label: 'Tags' },
]
export type MapNode = {
  id: string
  kind: MapKind
  label: string
  detail: string
  /** The book's, note's or rabbit hole's own id, or the tag. */
  ref: string
}
export type MapLink = { id: string; a: string; b: string; type: 'explicit' | 'suggested'; why: string }
export type KnowledgeMap = { nodes: MapNode[]; links: MapLink[]; left: number }

/** Marks Noesis puts on notes itself; they say where a note came from, not what it is about. */
const NOT_CONCEPTS = new Set(['bookmark', 'word', 'kindle', 'shared', 'apple-books'])
const norm = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim()
export const MAP_LIMIT = 260
const SUGGESTED_PER_NOTE = 2

type Doc = { id: string; words: Set<string>; about: string }

/** Pairs that share at least two uncommon words. Goes through an index of words, so a large collection stays quick. */
export function suggestedPairs(docs: Doc[]): Array<{ a: string; b: string; shared: string[] }> {
  const holders = new Map<string, number[]>()
  docs.forEach((doc, index) => {
    for (const word of doc.words) {
      const list = holders.get(word)
      if (list) list.push(index)
      else holders.set(word, [index])
    }
  })
  const common = Math.max(4, Math.min(40, docs.length * 0.2))
  const pairs = new Map<string, { a: number; b: number; score: number; shared: Array<[string, number]> }>()
  for (const [word, list] of holders) {
    if (list.length < 2 || list.length > common) continue
    const weight = Math.log(1 + docs.length / list.length)
    for (let i = 0; i < list.length; i += 1)
      for (let j = i + 1; j < list.length; j += 1) {
        const key = `${list[i]}-${list[j]}`
        const pair = pairs.get(key) ?? { a: list[i], b: list[j], score: 0, shared: [] }
        pair.score += weight
        pair.shared.push([word, weight])
        pairs.set(key, pair)
      }
  }
  const score = (pair: { a: number; b: number; score: number }) =>
    pair.score / Math.sqrt(Math.min(docs[pair.a].words.size, docs[pair.b].words.size) || 1)
  const used = new Map<number, number>()
  return [...pairs.values()]
    .filter((pair) => pair.shared.length >= 2 && docs[pair.a].about !== docs[pair.b].about)
    .sort((a, b) => score(b) - score(a) || a.a - b.a || a.b - b.b)
    .filter((pair) => {
      const a = used.get(pair.a) ?? 0
      const b = used.get(pair.b) ?? 0
      if (a >= SUGGESTED_PER_NOTE || b >= SUGGESTED_PER_NOTE) return false
      used.set(pair.a, a + 1)
      used.set(pair.b, b + 1)
      return true
    })
    .map((pair) => ({
      a: docs[pair.a].id,
      b: docs[pair.b].id,
      shared: pair.shared.sort((x, y) => y[1] - x[1]).slice(0, 3).map(([word]) => word),
    }))
}

export function buildMap(notes: BrainNote[], books: LibraryBook[], paths: LearningPath[]): KnowledgeMap {
  const nodes = new Map<string, MapNode>()
  const links = new Map<string, MapLink>()
  const link = (a: string, b: string, type: MapLink['type'], why: string) => {
    if (a === b || !nodes.has(a) || !nodes.has(b)) return
    const id = [a, b].sort().join('|')
    // What the person linked is never shown as a mere suggestion.
    if (!links.has(id)) links.set(id, { id, a, b, type, why })
  }
  const kept = notes.filter((note) => !isBookmark(note) && !(note.tags ?? []).includes('word'))
  const byTitle = new Map<string, string>()

  for (const book of books)
    nodes.set(`book:${book.id}`, { id: `book:${book.id}`, kind: 'book', label: book.title, detail: book.author, ref: book.id })
  for (const note of kept) {
    const id = `note:${note.id}`
    const text = note.quote || note.body
    nodes.set(id, {
      id,
      kind: note.kind === 'highlight' ? 'highlight' : 'note',
      label: note.title.trim() || text.trim().slice(0, 60) || 'Untitled note',
      detail: text.trim().slice(0, 240),
      ref: note.id,
    })
    if (note.title.trim() && !byTitle.has(norm(note.title))) byTitle.set(norm(note.title), id)
  }
  for (const path of paths)
    nodes.set(`hole:${path.id}`, {
      id: `hole:${path.id}`,
      kind: 'hole',
      label: path.title,
      detail: subjectOf(path).questions[0]?.text ?? path.description,
      ref: path.id,
    })

  const bookTitles = new Map(books.map((book) => [norm(book.title), book.id]))
  const tags = new Map<string, string[]>()
  for (const note of kept) {
    const id = `note:${note.id}`
    const book = note.bookId ?? (note.bookTitle ? bookTitles.get(norm(note.bookTitle)) : undefined)
    if (book) link(id, `book:${book}`, 'explicit', note.chapter ? `From ${note.chapter}` : 'From this book')
    for (const title of linkTitles(note.body)) {
      const to = byTitle.get(norm(title))
      if (to) link(id, to, 'explicit', 'Linked in the note')
    }
    if (note.conflictOf) link(id, `note:${note.conflictOf}`, 'explicit', 'Two versions of one note')
    for (const tag of note.tags ?? [])
      if (!NOT_CONCEPTS.has(tag.toLowerCase())) tags.set(tag, [...(tags.get(tag) ?? []), id])
  }
  for (const path of paths) {
    const id = `hole:${path.id}`
    const subject = subjectOf(path)
    if (subject.from?.noteId) link(id, `note:${subject.from.noteId}`, 'explicit', 'Started from this note')
    if (subject.from?.bookId) link(id, `book:${subject.from.bookId}`, 'explicit', 'Started from this book')
    for (const book of path.bookIds) link(id, `book:${book}`, 'explicit', 'A book in this rabbit hole')
  }
  // A tag on one note connects nothing.
  for (const [tag, held] of tags) {
    if (held.length < 2) continue
    const id = `tag:${tag}`
    nodes.set(id, { id, kind: 'concept', label: `#${tag}`, detail: `${held.length} notes`, ref: tag })
    for (const note of held) link(note, id, 'explicit', `Tagged #${tag}`)
  }

  const docs: Doc[] = [
    ...kept.map((note) => ({
      id: `note:${note.id}`,
      words: new Set(tokenize(`${note.title} ${note.body} ${note.quote ?? ''}`)),
      about: note.id,
    })),
    ...paths.map((path) => ({
      id: `hole:${path.id}`,
      words: new Set(tokenize([path.title, ...subjectOf(path).questions.map((item) => item.text)].join(' '))),
      about: path.id,
    })),
  ]
  for (const { a, b, shared } of suggestedPairs(docs)) link(a, b, 'suggested', `Both mention ${listed(shared)}`)
  return limit([...nodes.values()], [...links.values()])
}

const listed = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`

/** The best connected parts, so the map stays readable; `left` says how many are not drawn. */
function limit(nodes: MapNode[], links: MapLink[]): KnowledgeMap {
  if (nodes.length <= MAP_LIMIT) return { nodes, links, left: 0 }
  const count = new Map<string, number>()
  for (const item of links)
    for (const id of [item.a, item.b]) count.set(id, (count.get(id) ?? 0) + (item.type === 'explicit' ? 2 : 1))
  const chosen = [...nodes].sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0)).slice(0, MAP_LIMIT)
  const ids = new Set(chosen.map((node) => node.id))
  return {
    nodes: chosen,
    links: links.filter((item) => ids.has(item.a) && ids.has(item.b)),
    left: nodes.length - chosen.length,
  }
}

export type MapFilter = { kinds: MapKind[]; suggested: boolean; alone: boolean }

export function filterMap(map: KnowledgeMap, { kinds, suggested, alone }: MapFilter): KnowledgeMap {
  const shown = new Set(map.nodes.filter((node) => kinds.includes(node.kind)).map((node) => node.id))
  const links = map.links.filter((item) => shown.has(item.a) && shown.has(item.b) && (suggested || item.type === 'explicit'))
  const joined = new Set(links.flatMap((item) => [item.a, item.b]))
  return { nodes: map.nodes.filter((node) => shown.has(node.id) && (alone || joined.has(node.id))), links, left: map.left }
}

export type Point = { x: number; y: number }

/**
 * Places the nodes: linked ones pull together, all push apart, everything leans to the middle. The same map always
 * comes out the same, and nodes that were there before start where they were, so a filter does not shuffle it.
 */
export function layoutMap(map: KnowledgeMap, before: ReadonlyMap<string, Point> = new Map()): Map<string, Point> {
  const count = map.nodes.length
  const x = new Float64Array(count)
  const y = new Float64Array(count)
  const vx = new Float64Array(count)
  const vy = new Float64Array(count)
  const index = new Map(map.nodes.map((node, at) => [node.id, at]))
  const known = map.nodes.filter((node) => before.has(node.id)).length
  map.nodes.forEach((node, at) => {
    const old = before.get(node.id)
    const turn = at * 2.399963
    const reach = 34 * Math.sqrt(at + 0.5)
    x[at] = old?.x ?? Math.cos(turn) * reach
    y[at] = old?.y ?? Math.sin(turn) * reach
  })
  const edges = map.links.map((item) => ({
    a: index.get(item.a)!,
    b: index.get(item.b)!,
    pull: item.type === 'explicit' ? 0.09 : 0.025,
    length: item.type === 'explicit' ? 78 : 130,
  }))
  const rounds = count > 1 ? (known > count / 2 ? 90 : 260) : 0
  for (let round = 0; round < rounds; round += 1) {
    const heat = 1 - round / rounds
    for (let i = 0; i < count; i += 1) {
      for (let j = i + 1; j < count; j += 1) {
        const dx = x[i] - x[j] || 0.01 * (i - j)
        const dy = y[i] - y[j] || 0.01
        const far = dx * dx + dy * dy
        if (far > 160_000) continue
        const push = 2_600 / (far + 60)
        const reach = Math.sqrt(far)
        vx[i] += (dx / reach) * push
        vy[i] += (dy / reach) * push
        vx[j] -= (dx / reach) * push
        vy[j] -= (dy / reach) * push
      }
      vx[i] -= x[i] * 0.012
      vy[i] -= y[i] * 0.016
    }
    for (const { a, b, pull, length } of edges) {
      const dx = x[b] - x[a]
      const dy = y[b] - y[a]
      const reach = Math.sqrt(dx * dx + dy * dy) || 1
      const force = (reach - length) * pull
      vx[a] += (dx / reach) * force
      vy[a] += (dy / reach) * force
      vx[b] -= (dx / reach) * force
      vy[b] -= (dy / reach) * force
    }
    for (let i = 0; i < count; i += 1) {
      const speed = Math.hypot(vx[i], vy[i]) || 1
      const most = 2 + 26 * heat
      const scale = Math.min(1, most / speed)
      x[i] += vx[i] * scale
      y[i] += vy[i] * scale
      vx[i] *= 0.55
      vy[i] *= 0.55
    }
  }
  return new Map(map.nodes.map((node, at) => [node.id, { x: x[at], y: y[at] }]))
}

/** The next node from `from` in a direction, for the arrow keys. */
export function neighborToward(places: ReadonlyMap<string, Point>, from: string, key: string): string | null {
  const start = places.get(from)
  const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[key]
  if (!start || !way) return null
  let best: { id: string; cost: number } | null = null
  for (const [id, at] of places) {
    if (id === from) continue
    const along = (at.x - start.x) * way[0] + (at.y - start.y) * way[1]
    const aside = Math.abs((at.x - start.x) * way[1]) + Math.abs((at.y - start.y) * way[0])
    if (along <= 0) continue
    const cost = along + aside * 2
    if (!best || cost < best.cost) best = { id, cost }
  }
  return best?.id ?? null
}
