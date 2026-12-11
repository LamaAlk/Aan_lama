-- ════════════════════════════════════════════════════════════════════════════
-- RAQIM · shared summaries and shared notebooks (الملخصات والدفتر المشترك)
-- Run once in Supabase → SQL Editor. Safe to run again.
--
--   shared_docs          a summary (PDF + notebook) or a shared notebook
--   shared_doc_members   friends added to a doc, each with 'edit' or 'view'
--   storage shared-pdfs  the PDF of a summary, readable only by the doc's people
-- ════════════════════════════════════════════════════════════════════════════

create table if not exists public.shared_docs (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('summary','notebook')),
  title text not null default '' check (char_length(title) <= 120),
  data jsonb not null default '{}'::jsonb,
  pdf_path text,
  pdf_name text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists shared_docs_owner_idx on public.shared_docs (owner, updated_at desc);

create table if not exists public.shared_doc_members (
  doc_id uuid not null references public.shared_docs(id) on delete cascade,
  uid uuid not null references auth.users(id) on delete cascade,
  code text not null default '',
  name text not null default '',
  role text not null check (role in ('edit','view')),
  added_at timestamptz not null default now(),
  primary key (doc_id, uid)
);
create index if not exists shared_doc_members_uid_idx on public.shared_doc_members (uid);

create or replace function public.can_read_doc(p_doc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from shared_docs where id = p_doc and owner = auth.uid())
      or exists (select 1 from shared_doc_members where doc_id = p_doc and uid = auth.uid());
$$;

create or replace function public.can_edit_doc(p_doc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from shared_docs where id = p_doc and owner = auth.uid())
      or exists (select 1 from shared_doc_members where doc_id = p_doc and uid = auth.uid() and role = 'edit');
$$;

create or replace function public.owns_doc(p_doc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from shared_docs where id = p_doc and owner = auth.uid());
$$;

alter table public.shared_docs enable row level security;
alter table public.shared_doc_members enable row level security;

drop policy if exists shared_docs_select on public.shared_docs;
drop policy if exists shared_docs_insert on public.shared_docs;
drop policy if exists shared_docs_update on public.shared_docs;
drop policy if exists shared_docs_delete on public.shared_docs;
create policy shared_docs_select on public.shared_docs for select using (public.can_read_doc(id));
create policy shared_docs_insert on public.shared_docs for insert with check (owner = auth.uid());
create policy shared_docs_update on public.shared_docs for update using (public.can_edit_doc(id)) with check (public.can_edit_doc(id));
create policy shared_docs_delete on public.shared_docs for delete using (owner = auth.uid());

drop policy if exists shared_doc_members_select on public.shared_doc_members;
drop policy if exists shared_doc_members_insert on public.shared_doc_members;
drop policy if exists shared_doc_members_update on public.shared_doc_members;
drop policy if exists shared_doc_members_delete on public.shared_doc_members;
create policy shared_doc_members_select on public.shared_doc_members for select using (public.can_read_doc(doc_id));
create policy shared_doc_members_insert on public.shared_doc_members for insert with check (public.owns_doc(doc_id));
create policy shared_doc_members_update on public.shared_doc_members for update using (public.owns_doc(doc_id));
-- the owner removes anyone; a member can leave
create policy shared_doc_members_delete on public.shared_doc_members for delete using (public.owns_doc(doc_id) or uid = auth.uid());

grant select, insert, update, delete on public.shared_docs, public.shared_doc_members to authenticated;

-- Merges a change into a doc: each top-level key holding an object is merged key by key, so two
-- people editing different pages, notes or strokes never overwrite each other. A null value is a
-- deletion mark kept in the map (the app hides it).
create or replace function public.shared_doc_merge(p_doc uuid, p_patch jsonb) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare k text; v jsonb; d jsonb; t timestamptz := now();
begin
  if not public.can_edit_doc(p_doc) then raise exception 'not allowed'; end if;
  select data into d from shared_docs where id = p_doc for update;
  if d is null then d := '{}'::jsonb; end if;
  for k, v in select * from jsonb_each(p_patch) loop
    if jsonb_typeof(v) = 'object' and jsonb_typeof(d->k) = 'object' then
      d := jsonb_set(d, array[k], (d->k) || v);
    else
      d := jsonb_set(d, array[k], v, true);
    end if;
  end loop;
  update shared_docs set data = d, updated_at = t, updated_by = auth.uid() where id = p_doc;
  return t;
end $$;
grant execute on function public.shared_doc_merge(uuid, jsonb) to authenticated;

-- Live updates for open docs
do $$ begin
  alter publication supabase_realtime add table public.shared_docs;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- The PDFs: private bucket, path "<doc id>/<file>"
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shared-pdfs', 'shared-pdfs', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists shared_pdfs_read on storage.objects;
drop policy if exists shared_pdfs_write on storage.objects;
drop policy if exists shared_pdfs_update on storage.objects;
drop policy if exists shared_pdfs_delete on storage.objects;
create policy shared_pdfs_read on storage.objects for select to authenticated
  using (bucket_id = 'shared-pdfs' and public.can_read_doc(((storage.foldername(name))[1])::uuid));
create policy shared_pdfs_write on storage.objects for insert to authenticated
  with check (bucket_id = 'shared-pdfs' and public.can_edit_doc(((storage.foldername(name))[1])::uuid));
create policy shared_pdfs_update on storage.objects for update to authenticated
  using (bucket_id = 'shared-pdfs' and public.can_edit_doc(((storage.foldername(name))[1])::uuid));
create policy shared_pdfs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'shared-pdfs' and public.owns_doc(((storage.foldername(name))[1])::uuid));
