import { z } from "zod";
import { hostedLeaderboard, leaderboardUpdate } from "@/lib/services/leaderboard-contract";
import { showcaseEnabled, validateHostedSession } from "@/lib/services/hosted-supabase";
import { apiError, minuteBudget, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";

type Identity = Extract<Awaited<ReturnType<typeof validateHostedSession>>, { status: "active" }>["identity"];
const writes = minuteBudget(30, 300);

async function leaderboardRpc(identity: Identity, name: string, body: object) {
  const response = await fetch(`${identity.config.origin}/rest/v1/rpc/${name}`, {
    method: "POST", headers: { apikey: identity.config.key, Authorization: `Bearer ${identity.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Leaderboard database is unavailable");
  return readJson(response, 48_000);
}

async function readLeaderboard(identity: Identity) {
  const leaderboard = hostedLeaderboard.parse(await leaderboardRpc(identity, "suryakranti_leaderboard", {}));
  return Response.json(leaderboard, { headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  if (showcaseEnabled()) return apiError(503);
  const auth = await validateHostedSession();
  if (auth.status !== "active") return apiError(auth.status === "signed-out" ? 401 : 503);
  if (auth.identity.executor) return apiError(403);
  try { return await readLeaderboard(auth.identity); }
  catch { return apiError(503); }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  if (showcaseEnabled()) return apiError(503);
  const auth = await validateHostedSession();
  if (auth.status !== "active") return apiError(auth.status === "signed-out" ? 401 : 503);
  if (auth.identity.executor) return apiError(403);
  if (!writes(auth.identity.user.id)) return apiError(429);
  try {
    const parsed = leaderboardUpdate.safeParse(await readJson(request, 1024));
    if (!parsed.success) return apiError(400);
    const update = parsed.data;
    const accepted = z.boolean().parse(await leaderboardRpc(auth.identity, "suryakranti_leaderboard_update", {
      operation: update.operation,
      nickname: "nickname" in update ? update.nickname : null,
      target: "target" in update ? update.target : null,
      enabled: "enabled" in update ? update.enabled : null,
    }));
    if (!accepted) return apiError(422);
    return await readLeaderboard(auth.identity);
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 503); }
}
