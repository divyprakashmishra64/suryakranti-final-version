import { z } from "zod";
import { governanceSnapshot } from "@/lib/services/governance-contract";
import { hostedIdentity } from "@/lib/services/hosted-supabase";

export async function GET() {
  const identity = await hostedIdentity();
  if (!identity?.executor) return new Response(null, { status: 403 });
  const { config, token } = identity;
  try {
    const url = new URL("/rest/v1/suryakranti_acva_snapshot", config.origin);
    url.search = new URLSearchParams({ select: "totalKg,accepted,held,dispatches", limit: "1" }).toString();
    const response = await fetch(url, {
      headers: { apikey: config.key, Authorization: "Bearer " + token, Accept: "application/json" },
      signal: AbortSignal.timeout(3500), cache: "no-store", redirect: "error",
    });
    const [snapshot] = response.ok ? z.array(governanceSnapshot).max(1).parse(await response.json()) : [];
    if (!snapshot) return new Response(null, { status: 503 });
    return Response.json(snapshot, { headers: { "Cache-Control": "no-store" } });
  } catch { return new Response(null, { status: 503 }); }
}
