// Test-only provider at a reserved host. No external network requests are made.
import assert from "node:assert/strict";
const originalFetch = globalThis.fetch;
const email = "rider@example.test";
let issued = false;
let verified = false;

globalThis.fetch = async function fixtureFetch(input, init) {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "recovery.example.test") return originalFetch(input, init);
  const headers = new Headers(init?.headers);
  assert.equal(headers.get("apikey"), "fixture-key");
  const body = init?.body && JSON.parse(init.body);
  if (url.pathname === "/auth/v1/recover" && init?.method === "POST") {
    if (body.email !== email) return new Response(null, { status: 404 });
    issued = true;
    return Response.json({});
  }
  if (url.pathname === "/auth/v1/verify" && init?.method === "POST") {
    assert.equal(body.type, "recovery");
    if (!issued || body.email !== email || body.token !== "654321") return new Response(null, { status: 403 });
    issued = false;
    verified = true;
    return Response.json({ access_token: "fixture-reset-grant", refresh_token: "fixture-refresh-grant" });
  }
  if (url.pathname === "/auth/v1/user" && init?.method === "PUT") {
    assert.equal(headers.get("authorization"), "Bearer fixture-reset-grant");
    assert.ok(verified);
    assert.deepEqual(body, { password: "Synthetic password 1!" });
    return Response.json({});
  }
  if (url.pathname === "/auth/v1/logout" && init?.method === "POST") {
    assert.equal(url.searchParams.get("scope"), "local");
    assert.equal(headers.get("authorization"), "Bearer fixture-reset-grant");
    verified = false;
    return new Response(null, { status: 204 });
  }
  throw new Error(`Unexpected operation on fixture provider: ${url.pathname}`);
};
