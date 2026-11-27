import { cookies } from "next/headers";
import { z } from "zod";
import { createHash } from "node:crypto";
import { localIdentity, sessionCookie, sessionCookieOptions, showcaseEnabled, showcaseStaffCookie, supabaseConfig, supabaseUser } from "@/lib/services/hosted-supabase";
import { apiError, minuteBudget, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";

const credentials = z.object({
  role: z.enum(["rider", "reviewer"]),
  identifier: z.discriminatedUnion("method", [
    z.object({ method: z.literal("phone"), phone: z.string().regex(/^\+91\d{10}$/) }),
    z.object({ method: z.literal("email"), email: z.email().max(254) }),
  ]),
  password: z.string().min(1).max(256),
});
const grant = z.object({ access_token: z.string().min(1).max(3500), expires_in: z.number().int().positive().max(86_400), user: supabaseUser });
const loginBudget = minuteBudget(8, 120);
const incomingLoginBudget = minuteBudget(200, 200);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const config = supabaseConfig();
  if (!config || showcaseEnabled()) return apiError(503);
  if (!incomingLoginBudget("login")) return apiError(429);
  try {
    const parsed = credentials.safeParse(await readJson(request, 4096));
    if (!parsed.success) return apiError(400);
    const { identifier, password, role } = parsed.data;
    const account = identifier.method === "email" ? identifier.email.toLowerCase() : identifier.phone;
    if (!loginBudget(createHash("sha256").update(account).digest("hex"))) return apiError(429);
    const response = await fetch(config.origin + "/auth/v1/token?grant_type=password", {
      method: "POST", headers: { apikey: config.key, "Content-Type": "application/json" },
      body: JSON.stringify(identifier.method === "email" ? { email: identifier.email, password } : { phone: identifier.phone, password }),
      signal: AbortSignal.timeout(6000), cache: "no-store", redirect: "error",
    });
    if (!response.ok) return apiError(response.status >= 500 ? 502 : response.status === 429 ? 429 : 401);
    const result = grant.parse(await response.json());
    const session = localIdentity(result.user, Date.now() + result.expires_in * 1000);
    if (session.role !== role) return apiError(403);
    (await cookies()).set(sessionCookie, result.access_token, { ...sessionCookieOptions, maxAge: result.expires_in });
    return Response.json(session, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 502); }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  const config = supabaseConfig();
  if (token && config) {
    try {
      const response = await fetch(config.origin + "/auth/v1/logout?scope=local", {
        method: "POST", headers: { apikey: config.key, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(3500), cache: "no-store", redirect: "error",
      });
      if (!response.ok && response.status !== 401 && response.status !== 403) return apiError(502);
    } catch { return apiError(502); }
  }
  jar.set(sessionCookie, "", { ...sessionCookieOptions, maxAge: 0 });
  jar.set(showcaseStaffCookie, "", { ...sessionCookieOptions, maxAge: 0 });
  return apiError(204);
}
