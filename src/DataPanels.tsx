// Backups, the offer to bring a guest's things into an account, and the account's own safety controls.

import { useEffect, useRef, useState } from 'react'
import { Download, ShieldCheck, Upload } from 'lucide-react'
import { Group, Row } from './settings/controls'
import { createBackup, isLocked, openBackup, saveBackupFile, type OpenedBackup } from './lib/backup'
import { PASSPHRASE_MIN } from './lib/lockedFile'
import { deleteAccount, getCurrentSession, signInWithPassword, signOutElsewhere } from './lib/auth'
import {
  addGuestData,
  answerOffer,
  describeHoldings,
  guestHoldings,
  offerAnswered,
  type GuestHoldings,
} from './lib/guestData'
import { holdPage } from './lib/profile'
import { deleteGuestCopy, hasGuestCopy } from './lib/knowledge'

const said = (reason: unknown, fallback: string) => (reason instanceof Error ? reason.message : fallback)
type Notice = (message: string) => void

/** Export and restore, with or without a passphrase. */
export function BackupRows(props: {
  data: () => Parameters<typeof createBackup>[0]
  onRestore: (backup: OpenedBackup) => Promise<string>
  onNotice: Notice
}) {
  const [open, setOpen] = useState<'export' | 'unlock' | null>(null)
  const [passphrase, setPassphrase] = useState('')
  const [again, setAgain] = useState('')
  const [waiting, setWaiting] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const close = () => {
    setOpen(null)
    setPassphrase('')
    setAgain('')
    setWaiting(null)
  }

  async function exportNow(secret?: string) {
    setBusy(true)
    try {
      const made = await createBackup(props.data(), secret)
      saveBackupFile(made, Boolean(secret))
      const missing = props.data().books.filter((book) => ['epub', 'pdf'].includes(book.format)).length - made.files
      props.onNotice(
        missing > 0
          ? `Backup saved. ${missing} ${missing === 1 ? 'book is' : 'books are'} listed without the file, which is not on this device.`
          : 'Backup saved.',
      )
      close()
    } catch (reason) {
      props.onNotice(said(reason, 'The backup could not be made.'))
    } finally {
      setBusy(false)
    }
  }
  async function restore(file: File, secret?: string) {
    setBusy(true)
    try {
      props.onNotice(await props.onRestore(await openBackup(file, secret)))
      close()
    } catch (reason) {
      props.onNotice(said(reason, 'That backup could not be restored.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Row
        title="Create backup"
        detail="Your library, notes and the book files on this device. The ZIP is not encrypted."
      >
        <button className="secondary-button" disabled={busy} onClick={() => void exportNow()}>
          <Download size={15} /> Export
        </button>
      </Row>
      <Row title="Encrypted backup" detail="Locked on this device with a passphrase. Noesis cannot recover it.">
        <button
          className="secondary-button"
          aria-expanded={open === 'export'}
          onClick={() => (open === 'export' ? close() : (close(), setOpen('export')))}
        >
          <ShieldCheck size={15} /> Encrypt
        </button>
      </Row>
      {open === 'export' ? (
        <form
          className="data-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (passphrase.length < PASSPHRASE_MIN) props.onNotice(`Use at least ${PASSPHRASE_MIN} characters.`)
            else if (passphrase !== again) props.onNotice('Passphrases do not match.')
            else void exportNow(passphrase)
          }}
        >
          <label>
            Passphrase
            <input
              type="password"
              autoComplete="new-password"
              value={passphrase}
              onChange={(event) => setPassphrase(event.target.value)}
              autoFocus
            />
          </label>
          <label>
            Confirm passphrase
            <input
              type="password"
              autoComplete="new-password"
              value={again}
              onChange={(event) => setAgain(event.target.value)}
            />
          </label>
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? 'Encrypting…' : 'Save encrypted backup'}
          </button>
        </form>
      ) : null}
      <Row title="Restore backup" detail="Adds to your library. Nothing is removed.">
        <button className="secondary-button" disabled={busy} onClick={() => input.current?.click()}>
          <Upload size={15} /> Restore
        </button>
      </Row>
      <input
        ref={input}
        aria-label="Restore backup"
        tabIndex={-1}
        className="visually-hidden"
        type="file"
        accept=".zip,.noesis,application/zip,application/octet-stream"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          void isLocked(file).then((locked) => {
            if (!locked) return restore(file)
            close()
            setWaiting(file)
            setOpen('unlock')
          })
        }}
      />
      {open === 'unlock' && waiting ? (
        <form
          className="data-form"
          onSubmit={(event) => {
            event.preventDefault()
            void restore(waiting, passphrase)
          }}
        >
          <label>
            Passphrase for {waiting.name}
            <input
              type="password"
              autoComplete="off"
              value={passphrase}
              onChange={(event) => setPassphrase(event.target.value)}
              autoFocus
            />
          </label>
          <button className="primary-button" type="submit" disabled={busy || !passphrase}>
            {busy ? 'Opening…' : 'Restore'}
          </button>
          <button className="text-button" type="button" onClick={close}>
            Cancel
          </button>
        </form>
      ) : null}
    </>
  )
}

/** After signing in: what was read on this device without an account, added only if the person says so. */
export function GuestOffer({ onNotice }: { onNotice: Notice }) {
  const [holdings, setHoldings] = useState<GuestHoldings | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let stopped = false
    void guestHoldings().then((found) => {
      if (!stopped && found && !offerAnswered(found)) setHoldings(found)
    })
    return () => {
      stopped = true
    }
  }, [])
  if (!holdings) return null
  return (
    <div className="keep-banner" role="status">
      <span>Add {describeHoldings(holdings)} from this device to your account?</span>
      <button
        className="secondary-button"
        disabled={busy}
        onClick={() => {
          setBusy(true)
          void addGuestData().then(
            () => window.location.reload(),
            (reason: unknown) => {
              setBusy(false)
              onNotice(said(reason, 'They could not be added. Nothing was lost; try again.'))
            },
          )
        }}
      >
        {busy ? 'Adding…' : 'Add'}
      </button>
      <button
        className="text-button"
        disabled={busy}
        onClick={() => {
          answerOffer(holdings)
          setHoldings(null)
        }}
      >
        Not now
      </button>
    </div>
  )
}

/** Signed in: other devices, and deleting the account. */
export function AccountSafety(props: { email?: string; plus: boolean; onDeleted: () => void; onNotice: Notice }) {
  const [deleting, setDeleting] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  async function remove(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      if (password && props.email) {
        const before = (await getCurrentSession())?.user.id
        // The password proves it is the account's owner; the server asks for a sign-in from the last few minutes.
        const session = await signInWithPassword(props.email, password)
        if (session.user.id !== before) throw new Error('That is another account.')
      }
      holdPage(true)
      await deleteAccount()
      props.onDeleted()
    } catch (reason) {
      holdPage(false)
      props.onNotice(said(reason, 'The account could not be deleted.'))
      setBusy(false)
    }
  }
  return (
    <div id="settings-security">
      <Group title="Account security">
        <Row title="Sign out of other devices" detail="Other sessions may remain active for up to an hour.">
          <button
            className="secondary-button"
            onClick={() =>
              void signOutElsewhere().then(
                () => props.onNotice('Your other devices are being signed out.'),
                (reason: unknown) => props.onNotice(said(reason, 'Could not sign out your other devices.')),
              )
            }
          >
            Sign out
          </button>
        </Row>
        <Row title="Delete account">
          <button
            className="secondary-button setting-danger"
            aria-expanded={deleting}
            onClick={() => setDeleting(!deleting)}
          >
            Delete
          </button>
        </Row>
        {deleting ? (
          <form className="data-form" onSubmit={(event) => void remove(event)}>
            <p className="setting-note">
              Deletes your account, everything synced to it and this device’s copy of it
              {props.plus ? ', and ends Noesis Plus' : ''}. Files in your own cloud storage stay. This cannot be undone,
              so export a backup first if you want one.
            </p>
            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <button className="secondary-button setting-danger" type="submit" disabled={busy}>
              {busy ? 'Deleting…' : 'Delete account'}
            </button>
          </form>
        ) : null}
      </Group>
    </div>
  )
}

/** For a guest whose notes an earlier version kept online: those copies, and taking them away. */
export function GuestCopyRow({ onNotice }: { onNotice: Notice }) {
  const [here, setHere] = useState(hasGuestCopy)
  if (!here) return null
  return (
    <Row title="Legacy online notes" detail="Kept by an earlier version. All of them are on this device now.">
      <button
        className="secondary-button setting-danger"
        onClick={() =>
          void deleteGuestCopy().then(
            () => {
              setHere(false)
              onNotice('The online copy is deleted.')
            },
            (reason: unknown) => onNotice(said(reason, 'The online copy could not be deleted. Try again.')),
          )
        }
      >
        Delete
      </button>
    </Row>
  )
}
