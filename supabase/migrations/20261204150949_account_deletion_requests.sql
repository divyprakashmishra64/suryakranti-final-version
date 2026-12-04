begin;

create table public.account_deletion_requests (
  rider_id uuid primary key references auth.users(id) on delete cascade,
  reference uuid not null unique default gen_random_uuid(),
  requested_at timestamptz not null default now()
);

alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from public, anon, authenticated, service_role;
grant select on public.account_deletion_requests to authenticated;
grant insert (rider_id) on public.account_deletion_requests to authenticated;

create policy deletion_request_read_own on public.account_deletion_requests for select to authenticated
  using (rider_id = (select auth.uid()) and (select suryakranti_private.account_role()) is not null);
create policy deletion_request_create_own on public.account_deletion_requests for insert to authenticated
  with check (rider_id = (select auth.uid()) and (select suryakranti_private.account_role()) is not null);

commit;
