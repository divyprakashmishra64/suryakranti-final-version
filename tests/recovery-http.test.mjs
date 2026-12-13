import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

async function openPort() {
  const listener = createServer();
  await new Promise((resolve, reject) => listener.once("error", reject).listen(0, "127.0.0.1", resolve));
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return port;
}

test("hosted recovery validates requests, hides account existence and accepts a code only once", { timeout: 25000 }, async (t) => {
  const port = await openPort();
  const origin = `http://127.0.0.1:${port}`;
  const fixture = new URL("./recovery-provider.mjs", import.meta.url).href;
  const cli = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
  const child = spawn(process.execPath, ["--import", fixture, cli, "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, SURYAKRANTI_MODE: "hosted", SURYAKRANTI_EMAIL_RECOVERY: "1",
      SUPABASE_URL: "https://recovery.example.test", SUPABASE_PUBLISHABLE_KEY: "fixture-key" },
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

  function send(method, data, source = origin) {
    return fetch(`${origin}/api/session/recovery`, { method, headers: { Origin: source, "Content-Type": "application/json" },
      body: JSON.stringify(data) });
  }
  const email = "rider@example.test";
  const reset = { email, code: "654321", password: "Synthetic password 1!" };
  assert.equal((await send("POST", { email }, "https://outside.example.test")).status, 403);
  assert.equal((await send("POST", { email, name: "x".repeat(1200) })).status, 413);
  assert.equal((await send("POST", { email: "invalid" })).status, 400);
  assert.equal((await send("POST", { email: "unknown@example.test" })).status, 204);
  assert.equal((await send("POST", { email: " RIDER@example.test " })).status, 204);
  assert.equal((await send("PATCH", { ...reset, password: "short" })).status, 400);
  assert.equal((await send("PATCH", { ...reset, email: "unknown@example.test" })).status, 401);
  const result = await send("PATCH", { ...reset, email: "RIDER@EXAMPLE.TEST" });
  assert.equal(result.status, 204);
  assert.equal(result.headers.get("set-cookie"), null);
  assert.equal(await result.text(), "");
  assert.equal((await send("PATCH", reset)).status, 401);
});
