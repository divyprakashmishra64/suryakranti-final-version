import assert from "node:assert/strict";

const [rawOrigin, mode = "hosted", ...extra] = process.argv.slice(2);
const usage = "Usage: node scripts/check-deployment.mjs <https-origin> [hosted|showcase]";
if (!rawOrigin || extra.length || !["hosted", "showcase"].includes(mode)) {
  console.error(usage);
  process.exit(2);
}

let origin;
try {
  const url = new URL(rawOrigin);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(loopback && url.protocol === "http:")) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error();
  origin = url.origin;
} catch {
  console.error(`Use an HTTPS origin or an HTTP loopback preview. ${usage}`);
  process.exit(2);
}

async function request(path, status = 200) {
  const response = await fetch(new URL(path, origin), {
    cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(10_000),
  });
  assert.equal(response.status, status, `${path} returned HTTP ${response.status}, expected ${status}`);
  return response;
}

const noStore = (response) => assert.match(response.headers.get("cache-control") ?? "", /\bno-store\b/i);

const checks = {
  "Home page and security headers": async () => {
    const response = await request("/");
    assert.match(response.headers.get("content-type") ?? "", /text\/html/i);
    assert.match(response.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    if (origin.startsWith("https:")) {
      assert.match(response.headers.get("strict-transport-security") ?? "", /max-age=[1-9]\d*/i);
    }
    assert.match(await response.text(), /Suryakranti/i);
  },
  "Auth and protected staff routes": async () => {
    await request("/auth");
    const session = await request("/api/session", mode === "hosted" ? 401 : 200);
    noStore(session);
    if (mode === "showcase") assert.equal((await session.json()).mode, "showcase");
    await request("/api/leaderboard", mode === "hosted" ? 401 : 503);
    await request("/api/governance", 403);
  },
  "Health and deployment readiness": async () => {
    for (const path of ["/api/health", "/api/health?check=readiness"]) {
      const response = await request(path);
      noStore(response);
      assert.deepEqual(await response.json(), { status: "ok" });
    }
  },
  "Install manifest, icons, and update worker": async () => {
    const manifest = await (await request("/manifest.webmanifest")).json();
    assert.equal(manifest.name, "Suryakranti");
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.scope, "/");
    for (const size of ["192x192", "512x512"]) {
      const icon = manifest.icons?.find(({ sizes }) => sizes === size);
      assert.match(icon?.src ?? "", /^\/(?!\/)[\w/.-]+\.png$/);
      const asset = await request(icon.src);
      assert.match(asset.headers.get("content-type") ?? "", /image\/png/i);
      await asset.body?.cancel();
    }
    const worker = await request("/sw.js");
    noStore(worker);
    assert.match(worker.headers.get("content-type") ?? "", /javascript/i);
    assert.match(await worker.text(), /addEventListener/);
    assert.match(await (await request("/ota-build.js")).text(), /SURYAKRANTI/);
  },
  "Privacy, deletion, and support pages": async () => {
    const privacy = await (await request("/privacy")).text();
    assert.match(privacy, /href="\/account-deletion"/);
    assert.match(await (await request("/account-deletion")).text(), /account deletion/i);
    const support = await (await request("/help")).text();
    if (mode === "hosted") {
      const settings = [
        ["SURYAKRANTI_DATA_CONTROLLER", privacy.includes("Suryakranti is operated by")],
        ["SURYAKRANTI_PRIVACY_CONTACT", privacy.includes('href="mailto:')],
        ["SURYAKRANTI_SUPPORT_CONTACT", support.includes('href="mailto:')],
      ];
      const missing = settings.filter(([, configured]) => !configured).map(([name]) => name);
      if (missing.length) throw new Error(`Configure ${missing.join(", ")}`);
    }
  },
};

for (const [name, verify] of Object.entries(checks)) {
  try {
    await verify();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}. ${error.message}`);
    process.exitCode = 1;
  }
}
