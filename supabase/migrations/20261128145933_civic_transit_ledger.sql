begin;

create table public.carbon_audits (
  audit_id text primary key check (audit_id ~ '^MRV-[A-Z0-9-]{3,60}$'),
  rider_id uuid not null references auth.users(id),
  ticket_code text not null unique check (ticket_code ~ '^[A-Z0-9][A-Z0-9_-]{3,79}$'),
  status text not null check (status in ('held', 'verified')),
  distance_km numeric(6,3) not null check (distance_km between 0 and 50),
  net_co2_saved_kg numeric(8,6) not null check (net_co2_saved_kg between 0 and 50),
  green_points integer not null check (green_points between 0 and 100000),
  methodology text not null check (char_length(methodology) between 1 and 80),
  created_at timestamptz not null default now(),
  check (
    (status = 'verified' and distance_km > 0)
    or (status = 'held' and distance_km = 0 and net_co2_saved_kg = 0 and green_points = 0)
  )
);
create index carbon_audits_rider_history on public.carbon_audits (rider_id, created_at desc, audit_id desc);
create index carbon_audits_status_history on public.carbon_audits (status, created_at desc);
create index carbon_audits_created on public.carbon_audits (created_at desc);

create table public.sahayata_dispatches (
  pass_id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references auth.users(id) on delete cascade,
  station_id text not null check (station_id in ('hazratganj', 'charbagh', 'alambagh', 'munshi-pulia', 'ccs-airport')),
  traveler_profile text not null check (traveler_profile in ('mobility', 'vision', 'hearing')),
  aids text[] not null check (cardinality(aids) between 1 and 4 and array_position(aids, null) is null
    and aids <@ array['wheelchair','escort','wideGate','brailleCard']::text[]),
  arrival_at timestamptz not null,
  status text not null default 'requested' check (status in ('requested', 'assigned', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  check (arrival_at > created_at and arrival_at <= created_at + interval '30 days'),
  unique (rider_id, station_id, arrival_at)
);
create index sahayata_dispatches_status_history on public.sahayata_dispatches (status, created_at desc);
create index sahayata_dispatches_created on public.sahayata_dispatches (created_at desc);

alter table public.carbon_audits enable row level security;
alter table public.sahayata_dispatches enable row level security;
revoke all on public.carbon_audits, public.sahayata_dispatches from public, anon, authenticated, service_role;
grant select on public.carbon_audits, public.sahayata_dispatches to authenticated;
grant insert, select on public.carbon_audits to service_role;
grant update (status, distance_km, net_co2_saved_kg, green_points, methodology) on public.carbon_audits to service_role;

create function public.carbon_audit_transition() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status <> 'held' or new.status <> 'verified' then
    raise exception 'Invalid carbon audit transition' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.carbon_audit_transition() from public, anon, authenticated, service_role;
create trigger carbon_audit_transition
before update on public.carbon_audits
for each row execute function public.carbon_audit_transition();
grant insert (rider_id, station_id, traveler_profile, aids, arrival_at), update (status)
  on public.sahayata_dispatches to authenticated;

create policy carbon_read_owner on public.carbon_audits for select to authenticated
  using (rider_id = (select auth.uid()));
create policy carbon_read_executor on public.carbon_audits for select to authenticated
  using ((select auth.jwt()->'app_metadata'->>'suryakranti_role') = 'executor');

create policy dispatch_read_owner on public.sahayata_dispatches for select to authenticated
  using (rider_id = (select auth.uid()));
create policy dispatch_read_executor on public.sahayata_dispatches for select to authenticated
  using ((select auth.jwt()->'app_metadata'->>'suryakranti_role') = 'executor');
create policy dispatch_request_owner on public.sahayata_dispatches for insert to authenticated
  with check (rider_id = (select auth.uid()) and status = 'requested'
    and (select auth.jwt()->'app_metadata'->>'suryakranti_role') is distinct from 'executor'
    and arrival_at > now() and arrival_at <= now() + interval '30 days');
create policy dispatch_executor_assign_or_close on public.sahayata_dispatches for update to authenticated
  using ((select auth.jwt()->'app_metadata'->>'suryakranti_role') = 'executor' and status in ('requested', 'assigned'))
  with check ((select auth.jwt()->'app_metadata'->>'suryakranti_role') = 'executor' and status in ('assigned', 'completed', 'cancelled'));

create function public.sahayata_status_transition() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not ((old.status = 'requested' and new.status in ('assigned', 'cancelled'))
       or (old.status = 'assigned' and new.status in ('completed', 'cancelled'))) then
    raise exception 'Invalid Sahayata dispatch transition' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.sahayata_status_transition() from public, anon, authenticated;
create trigger sahayata_status_transition
before update of status on public.sahayata_dispatches
for each row execute function public.sahayata_status_transition();

create function public.carbon_batch_progress() returns numeric
language sql stable set search_path = '' as $$
  select coalesce(sum(net_co2_saved_kg), 0)
  from public.carbon_audits
  where rider_id = (select auth.uid()) and status = 'verified';
$$;
revoke all on function public.carbon_batch_progress() from public, anon, service_role;
grant execute on function public.carbon_batch_progress() to authenticated;

create function public.carbon_governance_snapshot() returns jsonb
language sql stable set search_path = '' as $$
  select case when (select auth.jwt()->'app_metadata'->>'suryakranti_role') = 'executor' then
    jsonb_build_object(
      'totalKg', (select coalesce(sum(net_co2_saved_kg), 0) from public.carbon_audits where status = 'verified'),
      'accepted', (select count(*) from public.carbon_audits where status = 'verified'),
      'held', (select coalesce(jsonb_agg(jsonb_build_object('id', audit_id, 'context', 'Metro ticket evidence') order by created_at desc), '[]'::jsonb)
               from (select audit_id, created_at from public.carbon_audits where status = 'held' order by created_at desc limit 50) audits),
      'dispatches', (select coalesce(jsonb_agg(jsonb_build_object('id', pass_id, 'stationId', station_id, 'arrival', arrival_at) order by created_at desc), '[]'::jsonb)
                     from (select pass_id, station_id, arrival_at, created_at from public.sahayata_dispatches
                           where status = 'requested' and arrival_at > now()
                           order by created_at desc limit 50) dispatches)
    )
  end;
$$;
revoke all on function public.carbon_governance_snapshot() from public, anon, service_role;
grant execute on function public.carbon_governance_snapshot() to authenticated;

commit;
