-- دخول المشرفة برمز يصل إلى بريدها. Run once in Supabase → SQL Editor, after replacing REAL_EMAIL
-- with her address (do not commit the address). The account and all its data stay the same.
begin;

update auth.users
   set email = lower('REAL_EMAIL'),
       raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb,
       updated_at = now()
 where lower(email) = 'admin@raqim.codes';

update auth.identities
   set identity_data = identity_data || jsonb_build_object('email', lower('REAL_EMAIL'))
 where provider = 'email'
   and user_id in (select id from auth.users where raw_app_meta_data ->> 'role' = 'admin');

-- the admin is known by her role, not by an address anyone could register
create or replace function public.is_admin() returns boolean
language sql stable as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role' = 'admin', false)
$$;

create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google' then
    return new;
  end if;
  if new.email is null or lower(new.email) !~ '^[abcdefghjkmnpqrstuvwxyz23456789]{7}@raqim\.codes$' then
    raise exception 'Sign-up is only allowed with a Raqim code';
  end if;
  return new;
end $$;

commit;
