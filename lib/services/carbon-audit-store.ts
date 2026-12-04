import { z } from "zod";
import { readJson } from "./server-request";
import { dmrvReceipt } from "./dmrv-contract";
import type { hostedIdentity } from "./hosted-supabase";

type Identity = NonNullable<Awaited<ReturnType<typeof hostedIdentity>>>;

const dbRow = z.object({
  audit_id: z.string(), status: z.enum(["verified", "held"]),
  net_co2_saved_kg: z.number(), green_points: z.number(),
  created_at: z.iso.datetime({ offset: true }), distance_km: z.number().min(0).max(50),
  methodology: z.string().max(80),
}).transform((row) => ({
  ...dmrvReceipt.parse({ auditId: row.audit_id, status: row.status, netKg: row.net_co2_saved_kg, greenPoints: row.green_points }),
  createdAt: row.created_at, distanceKm: row.distance_km, methodology: row.methodology,
}));

export type CarbonAudit = z.infer<typeof dbRow>;

function auditStoreKey() {
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
}

export function auditStoreConfigured() {
  return Boolean(auditStoreKey());
}

async function auditRequest(identity: Identity, params: Record<string, string>, write?: Record<string, unknown>, method = write ? "POST" : "GET") {
  const url = new URL("/rest/v1/carbon_audits", identity.config.origin);
  url.search = new URLSearchParams({ select: "audit_id,status,net_co2_saved_kg,green_points,created_at,distance_km,methodology", ...params }).toString();
  const key = write ? auditStoreKey() : identity.config.key;
  if (!key) throw new Error("Carbon audit storage is unavailable");
  const response = await fetch(url, {
    method,
    headers: {
      apikey: key,
      ...((!write || !key.startsWith("sb_secret_")) && { Authorization: "Bearer " + (write ? key : identity.token) }),
      ...(write && { "Content-Type": "application/json", Prefer: method === "PATCH" ? "return=representation" : "resolution=ignore-duplicates,return=representation" }),
    },
    body: write ? JSON.stringify(write) : undefined,
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(2500),
  });
  if (!response.ok) throw new Error("Carbon audit storage is unavailable");
  return z.array(dbRow).max(1000).parse(await readJson(response, 256_000).catch(() => null));
}

export async function findCarbonAudit(identity: Identity, ticket: string) {
  const [audit] = await auditRequest(identity, { rider_id: `eq.${identity.user.id}`, ticket_code: `eq.${ticket}`, limit: "1" });
  return audit;
}

export async function storeCarbonAudit(identity: Identity, values: Record<string, unknown>, ticket: string) {
  const [inserted] = await auditRequest(identity, { on_conflict: "ticket_code" }, { ...values, rider_id: identity.user.id, ticket_code: ticket });
  return inserted ?? await findCarbonAudit(identity, ticket);
}

export async function listCarbonAudits(identity: Identity, offset = 0) {
  return auditRequest(identity, { rider_id: `eq.${identity.user.id}`, order: "created_at.desc,audit_id.desc", limit: "100", offset: String(offset) });
}

export async function listVerifiedAuditsForExport(identity: Identity, offset: number, before: string, after?: string) {
  const dates = [`created_at.lte.${before}`, ...(after ? [`created_at.gte.${after}`] : [])];
  return auditRequest(identity, { rider_id: `eq.${identity.user.id}`, status: "eq.verified", and: `(${dates.join(",")})`,
    order: "created_at.desc,audit_id.desc", limit: "100", offset: String(offset) });
}

export async function carbonBatchProgress(identity: Identity) {
  const response = await fetch(new URL("/rest/v1/rpc/carbon_batch_progress", identity.config.origin), {
    headers: { apikey: identity.config.key, Authorization: "Bearer " + identity.token },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(2500),
  });
  if (!response.ok) throw new Error("Carbon batch progress is unavailable");
  return z.number().min(0).parse(await readJson(response, 128));
}

const heldReference = z.object({ rider_id: z.uuid(), ticket_code: z.string().regex(/^[A-Z0-9][A-Z0-9_-]{3,79}$/) });

export async function findHeldAudit(identity: Identity, auditId: string) {
  const url = new URL("/rest/v1/carbon_audits", identity.config.origin);
  url.search = new URLSearchParams({ select: "rider_id,ticket_code", audit_id: `eq.${auditId}`, status: "eq.held", limit: "1" }).toString();
  const response = await fetch(url, {
    headers: { apikey: identity.config.key, Authorization: "Bearer " + identity.token },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(2500),
  });
  if (!response.ok) throw new Error("Carbon review is unavailable");
  const [row] = z.array(heldReference).max(1).parse(await readJson(response, 1024).catch(() => null));
  return row;
}

export async function verifyHeldAudit(identity: Identity, auditId: string, held: z.infer<typeof heldReference>, values: Record<string, unknown>) {
  const [updated] = await auditRequest(identity, {
    audit_id: `eq.${auditId}`, status: "eq.held",
    rider_id: `eq.${held.rider_id}`, ticket_code: `eq.${held.ticket_code}`,
  }, values, "PATCH");
  return updated;
}
