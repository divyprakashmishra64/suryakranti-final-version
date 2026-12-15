# Suryakranti

Suryakranti is a mobile-first Next.js PWA for lower-carbon travel and station assistance in Lucknow. The keyless showcase uses ivory and white surfaces throughout. Higher contrast and larger text are available in Settings and Sahayata.

## Run the showcase

Use Node.js 20.9 or newer and npm.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Select a language and continue to sign in. Choose **Public Commuter** or **Station / ESG Executor**, then **One-Click Demo**. The older `/sign-in` route still supports the sample phone flow with `0000000000` and code `123456`.

| Screen | Route | What to try |
| --- | --- | --- |
| Sign-in and network guide | `/auth` | Check station readiness, model a Metro + feeder trip, or inspect Sahayata before signing in. |
| Commuter Home | `/home` | Search Lucknow in three languages, save places, and see recent receipts, estimated travel spend and personal carbon goals. |
| Journey planner | `/map` | Compare a walk, bicycle or EV rickshaw connection. Save the journey, download a reminder, or open the fare in BHIM UPI. |
| Station directory | `/station-map` | Browse all 21 Red Line stops. Check recorded facilities and start a route from the station list. |
| Trip logger | `/scan` | Fill a showcase trip, submit it, and see the MRV reference. Use `SK-REVIEW-001` to see a held receipt. |
| Executor workspace | `/home/executor` | Open Governance & ACVA Audit to see batch progress, held trips and local wheelchair or escort requests. |
| Dashboard & Leaderboard | `/dashboard/leaderboard` | Expand the Green Streak, cheer a rider, and browse sample planting drives. |
| Map & Discovery | `/dashboard/map-hub` | Explore the Red Line on a street map, find the nearest station by GPS, and compare distances to landmarks, shops and chargers. |
| Air Mode | `/dashboard/map-hub?view=air` | Plan a Terminal 3 transfer, check available Metro and air observations, and estimate Metro and electric-feeder emissions. |
| Discover | `/dashboard/discover` | Search and save curated places, share route links, or plan a day out in Tourist Mode. |
| Settings | `/settings` | Save commuter defaults, adjust accessibility, sync local queues, check for app updates, and export the local trip ledger. |
| Ride Connect | `/dashboard/ride-connect` | Switch metro and road layers, track a simulated bus, and compare trip costs and emissions. |
| Sahayata | `/dashboard/accessibility` | Switch traveler profiles, enlarge controls, and save or cancel an on-device assistance pass. |
| Wallet & EV Hub | `/dashboard/wallet` | Review batch progress and trip receipts, find an EV stop, or generate a non-payable BHIM UPI estimate. |
| Help | `/help` | Search common questions, find source-linked assistance numbers, or save a feedback draft in the current tab. |

Wallet QR codes contain payment estimates and cannot transfer money. Keyless rewards use on-device records. EV range figures link to manufacturer specifications, and charger cards link to operators for current availability.

## Optional hosted integrations

Copy [`.env.example`](.env.example) to `.env.local` and set the authorized service values for your deployment. The demo runs locally without them.

- **Supabase Auth:** Set `SURYAKRANTI_MODE=hosted`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Provision phone or email accounts in Supabase. Enable one-time codes after configuring SMS and email delivery. Assign `app_metadata.suryakranti_role=executor` only to approved station and ESG staff. The app keeps the access token in an HTTP-only cookie and checks the current Supabase session and role on the server. See the [hosted setup and testing guide](docs/hosted-deployment.md).
- **Friends leaderboard:** Hosted commuters can opt in and connect using private invite codes. Weekly rankings use Green Points from verified trips. The keyless showcase retains its example leaderboard.
- **Demo entry:** Set `SURYAKRANTI_DEMO_ORIGIN` on the hosted app to a separate showcase hostname running with `SURYAKRANTI_MODE=showcase`. Open the local hosted preview on `127.0.0.1` and run the local showcase on `localhost` so browser cookies stay separate.
- **Email-code recovery:** In an authorized staging project, configure the Supabase recovery email to include `{{ .Token }}` and confirm delivery and expiry with synthetic accounts. Then set `SURYAKRANTI_EMAIL_RECOVERY=1` and use the Email sign-in tab. The app verifies the code and changes the password server-side without issuing a rider session. Keep the provider's own email and verification rate limits enabled. Phone-only recovery needs a separately approved flow. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)
- **Station readiness:** Expose `suryakranti_station_readiness` through the Supabase Data API with read grants and RLS that permit only published station data. The adapter reads `station_id`, `feeder_count`, `swap_bays`, `lift_status` (`ready`, `limited`, `unavailable`, or `unknown`) and `observed_at`. It falls back to labeled showcase data when the feed is unavailable.
- **n8n and Supabase ledger:** The verifier checks ticket ownership and journey evidence. Next.js derives distances and savings and writes the receipt once. Apply the migration and configure staff access using the [hosted deployment guide](docs/hosted-deployment.md).
- **Station and ESG operations:** Authorized staff can recheck held receipts and update assistance requests. The keyless showcase uses device records.

See the [Supabase Data API security guide](https://supabase.com/docs/guides/api/securing-your-api) and the [n8n webhook documentation](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/).

## Street maps and GPS

The default Leaflet street map uses [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles without a key. The Red Line geometry comes from [OpenStreetMap relation 8299495](https://www.openstreetmap.org/relation/8299495) under ODbL. The operator’s [annual report](https://portal.upmetrorail.com/documents/374/UPMRC_Annual_Report_2024-25_English.pdf) documents the operational corridor. Follow the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) when deploying the showcase. Map tiles need a connection and are excluded from service-worker caching.

The [Lucknow destination directory](public/data/lucknow-destinations.json) is a dated OpenStreetMap extract under ODbL 1.0. Map search loads it on demand for colonies, streets, mapped addresses and landmarks. Use `node scripts/build-lucknow-directory.mjs` to refresh it with one bounded Overpass query, or pass an existing Overpass JSON extract as an argument. Suggestions rank Metro stations by straight-line distance from the listed pin. Address coverage depends on the source data, and a street or neighbourhood pin may need a more precise destination.

GPS uses browser permission on HTTPS or localhost. The app keeps the fix in memory and measures straight-line distances. The journey planner offers walking, cycling, and road directions with separate OSRM profiles. The keyless showcase uses the [OSRM community service](https://routing.openstreetmap.de/about.html). Enable GPS sharing in Settings to send a rounded origin to the routing provider. Custom pins and mapped private addresses use an in-app distance estimate and an optional external directions link. The app does not verify step-free street access.

While the map is open, 38 bundled driving routes from the default Hazratganj origin cover fixed Metro, Discover, and charging pins without a network. These [route snapshots](lib/services/lucknow-street-routes.json) use [OpenStreetMap data](https://www.openstreetmap.org/copyright) under ODbL. Previously fetched public routes have a bounded device cache. GPS routes stay in memory. Destinations without a route use a dashed line and a distance estimate. Set `NEXT_PUBLIC_CARTO_BASEMAP_KEY` before building to offer the optional [CARTO Voyager layer](https://carto.com/blog/new-voyager-basemap/).

The finder lists mapped fast chargers and provides neighbourhood searches, Shivanchal's published address and hours, and operator links for battery swapping. GoSmart settings save a local reference and never transmit the full card number. Discover uses [locally hosted, cropped WebP photos with per-image author and license credits](lib/services/lucknow-photo-credits.json).

To add live charger and swap-station inventory, set `SURYAKRANTI_ENERGY_FEED_URL` to an authorised HTTPS JSON feed on the server. Set `SURYAKRANTI_ENERGY_FEED_TOKEN` when the feed requires a bearer token. The [feed schema](lib/services/energy-gateway.ts) accepts `{ "stations": [...] }` with a stable `id`, `kind` (`charger` or `swap`), `name`, `area`, `operator`, `connector`, `point` (`{ "lat": ..., "lng": ... }`), and an HTTPS operator `source` per station. Send an optional nonnegative `available` count with an ISO `observedAt` timestamp to show availability. Counts older than five minutes fall back to the operator link. The default showcase needs no feed.

The carbon calculator uses a versioned baseline-minus-project-minus-leakage scenario informed by [ACM0016 v6.1](https://cdm.unfccc.int/methodologies/DB/843N43AMQABLW2JVKINQ91F50B9UNC) and [TOOL18 v01.0](https://cdm.unfccc.int/Reference/catalogue/document?doc_id=000003602). The grid factors 0.675 and 0.727 kg CO₂/kWh are project assumptions for the default and sensitivity scenarios. Each application of the methodology needs the appropriate period, measured inputs and verification. App estimates and demo credits carry no independent verification or CCTS certification.

For the optional Mappls India layer, set `NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN` to a domain-restricted Mappls Web Maps token before building. Optional `NEXT_PUBLIC_MAPPLS_ELOCS` accepts a JSON object keyed by app destination IDs such as `hazratganj` and `rumi-darwaza`. Populate it with confirmed six-character Mappls pins. Cards with no configured pin link to the coordinates on Mappls. Mappls and Google navigation links work without configuring either variable. The embedded Mappls layer is subject to the account’s entitlements. [Mappls Web Maps SDK](https://developer.mappls.com/documentation/sdk/Web/Web%20JS/)

## Surya Sahayak

Open Surya Sahayak from the top bar or floating microphone on rider screens. Choose English, Hindi, or Awadhi for replies and suggested questions. The drawer keeps the conversation while you move between rider pages. Typing works offline once the page is loaded. Browser speech availability depends on your device, and Awadhi uses the Hindi speech locale.

Local assistance is the default. In a hosted deployment with authenticated accounts, set the following environment variable on the server and restart Next.js. Signed-in users can then opt in for a conversation.

```dotenv
SARVAM_API_KEY=your_key_here
```

The server adapter uses `sarvam-105b` for replies, `saaras:v4` for transcription, and `bulbul:v4-flash` for speech. Cloud requests send the prompt and recent conversation or recorded audio to Sarvam and can use API credits. [Sarvam SDK integration](https://docs.sarvam.ai/api/integration/vercel-ai-sdk)

## Production and offline behavior

Use the [free development and GitHub guide](docs/free-for-dev.md), [release checklist](docs/release-checklist.md), [hosted deployment guide](docs/hosted-deployment.md), [staging account tests](docs/auth-staging.md), and [Android release instructions](docs/android-release.md) for deployment and release.

```sh
npm run lint
npm run build
npm run typecheck
npm start
```

With the keyless production app running locally, use `npm test` for the carbon calculator and HTTP smoke tests. After building, `npm run test:recovery` starts a separate local app with a synthetic email provider and checks the hosted recovery API. With Node 22+ and Chrome or Chromium installed, run `node tests/browser-smoke.mjs` for browser regression. Set `SURYAKRANTI_TEST_ORIGIN` if you use a port other than `3000`. See the [V2 development record](docs/v2-progress.md) for test coverage, source references and hosted launch gates.

The production service worker caches the offline shell and public assets. It checks for a newer build while the app is open and offers a refresh when a replacement is ready. Applying the update preserves saved browser data, including preferences and the demo wallet. HTTPS or localhost is required for service workers and microphone access.

The build marker defaults to Next.js’s generated `.next/BUILD_ID`. Deployments that omit that file can provide a unique `SURYAKRANTI_BUILD_ID` for each release.

## Integration points

- [Wallet and UPI gateway](lib/services/wallet-upi-gateway.ts) owns demo ledger, redemption, and checkout state.
- [Sarvam gateway](lib/services/sarvam-ai-gateway.ts) keeps provider calls and credentials on the server.
- [Sahayata gateway](lib/services/sahayata-gateway.ts) owns local assistance passes. Hosted station requests use the Sahayata API.
- [Service worker](public/sw.js) and [manifest](app/manifest.ts) provide the installable shell and opt-in updates.
