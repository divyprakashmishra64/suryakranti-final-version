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

## Verification and deployment

Use the commands in the [README](../README.md). Against a running keyless checkout, `npm test` verifies the public security headers, manifest, service worker response, body validation, isolated staff cookie and denied hosted actions. Set `SURYAKRANTI_TEST_ORIGIN` to the local URL when using an alternate port. Use synthetic records and locally mocked providers for verification. Run any Supabase authorization or issuance tests in an authorized isolated project before deploying. This branch is a development checkpoint.

The first hardening checkpoint passed ESLint with zero warnings, TypeScript, the production build, and three HTTP regression tests. Chrome verified Welcome and Auth at 390 px and four desktop sizes, including the three language options and both showcase roles. Local provider fixtures verified account role enforcement, trip body validation and signing, executor-only access and provider sign-out. The production dependency audit reported zero vulnerabilities. The full dependency audit reported seven moderate entries in the development lint toolchain arising from one `minimatch` advisory. The Next.js build reported a parent lockfile outside the repository and completed successfully.
