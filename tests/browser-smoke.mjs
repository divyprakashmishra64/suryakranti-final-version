import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

// Run against a local production build: node tests/browser-smoke.mjs
// Requires Node 22+, Chrome or Chromium, and an unused browser profile.
const origin = new URL(process.env.SURYAKRANTI_TEST_ORIGIN ?? "http://127.0.0.1:3000").origin;
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname), "Use a loopback test origin.");
const chromium = process.env.CHROMIUM_PATH || [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome",
].find(existsSync);
assert.ok(chromium && typeof WebSocket === "function", "Set CHROMIUM_PATH and use Node 22 or newer.");

const profile = await mkdtemp(join(tmpdir(), "suryakranti-browser-"));
const browser = spawn(chromium, ["--headless", "--disable-first-run-ui", "--no-first-run", "--disable-background-networking",
  "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore", windowsHide: true });
let browserError;
browser.once("error", (error) => { browserError = error; });
browser.once("exit", (code) => { if (!socket) browserError ??= new Error(`Chromium exited before startup with code ${code}`); });
let socket;
let phase = "launch local browser";

async function until(predicate, label) {
  const deadline = Date.now() + 15_000;
  let error;
  while (Date.now() < deadline) {
    try {
      if (await predicate()) return;
    } catch (reason) { error = reason; }
    await delay(80);
  }
  throw new Error(`Timed out: ${label}`, { cause: error });
}

try {
  let debuggingPort;
  await until(async () => {
    if (browserError) throw browserError;
    debuggingPort = (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0].trim();
    return Boolean(debuggingPort);
  }, "Chromium DevTools endpoint");
  const tabs = await (await fetch(`http://127.0.0.1:${debuggingPort}/json/list`)).json();
  socket = new WebSocket(tabs.find((tab) => tab.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let sequence = 0;
  const outstanding = new Map();
  const exceptions = [];
  let tiles = 0;
  let directions = 0;

  function call(method, params = {}) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { outstanding.delete(id); reject(new Error(`No response to ${method}`)); }, 15_000);
      outstanding.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }

  socket.addEventListener("message", ({ data }) => {
    const event = JSON.parse(data);
    const pending = outstanding.get(event.id);
    if (pending) {
      clearTimeout(pending.timer);
      outstanding.delete(event.id);
      if (event.error) pending.reject(new Error(event.error.message));
      else pending.resolve(event.result);
    }
    if (event.method === "Runtime.exceptionThrown") {
      const issue = event.params.exceptionDetails;
      exceptions.push([phase, issue.exception?.description ?? issue.text]);
    }
    if (event.method === "Fetch.requestPaused") {
      const { requestId, request } = event.params;
      const url = new URL(request.url);
      let response;
      if (url.hostname === "router.project-osrm.org") {
        directions++;
        const fixture = { code: "Ok", routes: [{ distance: 2600, duration: 420, geometry: {
          coordinates: [[80.948, 26.85], [80.935, 26.858], [80.9122, 26.8713]],
        }, legs: [{ steps: [{ name: "Haider Road", distance: 2600, duration: 420, maneuver: { type: "depart" } }] }] }] };
        response = call("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: [
          { name: "Content-Type", value: "application/json" }, { name: "Access-Control-Allow-Origin", value: "*" },
        ], body: Buffer.from(JSON.stringify(fixture)).toString("base64") });
      } else if (url.hostname === "tile.openstreetmap.org") {
        tiles++;
        response = call("Fetch.fulfillRequest", { requestId, responseCode: 200,
          responseHeaders: [{ name: "Content-Type", value: "image/png" }],
          body: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" });
      } else {
        response = call("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" });
      }
      void response.catch((error) => {
        if (!/Invalid InterceptionId|Invalid parameters|No resource with given identifier/.test(error.message)) {
          exceptions.push([phase, error.message]);
        }
      });
    }
  });

  async function evaluate(expression) {
    const result = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  }
  const quote = JSON.stringify;
  const element = (selector) => `document.querySelector(${quote(selector)})`;
  const waitFor = (expression, label = expression) => until(() => evaluate(`Boolean(${expression})`), label);
  const content = (selector) => evaluate(`${element(selector)}?.textContent ?? ""`);
  const at = (path) => `location.pathname + location.search === ${quote(path)}`;
  const click = (selector) => evaluate(`${element(selector)}.click()`);
  const press = (type, key) => call("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: key === "Escape" ? 27 : 40 });
  const change = (selector, value) => evaluate(`(() => {
    const field = ${element(selector)};
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, ${quote(value)});
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  const button = (label, scope = "main") => evaluate(`[...${element(scope)}.querySelectorAll('button')].find((button) => button.textContent.trim() === ${quote(label)}).click()`);
  const viewport = (width, height = 900) => call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
  const locationReady = (path, expression) => waitFor(`${at(path)} && (${expression})`);

  async function go(path, expression = `${element("main h1")} && ${element("main h1")}.textContent.trim() !== 'Loading…'`) {
    await call("Page.navigate", { url: origin + path });
    await locationReady(path, expression);
  }
  async function checkFits(path, widths, expression) {
    await go(path, expression);
    for (const width of widths) {
      await viewport(width);
      await waitFor(`innerWidth === ${width}`);
      assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), `${path} overflows horizontally at ${width}px`);
    }
  }
  async function login(role) {
    await go(role === "reviewer" ? "/auth?role=executor" : "/auth", `${element(".auth-submit")}?.disabled === false`);
    await click("#auth-tab-demo");
    await click("#auth-panel-demo button");
    await locationReady(role === "reviewer" ? "/home/executor" : "/home", element(role === "reviewer" ? "[aria-controls=governance-audit]" : ".balance-card"));
  }

  await call("Runtime.enable");
  await call("Page.enable");
  await call("Network.enable");
  await call("Fetch.enable", { patterns: [{ urlPattern: "https://*/*" }] });
  await call("Browser.grantPermissions", { permissions: ["geolocation"], origin });
  await call("Emulation.setGeolocationOverride", { latitude: 26.8325, longitude: 80.9231, accuracy: 16 });
  await call("Page.addScriptToEvaluateOnNewDocument", { source: `
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], speak: (value) => { document.documentElement.dataset.spoken = value.text; },
      cancel: () => { delete document.documentElement.dataset.spoken; } }, configurable: true });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };` });

  const widths = [320, 360, 390, 430, 768, 1024, 1366, 1440];
  phase = "welcome, languages and desktop fit";
  await checkFits("/", widths, `${element(".brand-scene img")}?.naturalWidth > 0`);
  for (const [width, height] of [[1024, 600], [1366, 768], [1440, 900]]) {
    await viewport(width, height);
    assert.ok(await evaluate(`${element(".brand-continue")}.getBoundingClientRect().bottom <= innerHeight`), `Welcome CTA at ${width}×${height}`);
  }
  for (const locale of ["hi", "awa", "en"]) {
    await click(`.brand-languages input[value=${locale}]`);
    await waitFor(`document.documentElement.lang === ${quote(locale)}`);
  }
  await click(".brand-audio");
  await waitFor("document.documentElement.dataset.spoken?.includes('Suryakranti')", "welcome Read Aloud calls browser speech");
  await click(".brand-continue");
  await locationReady("/auth", `${element(".auth-submit")}?.disabled === false`);

  phase = "sign-in, layout, keyboard and previews";
  await checkFits("/auth", widths, `${element(".auth-submit")}?.disabled === false`);
  await click(".auth-accessibility input");
  await waitFor(`${element(".auth-screen")}?.dataset.accessible === 'true'`);
  await click(".auth-accessibility input");
  for (const [index, text] of [[1, "21 stations"], [2, "0.675"], [3, "Charbagh"]]) {
    await click(`.auth-preview-tabs button:nth-child(${index})`);
    assert.match(await content(".auth-preview [role=tabpanel]:not([hidden])"), new RegExp(text));
  }
  await login("rider");

  phase = "smart search and station map";
  await viewport(390, 844);
  await change("#commuter-search-input", "Hazrtganj");
  await waitFor(`${element(".commuter-search-results a[href='/map?station=hazratganj']")}`);
  await evaluate(`${element("#commuter-search-input")}.focus()`);
  await press("keyDown", "ArrowDown");
  await press("keyUp", "ArrowDown");
  assert.equal(await evaluate("document.activeElement.closest('.commuter-search-results') !== null"), true);
  await change("#commuter-search-input", "held for review");
  await waitFor(element(".commuter-search-results a[href='/help#faq-hold']"), "FAQ search result");
  await click(".commuter-search-results a[href='/help#faq-hold']");
  await locationReady("/help", `${element("#faq-hold")}?.open`);
  await go("/home", element("#commuter-search-input"));
  await waitFor(`${element(".home-bento")}?.textContent.includes('Download monthly and annual impact statement')`);
  await change("#commuter-search-input", "हज़रतगंज");
  await waitFor(`${element(".commuter-search-results a[href='/map?station=hazratganj']")}`, "Hindi station search");
  await click(".commuter-search-results a[href='/map?station=hazratganj']");
  await locationReady("/map?station=hazratganj", element(".journey-controls"));

  phase = "planner, street routing and wallet handoff";
  await change(".journey-controls section:first-child > label:nth-of-type(3) select", "rumi-darwaza");
  await waitFor(`${element(".street-directions")}?.textContent.includes('Haider Road')`);
  await evaluate("[...document.querySelectorAll('summary')].find((node) => node.textContent.includes('someone you trust')).click()");
  await change(".journey-controls input[type=tel]", "+919000000000");
  await button("Prepare message");
  await waitFor(element(".journey-controls a[href^='sms:']"), "Family SMS draft prepares a link");
  const sms = await evaluate(`${element(".journey-controls a[href^='sms:']")}.getAttribute('href')`);
  assert.match(sms, /^sms:\+919000000000\?body=/);
  assert.doesNotMatch(decodeURIComponent(sms), /Approximate location/);
  const fareUrl = new URL(await evaluate(`${element(".journey-controls a[href*=fare]")}.href`));
  assert.ok(Number(fareUrl.searchParams.get("fare")) > 0);
  await click(".journey-controls a[href*=fare]");
  await locationReady(fareUrl.pathname + fareUrl.search, `${element("#wallet-amount")}?.value === ${quote(fareUrl.searchParams.get("fare"))}`);
  if (!await evaluate(element(".wallet-qr-code"))) {
    await change("#wallet-upi-id", "demo@upi");
    await click(".wallet-checkout-form button[type=submit]");
  }
  await waitFor(element(".wallet-qr-code"));
  assert.equal(await evaluate("[...document.querySelectorAll('.wallet-checkout a[href]')].every((link) => !link.href.startsWith('upi:'))"), true);
  await button("Cancel preview", ".wallet-checkout");
  await waitFor(`!${element(".wallet-qr-code")} && ${element(".wallet-checkout")}?.textContent.includes('Your balance is unchanged')`);
  await change("#wallet-upi-id", "demo@upi");
  await click(".wallet-checkout-form button[type=submit]");
  await waitFor(element(".wallet-qr-code"));
  await button("Finish practice checkout", ".wallet-checkout");
  await waitFor(`${element(".wallet-checkout")}?.textContent.includes('no money sent')`);

  phase = "Live Map GPS consent and Discover";
  await go("/dashboard/map-hub?view=transit&locate=1", element(".map-hub-location button"));
  assert.doesNotMatch(await content(".map-hub-location"), /±16 m/);
  await click(".map-hub-location button");
  await waitFor(`${element(".map-hub-location")}?.textContent.includes('±16 m')`);
  await go("/dashboard/discover", element(".map-hub-places article"));
  await change(".map-hub-discovery input[type=search]", "Rumi");
  await waitFor(`${element(".map-hub-places")}?.textContent.includes('Rumi Darwaza') && document.querySelectorAll('.map-hub-places article').length === 1`);

  phase = "commuter trip acceptance, replay and hold";
  await go("/scan", element(".trip-log-layout form button.button-quiet"));
  await click(".trip-log-layout form button.button-quiet");
  await click(".trip-log-layout form button[type=submit]");
  await waitFor(`${element(".audit-badge")}?.textContent.startsWith('MRV-')`);
  const acceptance = await content(".audit-badge");
  await click(".trip-log-layout form button[type=submit]");
  await waitFor(`${element(".audit-badge")}?.textContent === ${quote(acceptance)}`);
  const methodPanel = await content(".methodology-card");
  assert.match(methodPanel, /suryakranti-estimate-1/);
  await change("input[name=ticketCode]", "SK-REVIEW-001");
  await click(".trip-log-layout form button[type=submit]");
  await waitFor(`${element(".trip-audit-receipt")}?.textContent.includes('Held for Review')`);
  assert.match(await content(".trip-audit-receipt"), /0\.00 kg/);

  phase = "Sahayata and Surya Sahayak";
  await go("/dashboard/accessibility?station=charbagh&aid=wheelchair", `${element("#sahayata-station")}?.value === 'charbagh'`);
  await change("#sahayata-arrival", "2030-10-24T14:00");
  await click(".sahayata-book-submit");
  await waitFor(`${element(".sahayata-pass")}?.textContent.includes('SAH-')`);
  await waitFor(`${element(".sahayata-history")}?.textContent.includes('Practice only')`, "new practice pass appears in history");
  await click(".sahayata-history summary");
  await button("Cancel practice pass", ".sahayata-history");
  await waitFor(`${element(".sahayata-history")}?.textContent.includes('Cancelled on this device')`);
  await click(".topbar-sahayak");
  await waitFor(`${element(".surya-dialog")}?.open`);
  await change("#surya-question", "How do I request a wheelchair?");
  await click(".surya-form button[type=submit]");
  await waitFor(`${element(".surya-card[href^='/dashboard/accessibility']")}`);
  await press("keyDown", "Escape");
  await press("keyUp", "Escape");
  await waitFor(`!${element(".surya-dialog")}.open`);

  phase = "wallet, settings, software update and offline fallback";
  await go("/dashboard/wallet?tab=ev", element("#ev-finder"));
  assert.match(await content("#ev-finder"), /CCS2/);
  await go("/settings", element("#text-size"));
  await button("Sync now");
  await waitFor("document.body.textContent.includes('Metro and wallet queues checked')");
  await waitFor("navigator.serviceWorker.controller", "production service worker claimed the page");
  await button("Check for updates");
  await waitFor("document.body.textContent.includes('Update check requested') || document.body.textContent.includes('An update is ready')");
  await call("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await call("Page.navigate", { url: origin + "/offline" });
  await waitFor(`${element("main h1")}?.textContent.toLowerCase().includes('offline')`, "service worker serves offline shell");
  await call("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  phase = "executor and staff route checks";
  await call("Page.navigate", { url: origin + "/admin/review" });
  await locationReady("/admin/sign-in", element("main h1"));
  await login("reviewer");
  await click("[aria-controls=governance-audit]");
  await waitFor(`${element(".governance-drawer")}?.open && ${element(".governance-drawer progress")}`);
  assert.match(await content(".governance-drawer"), /Held for Review/);
  await go("/admin/review", element(".admin-frame"));

  const routes = ["/notice", "/sign-in", "/home", "/map", "/scan", "/scan?flow=gate", "/entry-recorded", "/exit",
    "/manual", "/trips", "/trips/TR-SAMPLE-100", "/trip-result/TR-SAMPLE-100", "/rewards", "/redeem-result", "/notifications",
    "/settings", "/station-map", "/ending", "/help", "/offline", "/dashboard/accessibility", "/dashboard/discover",
    "/dashboard/leaderboard", "/dashboard/map-hub", "/dashboard/ride-connect", "/dashboard/wallet"];
  await viewport(390, 844);
  const overflows = [];
  for (const route of routes) {
    phase = `route matrix ${route}`;
    await go(route);
    if (!await evaluate("document.documentElement.scrollWidth <= innerWidth + 1")) overflows.push(route);
  }
  phase = "logout and session recovery";
  await go("/settings", element("#text-size"));
  await button("Log out");
  await locationReady("/", element(".brand-continue"));
  await call("Page.navigate", { url: origin + "/home" });
  await locationReady("/auth", element(".auth-screen"));
  await login("rider");
  await evaluate(`(() => {
    const key = 'suryakanti.sample-state.v1';
    const state = JSON.parse(localStorage.getItem(key));
    state.sessions.rider.expiresAt = new Date(Date.now() - 60_000).toISOString();
    localStorage.setItem(key, JSON.stringify(state));
  })()`);
  await call("Page.navigate", { url: origin + "/home" });
  await locationReady("/session-expired", element(".auth-screen"));
  await login("rider");

  assert.ok(tiles > 0 && directions > 0, "Browser used mocked OpenStreetMap and OSRM responses.");
  assert.deepEqual(exceptions, [], "Browser runtime exceptions");
  assert.deepEqual(overflows, [], "Unexpected mobile overflow");
  console.log(`Browser smoke passed the ${routes.length}-route matrix at 390px, Welcome and Auth at ${widths.length} widths, and the exercised showcase flows.`);
  await call("Browser.close").catch(() => {});
} catch (error) {
  console.error(`Browser smoke failed during ${phase}.`);
  throw error;
} finally {
  socket?.close();
  if (browser.exitCode === null) browser.kill();
}
