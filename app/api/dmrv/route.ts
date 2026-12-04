import { randomUUID } from "node:crypto";
import { z } from "zod";
import { auditStoreConfigured, carbonBatchProgress, findCarbonAudit, findHeldAudit, listCarbonAudits, storeCarbonAudit, verifyHeldAudit } from "@/lib/services/carbon-audit-store";
import { hostedIdentity } from "@/lib/services/hosted-supabase";
import { tripSubmission } from "@/lib/services/dmrv-contract";
import { verifyDmrvTicket } from "@/lib/services/dmrv-verifier";
import { apiError, minuteBudget, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";

const submissionBudget = minuteBudget(12, 180);
const reviewBudget = minuteBudget(6, 60);
const privateResponse = { headers: { "Cache-Control": "no-store" } };
const reviewRequest = z.object({ auditId: z.string().regex(/^MRV-[A-Z0-9-]{3,60}$/) }).strict();

export async function GET(request: Request) {
  const identity = await hostedIdentity();
  if (!identity || identity.executor) return apiError(401);
  const offset = z.coerce.number().int().min(0).max(100_000).safeParse(new URL(request.url).searchParams.get("offset") ?? "0");
  if (!offset.success) return apiError(400);
  try {
    const [audits, totalKg] = await Promise.all([listCarbonAudits(identity, offset.data), carbonBatchProgress(identity)]);
    return Response.json({ audits, totalKg }, privateResponse);
  } catch { return apiError(503); }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const identity = await hostedIdentity();
  if (!identity || identity.executor || identity.user.id !== request.headers.get("x-rider-id")) return apiError(401);
  if (!submissionBudget(identity.user.id)) return apiError(429);
  try {
    const payload = tripSubmission.safeParse(await readJson(request, 1024));
    if (!payload.success) return apiError(400);
    const { ticketCode } = payload.data;
    if (!auditStoreConfigured()) return apiError(503);
    const existing = await findCarbonAudit(identity, ticketCode);
    if (existing) return Response.json(existing, privateResponse);
    const result = await verifyDmrvTicket(identity.user.id, ticketCode);
    if (result.error) return apiError(result.error);
    const receipt = await storeCarbonAudit(identity, {
      audit_id: "MRV-" + randomUUID().toUpperCase(), ...result.values,
    }, ticketCode);
    return receipt ? Response.json(receipt, privateResponse) : apiError(422);
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 502); }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const identity = await hostedIdentity();
  if (!identity?.executor) return apiError(403);
  if (!reviewBudget(identity.user.id)) return apiError(429);
  try {
    const input = reviewRequest.safeParse(await readJson(request, 512));
    if (!input.success) return apiError(400);
    if (!auditStoreConfigured()) return apiError(503);
    const held = await findHeldAudit(identity, input.data.auditId);
    if (!held) return apiError(404);
    const result = await verifyDmrvTicket(held.rider_id, held.ticket_code, randomUUID());
    if (result.error) return apiError(result.error);
    if (result.values.status === "held") return apiError(409);
    const receipt = await verifyHeldAudit(identity, input.data.auditId, held, result.values);
    return receipt ? Response.json(receipt, privateResponse) : apiError(409);
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 502); }
}
