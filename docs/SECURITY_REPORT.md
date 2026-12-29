# Noesis security report

December 28, 2026, updated December 29. The database migration, the app and the Worker went live on December 28. Finding 19
goes live with the version that contains this update.

How to read the evidence: **Test** means an automated test in this repository. **Browser** means it was tried in
Chromium against the production build served by `wrangler dev`, with a stand-in for Supabase. **Database** means the
migrations were run on a real Postgres (PGlite) with stand-ins for Supabase's own tables. **Production, read only** means
it was looked up in the live project without changing anything. **Live** means it was tried on
`https://noesis.proairetos.com` after the deploy.

## Results

| Check            | Result                                                              |
| ---------------- | ------------------------------------------------------------------- |
| Type check       | Passes                                                              |
| Lint             | No errors (warnings that were there before remain)                  |
| Tests            | 549 pass, 73 files                                                  |
| Production build | Succeeds                                                            |
| `npm audit`      | 0 known vulnerabilities; 15 before (2 critical, 9 high, 4 moderate) |

## What was found and fixed

| #   | Severity | Finding                                                                                                                                                     | Fix                                                                                                                                                                                                                              | Evidence                                                                |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1   | High     | Every account on a device shared one storage area. Someone signing in after another person saw their books and notes, and the first sync could upload them. | Each account, and the guest, has its own storage and database (`lib/profile.ts`). Signing out keeps the data for that account. A page left open for one account stops syncing when another signs in.                             | Test `accountIsolation`; Browser                                        |
| 2   | High     | Guests were given an online account without being asked, and their notes were uploaded. In production all 16 stored notes belong to guests.                 | Guests make no account request. A guest session is made only to ask Noema, after a question. Notes already online come back to the device, and Settings can delete the online copy.                                              | Test `accountIsolation`, `noemaConsent`; Browser; Production, read only |
| 3   | High     | Guest data joined whichever account signed in next.                                                                                                         | Noesis asks; it copies only after Add.                                                                                                                                                                                           | Test; Browser                                                           |
| 4   | High     | Passkey registration was not verified by the server: the browser wrote the key straight to the database.                                                    | SimpleWebAuthn on the server checks challenge, site, origin, signature and user verification. Challenges work once, expire, and belong to one person and purpose. Older unverified keys no longer sign in (production had none). | Test `passkeyServer`; Database                                          |
| 5   | High     | Noema answered without counting when the allowance or subscription could not be checked.                                                                    | It refuses (401, 402, 429 or 503) before any paid request.                                                                                                                                                                       | Test `plus`, `workerSecurity`                                           |
| 6   | High     | Addresses for catalogs, articles and WebDAV could be steered at private networks, including through redirects.                                              | Public addresses only, checked again at each redirect; limits on size and time; WebDAV logins never follow a redirect.                                                                                                           | Test `workerSecurity`                                                   |
| 7   | High     | Fetched pages could be served from Noesis's own address as documents.                                                                                       | Picture and book types come from a short list; listings are plain text; every API answer is sealed with its own policy.                                                                                                          | Test `workerSecurity`                                                   |
| 8   | High     | Cloud connections could pass to another account, and a folder holding someone else's library was merged.                                                    | Connections carry their owner. A folder belonging to another library is neither read nor overwritten until the person confirms.                                                                                                  | Test `accountIsolation`, `oauthSecurity`                                |
| 9   | Medium   | Google and Microsoft were always asked for read access to every file, while the privacy page said otherwise.                                                | Only Noesis's own files by default. Reading everything is a separate, explained step for a library folder.                                                                                                                       | Test `oauthSecurity`                                                    |
| 10  | Medium   | `/api/cloud-token` used the app's secrets for anyone.                                                                                                       | It needs an account, and exchanges only for Noesis's own address.                                                                                                                                                                | Test `workerSecurity`                                                   |
| 11  | Medium   | Books could load remote trackers, and imports had no limits: a small archive could unpack without end.                                                      | Scripts, frames, forms and remote loads are removed and each page has its own policy. Archives are limited by files, declared size and actual size, and unsafe paths are refused. PDF scripting and `eval` are off.              | Test `unsafeContent`; Browser                                           |
| 12  | Medium   | No security headers were sent.                                                                                                                              | Content-Security-Policy, HSTS, nosniff, referrer and permissions policies. Only Noesis and `https://proairetos.com` can frame it.                                                                                                | Test `headers`; Browser                                                 |
| 13  | Medium   | Account files had no delete policy, so deletions silently failed; browsers held every right on every table.                                                 | Rights cut to what the app uses, and an owner's delete policy added.                                                                                                                                                             | Database                                                                |
| 14  | Medium   | There was no way to delete an account in the app.                                                                                                           | Delete my account: needs a recent sign-in, ends the subscription, then removes files and the account.                                                                                                                            | Test `workerSecurity`; Database                                         |
| 15  | Medium   | A late or replayed Stripe event could change a plan wrongly.                                                                                                | Signature and age checked, then the subscription is read from Stripe again.                                                                                                                                                      | Test `workerSecurity`, `plus`                                           |
| 16  | Medium   | Restoring a backup was not checked, and could replace what was there.                                                                                       | Checksums for every part; restoring only adds. A passphrase backup uses AES-256-GCM with PBKDF2 (600,000 rounds).                                                                                                                | Test `backupSafety`; Browser                                            |
| 17  | Low      | Links in synced data and backups could be `javascript:`; catalog passwords could follow a link to another server.                                           | Web addresses only; the password goes only to the catalog's own server over HTTPS.                                                                                                                                               | Test `unsafeContent`                                                    |
| 18  | Low      | Limits were kept per server instance only.                                                                                                                  | Cloudflare rate limiting, and limits kept in the database for sign-in and guests.                                                                                                                                                | Test; Database. Live: 60 of 80 quick requests from one address refused  |
| 19  | Low      | Limits counted each IPv6 address, so one connection could get past them by changing address.                                                                | IPv6 is counted by its network (/64), however the address is written, in every limit.                                                                                                                                            | Test `workerSecurity`                                                   |

### Added December 29, 2026

- Noema asks each person to confirm they are 18 or over before first use. This is their own statement, not a check.
- "Share notes" starts off for everyone; an earlier "on" is not carried over.
- A note edited on two devices is never overwritten: updates are conditional on the version read, and both texts are kept.
  Tests: `noteSync.test.ts`.
- A book's file leaves the device only after the same bytes were read back from the person's own storage. Tests:
  `availability.test.ts`.
- Note versions and drafts stay on the device, in the profile's own database, and go with "Delete data on this device".

## Checked on the live site

- The headers are sent, and the privacy page is the new one.
- Opening Noesis as a guest and importing a book sent nothing to Supabase.
- A test EPUB with hidden scripts opened as text and ran nothing. A PDF and Noesis Notes opened.
- Without sign-in, Noema (401), cloud storage (403) and account deletion (401) refuse. An unsigned Stripe message and a
  private network address are refused (400).
- Passkey sign-in asks for `noesis.proairetos.com` and requires user verification.
- Users, notes and files were the same in number as before (294, 16 and 9).

## The six anonymous-account advisories

Supabase warns when a policy for `authenticated` also covers anonymous sessions.

- Reminders, passkeys, plan and Noema use: anonymous sessions are now excluded.
- Notes and account files: anonymous sessions can no longer add or change anything. They can still **read and delete
  their own**, on purpose, so guests can recover the notes an earlier version put online.

Checked after the migration went live: two of the six remain, for notes and for account files, for that last reason. They can be cleared later by removing guest reading, once those notes have been recovered.

## Encryption

- **In transit:** all connections use HTTPS.
- **On the device:** Noesis does not encrypt. Separate storage per account stops the app from mixing accounts; it does not
  stop someone who can open the browser's developer tools.
- **In the account and cloud storage:** not end-to-end encrypted, and the app and privacy page say so.
- **Backup with a passphrase:** encrypted on the device, and tested, including tampering and a wrong passphrase.

End-to-end encryption for synced data was evaluated and not built. It needs a key only the person holds, a recovery
method, a way to move the key between devices and a migration, and it would change password reset (a reset would lose the
data without the recovery key). It should be its own project; nothing in the app claims it.

## What remains

1. A signed-out or deleted account's token works until it expires, up to an hour. Account deletion removes the data at once.
2. Cloud keys and saved catalog and WebDAV passwords sit unencrypted in the browser. The policy against outside scripts is
   the main protection.
3. WebDAV logins pass through the Worker. They are not stored.
4. The leaked-password check runs in the browser and lets a password through if the service cannot be reached. The
   Supabase setting below is the real enforcement.
5. Noema runs on Gemini's unpaid service, by the owner's choice (December 29). Google may use what is sent to improve its
   products, and people may read it. The app, the guest question and the privacy page say so. Google's terms also limit
   that service: apps offered to people in the EEA, Switzerland and the UK must use the paid one. Noema and new Noesis Plus
   subscriptions are therefore refused there (`noemaRegion.ts`), by the country Cloudflare gives for the connection; a
   VPN can get around that. Unknown places and Tor are refused too. Also, the API is not for apps likely to be used by people under 18. Noema asks people to confirm they are 18 or over before
   the first question. That is their own statement, kept on the device; it is not verified. Notes are shared with Noema
   only after the person turns that on.
6. Images, media and connections are allowed to any HTTPS address, because covers and personal catalogs can be anywhere. A
   script that got past the policy could send data out.
7. "Find related passages" runs code from jsDelivr in a worker with its own policy. It is pinned to a version but not
   checked by hash.
8. Adding a passkey does not ask for the password again.
9. Two checkouts opened at once could make two subscriptions.
10. Folders synced by older versions have no account mark. Noesis judges by their contents and asks when unsure.
11. Backups from the first version have no checksums, so only their format can be checked.
12. Withdrawing Google access affects every device. Microsoft access can only be withdrawn on Microsoft's page.
13. Only `https://proairetos.com` may embed Noesis, not `www.proairetos.com`.
14. Not tried live: a real passkey on a phone, real Google, Microsoft and Dropbox consent screens, a real Stripe payment, and the iPhone and Android apps.

## Production steps, in order

Steps 1 to 4 are done. A push to `main` deploys.

1. **Database backup:** not taken before the migration, which changed permissions and added columns, not notes or files.
   Counts were the same before and after (294 users, 16 notes, 9 files).
2. **Migration: done.** `supabase/migrations/20261228224401_security_hardening.sql`. Tried on the live database in a
   transaction that was rolled back: a guest reads only its own notes and cannot add one, an account sees nobody else's
   and cannot write as someone else, and a signed-out caller is refused.
3. **Worker's secrets: all present** (Cloudflare shows names, not values): `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GOOGLE_DRIVE_CLIENT_SECRET`,
   `ONEDRIVE_CLIENT_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. Without the first, Noema, passkeys and account
   deletion refuse.
4. **Merge and deploy: done.** Both rate limits are in place. The version before it starts with `d5542232`, if a
   rollback is ever needed; the migration can stay.
5. **Supabase, Authentication:** minimum password length 10 is set and was tested. Leaked-password protection needs the Pro
   plan and stays off; the app's own check remains.
   Keep anonymous sign-ins on only if guests should be able to use Noema, and add a CAPTCHA if they are abused.
6. **Google Cloud console:** list `drive.file` and `drive.readonly` on the consent screen. `drive.readonly` is a restricted
   scope and may need Google's review.
7. **Microsoft Entra:** permissions `Files.ReadWrite.AppFolder`, `Files.Read` and `offline_access`; implicit grant off.
8. **Gemini:** stays on the unpaid service. If that changes, update "Noema and AI" in `public/privacy.html`, and the
   wording in Settings, the intro and `src/lib/noemaAccess.ts`.
9. **Verify, signed in:** your books and notes are there; add and use a passkey; ask Noema; open a book from cloud storage;
   open Noesis inside ProairetOS. What needs no account was checked, see above.
10. **Cloudflare Web Analytics:** turned off for `proairetos.com` (December 29).
11. **Tidy up, optional:** the Worker secrets `STRIPE_SERVICE_KEY` and `NOESIS_OWNER` are not used by the code.
12. **Later, with your approval:** delete old guest accounts. 240 of 292 were more than 30 days old, but some own notes, so
    those should be kept until their owners have had time to open Noesis.

People who connected Drive or OneDrive earlier stay connected with the wider permission until they reconnect.
