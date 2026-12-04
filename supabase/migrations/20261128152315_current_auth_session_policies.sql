begin;

create schema if not exists suryakranti_private;
revoke all on schema suryakranti_private from public, anon;
grant usage on schema suryakranti_private to authenticated;

-- Resolve only the current request's identity. The private helper needs access to
-- Auth's tables, which must stay inaccessible to Data API clients.
create function suryakranti_private.account_role() returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := auth.jwt();
  session_ref text := claims->>'session_id';
  claimed_executor boolean := coalesce(claims->'app_metadata'->>'suryakranti_role' = 'executor', false);
  current_executor boolean;
begin
  if auth.uid() is null or session_ref is null
     or session_ref !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    return null;
  end if;

  select coalesce(u.raw_app_meta_data->>'suryakranti_role' = 'executor', false)
  into current_executor
  from auth.sessions s
  join auth.users u on u.id = s.user_id
  where s.id = session_ref::uuid and s.user_id = auth.uid()
    and (s.not_after is null or s.not_after > now())
    and (u.banned_until is null or u.banned_until <= now())
    and u.deleted_at is null and not coalesce(u.is_anonymous, false);

  if not found or current_executor <> claimed_executor then
    return null;
  end if;
  return case when current_executor then 'executor' else 'rider' end;
end;
$$;
revoke all on function suryakranti_private.account_role() from public, anon, service_role;
grant execute on function suryakranti_private.account_role() to authenticated;

create function public.suryakranti_session_role() returns text
language sql stable security invoker set search_path = '' as $$
  select suryakranti_private.account_role();
$$;
revoke all on function public.suryakranti_session_role() from public, anon, service_role;
grant execute on function public.suryakranti_session_role() to authenticated;

-- Restrictive policies must hold in addition to the existing ownership and role policies.
create policy carbon_current_account on public.carbon_audits as restrictive for all to authenticated
  using ((select suryakranti_private.account_role()) is not null)
  with check ((select suryakranti_private.account_role()) is not null);

create policy dispatch_current_account on public.sahayata_dispatches as restrictive for all to authenticated
  using ((select suryakranti_private.account_role()) is not null)
  with check ((select suryakranti_private.account_role()) is not null);

-- Keep the dispatch availability switch in the database so the Data API and app agree.
create table suryakranti_private.station_dispatch_settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
insert into suryakranti_private.station_dispatch_settings default values;
revoke all on suryakranti_private.station_dispatch_settings from public, anon, authenticated, service_role;

create function suryakranti_private.dispatch_enabled() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select enabled from suryakranti_private.station_dispatch_settings where singleton), false);
$$;
revoke all on function suryakranti_private.dispatch_enabled() from public, anon, service_role;
grant execute on function suryakranti_private.dispatch_enabled() to authenticated;

create function public.suryakranti_dispatch_enabled() returns boolean
language sql stable security invoker set search_path = '' as $$
  select suryakranti_private.account_role() is not null and suryakranti_private.dispatch_enabled();
$$;
revoke all on function public.suryakranti_dispatch_enabled() from public, anon, service_role;
grant execute on function public.suryakranti_dispatch_enabled() to authenticated;

create policy dispatch_open_for_requests on public.sahayata_dispatches as restrictive for insert to authenticated
  with check ((select suryakranti_private.dispatch_enabled()));
create policy dispatch_open_for_staff_changes on public.sahayata_dispatches as restrictive for update to authenticated
  using ((select suryakranti_private.dispatch_enabled()))
  with check ((select suryakranti_private.dispatch_enabled()));

commit;
