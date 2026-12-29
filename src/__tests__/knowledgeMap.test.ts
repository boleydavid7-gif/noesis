import { describe, expect, it } from 'vitest'
import { MAP_KINDS, MAP_LIMIT, buildMap, filterMap, layoutMap, neighborToward } from '../lib/knowledgeMap'
import type { BrainNote } from '../lib/knowledge'
import type { LibraryBook } from '../lib/library'
import type { LearningPath } from '../lib/pathPlan'

const note = (id: string, more: Partial<BrainNote> = {}): BrainNote => ({
  id, kind: 'note', title: id, body: '', source: 'Noesis', createdAt: '2026-01-01', ...more,
})
const book = (id: string, title = id) => ({ id, title, author: 'A' }) as LibraryBook
const hole = (id: string, more: object = {}) =>
  ({ id, title: id, description: '', bookIds: [], subject: { areas: [], questions: [] }, ...more }) as unknown as LearningPath
const all = { kinds: MAP_KINDS.map((item) => item.id), suggested: true, alone: true }

describe('the knowledge map', () => {
  const notes = [
    note('Attention', { bookId: 'b1', chapter: 'One', tags: ['mind'], body: 'See [[Habit]]' }),
    note('Habit', { tags: ['mind', 'solo'] }),
    note('Place', { tags: ['bookmark'] }),
    note('Tides', { kind: 'highlight', body: 'The lunar gravity raises an ocean bulge twice daily' }),
    note('Moon', { body: 'Lunar gravity slows the ocean and the spinning planet' }),
  ]
  const map = buildMap(notes, [book('b1'), book('b2')], [
    hole('h1', { bookIds: ['b2'], subject: { areas: [], questions: [], from: { kind: 'note', title: '', noteId: 'Habit' } } }),
  ])
  const between = (a: string, b: string) => map.links.find((item) => item.id === [a, b].sort().join('|'))

  it('links what the person linked: books, [[links]], tags and rabbit holes', () => {
    expect(between('note:Attention', 'book:b1')).toMatchObject({ type: 'explicit', why: 'From One' })
    expect(between('note:Attention', 'note:Habit')).toMatchObject({ type: 'explicit' })
    expect(between('note:Habit', 'tag:mind')?.type).toBe('explicit')
    expect(between('hole:h1', 'note:Habit')?.type).toBe('explicit')
    expect(between('hole:h1', 'book:b2')?.type).toBe('explicit')
  })

  it('marks notes that only sound alike as suggested, and says why', () => {
    expect(between('note:Tides', 'note:Moon')).toMatchObject({ type: 'suggested' })
    expect(between('note:Tides', 'note:Moon')?.why).toMatch(/Both mention .*(lunar|gravity|ocean)/)
  })

  it('leaves out bookmarks and tags that connect nothing', () => {
    expect(map.nodes.some((node) => node.ref === 'Place' || node.ref === 'solo')).toBe(false)
  })

  it('an explicit link is never shown as a suggestion too', () => {
    const linked = buildMap([notes[3], { ...notes[4], body: `${notes[4].body} [[Tides]]` }], [], [])
    expect(linked.links).toHaveLength(1)
    expect(linked.links[0].type).toBe('explicit')
  })

  it('filters by kind, by suggestion and by whether anything is connected', () => {
    expect(filterMap(map, { ...all, suggested: false }).links.every((item) => item.type === 'explicit')).toBe(true)
    const books = filterMap(map, { ...all, kinds: ['book'] })
    expect(books.nodes).toHaveLength(2)
    expect(books.links).toHaveLength(0)
    expect(filterMap(map, { ...all, kinds: ['book'], alone: false }).nodes).toHaveLength(0)
  })

  it('places everything apart, the same way each time', () => {
    const places = layoutMap(map)
    expect([...layoutMap(map)]).toEqual([...places])
    const points = [...places.values()]
    for (const [i, a] of points.entries())
      for (const b of points.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(15)
    expect(neighborToward(places, 'note:Habit', 'ArrowRight')).not.toBe('note:Habit')
  })

  it('stays quick and readable with a large collection, and says how many are left out', () => {
    const words = Array.from({ length: 900 }, (_, i) => `term${i}`)
    const many = Array.from({ length: 1_500 }, (_, i) =>
      note(`n${i}`, { body: Array.from({ length: 20 }, (_, k) => words[(i * 7 + k * 31) % 900]).join(' ') }),
    )
    const start = performance.now()
    const large = buildMap(many, [], [])
    layoutMap(large)
    expect(performance.now() - start).toBeLessThan(5_000)
    expect(large.nodes).toHaveLength(MAP_LIMIT)
    expect(large.left).toBe(1_500 - MAP_LIMIT)
  })
})
