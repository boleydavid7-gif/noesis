import { useEffect, useRef, useState } from 'react'
import { leave } from './lib/device'
import { setAsker, type Question } from './lib/ask'

type Open = Question & { answer: (yes: boolean) => void }

/** Where questions appear. The browser's modal dialog keeps the focus inside it and gives it back afterwards. */
export function AskHost() {
  const [open, setOpen] = useState<Open | null>(null)
  const box = useRef<HTMLDialogElement | null>(null)
  useEffect(() => {
    setAsker(
      (question) =>
        new Promise((resolve) =>
          setOpen((current) => {
            current?.answer(false)
            return { ...question, answer: resolve }
          }),
        ),
    )
    return () => setAsker(null)
  }, [])
  useEffect(() => {
    if (open && !box.current?.open) box.current?.showModal()
  }, [open])
  if (!open) return null
  const close = (yes: boolean) => {
    open.answer(yes)
    leave(box.current, () => {
      box.current?.close()
      setOpen((current) => (current === open ? null : current))
    })
  }
  return (
    <dialog
      ref={box}
      className="nx-dialog"
      data-overlay
      aria-labelledby="nx-dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        close(false)
      }}
      onClick={(event) => {
        if (event.target === box.current) close(false)
      }}
    >
      <div className="nx-dialog-body">
        <h2 id="nx-dialog-title">{open.title}</h2>
        {open.body?.split('\n\n').map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <div className="nx-dialog-actions">
        <button
          className={open.danger ? 'primary-button nx-danger' : 'primary-button'}
          onClick={() => close(true)}
          autoFocus={!open.danger}
        >
          {open.confirm}
        </button>
        <button className="secondary-button" onClick={() => close(false)} autoFocus={open.danger}>
          {open.cancel ?? 'Cancel'}
        </button>
      </div>
    </dialog>
  )
}
