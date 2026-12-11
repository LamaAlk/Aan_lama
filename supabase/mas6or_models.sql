-- «مسطور» — the models Lama sends from Blender (the «مسطور» add-on).
-- Run once in Supabase → SQL Editor. Safe to run again.
--   storage mas6or-models   one .glb per element; anyone can read (the site shows them), only the admin writes
--   shared_library.main     key "mas6orModels" lists them (written by the add-on with the admin's session)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mas6or-models', 'mas6or-models', true, 524288000, array['model/gltf-binary', 'application/octet-stream'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists mas6or_models_read on storage.objects;
drop policy if exists mas6or_models_write on storage.objects;
drop policy if exists mas6or_models_update on storage.objects;
drop policy if exists mas6or_models_delete on storage.objects;
create policy mas6or_models_read on storage.objects for select
  using (bucket_id = 'mas6or-models');
create policy mas6or_models_write on storage.objects for insert to authenticated
  with check (bucket_id = 'mas6or-models' and public.is_admin());
create policy mas6or_models_update on storage.objects for update to authenticated
  using (bucket_id = 'mas6or-models' and public.is_admin());
create policy mas6or_models_delete on storage.objects for delete to authenticated
  using (bucket_id = 'mas6or-models' and public.is_admin());
