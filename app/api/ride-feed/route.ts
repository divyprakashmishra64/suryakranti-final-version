import { z } from "zod";
import { showcaseEnabled } from "@/lib/services/hosted-supabase";
import { arrivalStations, showcaseRideFeed, type RideFeed } from "@/lib/services/ride-connect-gateway";
import { readJson } from "@/lib/services/server-request";

export const dynamic = "force-dynamic";

const stationIds = new Set(arrivalStations.map((station) => station.id));
const id = z.string().regex(/^[A-Za-z0-9_-]{1,50}$/);
const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const point = z.object({ lat: z.number().min(26.4).max(27.2), lng: z.number().min(80.4).max(81.5) });
const epoch = z.number().int().nonnegative();
const snapshot = z.object({
  observedAt: z.iso.datetime({ offset: true }),
  arrivals: z.array(z.object({
    id, stationId: z.string().refine((value) => stationIds.has(value)),
    direction: z.enum(["airport", "munshipulia"]), arrivesAt: epoch,
  })).max(160),
  buses: z.array(z.object({
    id, from: z.string().trim().min(1).max(80), to: z.string().trim().min(1).max(80),
    first: time, last: time, headway: z.number().int().min(1).max(180),
    departedAt: epoch, arrivesAt: epoch, crowd: z.enum(["low", "moderate", "high"]),
    path: z.array(point).max(200), position: point.optional(),
  }).refine((bus) => bus.arrivesAt > bus.departedAt)).max(60),
});

async function readOperatorFeed(): Promise<RideFeed | undefined> {
  const endpoint = process.env.SURYAKRANTI_RIDE_FEED_URL;
  if (!endpoint) return undefined;
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password) return undefined;
    const token = process.env.SURYAKRANTI_RIDE_FEED_TOKEN;
    const response = await fetch(url, {
      headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      next: { revalidate: 15 }, redirect: "error", signal: AbortSignal.timeout(3500),
    });
    if (!response.ok) return undefined;
    const data = snapshot.parse(await readJson(response, 650_000));
    const now = Date.now();
    const age = now - Date.parse(data.observedAt);
    if (age < -30_000 || age > 120_000) return undefined;
    return {
      source: "live", observedAt: data.observedAt,
      arrivals: [...new Map(data.arrivals.filter(({ arrivesAt }) => now - 30_000 <= arrivesAt && arrivesAt <= now + 3_600_000)
        .map((arrival) => [arrival.id, arrival])).values()],
      buses: [...new Map(data.buses.filter(({ arrivesAt }) => now - 30_000 <= arrivesAt && arrivesAt <= now + 10_800_000)
        .map((bus) => [bus.id, bus])).values()],
    };
  } catch {
    return undefined;
  }
}

export async function GET() {
  const feed = showcaseEnabled() ? showcaseRideFeed() : await readOperatorFeed();
  return Response.json(feed ?? { source: "unavailable", arrivals: [], buses: [] }, {
    headers: { "Cache-Control": "no-store" },
  });
}
