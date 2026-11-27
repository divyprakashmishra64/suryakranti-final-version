import { z } from "zod";
import { supabaseConfig } from "@/lib/services/hosted-supabase";
import { showcaseReadiness, stationReadiness } from "@/lib/services/network-readiness";

export async function GET() {
  const config = supabaseConfig();
  if (config) {
    try {
      const url = new URL("/rest/v1/suryakranti_station_readiness", config.origin);
      url.search = new URLSearchParams({ select: "station_id,feeder_count,swap_bays,lift_status,observed_at", limit: "100",
        order: "observed_at.desc.nullslast" }).toString();
      const response = await fetch(url, {
        headers: { apikey: config.key, Accept: "application/json" }, next: { revalidate: 45 },
        signal: AbortSignal.timeout(3500), redirect: "error",
      });
      const rows = response.ok ? z.array(stationReadiness).max(100).parse(await response.json()) : [];
      const latest = new Map<string, (typeof rows)[number]>();
      for (const row of rows) if (!latest.has(row.station_id)) latest.set(row.station_id, row);
      if (latest.size) return Response.json({ source: "operator", stations: [...latest.values()] });
    } catch { /* The public preview remains available when station data is unavailable. */ }
  }
  return Response.json(showcaseReadiness);
}
