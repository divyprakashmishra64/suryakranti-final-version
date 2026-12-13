import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import QRCode from "qrcode";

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
      if (url.origin === origin && url.pathname === "/api/street-route") {
        directions++;
        const mode = JSON.parse(request.postData ?? "{}").mode;
        const fixture = { meters: 2600, seconds: 420, mode, community: true, points: [
          { lng: 80.948, lat: 26.85 }, { lng: 80.935, lat: 26.858 }, { lng: 80.9122, lat: 26.8713 },
        ], steps: [{ text: "Start on Haider Road", road: "Haider Road", meters: 2600, seconds: 420, maneuver: "depart" }] };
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
  await call("Fetch.enable", { patterns: [{ urlPattern: "https://*/*" }, { urlPattern: `${origin}/api/street-route` }] });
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

  phase = "desktop navigation rail and journey shortcuts";
  await viewport(1366, 900);
  await go("/home", `${element(".left-sidebar [aria-current='page']")}?.getAttribute('href') === '/home'`);
  assert.equal(await evaluate(`${element(".left-sidebar")}.getBoundingClientRect().width`), 260);
  assert.match(await content(".left-sidebar [lang=ur]"), /نوابوں کا شہر/);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('.left-sidebar .workspace-links a')].map(link => link.getAttribute('href'))"),
    ["/sahayata", "/home#journey-planner", "/map", "/home#log-trip", "/map?mode=air", "/home", "/dashboard/wallet", "/discover"]);
  await click(".left-sidebar .workspace-icon-button");
  await waitFor(`${element(".left-sidebar")}.getBoundingClientRect().width === 76`);
  await click(".left-sidebar .workspace-icon-button");
  await waitFor(`${element(".left-sidebar")}.getBoundingClientRect().width === 260`);
  await click(".left-sidebar a[href='/home#log-trip']");
  await waitFor(`location.hash === '#log-trip' && ${element("#log-trip")}?.getAttribute('href') === '/scan'`);
  await waitFor(`${element(".left-sidebar [aria-current='location']")}?.getAttribute('href') === '/home#log-trip'`);
  await click(".left-sidebar a[href='/home#journey-planner']");
  await waitFor(`location.hash === '#journey-planner' && ${element("#journey-planner")}?.getAttribute('href') === '/map'`);
  await waitFor(`${element(".left-sidebar [aria-current='location']")}?.getAttribute('href') === '/home#journey-planner'`);
  await click(".left-sidebar a[href='/map']");
  await locationReady("/map", element(".journey-controls"));

  phase = "3D Metro on the UPMRC street map";
  const trainCanvas = element(".metro-train-marker canvas");
  const trainMarker = element(".metro-train-marker");
  const playMetro = ".metro-preview-control button";
  const transform = `${trainMarker}?.style.transform`;
  await waitFor(`${trainCanvas}?.getContext('2d').getImageData(0, 0, ${trainCanvas}.width, ${trainCanvas}.height).data.some((value, index) => index % 4 === 3 && value > 0)`, "rendered Metro carriages");
  assert.equal(await evaluate(`${element(playMetro)}.getAttribute('aria-pressed')`), "false");
  await click(playMetro);
  await waitFor(`${element(playMetro)}.getAttribute('aria-pressed') === 'true'`);
  const startingPosition = await evaluate(transform);
  await waitFor(`${transform} !== ${quote(startingPosition)}`, "Metro travels along the map");
  await click(playMetro);
  await waitFor(`${element(playMetro)}.getAttribute('aria-pressed') === 'false'`);

  phase = "destination search and nearest Metro";
  const destinationInput = ".map-destination-search input";
  await change(destinationInput, "Aishbagh Lucknow");
  await waitFor("document.querySelectorAll('.destination-search-results li').length >= 2");
  assert.match(await content(".destination-search-results"), /Neighbourhood.*Durgapuri.*Indian Railways.*Durgapuri/s);
  await click(".destination-search-results a[href*='place=aishbagh-railway']");
  await waitFor(`location.pathname === '/map' && ${element(".journey-arrival-note")}?.textContent.includes('Aishbagh Railway Station')`);
  assert.match(await content(".journey-arrival-note"), /Durgapuri.*straight line/);
  await change(destinationInput, "26.83889, 80.90597");
  await waitFor(`${element(".destination-search-results a")}?.href.includes('pin=')`);
  await change(destinationInput, "28.6139, 77.2090");
  await waitFor(`${element(".map-destination-search [role=status]")}?.textContent.includes('near Lucknow')`);
  phase = "Lucknow colonies, addresses and landmarks";
  await change(destinationInput, "Vineet Khand Gomti Nagar");
  const fullColony = `${element(".destination-search-results")}?.textContent.includes('Vineet Khand')`;
  await waitFor(fullColony, "Vineet Khand in the city directory").catch(async (error) => {
    const state = await content(".map-destination-search");
    throw new Error(`City directory did not return the colony: ${state.trim()} ${JSON.stringify(exceptions)}`, { cause: error });
  });
  await change(destinationInput, "Sector 14 Indira Nagar");
  await waitFor(`${element(".destination-search-results")}?.textContent.includes('Power House Sector 14')`);
  await change(destinationInput, "10 Ashok Marg");
  await waitFor(`${element(".destination-search-results a[href*='osm=']")}?.textContent.includes('10 Ashok Marg')`);
  await change(destinationInput, "999999 Ashok Marg");
  await waitFor(`${element(".map-destination-search [role=status]")}?.textContent.includes('No match')`);
  assert.equal(await evaluate("document.querySelectorAll('.destination-search-results a').length"), 0);
  await change(destinationInput, "Sahara Hospital");
  await waitFor(`${element(".destination-search-results a[href*='osm=']")}?.textContent.includes('Sahara Hospital')`);
  await click(".destination-search-results a[href*='osm=']");
  await waitFor(`location.search.includes('osm=') && ${element(".journey-arrival-note")}?.textContent.includes('Sahara Hospital')`);

  phase = "mobile navigation, settings and role selection";
  await viewport(390, 844);
  await go("/home", `${element(".civic-home")} && ${element(".workspace-header .workspace-menu")}`);
  assert.equal(await evaluate(`Boolean(${element(".bottom-nav")})`), false);
  const menu = "#workspace-navigation";
  const settings = "#workspace-settings";
  const openDrawer = () => evaluate(`${element(".workspace-menu")}.focus(); ${element(".workspace-menu")}.click()`);
  const dismissDialog = async () => { await press("keyDown", "Escape"); await press("keyUp", "Escape"); };
  await openDrawer();
  await waitFor(`${element(menu)}?.open`);
  await dismissDialog();
  await waitFor(`!${element(menu)}.open && document.activeElement === ${element(".workspace-menu")}`);
  await openDrawer();
  await waitFor(`${element(menu)}?.open && ${element(menu)}.getBoundingClientRect().left === 0`);
  await call("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", clickCount: 1, x: 385, y: 90 });
  await call("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", clickCount: 1, x: 385, y: 90 });
  await waitFor(`!${element(menu)}.open`);
  await openDrawer();
  await click(`${menu} .workspace-settings-button`);
  await waitFor(`${element(settings)}?.open && !${element(menu)}.open`);
  assert.match(await content(`${settings} .workspace-profile`), /Aarohi/);
  assert.equal(await evaluate(`${element(`${settings} .workspace-role-change`)}.getAttribute('href')`), "/auth?role=executor");
  await change(`${settings} select`, "awa");
  await waitFor("document.documentElement.lang === 'awa'");
  await change(`${settings} select`, "en");
  await waitFor("document.documentElement.lang === 'en'");
  await click(`${settings} [role=switch]:first-of-type`);
  await waitFor("document.documentElement.dataset.sahayata === 'true'");
  assert.ok(await evaluate(`${element(`${settings} [role=switch]`)}.getBoundingClientRect().height >= 48`));
  await click(`${settings} [role=switch]:first-of-type`);
  await waitFor("document.documentElement.dataset.sahayata === 'false'");
  await click(`${settings} [role=switch]:last-of-type`);
  await waitFor(`${element(`${settings} [role=switch]:last-of-type`)}.getAttribute('aria-checked') === 'true'`);
  await click(`${settings} [role=switch]:last-of-type`);
  await dismissDialog();
  await waitFor(`!${element(settings)}.open`);

  phase = "floating shortcut order and keyboard dismissal";
  const quickTrigger = ".workspace-quick-trigger";
  const quick = "#workspace-quick-links";
  await waitFor(element(quickTrigger));
  assert.equal(await evaluate(`${element(quick)}.hidden`), true);
  await evaluate(`${element(quickTrigger)}.focus(); ${element(quickTrigger)}.click()`);
  await waitFor(`!${element(quick)}.hidden`);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('#workspace-quick-links a')].map(link => link.getAttribute('href'))"),
    ["/sahayata", "/home#journey-planner", "/home#log-trip", "/map?mode=air", "/dashboard/wallet"]);
  assert.ok(await evaluate("[...document.querySelectorAll('.workspace-quick-trigger, #workspace-quick-links a')].every(control => control.getBoundingClientRect().height >= 44)"));
  await dismissDialog();
  await waitFor(`${element(quick)}.hidden && document.activeElement === ${element(quickTrigger)}`);

  phase = "smart search and station map";
  await viewport(390, 844);
  await locationReady("/home", element("#commuter-search-input"));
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
  await button("Cancel estimate", ".wallet-checkout");
  await waitFor(`!${element(".wallet-qr-code")} && ${element(".wallet-checkout")}?.textContent.includes('Your balance is unchanged')`);
  await change("#wallet-upi-id", "demo@upi");
  await click(".wallet-checkout-form button[type=submit]");
  await waitFor(element(".wallet-qr-code"));
  await button("Save payment estimate", ".wallet-checkout");
  await waitFor(`${element(".wallet-checkout")}?.textContent.includes('no money sent')`);

  phase = "Live Map GPS consent and Discover";
  await go("/dashboard/map-hub?view=transit&locate=1", element(".map-hub-location button"));
  assert.doesNotMatch(await content(".map-hub-location"), /±16 m/);
  await click(".map-hub-location button");
  await waitFor(`${element(".map-hub-location")}?.textContent.includes('±16 m')`);
  await go("/dashboard/discover", element(".map-hub-places article"));
  await change(".map-hub-discovery input[type=search]", "Rumi");
  await waitFor(`${element(".map-hub-places")}?.textContent.includes('Rumi Darwaza') && document.querySelectorAll('.map-hub-places article').length === 1`);

  phase = "ticket camera without native barcode detection";
  await go("/scan", element(".trip-log-layout form button.button-quiet"));
  const qrFixture = (value) => {
    const { modules } = QRCode.create(value);
    return { size: modules.size, cells: [...modules.data] };
  };
  await evaluate(`(() => {
    Object.defineProperty(window, "BarcodeDetector", { value: undefined, configurable: true });
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", { configurable: true, async value() {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");
      canvas.width = canvas.height = 400;
      const codes = ${quote([qrFixture("https://example.test/other"), qrFixture("SK-DEMO-QR-FIXTURE")])};
      const draw = () => {
        const { size, cells } = codes[document.documentElement.dataset.validTicket === "1" ? 1 : 0];
        const cell = Math.floor(400 / (size + 8));
        context.fillStyle = "#fff";
        context.fillRect(0, 0, 400, 400);
        context.fillStyle = "#000";
        cells.forEach((on, index) => {
          if (on) context.fillRect((4 + index % size) * cell, (4 + Math.floor(index / size)) * cell, cell, cell);
        });
      };
      draw();
      const stream = canvas.captureStream(8);
      const track = stream.getVideoTracks()[0];
      const tick = setInterval(draw, 125);
      const stop = track.stop.bind(track);
      track.stop = () => { clearInterval(tick); stop(); document.documentElement.dataset.cameraStopped = "1"; };
      return stream;
    }});
  })()`);
  await click(".ticket-scanner button");
  await waitFor(`${element(".ticket-scanner [role=status]")}?.textContent.includes("reference printed")`);
  assert.equal(await evaluate(`${element("input[name=ticketCode]")}.value`), "");
  await evaluate('document.documentElement.dataset.validTicket = "1"');
  await waitFor(`${element("input[name=ticketCode]")}.value === "SK-DEMO-QR-FIXTURE" && document.documentElement.dataset.cameraStopped === "1"`);

  phase = "commuter trip acceptance, replay and hold";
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
  await waitFor(`${element(quickTrigger)} && ${element(".workspace-emergency")}`);
  assert.ok(await evaluate(`${element(quickTrigger)}.getBoundingClientRect().bottom <= ${element(".workspace-emergency")}.getBoundingClientRect().top`));
  await click(".sahayata-view input");
  await waitFor("document.documentElement.dataset.sahayata === 'true'");
  await click(quickTrigger);
  await waitFor(`!${element(quick)}.hidden`);
  assert.ok(await evaluate("[...document.querySelectorAll('.workspace-quick-trigger, #workspace-quick-links a')].every(control => control.getBoundingClientRect().height >= 48)"));
  await dismissDialog();
  await click(".sahayata-view input");
  await waitFor("document.documentElement.dataset.sahayata === 'false'");
  await change("#sahayata-arrival", "2030-10-24T14:00");
  await click(".sahayata-book-submit");
  await waitFor(`${element(".sahayata-pass")}?.textContent.includes('SAH-')`);
  await waitFor(`${element(".sahayata-history")}?.textContent.includes('Saved on this device')`, "new practice pass appears in history");
  await click(".sahayata-history summary");
  await button("Cancel saved pass", ".sahayata-history");
  await waitFor(`${element(".sahayata-history")}?.textContent.includes('Cancelled on this device')`);
  await click(".topbar-sahayak");
  await waitFor(`${element(".surya-dialog")}?.open`);
  await change("#surya-question", "How do I request a wheelchair?");
  await click(".surya-form button[type=submit]");
  await waitFor(`${element(".surya-card[href^='/dashboard/accessibility']")}`);
  await press("keyDown", "Escape");
  await press("keyUp", "Escape");
  await waitFor(`!${element(".surya-dialog")}.open`);

  phase = "airport transfer and clean-air estimates";
  await click(quickTrigger);
  await waitFor(`!${element(quick)}.hidden`);
  await click(`${quick} a[href="/map?mode=air"]`);
  await locationReady("/dashboard/map-hub?view=air", "document.body.textContent.includes('CCS Airport · Air to Metro')");
  await waitFor(`${element(quick)}?.hidden`);
  await waitFor("document.body.textContent.includes('Terminal 3') && document.body.textContent.includes('East–West · Approved')");
  await waitFor("document.body.textContent.includes('No current report')");
  await change(".air-fields label:nth-of-type(3) select", "bus");
  await waitFor("document.querySelector('.air-fields input[type=number]')");
  await change(".air-fields input[type=number]", "4");
  await waitFor("document.querySelector('.air-fields input[type=number]')?.value === '4'");
  await openDrawer();
  await waitFor(`${element(menu)}?.open`);
  assert.equal(await evaluate(`${element(`${menu} [aria-current=page]`)}.getAttribute('href')`), "/map?mode=air");
  await change(`${menu} select`, "hi");
  await waitFor("document.documentElement.lang === 'hi' && document.body.textContent.includes('शुद्ध हवा')");
  await change(`${menu} select`, "en");
  await waitFor("document.documentElement.lang === 'en'");
  await dismissDialog();
  await go("/station-map?station=ccs-airport", "document.querySelector('.station-row[open]')?.textContent.includes('CCS Airport')");

  phase = "wallet trip receipts and milestone";
  await go("/dashboard/wallet", element(".audit-ledger progress"));
  assert.equal(await evaluate("document.querySelector('.audit-ledger progress').max"), 1000);
  assert.match(await content(".audit-ledger"), new RegExp(acceptance));
  await evaluate("window.print = () => { document.documentElement.dataset.printed = document.querySelector('body > .audit-print-content')?.textContent ?? ''; window.dispatchEvent(new Event('afterprint')); }");
  await button("Print receipt", ".audit-ledger");
  await waitFor("document.documentElement.dataset.printed?.includes('MRV-')");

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
  await viewport(1024, 800);
  for (const path of ["/home", "/map", "/dashboard/map-hub?view=air", "/dashboard/discover", "/dashboard/accessibility", "/dashboard/wallet", "/home/executor"]) {
    phase = `desktop workspace ${path}`;
    await go(path, `${element("main h1")} && ${element(".left-sidebar [aria-current]")}`);
    if (!await evaluate("document.documentElement.scrollWidth <= innerWidth + 1")) overflows.push(`${path} (desktop)`);
  }
  await viewport(390, 844);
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

  phase = "settings drawer sign-out";
  await waitFor(element(".workspace-menu"));
  await openDrawer();
  await waitFor(`${element(menu)}?.open`);
  await click(`${menu} .workspace-settings-button`);
  await waitFor(`${element(settings)}?.open`);
  await button("Sign out", settings);
  await locationReady("/auth", element(".auth-screen"));

  const hostedOrigin = process.env.SURYAKRANTI_TEST_HOSTED_ORIGIN;
  if (hostedOrigin) {
    const hosted = new URL(hostedOrigin);
    assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(hosted.hostname) && hosted.origin !== origin,
      "Use a separate loopback origin for the hosted fixture.");
    phase = "hosted browser sign-in and session revalidation";
    await call("Page.navigate", { url: hosted.origin + "/auth" });
    await waitFor(`location.origin === ${quote(hosted.origin)} && ${element(".auth-submit")}?.disabled === false`);
    assert.equal(await evaluate(`Boolean(${element("#auth-tab-demo")})`), false);
    assert.ok(await evaluate(`${element(".auth-card")}.getBoundingClientRect().top < ${element(".auth-context")}.getBoundingClientRect().top`));
    await click("#auth-tab-email");
    await button("Sign in with a password");
    await waitFor(element("#auth-panel-email input[name=identifier]"));
    await change("#auth-panel-email input[name=identifier]", "rider@example.test");
    await change("#auth-panel-email input[name=password]", "local-fixture-password");
    await click("#auth-panel-email button[type=submit]");
    await locationReady("/home", element(".balance-card"));
    phase = "hosted friends leaderboard";
    await call("Page.navigate", { url: hosted.origin + "/dashboard/leaderboard" });
    await locationReady("/dashboard/leaderboard", element("input[name=nickname]"));
    assert.equal(await evaluate("document.querySelectorAll('.dashboard-ranks li').length"), 0);
    await change("input[name=nickname]", "Aarohi");
    await button("Join friends leaderboard");
    await waitFor(element(".dashboard-row[data-self=true]"));
    await call("Page.reload");
    await locationReady("/dashboard/leaderboard", element(".dashboard-row[data-self=true]"));
    await button("Leave and clear friend connections");
    await waitFor(element("input[name=nickname]"));
    phase = "hosted account deletion request";
    await call("Page.navigate", { url: hosted.origin + "/settings" });
    await locationReady("/settings", element('a[href="/account-deletion"]'));
    await click('a[href="/account-deletion"]');
    await locationReady("/account-deletion", element('main input[type="checkbox"]')).catch(async (error) => {
      const state = await evaluate("({ path: location.pathname, main: document.querySelector('main')?.innerText.slice(0, 240) })");
      throw new Error(`Account deletion page did not become ready: ${JSON.stringify(state)}`, { cause: error });
    });
    await click('main input[type="checkbox"]');
    await waitFor(`${element('main button[type="submit"]')}?.disabled === false`);
    await button("Submit deletion request");
    await waitFor(`${element("main code")}?.textContent.includes("11111111")`);
    await call("Page.reload");
    await locationReady("/account-deletion", `${element("main code")}?.textContent.includes("11111111")`);
    phase = "hosted session revalidation";
    await call("Page.navigate", { url: hosted.origin + "/home" });
    await locationReady("/home", element(".balance-card"));
    const key = "suryakanti.sample-state.v1";
    assert.doesNotMatch(await evaluate(`document.cookie + localStorage.getItem(${quote(key)})`), /suryakranti-session=|never-return-to-browser|fixture\./);
    await evaluate(`localStorage.removeItem(${quote(key)})`);
    await call("Page.reload");
    await locationReady("/home", element(".balance-card"));
    await waitFor(`JSON.parse(localStorage.getItem(${quote(key)}))?.sessions?.rider?.source === "hosted"`);
    assert.equal(await evaluate(`(async () => (await fetch("/api/session", { method: "DELETE" })).status)()`), 204);
    await evaluate("window.dispatchEvent(new Event('focus'))");
    await locationReady("/auth", element(".auth-screen"));
    assert.equal(await evaluate(`JSON.parse(localStorage.getItem(${quote(key)}))?.sessions?.rider ?? null`), null);
    if (await evaluate(`${element("#auth-panel-phone")}?.querySelector('input[name=password]') === null`)) {
      phase = "hosted phone code sign-in";
      const signup = process.env.SURYAKRANTI_TEST_SIGNUP === "1";
      await change("#auth-panel-phone input[name=identifier]", signup ? "9000000001" : "9000000000");
      await button("Send OTP");
      await waitFor(element("#auth-panel-phone input[name=code]"));
      assert.ok(await evaluate(`${element("#auth-panel-phone .auth-code-actions button:last-child")}.disabled`));
      await change("#auth-panel-phone input[name=code]", "382519");
      await button("Verify and sign in");
      if (signup) {
        phase = "first-time commuter profile";
        await locationReady("/onboarding", `${element(".auth-onboarding .auth-submit")}?.disabled === false`);
        await call("Page.reload");
        await locationReady("/onboarding", `${element(".auth-onboarding .auth-submit")}?.disabled === false`);
        await change("#commuter-name", "New Commuter");
        await change("#commuter-station", "alambagh");
        await click(".auth-password-choice input");
        await change("#commuter-password", "Fixture Commuter Pass 42!");
        await change("#commuter-password-confirm", "Fixture Commuter Pass 42!");
        await button("Save and continue");
        await locationReady("/home", element(".balance-card"));
        await call("Page.navigate", { url: hosted.origin + "/map" });
        await locationReady("/map", element(".journey-controls select"));
        assert.equal(await evaluate(`${element(".journey-controls select")}.value`), "alambagh");
        assert.equal(await evaluate(`(async () => (await fetch("/api/session", { method: "DELETE" })).status)()`), 204);
        await evaluate("window.dispatchEvent(new Event('focus'))");
        await locationReady("/auth", `${element(".auth-submit")}?.disabled === false`);
        await button("Sign in with a password");
        await change("#auth-panel-phone input[name=identifier]", "9000000001");
        await change("#auth-panel-phone input[name=password]", "Fixture Commuter Pass 42!");
        await click("#auth-panel-phone button[type=submit]");
      }
      await locationReady("/home", element(".balance-card"));
    }
  }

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
