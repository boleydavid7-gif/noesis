-- Security hardening. Safe to run more than once; it deletes no books, notes, accounts or files.
--
-- What it changes:
--   1. Table rights are cut to what the app uses. Until now `anon` and `authenticated` held every right on every
--      table (Supabase's defaults), with row-level security as the only thing in the way.
--   2. Guest (anonymous) sessions can no longer write to the account tables or the account's files. Notes a guest
--      session stored earlier can still be read and deleted by that same session, so nothing is lost.
--   3. Account files can be deleted by their owner. There was no delete policy, so deletions were silently ignored.
--   4. Passkeys are written only by the server, after it has verified the registration.
--   5. Rate limits that hold across the whole service (noesis_rate_take), used by Noema and sign-in.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Rights
-- ---------------------------------------------------------------------------------------------------------------

revoke all on public.knowledge_items, public.noesis_passkeys, public.noesis_passkey_challenges,
  public.noesis_review_push, public.noesis_plus, public.noesis_noema_use from anon, authenticated;

grant select, insert, update, delete on public.knowledge_items to authenticated;
grant select, insert, update, delete on public.noesis_review_push to authenticated;
grant select, delete on public.noesis_passkeys to authenticated;
grant select on public.noesis_plus, public.noesis_noema_use to authenticated;

-- Tables and functions made later start closed, and are opened on purpose.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

revoke all on function public.noesis_update_knowledge_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Row-level security: the owner only, and (for writing) a real account only
-- ---------------------------------------------------------------------------------------------------------------

drop policy if exists "Noesis users manage their own knowledge items" on public.knowledge_items;
drop policy if exists "Owners read their notes" on public.knowledge_items;
drop policy if exists "Owners delete their notes" on public.knowledge_items;
drop policy if exists "Accounts add their notes" on public.knowledge_items;
drop policy if exists "Accounts change their notes" on public.knowledge_items;
create policy "Owners read their notes" on public.knowledge_items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owners delete their notes" on public.knowledge_items
  for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Accounts add their notes" on public.knowledge_items
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
  );
create policy "Accounts change their notes" on public.knowledge_items
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
  );

drop policy if exists "Noesis users manage their own reminders" on public.noesis_review_push;
drop policy if exists "Accounts manage their reminders" on public.noesis_review_push;
create policy "Accounts manage their reminders" on public.noesis_review_push
  for all to authenticated
  using (
    (select auth.uid()) = user_id
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
  )
  with check (
    (select auth.uid()) = user_id
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
  );

drop policy if exists "Noesis users manage their own passkeys" on public.noesis_passkeys;
drop policy if exists "Accounts read their passkeys" on public.noesis_passkeys;
drop policy if exists "Accounts remove their passkeys" on public.noesis_passkeys;
create policy "Accounts read their passkeys" on public.noesis_passkeys
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
  );
create policy "Accounts remove their passkeys" on public.noesis_passkeys
  for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
  );

drop policy if exists "Noesis users read their own plan" on public.noesis_plus;
drop policy if exists "Accounts read their plan" on public.noesis_plus;
create policy "Accounts read their plan" on public.noesis_plus
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
  );

drop policy if exists "Noesis users read their own Noema use" on public.noesis_noema_use;
drop policy if exists "Accounts read their Noema use" on public.noesis_noema_use;
create policy "Accounts read their Noema use" on public.noesis_noema_use
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
  );

-- ---------------------------------------------------------------------------------------------------------------
-- 3. The account's files
-- ---------------------------------------------------------------------------------------------------------------

drop policy if exists "Noesis users upload their own backups" on storage.objects;
drop policy if exists "Noesis users read their own backups" on storage.objects;
drop policy if exists "Noesis users update their own backups" on storage.objects;
drop policy if exists "Noesis users delete their own backups" on storage.objects;
create policy "Noesis users read their own backups" on storage.objects
  for select to authenticated
  using (bucket_id = 'noesis-backups' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "Noesis users delete their own backups" on storage.objects
  for delete to authenticated
  using (bucket_id = 'noesis-backups' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "Noesis users upload their own backups" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'noesis-backups'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
  );
create policy "Noesis users update their own backups" on storage.objects
  for update to authenticated
  using (bucket_id = 'noesis-backups' and (storage.foldername(name))[1] = (select auth.uid()::text))
  with check (
    bucket_id = 'noesis-backups'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and not coalesce((select (auth.jwt() ->> 'is_anonymous')::boolean), false)
  );

-- Private, and no single file over 25 MB: the account holds lists, settings, covers and fonts; books are kept on the
-- device and in the person's own cloud storage.
update storage.buckets set public = false, file_size_limit = 26214400 where id = 'noesis-backups';

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Passkeys, registered through the server
-- ---------------------------------------------------------------------------------------------------------------

alter table public.noesis_passkeys add column if not exists counter bigint not null default 0;
alter table public.noesis_passkeys add column if not exists transports text[] not null default '{}';
alter table public.noesis_passkeys add column if not exists backed_up boolean not null default false;
-- 'cose': verified and stored by the server. 'browser': added by the older app without a server check; those no
-- longer sign in and have to be added again.
alter table public.noesis_passkeys add column if not exists key_format text not null default 'browser';

alter table public.noesis_passkey_challenges add column if not exists user_id uuid
  references auth.users (id) on delete cascade;
alter table public.noesis_passkey_challenges add column if not exists purpose text not null default 'authenticate';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'noesis_passkey_challenges_purpose') then
    alter table public.noesis_passkey_challenges add constraint noesis_passkey_challenges_purpose
      check (purpose in ('register', 'authenticate') and (purpose = 'authenticate' or user_id is not null));
  end if;
  -- The server sends to these addresses, so only the browsers' own push services may be named.
  if not exists (select 1 from pg_constraint where conname = 'noesis_review_push_service') then
    alter table public.noesis_review_push add constraint noesis_review_push_service check (
      endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)/'
    ) not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. Limits
-- ---------------------------------------------------------------------------------------------------------------

create table if not exists public.noesis_rate (
  key text primary key check (char_length(key) <= 200),
  used integer not null,
  resets_at timestamptz not null
);
alter table public.noesis_rate enable row level security;
revoke all on public.noesis_rate from public, anon, authenticated;
grant select, insert, update, delete on public.noesis_rate to service_role;
create index if not exists noesis_rate_resets on public.noesis_rate (resets_at);

-- Takes one from a limit and says whether there was one to take. Counting and checking are one step.
create or replace function public.noesis_rate_take(p_key text, p_limit integer, p_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  took integer;
begin
  if p_limit < 1 then
    return false;
  end if;
  if random() < 0.02 then
    delete from public.noesis_rate where resets_at < now() - interval '1 hour';
  end if;
  insert into public.noesis_rate as r (key, used, resets_at)
  values (p_key, 1, now() + make_interval(secs => p_seconds))
  on conflict (key) do update
    set used = case when r.resets_at <= now() then 1 else r.used + 1 end,
        resets_at = case when r.resets_at <= now() then excluded.resets_at else r.resets_at end
    where r.resets_at <= now() or r.used < p_limit
  returning used into took;
  return took is not null;
end;
$$;
revoke all on function public.noesis_rate_take(text, integer, integer) from public, anon, authenticated;
grant execute on function public.noesis_rate_take(text, integer, integer) to service_role;

-- As before, and a limit below one now takes nothing.
create or replace function public.noesis_take_noema(p_user uuid, p_month text, p_limit integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_count integer;
begin
  if p_limit < 1 then
    return null;
  end if;
  insert into public.noesis_noema_use as u (user_id, month, used)
  values (p_user, p_month, 1)
  on conflict (user_id, month) do update
    set used = u.used + 1
    where u.used < p_limit
  returning used into next_count;
  return next_count;
end;
$$;
revoke all on function public.noesis_take_noema(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.noesis_take_noema(uuid, text, integer) to service_role;
