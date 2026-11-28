# Suryakranti V2 development record

The repository preserves the existing Lucknow-first commuter PWA. The emblem and tagline are temporary. The project is independent of the metro operator and public authorities.

## Phase 0 · GitHub baseline

| Item | Result |
| --- | --- |
| Repository | [divyprakashmishra64/suryakranti-final-version](https://github.com/divyprakashmishra64/suryakranti-final-version), private |
| Stable branch | `master` |
| Baseline commit | `22bac5e92236c5115e0fccd1b2be41def3b6484b` |
| Backup tag | `backup/baseline-2026-11-27`, resolved to the baseline on the remote |
| V2 branch | `codex/suryakranti-v2` |

Gitleaks scanned the working files, staged content, and Git history with redaction enabled. It reported zero matches. Credential files, database exports, build files, and test output are excluded. GitHub stores source and public assets. Database backups require separate access, retention, and restore checks.

## Phase 1 · Existing route and feature inventory

| Surface | Baseline capability | Priority work |
| --- | --- | --- |
| `/`, `/auth`, `/notice`, `/sign-in`, `/session-expired` | Awadhi artwork, three languages, read-aloud, auth previews, hosted password adapter and keyless demo | Validate recovery, mode isolation, keyboard navigation and responsive layout |
| `/home`, `/map`, `/station-map` | Local rider dashboard, estimated metro and feeder journey, station pins and readiness | Bundled search, station directory, saved journeys, preferences and comparisons |
| `/dashboard/map-hub`, `/dashboard/discover`, `/dashboard/ride-connect` | Leaflet, optional Mappls and CARTO, GPS, OSRM and 38 bundled routes, 16 curated destinations, estimated feeder trips | Clear provider consent, recovery, accessibility, destination tools and verified feed status |
| `/scan`, `/scan?flow=gate`, `/entry-recorded`, `/exit`, `/manual`, `/trips`, `/trips/[id]`, `/trip-result/[id]` | Sample ticket and manual flows, held trip results, optional n8n verifier, browser queue | Queue lifecycle, server authority, evidence ownership, atomic issuance and repeat-safe recovery |
| `/dashboard/wallet`, `/rewards`, `/redeem-result`, `/dashboard/leaderboard` | Local showcase ledger, non-payable UPI QR, energy finder, leaderboard and carbon estimates | Authoritative hosted ledger, versioned methodology, signed-off data and opt-in participation |
| `/dashboard/accessibility` | Booking presets, demonstration pass, accessibility profiles and local guidance | Source freshness, request status, accessibility feedback and consent-based sharing |
| `/settings`, `/help`, `/notifications`, `/ending`, `/offline` | Local profile and language preferences, export, sync and update controls, FAQ and offline shell | Searchable help, trust and source information, feedback, privacy and device retention |
| `/home/executor`, `/admin/*` | Existing executor summary and local synthetic review pages | Isolate the existing routes. Keep the hosted governance feed restricted to approved executors |

## Architecture and trust model

The Next.js app serves public pages and API handlers. A browser can modify its own demo state. That state has no server authority. The optional hosted session uses Supabase Auth and an HTTP-only cookie. The governance API uses trusted Supabase application metadata and the caller's token. n8n receives ticket evidence only after the server checks rider identity. The service worker precaches a credential-free public shell. The application stores offline records on the device and submits them for server verification when configured.

The repository includes adapters and contracts for Supabase, n8n, Sarvam and energy feeds. The current Supabase schema and policies, the n8n workflow, operational provider access, and partner agreements are external to the checkout. Confirm those deployments in isolation before relying on production data, rewards, staff operations or service availability.

## Phase 2 · Baseline findings and first fixes

| Priority | Baseline finding | First fix and further validation |
| --- | --- | --- |
| P1 | Local showcase review could surface legacy trip and assistance records linked to a hosted rider on the same device | Gate staff routes on the server, deny demo entry in hosted mode, filter synthetic review data by identity, and clear hosted rider data on sign-out. Real database RLS and access grants still need isolated verification. |
| P1 | Hosted sign-out ignored server failure and could leave an active cookie | Wait for the server, call scoped provider logout, expire cookies and show failure in the app. Previously issued JWTs remain valid until expiry under the upstream policy. |
| P1 | Auth and ticket APIs parsed whole request bodies before field validation | Bound size and read time, require JSON, limit requests, and send `Cache-Control: no-store` for failures. Serverless deployments also need shared limits at ingress. |
| P1 | Assistant conversations persisted across account boundaries, and anonymous callers could use a configured assistant provider | Reset conversations at account boundaries, require hosted identity for cloud calls, cap per-user and instance usage, and show external sharing consent. Local text and Web Speech remain available. |
| P1 | Webhook replay prevention and ownership were external assumptions | Send timestamp, per-rider idempotency identifier and HMAC signature. The workflow must verify signatures and enforce authorized uniqueness and transaction rules. |
| P2 | No shared browser security headers | Apply an origin and frame policy without changing `next.config.ts` or the update worker. Static Next.js shell hydration still needs inline scripts. Continue working toward stricter script execution controls while preserving offline support. |

Pipeline order after the first fixes is trip and wallet reliability, commuter search and planning, inclusive travel, carbon and rewards, discovery and EV, privacy and help, then responsive, offline and security regression testing. External validation remains pending where provider access is unavailable.

## Phase 3 · Device trip queue

Hosted trip retries check the active rider, deduplicate within the tab and use a browser lock across tabs where supported. The queue allows up to 20 pending records. Automatic submissions pause after five attempts with increasing delays. Settings can start a manual retry, and a rejected ticket can be corrected and submitted again. Legacy gate and manual award flows remain available in the keyless showcase. Hosted operations require the verifier route. The browser queue does not enforce server-wide replay prevention or wallet transactions. The receiving database must still enforce those rules atomically.

## Commuter experience

- **Home and station directory.** Bundled search covers Red Line stops, destinations, charger listings and rider services. It supports native Hindi and Awadhi names, Roman spellings, and one-character typos. Saved and recent destinations are device-local. The station directory lists all 21 operational stops and labels facilities with unavailable evidence as unknown. Home shows modeled spend and monthly and annual avoided emissions from accepted receipts on this device. The sustainability goal stays on the device.
- **Door-to-door planner.** Compare estimated walking, cycle and EV rickshaw connections to the Red Line. The planner shows intermediate stations, time, spending and emissions assumptions. Plans can be saved, shared, or exported as a departure reminder. The preview makes no step-free guarantee. BHIM UPI previews remain non-payable.
- **Map and discovery.** A fresh visit asks for an intentional GPS action. Approximate starting coordinates require separate consent before being included in Google Maps or Mappls links. OSRM sharing resets at sign-in boundaries. The Mappls layer omits the app’s device marker and personal route geometry. Discover offers local bookmarks, place sharing and two day-trip lists. Station and EV information shows a source and timestamp where available.
- **Accessible travel.** Practice passes have device-local history and cancellation. Handicare opens the dialler. Calls or confirmed requests remain the responsibility of the rider and the service provider. Sharing a practice pass opens the browser’s share sheet. It does not start a live location feed.
- **Help and public credibility.** The Help page includes searchable FAQs, sources, verified public contact numbers and reference numbers for unsent feedback drafts. Drafts are limited to the browser tab. The app has no live support inbox, remote dispatch or family tracking service.
- **Branding.** The SVG emblem, Urdu caption, icon files and existing artwork remain temporary. `lib/branding.ts` centralizes future approved assets and allows an optional social preview on a configured HTTPS origin.

## Data and methodology sources

| Source | Use and boundary |
| --- | --- |
| [UPMRC Annual Report 2024–25](https://portal.upmetrorail.com/documents/374/UPMRC_Annual_Report_2024-25_English.pdf) | Corridor and published assistance information. Live lift or gate information needs a time-stamped operator feed. |
| [OpenStreetMap relation 8299495](https://www.openstreetmap.org/relation/8299495), [OSRM](https://project-osrm.org/) | Rail alignment and route estimates. Bundled routes cover the configured central origin and destinations. Street tiles need a connection. |
| [UNFCCC ACM0016 v6.1](https://cdm.unfccc.int/methodologies/DB/843N43AMQABLW2JVKINQ91F50B9UNC), [TOOL18 v01.0](https://cdm.unfccc.int/Reference/catalogue/document?doc_id=000003602) | The public calculator uses a simplified, per-passenger estimate inspired by these project methodologies. Modal mix, occupancy proxies, energy and leakage inputs are illustrative. |
| [CEA grid database](https://cea.nic.in/cdm-co2-baseline-view?lang=en&mappingId=234), [BEE detailed compliance procedure](https://beeindia.gov.in/sites/default/files/Detailed_Procedure_for_Compliance_Mechnisum_Under_CCTS.pdf) | Source references for applicable electricity factors. This build uses versioned project assumptions of 0.675 and 0.727 kg CO₂/kWh. Both need an applicable period, evidence and an independent check before use in credited results. |
| [Ministry of Home Affairs ERSS](https://www.mha.gov.in/emergency-response-support-system-erss) | Public emergency number 112. The app opens the dialler. |

## Hosted launch gates

| Area | Evidence required |
| --- | --- |
| Supabase access rules | An authorized test project and its current schema, grants, role provisioning, RLS and restore procedure. Verify anonymous and two-account isolation for each read and write before allowing hosted records. |
| Real trip and wallet service | An approved ticket evidence feed and verifier, authoritative ledgers and atomic uniqueness per ticket and redemption, persisted idempotency and audit rows, and concurrent replay tests. |
| Account recovery and deletion | Approved callback origins, confirmed account recovery delivery and revocation, auditable erasure and retention rules across Supabase and downstream data processors. |
| Operators and personal sharing | Real Metro, energy and station assistance agreements, revocable time-limited sharing, verified provider acknowledgements, and privacy impact review. |
| Public launch | Approved deployment target, durable rate limits, security assessment, and manual assistive-technology checks alongside automated browser regression. |

## V2 checkpoint verification · 28 November 2026

- ESLint with zero warnings, standalone TypeScript, the Webpack production build and all three HTTP regression tests passed. The default Windows Turbopack worker exited before it could connect. The Webpack build used a command-line option and completed with the existing warning about an unrelated parent lockfile.
- Chrome exercised 26 routes at 390 px and Welcome and Auth at 320, 360, 390, 430, 768, 1024, 1366 and 1440 px. Both demo roles, the three language controls, read aloud, multilingual search, route planning, mocked street tiles and directions, GPS, Discover, accepted and held trips, the non-payable UPI checkout, Sahayata cancellation, Surya Sahayak, offline shell, manual sync, update check, sign-out and session recovery passed. No page exceptions or horizontal overflow were detected by the smoke test.
- A local fixture verified the hosted password exchange, denied mismatched roles and demo admin sessions, signed ticket submissions, executor-only summaries and provider sign-out. These checks used synthetic data. Live database policies and settlement remain launch gates.
- The development lint advisory was resolved through a compatible lockfile update. The follow-up dependency audit found zero advisories. Gitleaks reported zero matches in history and the production client bundle. The service worker and Next.js configuration match the baseline.
- Lighthouse 13.6.0 measured the local sign-in page with its mobile profile. Automated accessibility scored 100 and performance scored 63, with 4.3 s largest contentful paint and zero layout shift in that run. The lead image's rendering delay and JavaScript time remain performance work. An automated accessibility score does not replace screen-reader and keyboard testing with riders.

## Verification and deployment

Use the commands in the [README](../README.md). Against a running keyless checkout, `npm test` verifies the public security headers, manifest, service worker response, body validation, isolated staff cookie and denied hosted actions. Set `SURYAKRANTI_TEST_ORIGIN` to the local URL when using an alternate port. Use synthetic records and locally mocked providers for verification. Run any Supabase authorization or issuance tests in an authorized isolated project before deploying. This branch is a development checkpoint.

The first hardening checkpoint passed ESLint with zero warnings, TypeScript, the production build, and three HTTP regression tests. Chrome verified Welcome and Auth at 390 px and four desktop sizes, including the three language options and both showcase roles. Local provider fixtures verified account role enforcement, trip body validation and signing, executor-only access and provider sign-out. The production dependency audit reported zero vulnerabilities. The full dependency audit reported seven moderate entries in the development lint toolchain arising from one `minimatch` advisory. The Next.js build reported a parent lockfile outside the repository and completed successfully.


## V2 follow-up checkpoint · 28 November 2026

The existing app and public navigation are preserved. This batch adds individual FAQ results and deep links, saved journeys and pending sync shortcuts on Home, downloadable monthly and annual impact statements, and an SMS sharing draft for a trusted contact. Riders can include a rounded location by choice. The app leaves delivery to the device’s Messages app and does not retain the recipient.

Hosted email-code recovery is implemented in the existing Email sign-in tab. The app validates and rate-limits requests, asks Supabase to verify and consume the code, and changes the password server-side. It never returns a recovery token or issues a rider session from a reset. The feature stays disabled until hosted recovery email delivery is configured and approved.

The Webpack production build, TypeScript, and ESLint passed. Five calculator and HTTP tests and one synthetic hosted recovery test passed. Chrome passed the 26-route matrix, eight Welcome and Auth widths, and the FAQ, impact statement control, and SMS draft checks. No browser runtime exceptions or measured overflows were reported. The production client bundle secret scan found no matches. Next.js reported the same unrelated parent lockfile warning.

External acceptance is still pending for live SMTP recovery, Supabase row-level policies and cross-account tests, n8n replay prevention, the hosted rewards ledger, real operator feeds, and account erasure. Broader assistive-technology testing and the earlier Sign In performance finding remain open.
