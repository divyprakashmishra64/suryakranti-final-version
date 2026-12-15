# Free development and GitHub showcase

Suryakranti's local showcase runs without provider accounts. The hosted app has separate settings for real sign-in and operator services. Use the [Free for Dev catalogue](https://free-for.dev/) and its [GitHub repository](https://github.com/ripienaar/free-for-dev) to find options. Confirm quotas and restrictions in each provider's own documentation before enabling a service.

| Use | Free development path | What you need for real users |
| --- | --- | --- |
| Source, testing and Android debug builds | GitHub and the existing **Verify Suryakranti** and **Verify Android** workflows. Use short artifact expiry and review private-repo usage under GitHub billing. [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | A Play Console account, a signed release, and a handset test. |
| Web hosting | Vercel Hobby for an eligible personal or noncommercial showcase. Import the V2 branch and keep the project in `showcase` mode for public demos. [Vercel Hobby rules](https://vercel.com/legal/terms) | An owner-controlled HTTPS address, approved host plan, and a separate hosted environment for real rider data. |
| Auth and database | Use Supabase Free for staging. Keep synthetic trips separate and test restore on a disposable project. [Supabase pricing](https://supabase.com/pricing) | An active production database with backups, monitored operations and verified access rules. |
| Email verification | Use Supabase custom SMTP with an eligible provider such as Resend. A free allowance can cover a small test with a verified sender domain. [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Resend pricing](https://resend.com/pricing) | Working delivery to real inboxes and confirmed signup and recovery templates. Leave phone OTP disabled until an India-capable SMS provider is set up. |
| Cross-instance limits | Upstash Redis Free supports the shared request limiter. Use separate counter namespaces if staging and production share the developer database. [Upstash Redis pricing](https://upstash.com/pricing/redis) | A durable database owned by the release operator with reviewed quotas. |
| Routing, assistant and operator data | Public demo routing supports light showcase traffic. The local assistant needs no Sarvam key. Demo transit, ticket and UPI data exercise the UI. | Approved mapping capacity and operator integrations for live service, station assistance, tickets and payments. |

## Shared request limits

1. In the host's server environment, set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from the Redis database's REST connection settings. Use the writable token. Use a distinct `SURYAKRANTI_RATE_LIMIT_NAMESPACE` such as `suryakranti-staging` and `suryakranti-prod`. Set `SURYAKRANTI_RATE_LIMIT_HASH_KEY` to a randomly generated 32-byte key in hexadecimal. All instances of an environment use the same key. Redis receives the request digests and never receives this key.

   ```sh
   node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))'
   ```
2. Set `SURYAKRANTI_REQUIRE_SHARED_LIMITS=1` for the hosted release and check `/api/health?check=readiness`. Password sign-in, OTP requests and verification, recovery, and cloud assistant calls are limited across instances. Configured protection returns HTTP 503 when the store is misconfigured or unavailable. Local showcase features and signed-out browsing remain usable.
3. Run `node scripts/check-deployment.mjs https://your-domain.example hosted` and follow the [staging acceptance guide](auth-staging.md) before enabling delivery publicly. Rehearse the first-time signup, returning login, reset, and a two-rider friends leaderboard. The limiter uses temporary keyed counters. Provider quotas and ingress limits still apply.

The [release checklist](release-checklist.md) covers owner contacts, deletion, deployment, and Play Console steps. Allowances typically reset or cap requests. SMS delivery, domain registration, store registration, provider agreements, and production service commitments can have separate costs.
