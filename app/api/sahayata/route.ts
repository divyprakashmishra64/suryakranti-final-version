import { z } from "zod";
import { hostedIdentity } from "@/lib/services/hosted-supabase";
import { dispatchRequest, dispatchRow, dispatchUpdate } from "@/lib/services/sahayata-dispatch-contract";
import { apiError, minuteBudget, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";

const mutationBudget = minuteBudget(10, 150);
const privateResponse = { headers: { "Cache-Control": "no-store" } };
type Identity = NonNullable<Awaited<ReturnType<typeof hostedIdentity>>>;

async function dispatchApi(identity: Identity, method: "GET" | "POST" | "PATCH", params: Record<string, string>, body?: Record<string, unknown>) {
  const url = new URL("/rest/v1/sahayata_dispatches", identity.config.origin);
  url.search = new URLSearchParams({ select: "pass_id,station_id,arrival_at,status,traveler_profile,aids", ...params }).toString();
  return fetch(url, {
    method, body: body ? JSON.stringify(body) : undefined,
    headers: {
      apikey: identity.config.key, Authorization: "Bearer " + identity.token,
      ...(body && { "Content-Type": "application/json", Prefer: "return=representation" }),
    },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000),
  });
}

async function dispatchEnabled(identity: Identity) {
  const response = await fetch(new URL("/rest/v1/rpc/suryakranti_dispatch_enabled", identity.config.origin), {
    headers: { apikey: identity.config.key, Authorization: "Bearer " + identity.token },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(2500),
  });
  return response.ok && await readJson(response, 32) === true;
}

export async function GET() {
  const identity = await hostedIdentity();
  if (!identity) return apiError(401);
  try {
    if (!await dispatchEnabled(identity)) return apiError(503);
    const response = await dispatchApi(identity, "GET", {
      order: "created_at.desc", limit: "25",
      ...(identity.executor ? {} : { rider_id: `eq.${identity.user.id}` }),
    });
    if (!response.ok) return apiError(503);
    return Response.json(z.array(dispatchRow).max(25).parse(await readJson(response, 16000)), privateResponse);
  } catch { return apiError(503); }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const identity = await hostedIdentity();
  if (!identity || identity.executor) return apiError(401);
  if (!mutationBudget(identity.user.id)) return apiError(429);
  try {
    const input = dispatchRequest.safeParse(await readJson(request, 1024));
    if (!input.success) return apiError(400);
    const { arrival, stationId, profile, aids } = input.data;
    const now = Date.now();
    const time = Date.parse(arrival);
    if (!Number.isFinite(time) || time <= now || time > now + 30 * 86_400_000) return apiError(400);
    if (!await dispatchEnabled(identity)) return apiError(503);
    const response = await dispatchApi(identity, "POST", {}, {
      rider_id: identity.user.id, arrival_at: arrival, station_id: stationId, traveler_profile: profile, aids,
    });
    if (!response.ok) return apiError(response.status === 409 ? 409 : 503);
    const [saved] = z.array(dispatchRow).length(1).parse(await readJson(response, 4096).catch(() => null));
    return Response.json(saved, { ...privateResponse, status: 201 });
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 503); }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const identity = await hostedIdentity();
  if (!identity?.executor) return apiError(403);
  if (!mutationBudget(identity.user.id)) return apiError(429);
  try {
    const input = dispatchUpdate.safeParse(await readJson(request, 512));
    if (!input.success) return apiError(400);
    if (!await dispatchEnabled(identity)) return apiError(503);
    const { passId, status } = input.data;
    // Compare and update in the database so a stale staff screen cannot overwrite a closed request.
    const current = status === "assigned" ? "eq.requested" : status === "completed" ? "eq.assigned" : "in.(requested,assigned)";
    const response = await dispatchApi(identity, "PATCH", { pass_id: `eq.${passId}`, status: current }, { status });
    if (!response.ok) return apiError(response.status === 400 ? 409 : 503);
    const [saved] = z.array(dispatchRow).max(1).parse(await readJson(response, 4096).catch(() => null));
    return saved ? Response.json(saved, privateResponse) : apiError(409);
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 503); }
}
