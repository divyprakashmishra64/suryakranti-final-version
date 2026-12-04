import { governanceSnapshot } from "@/lib/services/governance-contract";
import { hostedIdentity } from "@/lib/services/hosted-supabase";
import { apiError, readJson } from "@/lib/services/server-request";

export async function GET() {
  const identity = await hostedIdentity();
  if (!identity?.executor) return apiError(403);
  const { config, token } = identity;
  try {
    const url = new URL("/rest/v1/rpc/carbon_governance_snapshot", config.origin);
    const response = await fetch(url, {
      headers: { apikey: config.key, Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(3500), cache: "no-store", redirect: "error",
    });
    if (!response.ok) return apiError(503);
    const snapshot = governanceSnapshot.parse(await readJson(response, 40_000));
    return Response.json(snapshot, { headers: { "Cache-Control": "no-store" } });
  } catch { return apiError(503); }
}
