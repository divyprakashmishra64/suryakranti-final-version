import { cookies } from "next/headers";
import { z } from "zod";
import { currentAccountRole, hostedSessionDates, localIdentity, sessionCookie, sessionCookieOptions, supabaseUser } from "./hosted-supabase";
import { apiError, readJson } from "./server-request";
import type { supabaseConfig } from "./hosted-supabase";

type Config = NonNullable<ReturnType<typeof supabaseConfig>>;

export const signInEmail = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const signInIdentifier = z.discriminatedUnion("method", [
  z.object({ method: z.literal("phone"), phone: z.string().regex(/^\+91\d{10}$/) }).strict(),
  z.object({ method: z.literal("email"), email: signInEmail }).strict(),
]);

const grant = z.object({ access_token: z.string().min(1).max(3500), expires_in: z.number().int().positive().max(86_400), user: supabaseUser });

export function contactFor(identifier: z.infer<typeof signInIdentifier>) {
  return identifier.method === "email" ? { email: identifier.email } : { phone: identifier.phone };
}

export function authProviderPost(config: Config, endpoint: string, input: object) {
  return fetch(`${config.origin}/auth/v1/${endpoint}`, {
    method: "POST", headers: { apikey: config.key, "Content-Type": "application/json" },
    body: JSON.stringify(input), signal: AbortSignal.timeout(6000), cache: "no-store", redirect: "error",
  });
}

export async function revokeProviderSession(config: Config, token: string, scope: "local" | "others" = "local") {
  try {
    const response = await fetch(`${config.origin}/auth/v1/logout?scope=${scope}`, {
      method: "POST", headers: { apikey: config.key, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3500), cache: "no-store", redirect: "error",
    });
    return response.ok || (scope === "local" && (response.status === 401 || response.status === 403));
  } catch { return false; }
}

export async function startHostedSession(config: Config, response: Response, role: "rider" | "reviewer") {
  if (!response.ok) return apiError(response.status >= 500 ? 502 : response.status === 429 ? 429 : 401);
  const result = grant.parse(await readJson(response, 24_000));
  const dates = hostedSessionDates(result.access_token);
  if (!dates) return apiError(502);
  const session = localIdentity(result.user, dates.expiresAt, dates.startedAt);
  try {
    const accountRole = await currentAccountRole(config, result.access_token);
    if (session.role !== role || accountRole !== (role === "reviewer" ? "executor" : "rider")) {
      await revokeProviderSession(config, result.access_token);
      return apiError(403);
    }
  } catch {
    await revokeProviderSession(config, result.access_token);
    return apiError(503);
  }
  (await cookies()).set(sessionCookie, result.access_token, {
    ...sessionCookieOptions, maxAge: Math.min(result.expires_in, Math.max(1, Math.floor((dates.expiresAt - Date.now()) / 1000))),
  });
  return Response.json(session, { headers: { "Cache-Control": "no-store" } });
}
