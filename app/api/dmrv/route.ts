import { createHash } from "node:crypto";
import { hostedIdentity, sameOrigin } from "@/lib/services/hosted-supabase";
import { dmrvReceipt, tripSubmission } from "@/lib/services/dmrv-contract";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const identity = await hostedIdentity();
  if (!identity || identity.executor || identity.user.id !== request.headers.get("x-rider-id")) {
    return new Response(null, { status: 401 });
  }
  const endpoint = process.env.N8N_DMRV_WEBHOOK ?? process.env.NEXT_PUBLIC_N8N_DMRV_WEBHOOK;
  const key = process.env.DMRV_WEBHOOK_KEY;
  if (!endpoint || !key) return new Response(null, { status: 503 });
  const payload = tripSubmission.safeParse(await request.json().catch(() => null));
  if (!payload.success) return new Response(null, { status: 400 });
  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password) return new Response(null, { status: 503 });
    const idempotencyKey = createHash("sha256").update(identity.user.id + ":" + payload.data.ticketCode).digest("hex");
    const response = await fetch(url, {
      method: "POST", body: JSON.stringify(payload.data),
      headers: { "Content-Type": "application/json", "X-DMRV-Key": key,
        "Idempotency-Key": idempotencyKey, "X-Verified-Rider": identity.user.id },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(7500),
    });
    if (!response.ok) return new Response(null, { status: response.status === 422 ? 422 : 502 });
    return Response.json(dmrvReceipt.parse(await response.json()), { headers: { "Cache-Control": "no-store" } });
  } catch { return new Response(null, { status: 502 }); }
}
