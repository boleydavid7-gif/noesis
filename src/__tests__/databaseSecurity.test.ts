// @vitest-environment node
// The migrations run on a real Postgres (PGlite, in memory), with the parts of Supabase they lean on, and then each
// kind of session tries what it should and should not be able to do.
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const ADA = '11111111-1111-4111-8111-111111111111'
const EVE = '22222222-2222-4222-8222-222222222222'
const GUEST = '33333333-3333-4333-8333-333333333333'
const db = new PGlite()

const SUPABASE = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, is_anonymous boolean default false);
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
alter table storage.objects enable row level security;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant execute on all functions in schema auth, storage to anon, authenticated, service_role;
grant all on all tables in schema storage to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`

type Who = { role: 'anon' | 'authenticated' | 'service_role'; sub?: string; is_anonymous?: boolean }
const anon: Who = { role: 'anon' }
const ada: Who = { role: 'authenticated', sub: ADA, is_anonymous: false }
const eve: Who = { role: 'authenticated', sub: EVE, is_anonymous: false }
const guest: Who = { role: 'authenticated', sub: GUEST, is_anonymous: true }
const service: Who = { role: 'service_role' }

/** Runs one statement as a session; everything it did is undone unless `keep`. */
async function as(who: Who, sql: string, keep = false): Promise<{ rows: unknown[]; count: number; error?: string }> {
  await db.exec('begin')
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(who)])
    await db.exec(`set local role ${who.role}`)
    const out = await db.query(sql)
    await db.exec(keep ? 'commit' : 'rollback')
    return { rows: out.rows, count: out.affectedRows ?? 0 }
  } catch (cause) {
    await db.exec('rollback')
    return { rows: [], count: 0, error: String(cause) }
  }
}

const TABLES = [
  'knowledge_items',
  'noesis_passkeys',
  'noesis_passkey_challenges',
  'noesis_review_push',
  'noesis_plus',
  'noesis_noema_use',
  'noesis_rate',
]

beforeAll(async () => {
  await db.exec(SUPABASE)
  const files = readdirSync('supabase/migrations').sort()
  for (const file of files.slice(0, -1)) await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'))
  await db.exec(`
    insert into auth.users values ('${ADA}', false), ('${EVE}', false), ('${GUEST}', true);
    insert into knowledge_items (user_id, title) values ('${ADA}', 'Ada''s note'), ('${GUEST}', 'An old guest note');
    insert into noesis_plus (user_id, status) values ('${ADA}', 'active');
    insert into noesis_noema_use values ('${ADA}', '2026-12', 3);
    insert into storage.objects (bucket_id, name) values
      ('noesis-backups', '${ADA}/data/state.json'), ('noesis-backups', '${GUEST}/data/state.json');
  `)
  // The hardening runs over data that is already there, and can run twice.
  const last = readFileSync(`supabase/migrations/${files.at(-1)}`, 'utf8')
  await db.exec(last)
  await db.exec(last)
}, 60_000)

describe('the hardening migration', () => {
  it('keeps every note and file', async () => {
    expect((await db.query('select * from knowledge_items')).rows).toHaveLength(2)
    expect((await db.query('select * from storage.objects')).rows).toHaveLength(2)
  })
})

describe('someone not signed in', () => {
  it.each(TABLES)('cannot touch %s', async (table) => {
    for (const sql of [`select * from ${table}`, `delete from ${table}`, `truncate ${table}`])
      expect((await as(anon, sql)).error).toMatch(/permission denied/)
  })
})

describe('another account', () => {
  it('sees and changes nothing of Ada’s', async () => {
    for (const table of ['knowledge_items', 'noesis_plus', 'noesis_noema_use', 'storage.objects'])
      expect((await as(eve, `select * from ${table}`)).rows).toEqual([])
    expect((await as(eve, `update knowledge_items set title = 'x'`)).count).toBe(0)
    expect((await as(eve, `delete from knowledge_items`)).count).toBe(0)
    expect((await as(eve, `delete from storage.objects`)).count).toBe(0)
  })
  it('cannot write into Ada’s account', async () => {
    const wrote = [
      `insert into knowledge_items (user_id, title) values ('${ADA}', 'x')`,
      `insert into storage.objects (bucket_id, name) values ('noesis-backups', '${ADA}/data/x.json')`,
      `insert into noesis_review_push (endpoint, user_id, p256dh, auth) values ('https://fcm.googleapis.com/a', '${ADA}', 'x', 'x')`,
    ]
    for (const sql of wrote) expect((await as(eve, sql)).error).toMatch(/row-level security/)
  })
  it('cannot give a note away', async () => {
    expect((await as(ada, `update knowledge_items set user_id = '${EVE}'`)).error).toMatch(/row-level security/)
  })
})

describe('an account', () => {
  it('uses its own notes and files, and can delete files', async () => {
    expect((await as(ada, 'select * from knowledge_items')).rows).toHaveLength(1)
    expect((await as(ada, `insert into knowledge_items (user_id, title) values ('${ADA}', 'x')`)).count).toBe(1)
    expect((await as(ada, `delete from storage.objects`)).count).toBe(1)
  })
  it('cannot register a passkey, a plan or a count behind the server’s back', async () => {
    const wrote = [
      `insert into noesis_passkeys (credential_id, user_id, public_key, algorithm, rp_id) values ('c', '${ADA}', 'k', -7, 'x')`,
      `update noesis_passkeys set counter = 0`,
      `update noesis_plus set status = 'active'`,
      `insert into noesis_plus (user_id, status) values ('${ADA}', 'active')`,
      `update noesis_noema_use set used = 0`,
      `delete from noesis_noema_use`,
      `select noesis_take_noema('${ADA}', '2026-12', 999)`,
      `select noesis_rate_take('x', 1, 1)`,
      `truncate knowledge_items`,
    ]
    for (const sql of wrote) expect((await as(ada, sql)).error, sql).toMatch(/permission denied/)
  })
  it('can only leave a real push service as its reminder address', async () => {
    const leave = (endpoint: string) =>
      as(
        ada,
        `insert into noesis_review_push (endpoint, user_id, p256dh, auth) values ('${endpoint}', '${ADA}', 'x', 'x')`,
      )
    expect((await leave('https://web.push.apple.com/abc')).count).toBe(1)
    expect((await leave('https://updates.push.services.mozilla.com/wpush/v2/x')).count).toBe(1)
    expect((await leave('https://fcm.googleapis.com.evil.example/x')).error).toMatch(/noesis_review_push_service/)
    expect((await leave('https://10.0.0.1/x')).error).toMatch(/noesis_review_push_service/)
  })
})

describe('a guest session', () => {
  it('keeps what it stored before: it can read and delete its own notes', async () => {
    expect((await as(guest, 'select title from knowledge_items')).rows).toEqual([{ title: 'An old guest note' }])
    expect((await as(guest, 'delete from knowledge_items')).count).toBe(1)
    expect((await as(guest, 'select * from storage.objects')).rows).toHaveLength(1)
  })
  it('stores nothing new online', async () => {
    const wrote = [
      `insert into knowledge_items (user_id, title) values ('${GUEST}', 'x')`,
      `update knowledge_items set title = 'x'`,
      `insert into storage.objects (bucket_id, name) values ('noesis-backups', '${GUEST}/data/x.json')`,
      `insert into noesis_review_push (endpoint, user_id, p256dh, auth) values ('https://fcm.googleapis.com/a', '${GUEST}', 'x', 'x')`,
    ]
    for (const sql of wrote) expect((await as(guest, sql)).error, sql).toMatch(/row-level security/)
  })
})

describe('limits', () => {
  it('stop at the number given, and start again after their time', async () => {
    const take = async () =>
      ((await as(service, `select noesis_rate_take('k', 2, 60) as ok`, true)).rows[0] as { ok: boolean }).ok
    expect([await take(), await take(), await take()]).toEqual([true, true, false])
    await db.exec(`update noesis_rate set resets_at = now() - interval '1 second'`)
    expect(await take()).toBe(true)
  })
  it('count Noema up to the month’s allowance and no further', async () => {
    const take = async (limit: number) =>
      (
        (await as(service, `select noesis_take_noema('${EVE}', '2026-12', ${limit}) as used`, true)).rows[0] as {
          used: number | null
        }
      ).used
    expect([await take(2), await take(2), await take(2), await take(0)]).toEqual([1, 2, null, null])
  })
})

describe('deleting an account', () => {
  it('takes its notes, plan and counts with it, and nobody else’s', async () => {
    await db.exec('begin')
    await db.exec(`delete from auth.users where id = '${ADA}'`)
    expect((await db.query('select user_id from knowledge_items')).rows).toEqual([{ user_id: GUEST }])
    expect((await db.query('select * from noesis_plus')).rows).toEqual([])
    await db.exec('rollback')
  })
})
