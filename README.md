# Suryakranti

Suryakranti is a mobile-first Next.js PWA prototype for lower-carbon travel and station assistance in Lucknow. Its design pairs deep emerald and solar gold with Rumi Darwaza imagery, frosted surfaces, and Light, Dark, and device theme settings.

## Run the demo

Use Node.js 20.9 or newer and npm.

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Start at the welcome screen, accept the demo notice, and expand **Try demo sign-in**. Use sample phone number `0000000000` and code `123456`. Rider Home links to the dashboard features below.

| Screen | Route | What to try |
| --- | --- | --- |
| Dashboard & Leaderboard | `/dashboard/leaderboard` | Expand the Green Streak, cheer a rider, and browse sample planting drives. |
| Map & Discovery | `/dashboard/map-hub` | Explore the schematic metro map and filter Lucknow landmarks. Device location is optional. |
| Ride Connect | `/dashboard/ride-connect` | Switch metro and road layers, track a simulated bus, and compare trip costs and emissions. |
| Sahayata | `/dashboard/accessibility` | Switch traveler profiles, enlarge controls, and generate a demo station-assistance pass. |
| Wallet & EV Hub | `/dashboard/wallet` | Sync sample credits, redeem a demo reward, compare EVs, or preview BHIM UPI with `rider@upi`. |

The Wallet QR encodes sandbox text for scanning. Credit redemptions and payment confirmation use the local demo store. EV range figures link to manufacturer specifications, while cost, emissions, charger availability, and transit feeds are illustrative.

## Surya Sahayak

Use the gold microphone button on rider screens for English or Hindi/Hinglish help. The default experience uses local app intents and available browser speech features. Typing and quick-action links work when voice input is unavailable.

For optional Sarvam speech and chat, put the server-only key in `.env.local` and restart Next.js.

```dotenv
SARVAM_API_KEY=your_key_here
```

The server adapter uses `sarvam-105b` for replies, `saaras:v4` for transcription, and `bulbul:v4-flash` for speech. When enabled, assistant prompts and recorded voice requests go through the configured provider. [Sarvam SDK integration](https://docs.sarvam.ai/api/integration/vercel-ai-sdk)

## Production and offline behavior

```sh
npm run lint
npm run build
npm run typecheck
npm start
```

The production service worker caches the offline shell and public assets. It checks for a newer build while the app is open and offers a refresh when a replacement is ready. Applying the update preserves saved browser data, including preferences and the demo wallet. HTTPS or localhost is required for service workers and microphone access.

The build marker defaults to Next.js’s generated `.next/BUILD_ID`. Deployments that omit that file can provide a unique `SURYAKRANTI_BUILD_ID` for each release.

## Integration points

- [Wallet and UPI gateway](lib/services/wallet-upi-gateway.ts) owns demo ledger, redemption, and checkout state.
- [Sarvam gateway](lib/services/sarvam-ai-gateway.ts) keeps provider calls and credentials on the server.
- [Sahayata gateway](lib/services/sahayata-gateway.ts) is the boundary for future station dispatch.
- [Service worker](public/sw.js) and [manifest](app/manifest.ts) provide the installable shell and opt-in updates.
