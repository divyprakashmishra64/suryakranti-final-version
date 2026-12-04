import { createHash, createHmac } from "node:crypto";
import { gridFactors, journeyCarbonScenario, methodologyVersion } from "./carbon-methodology";
import { journeyEvidence } from "./dmrv-contract";
import { metroLeg } from "./journey";
import { readJson } from "./server-request";

function webhookUrl(endpoint: string) {
  const url = new URL(endpoint);
  const local = process.env.NODE_ENV === "development" && url.protocol === "http:"
    && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && url.port === "5678"
    && url.pathname === "/webhook/suryakranti-dmrv-audit" && !url.search;
  if (url.username || url.password || url.hash || (url.protocol !== "https:" && !local)) return null;
  return url;
}

export async function verifyDmrvTicket(riderId: string, ticketCode: string, retryId?: string) {
  const endpoint = process.env.N8N_DMRV_WEBHOOK;
  const key = process.env.DMRV_WEBHOOK_KEY;
  const url = endpoint && webhookUrl(endpoint);
  if (!url || !key) return { error: 503 } as const;
  // Staff rechecks use a separate verifier key while Postgres preserves the same ticket claim.
  const idempotencyKey = createHash("sha256").update(`${riderId}:${ticketCode}${retryId ? `:${retryId}` : ""}`).digest("hex");
  const body = JSON.stringify({ ticketCode });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac("sha256", key).update(`${timestamp}\n${riderId}\n${idempotencyKey}\n${body}`).digest("hex");
  const response = await fetch(url, {
    method: "POST", body,
    headers: {
      "Content-Type": "application/json", "Idempotency-Key": idempotencyKey, "X-Verified-Rider": riderId,
      "X-DMRV-Timestamp": timestamp, "X-DMRV-Signature": `sha256=${signature}`,
    },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000),
  }).catch(() => null);
  if (!response) return { error: 503 } as const;
  if (!response.ok) return { error: response.status === 422 ? 422 : 502 } as const;
  const evidence = journeyEvidence.safeParse(await readJson(response, 2048).catch(() => null));
  if (!evidence.success || evidence.data.ticketCode !== ticketCode || evidence.data.riderId !== riderId) return { error: 502 } as const;
  const trip = evidence.data;
  const metroKm = trip.status === "verified" ? metroLeg(trip.originStationId, trip.destinationStationId).km : 0;
  const feederKm = trip.status === "verified" ? trip.feederKm : 0;
  if (trip.status === "verified" && (metroKm < 0.1 || metroKm / trip.durationMin * 60 > 65)) return { error: 422 } as const;
  const estimate = journeyCarbonScenario(metroKm, feederKm, gridFactors.projectDefault);
  return { values: {
    status: trip.status, distance_km: Number((metroKm + feederKm).toFixed(3)),
    net_co2_saved_kg: Number(Math.max(0, estimate.netKg).toFixed(6)),
    green_points: Math.floor(Math.max(0, estimate.netKg) * 20),
    methodology: methodologyVersion,
  } } as const;
}
