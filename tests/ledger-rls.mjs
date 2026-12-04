import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Install the optional PostgreSQL runtime under .cache/ledger-sql-check before running.
const { PGlite } = await import(new URL("../.cache/ledger-sql-check/node_modules/@electric-sql/pglite/dist/index.js", import.meta.url));
const sql = await readFile(new URL("../supabase/migrations/20261128145933_civic_transit_ledger.sql", import.meta.url), "utf8");
const authPolicies = await readFile(new URL("../supabase/migrations/20261128152315_current_auth_session_policies.sql", import.meta.url), "utf8");
const friendsMigration = await readFile(new URL("../supabase/migrations/20261201172452_friends_leaderboard.sql", import.meta.url), "utf8");
const deletionMigration = await readFile(new URL("../supabase/migrations/20261204150949_account_deletion_requests.sql", import.meta.url), "utf8");
const db = new PGlite();
const rider = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const staff = "33333333-3333-4333-8333-333333333333";
const sessionFor = (id) => id.replace(/^./, "a");
const claims = async (id, role, sessionId = sessionFor(id)) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: id, session_id: sessionId, app_metadata: { suryakranti_role: role } })]);
  await db.exec("set role authenticated");
};
const insert = (id, owner, ticket, status = "verified") => db.query(
  "insert into public.carbon_audits (audit_id,rider_id,ticket_code,status,distance_km,net_co2_saved_kg,green_points,methodology) values ($1,$2,$3,$4,8,0.65,13,'test')",
  [id, owner, ticket, status],
);

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, raw_app_meta_data jsonb default '{}',
      banned_until timestamptz, deleted_at timestamptz, is_anonymous boolean default false);
    create table auth.sessions (id uuid primary key, user_id uuid references auth.users(id), not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims', true), '')::jsonb
    $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
    grant usage on schema auth to authenticated, anon, service_role;
    insert into auth.users (id) values ('${rider}'), ('${other}'), ('${staff}');
    update auth.users set raw_app_meta_data = '{"suryakranti_role":"executor"}' where id = '${staff}';
    insert into auth.sessions (id, user_id) values ('${sessionFor(rider)}', '${rider}'),
      ('${sessionFor(other)}', '${other}'), ('${sessionFor(staff)}', '${staff}');
  `);
  await db.exec(sql);
  await db.exec(authPolicies);
  await db.exec(friendsMigration);
  await db.exec(deletionMigration);
  await db.exec("set role service_role");
  await insert("MRV-ONE", rider, "TICKET-ONE");
  await assert.rejects(insert("MRV-TWO", other, "TICKET-ONE"), { code: "23505" });
  await assert.rejects(insert("MRV-THREE", other, "TICKET-THREE", "held"), { code: "23514" });
  await db.exec("reset role; set role anon");
  await assert.rejects(db.query("select * from public.carbon_audits"), { code: "42501" });
  await assert.rejects(db.query("select public.carbon_batch_progress()"), { code: "42501" });
  await assert.rejects(db.query("select * from public.account_deletion_requests"), { code: "42501" });

  await claims(rider, "rider");
  const requestDeletion = (id) => db.query("insert into public.account_deletion_requests (rider_id) values ($1) on conflict (rider_id) do nothing returning reference", [id]);
  assert.equal((await requestDeletion(rider)).rows.length, 1);
  assert.equal((await requestDeletion(rider)).rows.length, 0);
  await assert.rejects(requestDeletion(other), { code: "42501" });
  await assert.rejects(db.query("delete from public.account_deletion_requests"), { code: "42501" });
  await claims(other, "rider");
  assert.equal((await db.query("select * from public.account_deletion_requests")).rows.length, 0);
  await claims(staff, "executor");
  assert.equal((await db.query("select * from public.account_deletion_requests")).rows.length, 0);
  await claims(rider, "rider");
  assert.equal((await db.query("select * from public.carbon_audits")).rows.length, 1);
  assert.equal(Number((await db.query("select public.carbon_batch_progress() as kg")).rows[0].kg), 0.65);
  await assert.rejects(insert("MRV-BAD", rider, "TICKET-BAD"), { code: "42501" });
  const request = (id) => db.query(`insert into public.sahayata_dispatches (rider_id,station_id,traveler_profile,aids,arrival_at)
    values ($1,'ccs-airport','mobility',array['wheelchair','wideGate'],now()+interval '1 hour') returning pass_id`, [id]);
  assert.equal((await db.query("select public.suryakranti_dispatch_enabled() as enabled")).rows[0].enabled, false);
  await assert.rejects(request(rider), { code: "42501" });
  await assert.rejects(db.query("update suryakranti_private.station_dispatch_settings set enabled = true"), { code: "42501" });
  await db.exec("reset role; update suryakranti_private.station_dispatch_settings set enabled = true");
  await claims(rider, "rider");
  assert.equal((await db.query("select public.suryakranti_dispatch_enabled() as enabled")).rows[0].enabled, true);
  const { rows: [{ pass_id: passId }] } = await request(rider);
  await assert.rejects(request(other), { code: "42501" });
  assert.equal((await db.query("update public.sahayata_dispatches set status='assigned'")).affectedRows, 0);
  await claims(other, "rider");
  assert.equal((await db.query("select * from public.carbon_audits")).rows.length, 0);
  assert.equal((await db.query("select * from public.sahayata_dispatches")).rows.length, 0);
  await claims(staff, "executor");
  assert.equal((await db.query("select * from public.carbon_audits")).rows.length, 1);
  assert.equal((await db.query("select * from public.sahayata_dispatches")).rows.length, 1);
  const update = (status) => db.query("update public.sahayata_dispatches set status=$1 where pass_id=$2", [status, passId]);
  await assert.rejects(update("completed"), { code: "23514" });
  await assert.rejects(db.query("update public.sahayata_dispatches set rider_id=$1", [other]), { code: "42501" });
  assert.equal((await update("assigned")).affectedRows, 1);
  assert.equal((await update("completed")).affectedRows, 1);
  assert.equal((await update("assigned")).affectedRows, 0);
  const board = async () => (await db.query("select public.suryakranti_leaderboard() as board")).rows[0].board;
  const friends = async (operation, { nickname = null, target = null, enabled = null } = {}) =>
    (await db.query("select public.suryakranti_leaderboard_update($1,$2,$3,$4) as ok", [operation, nickname, target, enabled])).rows[0].ok;
  await assert.rejects(board(), { code: "42501" });
  await db.exec("reset role; set role anon");
  await assert.rejects(board(), { code: "42501" });
  await db.exec(`reset role; set role service_role;
    insert into public.carbon_audits(audit_id,rider_id,ticket_code,status,distance_km,net_co2_saved_kg,green_points,methodology,created_at)
    values ('MRV-PAST','${rider}','TICKET-PAST','verified',4,0.15,50,'test',now()-interval '8 days'),
      ('MRV-HELD','${rider}','TICKET-HELD','held',0,0,0,'test',now())`);
  await claims(rider, "rider");
  await assert.rejects(db.query("select * from suryakranti_private.leaderboard_profiles"), { code: "42501" });
  assert.deepEqual((await board()).members, []);
  assert.equal(await friends("join", { nickname: "test@example.test" }), false);
  assert.equal(await friends("join", { nickname: "Aarohi" }), true);
  const invite = (await board()).inviteCode;
  assert.deepEqual((await board()).members, [{ id: rider, relationship: "self", credits: 13 }]);
  assert.equal(await friends("connect", { target: invite }), false);
  assert.equal(await friends("cheer", { target: other, enabled: true }), false);
  await claims(other, "rider");
  assert.equal(await friends("connect", { target: invite }), false);
  assert.equal(await friends("join", { nickname: "Meera" }), true);
  assert.equal((await board()).members.length, 1);
  assert.equal(await friends("connect", { target: invite }), true);
  assert.equal(await friends("connect", { target: invite }), true);
  assert.equal(await friends("cheer", { target: rider, enabled: true }), true);
  const connected = await board();
  assert.deepEqual(connected.members[0], { id: rider, name: "Aarohi", relationship: "friend", credits: 13, cheered: true });
  assert.equal(connected.savedKg, 0);
  assert.deepEqual(connected.weekly, Array(7).fill(0));
  assert.notEqual(connected.inviteCode, invite);
  await claims(rider, "rider");
  assert.equal((await board()).members[1].name, "Meera");
  assert.equal((await board()).savedKg, 0.8);
  assert.equal(await friends("disconnect", { target: other }), true);
  await claims(other, "rider");
  assert.equal(await friends("connect", { target: invite }), false);
  assert.equal((await board()).members.length, 1);
  assert.equal(await friends("leave"), true);
  assert.equal((await board()).inviteCode, null);
  await db.exec("reset role");
  await db.query("update auth.users set raw_app_meta_data = '{}' where id = $1", [staff]);
  await claims(staff, "executor");
  assert.equal((await db.query("select public.suryakranti_session_role() as role")).rows[0].role, null);
  assert.equal((await db.query("select * from public.carbon_audits")).rows.length, 0);
  assert.equal((await update("cancelled")).affectedRows, 0);
  await db.exec("reset role");
  await db.query("delete from auth.sessions where user_id = $1", [rider]);
  await claims(rider, "rider");
  assert.equal((await db.query("select * from public.account_deletion_requests")).rows.length, 0);
  await assert.rejects(requestDeletion(rider), { code: "42501" });
  assert.equal((await db.query("select public.suryakranti_session_role() as role")).rows[0].role, null);
  assert.equal((await db.query("select * from public.sahayata_dispatches")).rows.length, 0);
  await assert.rejects(board(), { code: "42501" });
  await assert.rejects(request(rider), { code: "42501" });
  await claims(other, "rider", sessionFor(rider));
  assert.equal((await db.query("select public.suryakranti_session_role() as role")).rows[0].role, null);
  await claims(other, "rider", "invalid-session-id");
  assert.equal((await db.query("select public.suryakranti_session_role() as role")).rows[0].role, null);
  await db.exec("reset role");
  await db.query("update auth.users set is_anonymous = true where id = $1", [other]);
  await claims(other, "rider");
  assert.equal((await db.query("select public.suryakranti_session_role() as role")).rows[0].role, null);
  process.stdout.write("Ledger SQL, roles and session checks, receipt isolation, dispatch and friends leaderboard passed.\n");
} finally { await db.close(); }
