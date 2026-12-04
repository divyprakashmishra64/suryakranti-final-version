begin;

create table suryakranti_private.leaderboard_profiles (
  rider_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 48 and display_name !~ '[@[:cntrl:]]|[0-9]{7}'),
  invite_code uuid not null unique default gen_random_uuid()
);

create table suryakranti_private.leaderboard_friends (
  first_rider uuid not null references suryakranti_private.leaderboard_profiles(rider_id) on delete cascade,
  second_rider uuid not null references suryakranti_private.leaderboard_profiles(rider_id) on delete cascade,
  primary key (first_rider, second_rider),
  check (first_rider < second_rider)
);
create index leaderboard_friends_second on suryakranti_private.leaderboard_friends(second_rider, first_rider);

create table suryakranti_private.leaderboard_cheers (
  sender uuid not null references suryakranti_private.leaderboard_profiles(rider_id) on delete cascade,
  recipient uuid not null references suryakranti_private.leaderboard_profiles(rider_id) on delete cascade,
  primary key (sender, recipient),
  check (sender <> recipient)
);
create index leaderboard_cheers_recipient on suryakranti_private.leaderboard_cheers(recipient);

alter table suryakranti_private.leaderboard_profiles enable row level security;
alter table suryakranti_private.leaderboard_friends enable row level security;
alter table suryakranti_private.leaderboard_cheers enable row level security;
revoke all on suryakranti_private.leaderboard_profiles, suryakranti_private.leaderboard_friends,
  suryakranti_private.leaderboard_cheers from public, anon, authenticated, service_role;

-- Friend access is deliberately limited to a weekly sum, regardless of the wider ledger.
create index carbon_audits_verified_rider_week on public.carbon_audits(rider_id, created_at)
  include (green_points) where status = 'verified';

create function suryakranti_private.read_leaderboard() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  local_today date := (now() at time zone 'Asia/Kolkata')::date;
  week_start timestamptz := date_trunc('week', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  result jsonb;
begin
  if actor is null or suryakranti_private.account_role() is distinct from 'rider' then
    raise exception 'Rider session required' using errcode = '42501';
  end if;

  with profile as (
    select invite_code from suryakranti_private.leaderboard_profiles where rider_id = actor
  ), circle as (
    select actor as rider_id from profile
    union all
    select second_rider from suryakranti_private.leaderboard_friends where first_rider = actor
    union all
    select first_rider from suryakranti_private.leaderboard_friends where second_rider = actor
  ), standings as (
    select p.rider_id, p.display_name, p.rider_id = actor as is_self,
      exists (select 1 from suryakranti_private.leaderboard_cheers
        where sender = actor and recipient = p.rider_id) as cheered,
      coalesce((select sum(a.green_points) from public.carbon_audits a
        where a.rider_id = p.rider_id and a.status = 'verified' and a.created_at >= week_start
          and a.created_at <= now()), 0) as points
    from circle c join suryakranti_private.leaderboard_profiles p using (rider_id)
  ), own_days as (
    select (created_at at time zone 'Asia/Kolkata')::date as ride_day, sum(net_co2_saved_kg) as kg
    from public.carbon_audits
    where rider_id = actor and status = 'verified' and created_at <= now()
    group by 1
  ), consecutive as (
    select ride_day, first_value(ride_day) over by_day as most_recent, row_number() over by_day as seq
    from own_days window by_day as (order by ride_day desc)
  )
  select jsonb_build_object(
    'inviteCode', (select invite_code from profile),
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', rider_id, 'credits', points)
      || case when is_self then jsonb_build_object('relationship', 'self')
         else jsonb_build_object('relationship', 'friend', 'name', display_name, 'cheered', cheered) end
      order by points desc, rider_id) from standings), '[]'::jsonb),
    'savedKg', coalesce((select sum(kg) from own_days), 0),
    'streakDays', (select count(*) from consecutive
      where most_recent >= local_today - 1 and ride_day = most_recent - (seq::int - 1)),
    'weekly', (select jsonb_agg(coalesce(kg, 0) order by day_offset)
      from generate_series(-6, 0) as days(day_offset) left join own_days on ride_day = local_today + day_offset),
    'timestamp', (extract(epoch from now()) * 1000)::bigint
  ) into result;
  return result;
end;
$$;

create function suryakranti_private.write_leaderboard(operation text, nickname text, target uuid, enabled boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  friend uuid;
begin
  if actor is null or suryakranti_private.account_role() is distinct from 'rider' then
    raise exception 'Rider session required' using errcode = '42501';
  end if;

  if operation = 'join' then
    if nickname is null or char_length(btrim(nickname)) not between 2 and 48 or nickname ~ '[@[:cntrl:]]|[0-9]{7}' then return false; end if;
    insert into suryakranti_private.leaderboard_profiles(rider_id, display_name) values (actor, btrim(nickname))
      on conflict (rider_id) do update set display_name = excluded.display_name;
    return true;
  elsif operation = 'leave' then
    delete from suryakranti_private.leaderboard_profiles where rider_id = actor;
    return true;
  elsif operation = 'connect' then
    select rider_id into friend from suryakranti_private.leaderboard_profiles where invite_code = target;
  elsif operation in ('cheer', 'disconnect') then
    friend := target;
  else
    return false;
  end if;

  if friend is null or friend = actor then return false; end if;
  -- Lock both participants consistently across writes and recheck the invite after waiting.
  perform 1 from suryakranti_private.leaderboard_profiles where rider_id in (actor, friend) order by rider_id for update;
  if (select count(*) from suryakranti_private.leaderboard_profiles where rider_id in (actor, friend)) <> 2 then return false; end if;
  if exists (select 1 from suryakranti_private.leaderboard_friends
    where first_rider = least(actor, friend) and second_rider = greatest(actor, friend)) then
    if operation = 'disconnect' then
      delete from suryakranti_private.leaderboard_friends
        where first_rider = least(actor, friend) and second_rider = greatest(actor, friend);
      delete from suryakranti_private.leaderboard_cheers
        where (sender = actor and recipient = friend) or (sender = friend and recipient = actor);
      update suryakranti_private.leaderboard_profiles set invite_code = gen_random_uuid() where rider_id in (actor, friend);
    elsif operation = 'cheer' then
      if enabled is null then return false; end if;
      if enabled then
        insert into suryakranti_private.leaderboard_cheers values (actor, friend) on conflict do nothing;
      else
        delete from suryakranti_private.leaderboard_cheers where sender = actor and recipient = friend;
      end if;
    end if;
    return true;
  end if;

  if operation <> 'connect' then return false; end if;
  if not exists (select 1 from suryakranti_private.leaderboard_profiles where rider_id = friend and invite_code = target) then return false; end if;
  if exists (
    select rider_id from (
      select first_rider as rider_id from suryakranti_private.leaderboard_friends where first_rider in (actor, friend)
      union all
      select second_rider from suryakranti_private.leaderboard_friends where second_rider in (actor, friend)
    ) links group by rider_id having count(*) >= 100
  ) then return false; end if;
  insert into suryakranti_private.leaderboard_friends values (least(actor, friend), greatest(actor, friend));
  return true;
end;
$$;

create function public.suryakranti_leaderboard() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select suryakranti_private.read_leaderboard();
$$;
create function public.suryakranti_leaderboard_update(operation text, nickname text, target uuid, enabled boolean) returns boolean
language sql security invoker set search_path = '' as $$
  select suryakranti_private.write_leaderboard(operation, nickname, target, enabled);
$$;

revoke all on function suryakranti_private.read_leaderboard(), suryakranti_private.write_leaderboard(text, text, uuid, boolean),
  public.suryakranti_leaderboard(), public.suryakranti_leaderboard_update(text, text, uuid, boolean)
  from public, anon, service_role;
grant execute on function suryakranti_private.read_leaderboard(), suryakranti_private.write_leaderboard(text, text, uuid, boolean),
  public.suryakranti_leaderboard(), public.suryakranti_leaderboard_update(text, text, uuid, boolean) to authenticated;

commit;
