-- «الجمهور»: عدّاد فتح الرابط وإحصاءات المشتركين للمشرفة فقط. Run in Supabase → SQL Editor. Safe to run again.
-- Only a number per day and source is stored: no names, no addresses, no device data.

create table if not exists public.app_visits (
  day date not null,
  source text not null,
  opens int not null default 0,
  primary key (day, source)
);
alter table public.app_visits enable row level security;          -- reached only through the functions below
revoke all on public.app_visits from anon, authenticated;

create or replace function public.record_visit(p_source text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_day date := (now() at time zone 'Asia/Riyadh')::date;
  v_src text := left(coalesce(nullif(btrim(p_source), ''), 'direct'), 80);
begin
  if public.is_admin() then return; end if;
  if (select count(*) from app_visits where day = v_day) >= 100
     and not exists (select 1 from app_visits where day = v_day and source = v_src) then
    v_src := 'other';
  end if;
  insert into app_visits (day, source, opens) values (v_day, v_src, 1)
    on conflict (day, source) do update set opens = app_visits.opens + 1;
end $$;

create or replace function public.admin_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_today date := (now() at time zone 'Asia/Riyadh')::date; v_out jsonb;
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = '42501'; end if;
  with users as (
    select (created_at at time zone 'Asia/Riyadh')::date as day,
           case when raw_app_meta_data ->> 'provider' = 'google' then 'gmail'
                when lower(email) like '%@raqim.codes' then 'code' end as kind
    from auth.users
    where coalesce(raw_app_meta_data ->> 'role', '') <> 'admin'
  ), days as (
    select (v_today - i) as day from generate_series(0, 29) i
  )
  select jsonb_build_object(
    'today', v_today,
    'totals', jsonb_build_object(
      'opens', (select coalesce(sum(opens), 0) from app_visits),
      'code',  (select count(*) from users where kind = 'code'),
      'gmail', (select count(*) from users where kind = 'gmail')),
    'days', (select jsonb_agg(jsonb_build_object(
        'day', d.day,
        'opens', (select coalesce(sum(opens), 0) from app_visits v where v.day = d.day),
        'code',  (select count(*) from users u where u.day = d.day and u.kind = 'code'),
        'gmail', (select count(*) from users u where u.day = d.day and u.kind = 'gmail')
      ) order by d.day desc) from days d),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('source', s.source, 'opens', s.opens, 'last', s.last) order by s.last desc, s.opens desc), '[]'::jsonb)
                from (select source, sum(opens) as opens, max(day) as last from app_visits group by source) s)
  ) into v_out;
  return v_out;
end $$;

revoke execute on function public.record_visit(text) from public;
grant execute on function public.record_visit(text) to anon, authenticated;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
