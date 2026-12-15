import { cookies } from "next/headers";
import { z } from "zod";
import { createHash } from "node:crypto";
import { hostedSessionDates, localIdentity, sessionCookie, sessionCookieOptions, showcaseEnabled, showcaseStaffCookie, supabaseConfig, validateHostedSession } from "@/lib/services/hosted-supabase";
import { authProviderPost, contactFor, revokeProviderSession, signInIdentifier, startHostedSession } from "@/lib/services/hosted-sign-in";
import { apiError, minuteBudget, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";
import { sharedMinuteBudget } from "@/lib/services/shared-rate-limit";

const credentials = z.object({
  role: z.enum(["rider", "reviewer"]),
  identifier: signInIdentifier,
  password: z.string().min(1).max(256),
}).strict();
const loginBudget = sharedMinuteBudget("signin", 8, 120);
const incomingLoginBudget = minuteBudget(200, 200);
const deviceSignOutBudget = minuteBudget(3, 60);
const privateResponse = { headers: { "Cache-Control": "no-store" } };

export async function GET() {
  if (showcaseEnabled()) return Response.json({ mode: "showcase" }, privateResponse);
  const result = await validateHostedSession();
  if (result.status !== "active") return apiError(result.status === "signed-out" ? 401 : 503);
  const dates = hostedSessionDates(result.identity.token);
  if (!dates) return apiError(401);
  return Response.json({
    mode: "hosted", session: localIdentity(result.identity.user, dates.expiresAt, dates.startedAt),
  }, privateResponse);
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const config = supabaseConfig();
  if (!config || showcaseEnabled()) return apiError(503);
  if (!incomingLoginBudget("login")) return apiError(429);
  try {
    const parsed = credentials.safeParse(await readJson(request, 4096));
    if (!parsed.success) return apiError(400);
    const { identifier, password, role } = parsed.data;
    const account = identifier.method === "email" ? identifier.email : identifier.phone;
    const blocked = await loginBudget(createHash("sha256").update(account).digest("hex"));
    if (blocked) return apiError(blocked);
    const response = await authProviderPost(config, "token?grant_type=password", { ...contactFor(identifier), password });
    return await startHostedSession(config, response, role);
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 502); }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  const config = supabaseConfig();
  jar.set(sessionCookie, "", { ...sessionCookieOptions, maxAge: 0 });
  jar.set(showcaseStaffCookie, "", { ...sessionCookieOptions, maxAge: 0 });
  const revoked = !token || (config && await revokeProviderSession(config, token));
  return apiError(revoked ? 204 : 502);
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  if (showcaseEnabled()) return apiError(404);
  const result = await validateHostedSession();
  if (result.status !== "active") return apiError(result.status === "signed-out" ? 401 : 503);
  const { config, token, user } = result.identity;
  if (!deviceSignOutBudget(user.id)) return apiError(429);
  return apiError(await revokeProviderSession(config, token, "others") ? 204 : 502);
}
