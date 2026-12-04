import { z } from "zod";
import type { validateHostedSession } from "./hosted-supabase";
import { readJson } from "./server-request";

type Identity = Extract<Awaited<ReturnType<typeof validateHostedSession>>, { status: "active" }>["identity"];
const requestRow = z.object({ reference: z.uuid(), requested_at: z.iso.datetime({ offset: true }) });
export type DeletionReceipt = z.infer<typeof requestRow>;

export function privacyContact() {
  const result = z.email().max(254).safeParse(process.env.SURYAKRANTI_PRIVACY_CONTACT?.trim());
  return result.success ? result.data : undefined;
}

function requestHeaders({ config, token }: Identity) {
  return { apikey: config.key, Authorization: `Bearer ${token}` };
}

export async function readDeletionRequest(identity: Identity) {
  const url = new URL("/rest/v1/account_deletion_requests", identity.config.origin);
  url.search = new URLSearchParams({ select: "reference,requested_at", rider_id: `eq.${identity.user.id}`, limit: "1" }).toString();
  const response = await fetch(url, {
    headers: requestHeaders(identity), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) throw new Error("Account request storage unavailable");
  const [receipt] = z.array(requestRow).max(1).parse(await readJson(response, 2048));
  return receipt ?? null;
}

export async function submitDeletionRequest(identity: Identity) {
  const response = await fetch(`${identity.config.origin}/rest/v1/account_deletion_requests?on_conflict=rider_id`, {
    method: "POST", headers: { ...requestHeaders(identity), "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({ rider_id: identity.user.id }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) throw new Error("Account request could not be submitted");
  const receipt = await readDeletionRequest(identity);
  if (!receipt) throw new Error("Account request receipt unavailable");
  return receipt;
}
