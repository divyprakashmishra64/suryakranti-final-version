import { createHash, createHmac } from "node:crypto";
import { hostedIdentity } from "@/lib/services/hosted-supabase";
import { dmrvReceipt, tripSubmission } from "@/lib/services/dmrv-contract";
import { apiError, minuteBudget, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";

const submissionBudget = minuteBudget(12, 180);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const identity = await hostedIdentity();
  if (!identity || identity.executor || identity.user.id !== request.headers.get("x-rider-id")) {
    return apiError(401);
  }
  const endpoint = process.env.N8N_DMRV_WEBHOOK;
  const key = process.env.DMRV_WEBHOOK_KEY;
  if (!endpoint || !key) return apiError(503);
  if (!submissionBudget(identity.user.id)) return apiError(429);
  try {
    const payload = tripSubmission.safeParse(await readJson(request, 1024));
    if (!payload.success) return apiError(400);
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password) return apiError(503);
    const idempotencyKey = createHash("sha256").update(identity.user.id + ":" + payload.data.ticketCode).digest("hex");
    const body = JSON.stringify(payload.data);
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = createHmac("sha256", key).update(`${timestamp}\n${identity.user.id}\n${idempotencyKey}\n${body}`).digest("hex");
    const response = await fetch(url, {
      method: "POST", body,
      headers: { "Content-Type": "application/json", "X-DMRV-Key": key,
        "Idempotency-Key": idempotencyKey, "X-Verified-Rider": identity.user.id,
        "X-DMRV-Timestamp": timestamp, "X-DMRV-Signature": `sha256=${signature}` },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(7500),
    });
    if (!response.ok) return apiError(response.status === 422 ? 422 : 502);
    return Response.json(dmrvReceipt.parse(await response.json()), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 502); }
}
