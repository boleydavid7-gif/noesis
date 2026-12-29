import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const styles = (source: string) => [...source.matchAll(/^import '(.+\.css)'/gm)].map((match) => match[1])

// A stylesheet that both pages import is put by the build in a common file that loads before the rest, so its rules
// lose to ones they are meant to replace, on the live site only.
it('loads the shared surfaces last in the app and in Notes', () => {
  expect(styles(read('App.tsx')).at(-1)).toBe('./workspace.css')
  expect(styles(read('notes/main.tsx')).at(-1)).toBe('./shared.css')
  expect(read('notes/shared.css')).toContain("@import '../workspace.css'")
})
