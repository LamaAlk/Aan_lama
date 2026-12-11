-- ════════════════════════════════════════════════════════════════════════════
-- RAQIM · sign up with Gmail (الاشتراك بالجيميل). Run once in Supabase → SQL Editor. Safe to run again.
-- A Google sign-up is allowed; the app then gives the new account a generated 7-character code.
-- Code accounts and the admin are unchanged.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google' then
    return new;                                   -- signing up with Gmail
  end if;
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

-- A Gmail account creates its own profile with a generated code (codes stay unique and 7 characters).
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert with check (
  uid = auth.uid()
  and (
    code = upper(split_part(auth.jwt() ->> 'email', '@', 1))
    or public.is_admin()
    or coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') = 'google'
  )
);
