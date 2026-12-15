# Hosted deployment for suryakranti-prod

## Supabase

1. Apply the [ledger](../supabase/migrations/20261128145933_civic_transit_ledger.sql), [active session](../supabase/migrations/20261128152315_current_auth_session_policies.sql), [friends leaderboard](../supabase/migrations/20261201172452_friends_leaderboard.sql), and [account deletion requests](../supabase/migrations/20261204150949_account_deletion_requests.sql) migrations in order. Test with synthetic commuters and station staff in `suryakranti-staging` before applying the migrations to production. Back up and reconcile schemas before migrating an existing database.
2. In the app host, set `SURYAKRANTI_MODE=hosted`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` at runtime. The existing `NEXT_PUBLIC_SUPABASE_*` settings continue to work for deployments configured at build time. For dMRV writes, set the server-only `SUPABASE_SECRET_KEY` (`SUPABASE_SERVICE_ROLE_KEY` is the legacy fallback). Provision staging accounts through Supabase Auth. Use one account with both verified identifiers if the same commuter should be able to sign in by email or phone. Assign `app_metadata.suryakranti_role=executor` only to authorized staff.
3. Sahayata dispatch starts disabled in the database. Once the station team has tested its workflow, enable it as an administrator with `update suryakranti_private.station_dispatch_settings set enabled = true;`. The API and database use that setting together. To pause new requests and staff changes, set it to `false`. Travellers should call Handicare when an arrival request is unacknowledged.
4. Establish the retention schedule before onboarding real riders. Carbon audit rows retain a foreign-key reference to the owner to preserve deduplication and accountability. Include the ticket-claim record in your reviewed account deletion and retention plan. Restrict and audit access to rider travel and assistance data.

## Authentication release check

- For password sign-in, enable the Email and Phone providers as applicable and provision two test commuters. Use the Auth dashboard or server-side Auth Admin API for provisioning. Keep contact details and credentials outside source control.
- For phone codes, configure a [supported SMS provider](https://supabase.com/docs/guides/auth/phone-login), test delivery to `+91` numbers with the provider's India registration requirements, and then set `SURYAKRANTI_PHONE_OTP=1` in the app.
- For email codes, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp). Include `{{ .Token }}` in both the Magic Link and Confirm Signup templates, then set `SURYAKRANTI_EMAIL_OTP=1` after testing. [Email OTP setup](https://supabase.com/docs/guides/auth/auth-email-passwordless).
- For first-time registration, enable signups and contact confirmation in Supabase Auth and set `SURYAKRANTI_COMMUTER_SIGNUP=1` in the app. Enable each delivery channel only after an end-to-end delivery test. Set provider and ingress rate limits and verify your CAPTCHA integration before exposing paid SMS to the public.
- Test a new contact through OTP and `/onboarding`, save a name and starting station, and verify both persist after signing out. If the rider adds a password, verify password sign-in. These preferences are stored in editable Supabase user metadata. Authorization continues to use trusted account metadata.
- In staging, test a provisioned commuter and executor with real Supabase Auth. Confirm role mismatch does not issue an app session, authentication survives a page reload, and sign-out clears the browser cookie.
- Check that an old session cannot use the Data API after sign-out, and that a staff token stops working when its server-managed executor role is removed. Confirm ordinary commuters can read only their own verified records and assistance requests.
- Verify email delivery, code expiry, and one-time use before enabling password recovery. Hosted recovery currently uses email codes. Adding SMS recovery or Apple sign-in requires a provider integration. Configure the intended sign-up methods in the Auth dashboard before launch.
- Configure [shared hosted request limits](free-for-dev.md#shared-request-limits) for a multi-instance launch. Keep provider-level quotas enabled for Auth and add ingress limits for sustained traffic at the hosting edge.

## Friends leaderboard release check

- Have two provisioned commuters choose leaderboard display names. Exchange an invite code, then verify that each sees the other’s Monday-to-Sunday Green Points in India time. Only verified ledger records count. Users without a connection should only see their own entry.
- Test cheering, removing a friend, and leaving the board. Removal invalidates both old invite codes. Leaving clears the rider’s friendships and cheers. The board sends friends a name and weekly points total without contact details or individual trip records.
- Run the app with `SURYAKRANTI_MODE=showcase` for an offline demonstration with example entries. Hosted mode uses staging or production data and starts an opted-in rider at zero points until the ledger contains a verified trip.

## Privacy, export, and deletion requests

- Before a public release, set `SURYAKRANTI_DATA_CONTROLLER` and a monitored `SURYAKRANTI_PRIVACY_CONTACT`. Review `/privacy` against the services actually deployed and publish the approved retention policy and contact details.
- Riders can request deletion in Settings or at `/account-deletion` on the public site. The page returns them from sign-in to the same request and shows their existing reference on repeat submission. Assign an authorized privacy operator to review `public.account_deletion_requests` through a privileged database session. Commuter and executor sessions see only their own requests.
- A submitted request queues review. Before removing an Auth record, verify the request, revoke its sessions, and carry out the approved retention and deletion procedure for carbon audit data and downstream processors. The ledger's foreign key deliberately prevents removal of an account while its identifiable audit receipts still reference it. Test the complete process on disposable staging accounts before enrolling real commuters.
- Signed-in commuters can download verified hosted trip receipts in JSON or CSV from Settings. Optional dates use India time. Exports return up to 2,000 receipts per download. Split longer histories by date and keep exported files private.

## n8n ticket verification

1. Activate a production POST webhook for the verified ticket lookup. Set `N8N_DMRV_WEBHOOK` to its HTTPS URL. Use matching high-entropy `DMRV_WEBHOOK_KEY` values in Next.js and the workflow’s secret store. When Next.js and n8n run on the same development machine, the supported local URL is `http://localhost:5678/webhook/suryakranti-dmrv-audit`.
2. Configure n8n to preserve the raw body. Verify `X-DMRV-Signature` as `sha256=` followed by the HMAC-SHA256 hex digest of four newline-separated UTF-8 values, in order: `X-DMRV-Timestamp` (Unix seconds), `X-Verified-Rider`, `Idempotency-Key`, raw JSON body. Reject stale timestamps and invalid signatures before checking evidence. Keep a short replay window, use constant-time signature comparison and avoid logging raw ticket codes or secrets.
3. The body is `{"ticketCode":"…"}`. Resolve the ticket against an authorized operator source. Establish that the ticket is owned by the named rider, that entry and exit belong together, and that an electric feeder leg has evidence. Respond with JSON consisting of:
   - `{ "status": "verified", "ticketCode": "…", "riderId": "…", "originStationId": "ccs-airport", "destinationStationId": "charbagh", "durationMin": 24, "feederKm": 0 }`
   - `{ "status": "held", "ticketCode": "…", "riderId": "…" }` when human or operator follow-up is required.
   - HTTP 422 when evidence is invalid and the rider must correct the ticket.
4. Keep verification safe to retry. PostgreSQL enforces one global ticket claim. Next.js derives the distance from the mapped rail alignment, computes emissions and points, and confirms only after storing or recovering the rider’s receipt. Staff rechecks query the verifier again and only advance a held receipt after verified evidence returns. Unreachable n8n leaves rider submissions queued for retry.
5. Test valid and held tickets, altered or mismatched evidence, repeated submissions for the same rider, cross-account duplicates, and n8n downtime. Add shared ingress rate limits for a multi-instance deployment. Never use real tickets in staging.

## Operator feeds and payments

- `SURYAKRANTI_CORRIDOR_FEED_URL` accepts HTTPS JSON with `observedAt` (ISO timestamp) and optional `firstDeparture` / `lastDeparture` (HH:mm IST toward Munshipulia), `lift` (`available` or `out-of-service`), `pm25` (µg/m³) and `cpcbAqi` (whole number on the Indian scale). Use an authorized source and include only observations current at that timestamp. The app rejects stale snapshots and displays unavailable fields in their place.
- `SURYAKRANTI_ENERGY_FEED_URL` and the optional server token enable operator-reported charging and swap availability. Official station amenities and the approved East–West engineering alignment require published operator records.
- `SURYAKRANTI_RIDE_FEED_URL` returns a normalized HTTPS JSON snapshot containing `observedAt` (ISO 8601), `arrivals` and `buses`. Each arrival has `id`, `stationId`, `direction` (`airport` or `munshipulia`), and `arrivesAt` (Unix milliseconds). Each bus has `id`, `from`, `to`, `first`, `last` (HH:mm IST), `headway` in minutes, `departedAt`, `arrivesAt` (Unix milliseconds), `crowd` (`low`, `moderate` or `high`), a `path` array of `{ lat, lng }` points, and an optional `position`. Only reported bus positions appear on the hosted map. A snapshot older than two minutes is unavailable.
- `SURYAKRANTI_STATION_FEED_URL` returns an array of rows with `station_id`, `feeder_count`, `swap_bays`, `lift_status` (`ready`, `limited`, `unavailable` or `unknown`), and `observed_at` (ISO 8601). Counts can be null. Rows beyond 15 minutes are ignored. The existing Supabase readiness view is an alternate source when the URL is unset. Each endpoint accepts an optional server-only bearer token using the corresponding `_TOKEN` setting.
- BHIM UPI displays a non-payable estimate. Merchant settlement requires an approved provider, transaction status callbacks and reconciliation. On-device passes, example credits and travel estimates cannot establish an actual booking, payment or certified offset.
- An independent review is required before describing any emissions model, batch or receipt as certified under CCTS or a UNFCCC program.

## Street routing and monitoring

- Set the three `SURYAKRANTI_OSRM_*` URLs to an approved OSRM deployment with separate routing data for driving, walking, and cycling. Each URL includes the route API path and profile, up to the coordinate pair. The built-in [community routing service](https://routing.openstreetmap.de/about.html) supports light, noncommercial showcase traffic subject to its usage limits. Use an approved capacity plan for public deployment.
- The browser sends route requests to the app as a JSON POST. Rounded GPS coordinates are included only with the rider's routing consent. The app does not cache those routes on the server or in persistent browser storage. Confirm your provider and logging policies before publishing.
- Use `/api/health` for availability and `/api/health?check=readiness` to check the hosted authentication endpoint. Monitor delivery failures, error rates, and availability through the host and providers. Readiness checks reachability and do not exercise OTP delivery or ledger writes.

## Local checks

Run `npm run lint`, `npm run typecheck` and `npm run build`. The build script uses Webpack for compatibility with Windows. Start the keyless production app and run `npm test`, `npm run test:recovery`, `node --test tests/ledger-http.test.mjs` and `node tests/browser-smoke.mjs`.

To exercise PostgreSQL constraints and policies locally, install the optional test runtime into the ignored cache and run the ledger check:

```sh
npm install --prefix .cache/ledger-sql-check --no-save --no-package-lock @electric-sql/pglite@0.6.1
node tests/ledger-rls.mjs
```
