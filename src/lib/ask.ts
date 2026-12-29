// One question at a time, in Noesis's own dialog (AskHost in Dialog.tsx). Before the page has drawn it, or in a place
// without it, the browser's own question is used, so an answer is always the person's.

export type Question = {
  title: string
  body?: string
  /** What saying yes does: a verb, not "OK". */
  confirm: string
  cancel?: string
  danger?: boolean
}

type Asker = (question: Question) => Promise<boolean>
let asker: Asker | null = null

/** Called by AskHost while it is on the page. */
export function setAsker(next: Asker | null): void {
  asker = next
}

export function ask(question: Question): Promise<boolean> {
  if (asker) return asker(question)
  return Promise.resolve(window.confirm([question.title, question.body].filter(Boolean).join('\n\n')))
}
