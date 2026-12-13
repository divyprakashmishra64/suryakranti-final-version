import { z } from "zod";
import { showcaseEnabled, supabaseConfig } from "@/lib/services/hosted-supabase";
import { mappedStations } from "@/lib/services/map-gateway";
import { showcaseReadiness, stationReadiness, unavailableReadiness, type NetworkReadiness } from "@/lib/services/network-readiness";
import { readJson } from "@/lib/services/server-request";

export const dynamic = "force-dynamic";

const knownStations = new Set(mappedStations.map(({ station }) => station.id));
const stationRows = z.array(stationReadiness).max(100);

async function readObservations() {
  const endpoint = process.env.SURYAKRANTI_STATION_FEED_URL;
  const config = supabaseConfig();
  if (!endpoint && !config) return [];
  const url = endpoint ? new URL(endpoint) : new URL("/rest/v1/suryakranti_station_readiness", config!.origin);
  if (url.protocol !== "https:" || url.username || url.password) return [];
  const headers: Record<string, string> = { Accept: "application/json" };
  if (endpoint) {
    const token = process.env.SURYAKRANTI_STATION_FEED_TOKEN;
    if (token) headers.Authorization = `Bearer ${token}`;
  } else {
    url.search = new URLSearchParams({
      select: "station_id,feeder_count,swap_bays,lift_status,observed_at",
      limit: "100", order: "observed_at.desc.nullslast",
    }).toString();
    headers.apikey = config!.key;
  }
  const response = await fetch(url, {
    headers, next: { revalidate: 45 }, signal: AbortSignal.timeout(3500), redirect: "error",
  });
  return response.ok ? stationRows.parse(await readJson(response, 50_000)) : [];
}

export async function GET() {
  let data: NetworkReadiness = showcaseEnabled() ? showcaseReadiness : unavailableReadiness;
  if (data.source !== "showcase") {
    try {
      const latest = new Map<string, z.infer<typeof stationReadiness>>();
      const now = Date.now();
      for (const row of await readObservations()) {
        if (!row.observed_at || !knownStations.has(row.station_id)) continue;
        const observed = Date.parse(row.observed_at);
        const previous = latest.get(row.station_id)?.observed_at;
        if (observed > now + 30_000 || observed < now - 900_000 || (previous && Date.parse(previous) >= observed)) continue;
        latest.set(row.station_id, row);
      }
      if (latest.size) data = { source: "operator", stations: [...latest.values()] };
    } catch { /* Continue with current observations marked unavailable. */ }
  }
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
