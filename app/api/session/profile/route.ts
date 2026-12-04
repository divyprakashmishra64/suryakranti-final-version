import { commuterProfileInput } from "@/lib/services/commuter-profile";
import { hostedSessionDates, localIdentity, recentCommuterOtp, showcaseEnabled, supabaseUser, validateHostedSession } from "@/lib/services/hosted-supabase";
import { apiError, minuteBudget, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";

const writes = minuteBudget(6, 120);

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  if (showcaseEnabled()) return apiError(503);
  const auth = await validateHostedSession();
  if (auth.status !== "active") return apiError(auth.status === "signed-out" ? 401 : 503);
  const { config, executor, token, user } = auth.identity;
  if (executor) return apiError(403);
  const dates = hostedSessionDates(token);
  if (!dates) return apiError(401);
  if (!writes(user.id)) return apiError(429);

  try {
    const parsed = commuterProfileInput.safeParse(await readJson(request, 2048));
    if (!parsed.success) return apiError(400);
    const { name, homeStation, password } = parsed.data;
    const current = localIdentity(user, dates.expiresAt, dates.startedAt);
    if (!current.needsProfile) return apiError(409);
    if (password && !recentCommuterOtp(token)) return apiError(403);

    const response = await fetch(`${config.origin}/auth/v1/user`, {
      method: "PUT", headers: { apikey: config.key, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ data: { full_name: name, suryakranti_home_station: homeStation ?? null }, ...(password && { password }) }),
      signal: AbortSignal.timeout(6000), cache: "no-store", redirect: "error",
    });
    if (!response.ok) return apiError(response.status === 429 ? 429 : response.status >= 500 ? 502 : 422);
    const updated = supabaseUser.parse(await readJson(response, 24_000));
    if (updated.id !== user.id) return apiError(502);
    const session = localIdentity(updated, dates.expiresAt, dates.startedAt);
    if (session.needsProfile) return apiError(502);
    return Response.json(session, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 502); }
}
