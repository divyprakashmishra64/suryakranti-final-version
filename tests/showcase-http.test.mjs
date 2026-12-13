import assert from "node:assert/strict";
import test from "node:test";

const origin = new URL(process.env.SURYAKRANTI_TEST_ORIGIN ?? "http://127.0.0.1:3000").origin;
const get = (path, options) => fetch(`${origin}${path}`, { redirect: "manual", ...options });

function demo(options = {}) {
  return get("/api/showcase-session", {
    method: "POST", body: JSON.stringify({ role: "reviewer" }), ...options,
    headers: { Origin: origin, "Content-Type": "application/json", ...options.headers },
  });
}

test("public shell applies security headers and advertises an installable manifest", async () => {
  const page = await get("/");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");
  assert.equal(page.headers.get("x-frame-options"), "DENY");
  const manifest = await get("/manifest.webmanifest");
  assert.equal(manifest.status, 200);
  assert.equal((await manifest.json()).display, "standalone");
  const worker = await get("/sw.js");
  assert.equal(worker.status, 200);
  assert.match(worker.headers.get("cache-control") ?? "", /no-store/);
});

test("showcase data stays labelled, and its health check does not require a provider", async () => {
  const [health, ride, readiness] = await Promise.all([
    get("/api/health?check=readiness"), get("/api/ride-feed"), get("/api/station-readiness"),
  ]);
  assert.deepEqual(await health.json(), { status: "ok" });
  assert.equal(health.headers.get("cache-control"), "no-store");
  const feed = await ride.json();
  assert.equal(feed.source, "demo");
  assert.ok(feed.arrivals.length > 0 && feed.buses.length > 0);
  assert.equal((await readiness.json()).source, "showcase");
});

test("showcase sessions reject cross-origin, malformed, and oversized requests", async () => {
  assert.equal((await demo({ headers: { Origin: "https://example.test" } })).status, 403);
  assert.equal((await demo({ headers: { "Content-Type": "text/plain" } })).status, 415);
  assert.equal((await demo({ body: "{" })).status, 400);
  assert.equal((await demo({ body: JSON.stringify({ role: "reviewer", note: "x".repeat(150) }) })).status, 413);
});

test("showcase staff routes require a separate cookie without granting hosted privileges", async () => {
  assert.ok([303, 307, 308].includes((await get("/admin/review")).status));
  assert.ok([303, 307, 308].includes((await get("/home/executor")).status));
  const response = await demo();
  assert.equal(response.status, 204);
  const staff = response.headers.getSetCookie().find((header) => header.startsWith("suryakranti-showcase-staff="));
  assert.ok(staff);
  assert.match(staff, /HttpOnly/i);
  const headers = { Cookie: staff.split(";")[0], Origin: origin };
  assert.equal((await get("/admin/review", { headers })).status, 200);
  assert.equal((await get("/home/executor", { headers })).status, 200);
  assert.equal((await get("/api/governance", { headers })).status, 403);
  assert.equal((await get("/api/dmrv", { method: "POST", headers })).status, 401);
  const logout = await get("/api/session", { method: "DELETE", headers });
  assert.equal(logout.status, 204);
  assert.ok(logout.headers.getSetCookie().some((header) => header.startsWith("suryakranti-showcase-staff=;") && /Max-Age=0/i.test(header)));
});

test("Air Mode derives the Metro leg server-side and rejects invalid feeder input", async () => {
  const submit = (input, originHeader = origin) => get("/api/air-corridor", {
    method: "POST", headers: { Origin: originHeader, "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
  const valid = { destination: "charbagh", feeder: "bus", feederKm: 2 };
  const response = await submit(valid);
  assert.equal(response.status, 200);
  const trip = await response.json();
  assert.ok(trip.metroKm > 5 && trip.metroKm < 20);
  assert.ok(trip.metroMinutes > 10);
  assert.ok(trip.climate.netKg > 0 && trip.noxGrams > trip.pmGrams);
  assert.equal((await submit({ ...valid, distanceKm: 500 })).status, 400);
  assert.equal((await submit({ ...valid, feeder: "none" })).status, 400);
  assert.equal((await submit({ ...valid, destination: "unknown" })).status, 400);
  assert.equal((await submit(valid, "https://example.test")).status, 403);
});

test("public sessions cannot submit or change hosted dispatch and audit records", async () => {
  const headers = { Origin: origin, "Content-Type": "application/json" };
  assert.equal((await get("/api/sahayata", { method: "POST", headers, body: "{}" })).status, 401);
  assert.equal((await get("/api/sahayata", { method: "PATCH", headers, body: "{}" })).status, 403);
  assert.equal((await get("/api/dmrv", { method: "PATCH", headers, body: "{}" })).status, 403);
  assert.equal((await get("/api/dmrv")).status, 401);
});

test("workspace short links preserve the existing destinations and station selection", async () => {
  assert.equal((await get("/map?mode=air")).headers.get("location"), "/dashboard/map-hub?view=air");
  assert.equal((await get("/discover")).headers.get("location"), "/dashboard/discover");
  assert.equal((await get("/executor")).headers.get("location"), "/home/executor");
  assert.equal((await get("/sahayata?station=charbagh&aid=wheelchair")).headers.get("location"),
    "/dashboard/accessibility?station=charbagh&aid=wheelchair");
});
