import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const rider = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const executor = "33333333-3333-4333-8333-333333333333";
const newcomer = "44444444-4444-4444-8444-444444444444";
const users = { "rider-test": rider, "other-test": other, "executor-test": executor, "revoked-test": rider, "logout-failure": rider };
let sequence = 0;
let newcomerProfile;
let newcomerPassword;
let newcomerCreated = false;
const profile = (id) => ({ id, app_metadata: { suryakranti_role: id === executor ? "executor" : "rider" },
  user_metadata: id === newcomer ? newcomerProfile ?? {} : { full_name: id === executor ? "Station executor" : "Aarohi" } });
const rows = new Map();
const requests = new Map();
const signInCodes = new Map();
const friendProfiles = new Map();
const deletionRequests = new Map();
const original = globalThis.fetch;

function accountId(email, phone) {
  return email === "staff@example.test" ? executor : email === "rider@example.test" || phone === "+919000000000" ? rider
    : isNewcomerContact(email, phone) && newcomerCreated ? newcomer : undefined;
}

function isNewcomerContact(email, phone) { return email === "newcomer@example.test" || phone === "+919000000001"; }

function loginGrant(id, method = "password") {
  const iat = Math.floor(Date.now() / 1000);
  const token = `fixture.${Buffer.from(JSON.stringify({ iat, exp: iat + 600, amr: [{ method, timestamp: iat }] })).toString("base64url")}.${++sequence}`;
  users[token] = id;
  return Response.json({ user: profile(id), access_token: token, expires_in: 600, refresh_token: "never-return-to-browser" });
}

globalThis.fetch = async (input, options = {}) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.hostname === "rate-limit.example.test" && process.env.SURYAKRANTI_TEST_RATELIMIT_ORIGIN) {
    return original(process.env.SURYAKRANTI_TEST_RATELIMIT_ORIGIN, options);
  }
  const headers = new Headers(options.headers);
  const token = headers.get("Authorization")?.replace(/^Bearer /, "");
  const actor = users[token];
  const method = options.method ?? "GET";

  if (url.hostname === "tickets.example.test") {
    const { ticketCode } = JSON.parse(options.body);
    const requestingRider = headers.get("X-Verified-Rider");
    const signed = [headers.get("X-DMRV-Timestamp"), requestingRider, headers.get("Idempotency-Key"), options.body].join("\n");
    assert.equal(headers.get("X-DMRV-Signature"), "sha256=" + createHmac("sha256", "local-fixture-key").update(signed).digest("hex"));
    assert.deepEqual(JSON.parse(options.body), { ticketCode });
    if (ticketCode === "OFFLINE-001") throw new Error("Verifier unavailable");
    if (ticketCode === "SKEWED-001") return Response.json({ status: "held", ticketCode, riderId: executor });
    const count = requests.get(ticketCode) ?? 0;
    requests.set(ticketCode, count + 1);
    if (ticketCode === "PENDING-001" && count === 0) return Response.json({ status: "held", ticketCode, riderId: requestingRider });
    return Response.json({ status: "verified", ticketCode, riderId: requestingRider, originStationId: "ccs-airport",
      destinationStationId: "hazratganj", durationMin: 26, feederKm: 0.9 });
  }

  if (url.hostname !== "transit.example.test") return original(input, options);
  if (url.pathname === "/auth/v1/health") {
    assert.equal(headers.get("apikey"), "test-publishable");
    return Response.json({ name: "GoTrue" });
  }
  if (url.pathname === "/feed/rides") {
    assert.equal(token, "local-feed-fixture");
    const now = Date.now();
    return Response.json({ observedAt: new Date(now).toISOString(), buses: [], arrivals: [
      { id: "train-one", stationId: "hazratganj", direction: "munshipulia", arrivesAt: now + 120_000 },
      { id: "past-train", stationId: "hazratganj", direction: "airport", arrivesAt: now - 120_000 },
    ] });
  }
  if (url.pathname === "/rest/v1/suryakranti_station_readiness") return Response.json([
    { station_id: "hazratganj", feeder_count: 3, swap_bays: 1, lift_status: "ready",
      observed_at: new Date(Date.now() - 3_600_000).toISOString() },
  ]);
  if (url.pathname === "/foot/route/v1/foot/80.948,26.850;80.93500,26.85800") return Response.json({
    code: "Ok", routes: [{ distance: 1800, duration: 1200,
      geometry: { coordinates: [[80.948, 26.85], [80.935, 26.858]] },
      legs: [{ steps: [{ name: "Fixture Lane", distance: 1800, duration: 1200, maneuver: { type: "depart" } }] }],
    }],
  });
  if (url.pathname === "/auth/v1/token") {
    const { email, phone, password } = JSON.parse(options.body);
    const id = accountId(email, phone);
    if (!id || !password || password !== (id === newcomer ? newcomerPassword : "local-fixture-password")) return new Response(null, { status: 400 });
    return loginGrant(id);
  }
  if (url.pathname === "/auth/v1/otp") {
    const { email, phone, create_user } = JSON.parse(options.body);
    assert.equal(create_user, process.env.SURYAKRANTI_COMMUTER_SIGNUP === "1");
    if (create_user && isNewcomerContact(email, phone)) newcomerCreated = true;
    const id = accountId(email, phone);
    if (!id) return Response.json({ error_code: create_user ? "email_address_not_authorized" : "user_not_found" }, { status: 400 });
    signInCodes.set(email ?? phone, id);
    return Response.json({});
  }
  if (url.pathname === "/auth/v1/verify") {
    const { email, phone, token: code, type } = JSON.parse(options.body);
    const contact = email ?? phone;
    assert.equal(type, phone ? "sms" : "email");
    if (code !== "382519" || !signInCodes.has(contact)) return new Response(null, { status: 403 });
    const id = signInCodes.get(contact);
    signInCodes.delete(contact);
    return loginGrant(id, "otp");
  }
  if (url.pathname === "/auth/v1/logout") {
    if (!actor) return new Response(null, { status: 401 });
    if (token === "logout-failure") return new Response(null, { status: 502 });
    if (url.searchParams.get("scope") === "others") {
      for (const session of Object.keys(users)) if (session !== token && users[session] === actor) users[session] = undefined;
      return new Response(null, { status: 204 });
    }
    users[token] = undefined;
    return new Response(null, { status: 204 });
  }
  if (url.pathname === "/auth/v1/user") {
    if (!actor) return new Response(null, { status: 401 });
    if (method === "PUT") {
      assert.equal(actor, newcomer);
      const { data, password } = JSON.parse(options.body);
      assert.deepEqual(Object.keys(data).sort(), ["full_name", "suryakranti_home_station"]);
      newcomerProfile = data;
      if (password) newcomerPassword = password;
    }
    return Response.json(profile(actor));
  }
  if (url.pathname.endsWith("/rpc/suryakranti_session_role")) {
    return Response.json(actor && token !== "revoked-test" ? (actor === executor ? "executor" : "rider") : null);
  }
  if (url.pathname.endsWith("/account_deletion_requests")) {
    assert.ok(actor);
    assert.equal(headers.get("apikey"), "test-publishable");
    if (method === "POST") {
      assert.deepEqual(JSON.parse(options.body), { rider_id: actor });
      assert.match(headers.get("prefer"), /ignore-duplicates/);
      if (!deletionRequests.has(actor)) deletionRequests.set(actor, { reference: actor, requested_at: new Date().toISOString() });
      return new Response(null, { status: 201 });
    }
    assert.equal(url.searchParams.get("rider_id"), `eq.${actor}`);
    return Response.json(deletionRequests.has(actor) ? [deletionRequests.get(actor)] : []);
  }
  if (url.pathname.endsWith("/rpc/carbon_batch_progress")) {
    return Response.json([...rows.values()].filter((row) => row.rider_id === actor && row.status === "verified")
      .reduce((sum, row) => sum + row.net_co2_saved_kg, 0));
  }
  if (url.pathname.endsWith("/rpc/suryakranti_leaderboard_update")) {
    assert.equal(headers.get("apikey"), "test-publishable");
    assert.ok(actor && actor !== executor);
    const body = JSON.parse(options.body);
    if (body.operation === "join") {
      assert.deepEqual(body, { operation: "join", nickname: "Aarohi", target: null, enabled: null });
      friendProfiles.set(actor, "dd4aef5d-38a8-4d6e-82d5-4cc49a9e3b08");
      return Response.json(true);
    }
    if (body.operation === "leave") { friendProfiles.delete(actor); return Response.json(true); }
    return Response.json(false);
  }
  if (url.pathname.endsWith("/rpc/suryakranti_leaderboard")) {
    assert.ok(actor && actor !== executor);
    const inviteCode = friendProfiles.get(actor) ?? null;
    return Response.json({ inviteCode, members: inviteCode ? [{ id: actor, credits: 0, relationship: "self" }] : [],
      savedKg: 0, streakDays: 0, weekly: Array(7).fill(0), timestamp: Date.now() });
  }

  if (url.pathname.endsWith("/carbon_audits")) {
    const selected = [...rows.values()].filter((row) => {
      if (method === "GET" && row.rider_id !== actor && actor !== executor) return false;
      return ["ticket_code", "rider_id", "status", "audit_id"].every((field) =>
        !url.searchParams.has(field) || url.searchParams.get(field) === `eq.${row[field]}`);
    });
    if (method === "GET") {
      const bounds = url.searchParams.get("and");
      if (!bounds) return Response.json(selected);
      assert.match(bounds, /^\(created_at\.lte\./);
      const dates = bounds.slice(1, -1).split(",").map((filter) => filter.slice("created_at.lte.".length));
      const offset = Number(url.searchParams.get("offset"));
      return Response.json(selected.filter(({ created_at }) => created_at <= dates[0] && (!dates[1] || created_at >= dates[1]))
        .slice(offset, offset + Number(url.searchParams.get("limit"))));
    }
    assert.equal(headers.get("apikey"), "sb_secret_local_fixture");
    assert.equal(headers.has("Authorization"), false);
    const body = JSON.parse(options.body);
    if (method === "POST") {
      assert.equal(url.searchParams.get("on_conflict"), "ticket_code");
      if (rows.has(body.ticket_code)) return Response.json([]);
      const data = { ...body, created_at: new Date().toISOString() };
      rows.set(data.ticket_code, data);
      return Response.json([data], { status: 201 });
    }
    if (method === "PATCH") {
      const row = selected[0];
      if (!row) return Response.json([]);
      Object.assign(row, body);
      return Response.json([row]);
    }
  }
  return new Response(null, { status: 404 });
};
