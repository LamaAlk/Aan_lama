-- ════════════════════════════════════════════════════════════════════
--  Lama Planner (رقيم) — database setup for Supabase
--  Paste this whole file in Supabase → SQL Editor → New query → Run.
--  It is safe to run again: it only creates what is missing and replaces
--  functions and rules with their latest version.
--
--  Principles
--   • Everything is private unless the owner chose to share it.
--   • A user is identified by a 7-character code; the Auth e-mail is
--     "<code>@raqim.codes". Only such accounts (and the admin) can sign up.
--   • Only the admin account (admin@raqim.codes — not a real mailbox, created by
--     hand in Authentication → Users) issues flags and publishes the shared library.
--   • Nobody signs in with Gmail or any real e-mail.
-- ════════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

-- ── who is the admin ────────────────────────────────────────────────
create or replace function public.is_admin() returns boolean
language sql stable as $$
  select coalesce(lower(auth.jwt() ->> 'email') = 'admin@raqim.codes', false)
$$;

-- ── only code accounts may sign up (the admin is created by hand) ──
create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is null then
    raise exception 'Sign-up needs a Raqim code';
  end if;
  if lower(new.email) = 'admin@raqim.codes' then
    return new;
  end if;
  if lower(new.email) !~ '^[abcdefghjkmnpqrstuvwxyz23456789]{7}@raqim\.codes$' then
    raise exception 'Sign-up is only allowed with a Raqim code';
  end if;
  return new;
end $$;

drop trigger if exists guard_signup on auth.users;
create trigger guard_signup before insert on auth.users
  for each row execute function public.guard_signup();

-- ════════════════════════════════════════════════════════════ tables

create table if not exists public.profiles (
  uid uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{7}$'),
  name text not null check (char_length(name) between 1 and 40),
  now_status text not null default '' check (char_length(now_status) <= 120),
  sahifa_privacy text not null default 'only_me' check (sahifa_privacy in ('only_me','friends','public')),
  gift_privacy text not null default 'only_me' check (gift_privacy in ('only_me','friends','public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_blobs (
  owner uuid not null references auth.users(id) on delete cascade,
  name text not null check (name in ('state','stickers')),
  data text not null,
  saved_at timestamptz not null default now(),
  primary key (owner, name)
);

create table if not exists public.friends (
  owner uuid not null references auth.users(id) on delete cascade,
  friend uuid not null references auth.users(id) on delete cascade,
  code text not null,
  name text not null,
  added_at timestamptz not null default now(),
  primary key (owner, friend),
  check (owner <> friend)
);

create table if not exists public.plan_perms (
  owner uuid not null references auth.users(id) on delete cascade,
  plan_id text not null check (char_length(plan_id) <= 128),
  name text not null default '',
  follow text not null default 'only_me' check (follow in ('only_me','friends','public')),
  details text not null default 'only_me' check (details in ('only_me','friends','public')),
  posts text not null default 'only_me' check (posts in ('only_me','friends','public')),
  primary key (owner, plan_id)
);

create table if not exists public.plan_followers (
  owner uuid not null references auth.users(id) on delete cascade,
  plan_id text not null,
  follower uuid not null references auth.users(id) on delete cascade,
  follower_code text not null,
  follower_name text not null,
  created_at timestamptz not null default now(),
  primary key (owner, plan_id, follower)
);

create table if not exists public.inbox (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('sticker_gift','friend_added','plan_follow','plan_post','reset_request')),
  from_uid uuid not null references auth.users(id) on delete cascade,
  from_code text not null,
  from_name text not null,
  image text check (image is null or char_length(image) < 400000),
  note text check (note is null or char_length(note) <= 120),
  plan_id text,
  plan_name text,
  post_id uuid,
  post_title text,
  read boolean not null default false,
  accepted boolean,
  created_at timestamptz not null default now()
);
create index if not exists inbox_owner_idx on public.inbox (owner, created_at desc);
alter table public.inbox add column if not exists reset_id uuid;
-- Older installs: widen the allowed types.
alter table public.inbox drop constraint if exists inbox_type_check;
alter table public.inbox add constraint inbox_type_check
  check (type in ('sticker_gift','friend_added','plan_follow','plan_post','reset_request'));

-- Recovery contact: a trusted person (by code) who can approve a password reset.
create table if not exists public.recovery_contacts (
  owner uuid primary key references auth.users(id) on delete cascade,
  contact uuid not null references auth.users(id) on delete cascade,
  check (owner <> contact)
);

-- Password reset requests (created by someone who forgot the password, approved by the contact).
create table if not exists public.reset_requests (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  contact uuid not null references auth.users(id) on delete cascade,
  token_hash text not null,
  status text not null default 'pending' check (status in ('pending','approved','denied','done')),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists reset_owner_idx on public.reset_requests (owner, created_at desc);

create table if not exists public.sahifa_views (
  owner uuid not null references auth.users(id) on delete cascade,
  level text not null check (level in ('friends','public')),
  owner_code text not null,
  owner_name text not null,
  now_status text not null default '',
  state_json text not null default '{}',
  stickers_json text not null default '[]',
  gift_allowed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner, level)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null references auth.users(id) on delete cascade,
  author_code text not null,
  author_name text not null,
  title text not null default '' check (char_length(title) <= 160),
  text text not null default '' check (char_length(text) <= 4000),
  image text check (image is null or char_length(image) < 700000),
  flags text[] not null default '{}' check (cardinality(flags) <= 10),
  visibility text not null check (visibility in ('friends','public')),
  date_str text not null,
  plan_id text,
  plan_name text,
  created_at timestamptz not null default now()
);
create index if not exists posts_flags_idx on public.posts using gin (flags);
create index if not exists posts_author_idx on public.posts (author, created_at desc);

create table if not exists public.flags (
  id text primary key check (char_length(id) between 1 and 40),
  label text not null check (char_length(label) between 1 and 40),
  kind text not null check (kind in ('daily','standing')),
  active boolean not null default true,
  sort_order int not null default 0
);

-- The library every new account starts with (verses, dhikr, duas, notebook styles).
create table if not exists public.shared_library (
  id text primary key check (id = 'main'),
  data text not null,
  updated_at timestamptz not null default now()
);

insert into public.flags (id, label, kind, active, sort_order) values
  ('today', 'اليوم', 'daily', true, 1),
  ('project_journey', 'رحلة مشروع', 'standing', true, 2)
on conflict (id) do nothing;

-- ════════════════════════════════════════════════════════════ helpers

-- "p_owner added the signed-in user as a friend"
create or replace function public.added_me(p_owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from friends f where f.owner = p_owner and f.friend = auth.uid())
$$;

create or replace function public.allowed_by(p_level text, p_owner uuid) returns boolean
language sql stable as $$
  select auth.uid() is not null
     and (p_level = 'public' or (p_level = 'friends' and public.added_me(p_owner)))
$$;

create or replace function public.my_code() returns text
language sql stable security definer set search_path = public as $$
  select code from profiles where uid = auth.uid()
$$;

create or replace function public.my_name() returns text
language sql stable security definer set search_path = public as $$
  select name from profiles where uid = auth.uid()
$$;

create or replace function public.gift_privacy_of(p_uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select gift_privacy from profiles where uid = p_uid
$$;

create or replace function public.follow_permission(p_owner uuid, p_plan text) returns text
language sql stable security definer set search_path = public as $$
  select follow from plan_perms where owner = p_owner and plan_id = p_plan
$$;

-- Find an account by its code (exact match only — codes can't be listed).
create or replace function public.lookup_code(p_code text)
returns table (uid uuid, code text, name text)
language sql stable security definer set search_path = public as $$
  select p.uid, p.code, p.name from profiles p
  where auth.uid() is not null and p.code = upper(p_code)
$$;

-- Another user's card. "What I'm doing now" is shown only if the sahifa is shared with you.
create or replace function public.get_profile(p_uid uuid)
returns table (uid uuid, code text, name text, now_status text, sahifa_privacy text, gift_privacy text)
language sql stable security definer set search_path = public as $$
  select p.uid, p.code, p.name,
         case when p.uid = auth.uid() or public.allowed_by(p.sahifa_privacy, p.uid) then p.now_status else '' end,
         p.sahifa_privacy, p.gift_privacy
  from profiles p
  where auth.uid() is not null and p.uid = p_uid
$$;

revoke execute on function public.lookup_code(text) from anon, public;
revoke execute on function public.get_profile(uuid) from anon, public;
grant execute on function public.lookup_code(text) to authenticated;
grant execute on function public.get_profile(uuid) to authenticated;

-- ── password recovery through a trusted contact ───────────────────

create or replace function public.set_recovery_contact(p_code text)
returns table (uid uuid, code text, name text)
language plpgsql security definer set search_path = public as $$
declare v_contact profiles%rowtype;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_code is null or p_code = '' then
    delete from recovery_contacts where owner = auth.uid();
    return;
  end if;
  select * into v_contact from profiles where profiles.code = upper(p_code);
  if not found then raise exception 'code not found'; end if;
  if v_contact.uid = auth.uid() then raise exception 'cannot be yourself'; end if;
  insert into recovery_contacts (owner, contact) values (auth.uid(), v_contact.uid)
    on conflict (owner) do update set contact = excluded.contact;
  return query select v_contact.uid, v_contact.code, v_contact.name;
end $$;

create or replace function public.my_recovery_contact()
returns table (uid uuid, code text, name text)
language sql stable security definer set search_path = public as $$
  select p.uid, p.code, p.name from recovery_contacts r join profiles p on p.uid = r.contact
  where r.owner = auth.uid()
$$;

-- Step 1 (signed out): someone who forgot the password asks for a reset.
-- Returns the request id; the caller keeps p_token secret and uses it in step 3.
create or replace function public.request_password_reset(p_code text, p_token text)
returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_owner profiles%rowtype; v_contact uuid; v_id uuid;
begin
  if p_token is null or char_length(p_token) < 24 then raise exception 'bad token'; end if;
  select * into v_owner from profiles where code = upper(p_code);
  if not found then raise exception 'no_account'; end if;
  select contact into v_contact from recovery_contacts where owner = v_owner.uid;
  if v_contact is null then raise exception 'no_contact'; end if;
  if exists (select 1 from reset_requests where owner = v_owner.uid and created_at > now() - interval '10 minutes') then
    raise exception 'too_soon';
  end if;
  insert into reset_requests (owner, contact, token_hash)
    values (v_owner.uid, v_contact, encode(digest(p_token, 'sha256'), 'hex'))
    returning id into v_id;
  insert into inbox (owner, type, from_uid, from_code, from_name, reset_id)
    values (v_contact, 'reset_request', v_owner.uid, v_owner.code, v_owner.name, v_id);
  return v_id;
end $$;

-- Step 2 (the contact, signed in): approve or deny.
create or replace function public.answer_password_reset(p_request uuid, p_approve boolean)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update reset_requests
     set status = case when p_approve then 'approved' else 'denied' end, answered_at = now()
   where id = p_request and contact = auth.uid() and status = 'pending'
     and created_at > now() - interval '24 hours';
  if not found then raise exception 'not_allowed'; end if;
  update inbox set read = true, accepted = p_approve where reset_id = p_request and owner = auth.uid();
end $$;

-- The requester checks the status with the secret token.
create or replace function public.password_reset_status(p_request uuid, p_token text)
returns text
language sql stable security definer set search_path = public, extensions as $$
  select status from reset_requests
  where id = p_request and token_hash = encode(digest(p_token, 'sha256'), 'hex')
$$;

-- Step 3 (signed out): after approval, set the new password (within 30 minutes of approval).
create or replace function public.complete_password_reset(p_request uuid, p_token text, p_new_password text)
returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
declare v_req reset_requests%rowtype;
begin
  if p_new_password is null or char_length(p_new_password) < 6 then raise exception 'weak_password'; end if;
  select * into v_req from reset_requests
   where id = p_request and token_hash = encode(digest(p_token, 'sha256'), 'hex');
  if not found or v_req.status <> 'approved' or v_req.answered_at < now() - interval '30 minutes' then
    raise exception 'not_allowed';
  end if;
  update auth.users
     set encrypted_password = crypt(p_new_password, gen_salt('bf')), updated_at = now()
   where id = v_req.owner;
  -- Sign the account out everywhere (best effort; table layout can differ between versions).
  begin
    delete from auth.refresh_tokens where user_id::text = v_req.owner::text;
  exception when others then null;
  end;
  update reset_requests set status = 'done' where id = p_request;
end $$;

revoke execute on function public.request_password_reset(text, text) from public;
revoke execute on function public.password_reset_status(uuid, text) from public;
revoke execute on function public.complete_password_reset(uuid, text, text) from public;
grant execute on function public.request_password_reset(text, text) to anon, authenticated;
grant execute on function public.password_reset_status(uuid, text) to anon, authenticated;
grant execute on function public.complete_password_reset(uuid, text, text) to anon, authenticated;
revoke execute on function public.set_recovery_contact(text) from anon, public;
revoke execute on function public.answer_password_reset(uuid, boolean) from anon, public;
revoke execute on function public.my_recovery_contact() from anon, public;
grant execute on function public.set_recovery_contact(text) to authenticated;
grant execute on function public.answer_password_reset(uuid, boolean) to authenticated;
grant execute on function public.my_recovery_contact() to authenticated;

-- A profile's code and owner never change.
create or replace function public.lock_profile_code() returns trigger
language plpgsql as $$
begin
  new.code := old.code;
  new.uid := old.uid;
  new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists lock_profile_code on public.profiles;
create trigger lock_profile_code before update on public.profiles
  for each row execute function public.lock_profile_code();

-- Keep the name in friends lists and views in step when someone renames.
create or replace function public.propagate_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.name is distinct from old.name then
    update friends set name = new.name where friend = new.uid;
  end if;
  return new;
end $$;
drop trigger if exists propagate_name on public.profiles;
create trigger propagate_name after update on public.profiles
  for each row execute function public.propagate_name();

-- ════════════════════════════════════════════════════════════ API access
-- Tables are reachable by signed-in users (and flags by everyone); the rules below decide which rows.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  public.profiles, public.user_blobs, public.friends, public.plan_perms, public.plan_followers,
  public.inbox, public.sahifa_views, public.posts, public.flags, public.shared_library
  to authenticated;
grant select on public.flags, public.shared_library to anon;
grant execute on function public.is_admin(), public.added_me(uuid), public.allowed_by(text, uuid),
  public.my_code(), public.my_name(), public.gift_privacy_of(uuid), public.follow_permission(uuid, text)
  to authenticated;

-- ════════════════════════════════════════════════════════════ row-level security

alter table public.profiles       enable row level security;
alter table public.user_blobs     enable row level security;
alter table public.friends        enable row level security;
alter table public.plan_perms     enable row level security;
alter table public.plan_followers enable row level security;
alter table public.inbox          enable row level security;
alter table public.sahifa_views   enable row level security;
alter table public.posts          enable row level security;
alter table public.flags          enable row level security;
alter table public.shared_library enable row level security;
-- Only reachable through the functions above (no direct access at all).
alter table public.recovery_contacts enable row level security;
alter table public.reset_requests enable row level security;

-- Start clean so re-running this file updates every rule.
do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public'
             and tablename in ('profiles','user_blobs','friends','plan_perms','plan_followers',
                               'inbox','sahifa_views','posts','flags','shared_library')
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- profiles: you read and edit only your own row (others go through get_profile / lookup_code)
create policy profiles_select on public.profiles for select using (uid = auth.uid());
create policy profiles_insert on public.profiles for insert with check (
  uid = auth.uid()
  and (code = upper(split_part(auth.jwt() ->> 'email', '@', 1)) or public.is_admin())
);
create policy profiles_update on public.profiles for update using (uid = auth.uid()) with check (uid = auth.uid());

-- user_blobs: owner only
create policy blobs_all on public.user_blobs for all
  using (owner = auth.uid()) with check (owner = auth.uid());

-- friends: owner only
create policy friends_all on public.friends for all
  using (owner = auth.uid()) with check (owner = auth.uid());

-- plan_perms: any signed-in user can read (needed to know if they may follow); owner writes
create policy perms_select on public.plan_perms for select using (auth.uid() is not null);
create policy perms_write on public.plan_perms for all
  using (owner = auth.uid()) with check (owner = auth.uid());

-- plan_followers
create policy followers_select on public.plan_followers for select
  using (owner = auth.uid() or follower = auth.uid());
create policy followers_insert on public.plan_followers for insert with check (
  follower = auth.uid()
  and owner <> auth.uid()
  and follower_code = public.my_code()
  and public.allowed_by(public.follow_permission(owner, plan_id), owner)
);
create policy followers_update on public.plan_followers for update
  using (follower = auth.uid())
  with check (follower = auth.uid() and follower_code = public.my_code());
create policy followers_delete on public.plan_followers for delete
  using (owner = auth.uid() or follower = auth.uid());

-- inbox: you read and manage your own; others may only add items that match a real action
create policy inbox_select on public.inbox for select using (owner = auth.uid());
create policy inbox_delete on public.inbox for delete using (owner = auth.uid());
create policy inbox_update on public.inbox for update using (owner = auth.uid()) with check (owner = auth.uid());
create policy inbox_insert on public.inbox for insert with check (
  from_uid = auth.uid()
  and owner <> auth.uid()
  and from_code = public.my_code()
  and from_name = public.my_name()
  and read = false
  and accepted is null
  and (
    (type = 'sticker_gift' and image is not null
      and public.allowed_by(public.gift_privacy_of(owner), owner))
    or (type = 'friend_added'
      and exists (select 1 from public.friends f where f.owner = auth.uid() and f.friend = inbox.owner))
    or (type = 'plan_follow'
      and exists (select 1 from public.plan_followers pf
                  where pf.owner = inbox.owner and pf.plan_id = inbox.plan_id and pf.follower = auth.uid()))
    or (type = 'plan_post'
      and exists (select 1 from public.plan_followers pf
                  where pf.owner = auth.uid() and pf.plan_id = inbox.plan_id and pf.follower = inbox.owner))
  )
);
-- The owner may only mark items read / accept a gift.
revoke update on public.inbox from anon, authenticated;
grant update (read, accepted) on public.inbox to authenticated;

-- sahifa_views: what friends / everyone can see
create policy views_select on public.sahifa_views for select using (
  owner = auth.uid()
  or (auth.uid() is not null and level = 'public')
  or (level = 'friends' and public.added_me(owner))
);
create policy views_write on public.sahifa_views for all
  using (owner = auth.uid()) with check (owner = auth.uid());

-- posts
create policy posts_select on public.posts for select using (
  author = auth.uid() or public.allowed_by(visibility, author)
);
create policy posts_insert on public.posts for insert with check (
  author = auth.uid() and author_code = public.my_code()
);
create policy posts_update on public.posts for update
  using (author = auth.uid())
  with check (author = auth.uid() and author_code = public.my_code());
create policy posts_delete on public.posts for delete using (author = auth.uid());

-- flags: everyone reads, only the admin issues
create policy flags_select on public.flags for select using (true);
create policy flags_write on public.flags for all
  using (public.is_admin()) with check (public.is_admin());

-- shared library: everyone reads, only the admin publishes
create policy library_select on public.shared_library for select using (true);
create policy library_write on public.shared_library for all
  using (public.is_admin()) with check (public.is_admin());
