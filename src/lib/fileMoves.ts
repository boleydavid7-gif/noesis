// Which book files are on their way right now, and what went wrong with the last try. Kept only while the app is open:
// a transfer ends with the page, so nothing here can claim one is still running.

export type Move = 'download' | 'upload' | 'check'
export type Moving = { kind: Move; failed?: string }

let moves: ReadonlyMap<string, Moving> = new Map()
const listeners = new Set<() => void>()

function put(id: string, move?: Moving): void {
  const next = new Map(moves)
  if (move) next.set(id, move)
  else next.delete(id)
  moves = next
  listeners.forEach((listener) => listener())
}

export const fileMoves = () => moves
export function onFileMoves(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const forgetFailure = (id: string) => moves.get(id)?.failed && put(id)

/** Runs a transfer so that its book shows it: under way, then done or failed with the reason. */
export async function moveFile<T>(id: string, kind: Move, work: () => Promise<T>): Promise<T> {
  put(id, { kind })
  try {
    const result = await work()
    put(id)
    return result
  } catch (reason) {
    put(id, { kind, failed: reason instanceof Error ? reason.message : 'Something went wrong. Try again.' })
    throw reason
  }
}
