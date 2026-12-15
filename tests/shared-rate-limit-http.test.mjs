import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const fixture = new URL("./ledger-provider.mjs", import.meta.url).href;
const cli = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const fixtureHashKey = "ab".repeat(32);

async function listen(server) {
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  return server.address().port;
}

test("hosted OTP protection shares limits across app instances and stops safely during an outage", { timeout: 40_000 }, async (t) => {
  const counts = new Map();
  const received = [];
  let available = true;
  const store = createServer(async (req, res) => {
    const reply = (payload, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(payload));
    };
    if (req.headers.authorization !== "Bearer local-test-redis-token") return reply({}, 401);
    if (!available) return reply({}, 503);
    try {
      req.setEncoding("utf8");
      let text = "";
      for await (const chunk of req) text += chunk;
      const [verb, script, keyCount, all, key, globalLimit, actorLimit] = JSON.parse(text);
      if (verb === "PING") return reply({ result: "PONG" });
      received.push([verb, script, keyCount, all, key, globalLimit, actorLimit]);
      const aggregate = (counts.get(all) ?? 0);
      const individual = (counts.get(key) ?? 0);
      if (aggregate >= globalLimit || individual >= actorLimit) return reply({ result: 0 });
      counts.set(all, aggregate + 1);
      counts.set(key, individual + 1);
      reply({ result: 1 });
    } catch {
      reply({}, 400);
    }
  });
  const storePort = await listen(store);
  t.after(() => { store.closeAllConnections(); store.close(); });

  async function start() {
    const reservation = createServer();
    const port = await listen(reservation);
    await new Promise((resolve) => reservation.close(resolve));
    const origin = `http://127.0.0.1:${port}`;
    const app = spawn(process.execPath, ["--import", fixture, cli, "start", "--hostname", "127.0.0.1", "--port", String(port)], {
      windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: {
        ...process.env, SURYAKRANTI_MODE: "hosted", SUPABASE_URL: "https://transit.example.test",
        SUPABASE_PUBLISHABLE_KEY: "test-publishable", SURYAKRANTI_EMAIL_OTP: "1", SURYAKRANTI_COMMUTER_SIGNUP: "1",
        SURYAKRANTI_REQUIRE_SHARED_LIMITS: "1", UPSTASH_REDIS_REST_URL: "https://rate-limit.example.test",
        UPSTASH_REDIS_REST_TOKEN: "local-test-redis-token", SURYAKRANTI_RATE_LIMIT_NAMESPACE: "synthetic",
        SURYAKRANTI_RATE_LIMIT_HASH_KEY: fixtureHashKey,
        SURYAKRANTI_TEST_RATELIMIT_ORIGIN: `http://127.0.0.1:${storePort}`,
      },
    });
    t.after(() => app.kill());
    let output = "";
    for (const stream of [app.stdout, app.stderr]) stream.on("data", (chunk) => { output += chunk; });
    for (let attempt = 0; attempt < 80; attempt++) {
      assert.equal(app.exitCode, null, output);
      if (await fetch(`${origin}/api/health`).then((response) => response.ok, () => false)) return origin;
      await delay(150);
    }
    throw new Error(`App did not start. ${output}`);
  }

  const [first, second] = await Promise.all([start(), start()]);
  const now = Date.now() % 60_000;
  if (now > 55_000) await delay(60_100 - now);
  const send = (origin, email, callerOrigin = origin) => fetch(`${origin}/api/session/code`, {
    method: "POST", headers: { Origin: callerOrigin, "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: { method: "email", email } }),
  });

  assert.equal((await fetch(`${first}/api/health?check=readiness`)).status, 200);
  assert.equal((await send(first, "rider@example.test", "https://another.example.test")).status, 403);
  assert.equal(received.length, 0);
  assert.equal((await send(first, "rider@example.test")).status, 204);
  assert.equal((await send(second, " RIDER@example.test ")).status, 204);
  const rejected = await send(first, "rider@example.test");
  assert.equal(rejected.status, 429);
  assert.equal(rejected.headers.get("retry-after"), "60");
  assert.equal(received.length, 3, "The third request reached the shared limiter before the local allowance was exhausted.");

  const [verb, script, keyCount, all, actor, total, perActor] = received[0];
  assert.equal(verb, "EVAL");
  assert.match(script, /EXPIRE/);
  assert.equal(keyCount, 2);
  assert.equal(total, 30);
  assert.equal(perActor, 2);
  assert.match(all, /^\{synthetic:otp-send:\d+\}:all$/);
  assert.match(actor, /^\{synthetic:otp-send:\d+\}:[a-f0-9]{64}$/);
  const bucket = all.slice(0, -4);
  const identity = "rider@example.test";
  assert.ok(!JSON.stringify(received).includes(identity));
  const localKey = createHash("sha256").update(JSON.stringify({ email: identity })).digest("hex");
  assert.equal(actor, `${bucket}:${createHmac("sha256", Buffer.from(fixtureHashKey, "hex")).update(bucket).update("\0").update(localKey).digest("hex")}`);

  available = false;
  assert.equal((await send(second, "staff@example.test")).status, 503);
  assert.equal((await fetch(`${second}/api/health?check=readiness`)).status, 503);
  assert.equal((await fetch(`${second}/api/health`)).status, 200);
});
