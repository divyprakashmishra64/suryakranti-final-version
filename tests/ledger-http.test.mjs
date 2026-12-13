import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

test("hosted login, logout, current roles and dMRV use verified server state", { timeout: 35_000 }, async (t) => {
  const listener = createServer();
  await new Promise((resolve, reject) => listener.once("error", reject).listen(0, "127.0.0.1", resolve));
  const { port } = listener.address();
  await new Promise((resolve) => listener.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const fixture = new URL("./ledger-provider.mjs", import.meta.url).href;
  const cli = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
  const child = spawn(process.execPath, ["--import", fixture, cli, "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, SURYAKRANTI_MODE: "hosted",
      SUPABASE_URL: "https://transit.example.test", SUPABASE_PUBLISHABLE_KEY: "test-publishable",
      SURYAKRANTI_RIDE_FEED_URL: `https://transit.example.test/feed/rides?run=${port}-${Date.now()}`,
      SURYAKRANTI_RIDE_FEED_TOKEN: "local-feed-fixture",
      SURYAKRANTI_OSRM_WALKING_URL: "https://transit.example.test/foot/route/v1/foot",
      SUPABASE_SECRET_KEY: "sb_secret_local_fixture", N8N_DMRV_WEBHOOK: "https://tickets.example.test", DMRV_WEBHOOK_KEY: "local-fixture-key",
      SURYAKRANTI_PHONE_OTP: "1", SURYAKRANTI_EMAIL_OTP: "1", SURYAKRANTI_COMMUTER_SIGNUP: "1" },
  });
  t.after(() => child.kill());
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  for (let attempt = 0; attempt < 80; attempt++) {
    assert.equal(child.exitCode, null, output);
    if (await fetch(`${origin}/manifest.webmanifest`).then((response) => response.ok, () => false)) break;
    if (attempt === 79) throw new Error(`Production server did not start. ${output}`);
    await delay(150);
  }

  const rider = "11111111-1111-4111-8111-111111111111";
  const health = await fetch(`${origin}/api/health?check=readiness`);
  assert.deepEqual(await health.json(), { status: "ok" });
  const rides = await fetch(`${origin}/api/ride-feed`).then((value) => value.json());
  assert.equal(rides.source, "live");
  assert.deepEqual(rides.arrivals.map(({ id }) => id), ["train-one"]);
  assert.equal(rides.buses.length, 0, "An empty live bus list is not filled with showcase buses");
  const readiness = await fetch(`${origin}/api/station-readiness`).then((value) => value.json());
  assert.deepEqual(readiness, { source: "unavailable", stations: [] });
  const route = (pair, from = origin) => fetch(`${origin}/api/street-route`, {
    method: "POST", headers: { Origin: from, "Content-Type": "application/json" }, body: JSON.stringify({ pair, mode: "walk" }),
  });
  const pair = "80.948,26.850;80.93500,26.85800";
  assert.equal((await route(pair, "https://elsewhere.example.test")).status, 403);
  assert.equal((await route("77.210,28.614;77.20000,28.62500")).status, 400);
  const walking = await route(pair);
  assert.equal(walking.status, 200);
  assert.equal(walking.headers.get("cache-control"), "no-store");
  const walkingRoute = await walking.json();
  assert.equal(walkingRoute.mode, "walk");
  assert.equal(walkingRoute.steps[0].road, "Fixture Lane");
  const authRequest = (method, { body, cookie } = {}) => fetch(`${origin}/api/session`, {
    method, headers: { Origin: origin, "Content-Type": "application/json", ...(cookie && { Cookie: cookie }) },
    body: body && JSON.stringify(body),
  });
  const credential = (email = "rider@example.test", role = "rider") => ({
    role, identifier: { method: "email", email }, password: "local-fixture-password",
  });
  assert.equal((await authRequest("GET")).status, 401);
  assert.equal((await authRequest("POST", { body: { ...credential(), refreshToken: "unexpected" } })).status, 400);
  assert.equal((await authRequest("POST", { body: { ...credential(), password: "incorrect-password" } })).status, 401);
  assert.equal((await authRequest("POST", { body: credential("rider@example.test", "reviewer") })).status, 403);
  const signIn = await authRequest("POST", { body: credential(" RIDER@example.test ") });
  assert.equal(signIn.status, 200, output);
  const signedIn = await signIn.json();
  assert.equal(signedIn.id, rider);
  assert.equal(signedIn.role, "rider");
  assert.equal(signedIn.access_token, undefined);
  assert.equal(signedIn.refresh_token, undefined);
  const setCookie = signIn.headers.getSetCookie()[0];
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  assert.match(setCookie, /SameSite=lax/i);
  const cookie = setCookie.split(";")[0];
  const session = await authRequest("GET", { cookie });
  assert.match(session.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await session.json(), { mode: "hosted", session: signedIn });
  assert.equal((await authRequest("GET", { cookie: "suryakranti-session=revoked-test" })).status, 401);
  const signOut = await authRequest("DELETE", { cookie });
  assert.equal(signOut.status, 204);
  assert.ok(signOut.headers.getSetCookie().some((entry) => /^suryakranti-session=;/i.test(entry) && /Max-Age=0/i.test(entry)));
  assert.equal((await authRequest("GET", { cookie })).status, 401);
  const uncertainLogout = await authRequest("DELETE", { cookie: "suryakranti-session=logout-failure" });
  assert.equal(uncertainLogout.status, 502);
  assert.ok(uncertainLogout.headers.getSetCookie().some((entry) => /^suryakranti-session=;/i.test(entry) && /Max-Age=0/i.test(entry)));
  const executorSignIn = await authRequest("POST", { body: credential("staff@example.test", "reviewer") });
  assert.equal(executorSignIn.status, 200);
  assert.equal((await executorSignIn.json()).role, "reviewer");
  const phoneSignIn = await authRequest("POST", { body: { ...credential(), identifier: { method: "phone", phone: "+919000000000" } } });
  assert.equal(phoneSignIn.status, 200);

  const codeRequest = (identifier, code) => fetch(`${origin}/api/session/code`, {
    method: code ? "PATCH" : "POST", headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, ...(code && { code }) }),
  });
  for (const identifier of [{ method: "phone", phone: "+919000000000" }, { method: "email", email: "RIDER@example.test" }]) {
    assert.equal((await codeRequest(identifier)).status, 204);
    assert.equal((await codeRequest(identifier, "382518")).status, 401);
    const response = await codeRequest(identifier, "382519");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("set-cookie"), /HttpOnly/i);
    const identity = await response.json();
    assert.equal(identity.id, rider);
    assert.equal(identity.access_token, undefined);
    assert.equal((await codeRequest(identifier, "382519")).status, 401);
  }
  assert.equal((await codeRequest({ method: "email", email: "missing@example.test" })).status, 502);
  const staffContact = { method: "email", email: "staff@example.test" };
  assert.equal((await codeRequest(staffContact)).status, 204);
  const staffCode = await codeRequest(staffContact, "382519");
  assert.equal(staffCode.status, 403);
  assert.equal(staffCode.headers.get("set-cookie"), null);

  const freshContact = { method: "phone", phone: "+919000000001" };
  const password = "New Fixture Commuter 28!";
  assert.equal((await authRequest("POST", { body: { role: "rider", identifier: freshContact, password } })).status, 401);
  assert.equal((await codeRequest(freshContact)).status, 204);
  const fresh = await codeRequest(freshContact, "382519");
  assert.equal(fresh.status, 200);
  assert.equal((await fresh.json()).needsProfile, true);
  const freshCookie = fresh.headers.getSetCookie()[0].split(";")[0];
  const completeProfile = (data, cookie, from = origin) => fetch(`${origin}/api/session/profile`, {
    method: "PATCH", headers: { Origin: from, "Content-Type": "application/json", ...(cookie && { Cookie: cookie }) },
    body: JSON.stringify(data),
  });
  assert.equal((await completeProfile({ name: "New Rider" })).status, 401);
  assert.equal((await completeProfile({ name: "New Rider" }, freshCookie, "https://elsewhere.example.test")).status, 403);
  assert.equal((await completeProfile({ name: "New Rider", homeStation: "unknown" }, freshCookie)).status, 400);
  assert.equal((await completeProfile({ name: "New Rider", role: "executor" }, freshCookie)).status, 400);
  const completed = await completeProfile({ name: "New Rider", homeStation: "alambagh", password }, freshCookie);
  assert.equal(completed.status, 200);
  assert.equal(completed.headers.get("cache-control"), "no-store");
  assert.equal((await authRequest("GET", { cookie: freshCookie })).status, 200);
  const returning = await authRequest("POST", { body: { role: "rider", identifier: freshContact, password } });
  assert.equal(returning.status, 200);
  const returningSession = await returning.json();
  assert.equal(returningSession.name, "New Rider");
  assert.equal(returningSession.homeStation, "alambagh");
  assert.equal(returningSession.needsProfile, undefined);

  const friendRequest = (token, body, requestOrigin = origin) => fetch(`${origin}/api/leaderboard`, {
    method: body ? "PATCH" : "GET", headers: { Origin: requestOrigin, "Content-Type": "application/json",
      ...(token && { Cookie: `suryakranti-session=${token}` }) }, body: body && JSON.stringify(body),
  });
  assert.equal((await friendRequest()).status, 401);
  assert.equal((await friendRequest("executor-test")).status, 403);
  assert.equal((await friendRequest("revoked-test")).status, 401);
  assert.equal((await friendRequest("rider-test", { operation: "join", nickname: "Aarohi" }, "https://other.example.test")).status, 403);
  assert.equal((await friendRequest("rider-test", { operation: "join", nickname: "Aarohi", credits: 9999 })).status, 400);
  const joined = await friendRequest("rider-test", { operation: "join", nickname: "Aarohi" });
  assert.equal(joined.status, 200);
  assert.equal(joined.headers.get("cache-control"), "no-store");
  assert.deepEqual((await joined.json()).members, [{ id: rider, credits: 0, relationship: "self" }]);
  assert.ok((await (await friendRequest("rider-test")).json()).inviteCode);
  assert.equal((await (await friendRequest("other-test")).json()).inviteCode, null);
  assert.equal((await (await friendRequest("rider-test", { operation: "leave" })).json()).inviteCode, null);

  const deleteRequest = (token, payload = { confirm: true }, from = origin) => fetch(`${origin}/api/account/deletion`, {
    method: "POST", headers: { Origin: from, "Content-Type": "application/json",
      ...(token && { Cookie: `suryakranti-session=${token}` }) }, body: JSON.stringify(payload),
  });
  const publicDeletion = await fetch(`${origin}/account-deletion`);
  assert.equal(publicDeletion.status, 200);
  assert.match(await publicDeletion.text(), /Sign in on this website/);
  assert.equal((await deleteRequest()).status, 401);
  assert.equal((await deleteRequest("rider-test", { confirm: true }, "https://elsewhere.example.test")).status, 403);
  assert.equal((await deleteRequest("rider-test", { confirm: true, rider_id: rider })).status, 400);
  const deletion = await deleteRequest("rider-test");
  assert.equal(deletion.status, 200);
  assert.match(deletion.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await (await deleteRequest("rider-test")).json(), await deletion.json());
  const deletionPage = await fetch(`${origin}/account-deletion`, { headers: { Cookie: "suryakranti-session=rider-test" } });
  assert.equal(deletionPage.status, 200);
  assert.match(await deletionPage.text(), /Your request is recorded for review/);

  const other = "22222222-2222-4222-8222-222222222222";
  const submit = (ticketCode, token = "rider-test", id = rider, fields = {}) => fetch(`${origin}/api/dmrv`, {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json", Cookie: `suryakranti-session=${token}`, "X-Rider-Id": id },
    body: JSON.stringify({ distanceKm: 0.3, durationMin: 3, mode: "metro", ticketCode, ...fields }),
  });
  const review = (auditId, token) => fetch(`${origin}/api/dmrv`, {
    method: "PATCH", headers: { Origin: origin, "Content-Type": "application/json", Cookie: `suryakranti-session=${token}` },
    body: JSON.stringify({ auditId }),
  });
  assert.equal((await submit("VALID-001", "rider-test", rider, { greenPoints: 99999 })).status, 400);
  assert.equal((await submit("OFFLINE-001")).status, 503);
  assert.equal((await submit("SKEWED-001")).status, 502);
  const saved = await submit("VALID-001");
  assert.equal(saved.status, 200, output);
  const receipt = await saved.json();
  assert.equal(receipt.status, "verified");
  assert.ok(receipt.distanceKm > 10 && receipt.greenPoints > 5);
  assert.deepEqual(await (await submit("valid-001")).json(), receipt);
  assert.equal((await submit("VALID-001", "other-test", other)).status, 422);
  const held = await (await submit("PENDING-001")).json();
  assert.equal(held.status, "held");
  assert.equal(held.greenPoints, 0);
  const exportTrips = (token, query) => fetch(`${origin}/api/account/trips?${query}`, {
    headers: token ? { Cookie: `suryakranti-session=${token}` } : undefined,
  });
  assert.equal((await exportTrips(undefined, "format=json")).status, 401);
  assert.equal((await exportTrips("executor-test", "format=json")).status, 401);
  assert.equal((await exportTrips("rider-test", "format=json&from=invalid")).status, 400);
  const exported = await exportTrips("rider-test", "format=json");
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get("content-disposition"), /attachment.+\.json/);
  const data = await exported.json();
  assert.deepEqual(data.receipts.map(({ auditId }) => auditId), [receipt.auditId]);
  assert.doesNotMatch(JSON.stringify(data), /ticket_code|VALID-001/);
  assert.deepEqual((await (await exportTrips("other-test", "format=json")).json()).receipts, []);
  const csv = await exportTrips("rider-test", "format=csv");
  assert.match(csv.headers.get("content-type"), /text\/csv/);
  assert.match(await csv.text(), new RegExp(receipt.auditId));
  assert.equal((await review(held.auditId, "rider-test")).status, 403);
  const updated = await review(held.auditId, "executor-test");
  assert.equal(updated.status, 200, output);
  assert.equal((await updated.json()).status, "verified");
  const ledger = await (await fetch(`${origin}/api/dmrv`, { headers: { Cookie: "suryakranti-session=rider-test" } })).json();
  assert.equal(ledger.audits.length, 2);
  assert.ok(ledger.totalKg > receipt.netKg);
  const activeCookie = phoneSignIn.headers.getSetCookie()[0].split(";")[0];
  assert.equal((await authRequest("PATCH")).status, 401);
  assert.equal((await authRequest("PATCH", { cookie: activeCookie })).status, 204);
  assert.equal((await authRequest("GET", { cookie: activeCookie })).status, 200);
  assert.equal((await exportTrips("rider-test", "format=json")).status, 401);
  assert.equal((await exportTrips("other-test", "format=json")).status, 200);
});
