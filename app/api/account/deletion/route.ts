import { z } from "zod";
import { submitDeletionRequest } from "@/lib/services/account-deletion";
import { showcaseEnabled, validateHostedSession } from "@/lib/services/hosted-supabase";
import { apiError, minuteBudget, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";

const confirmation = z.object({ confirm: z.literal(true) }).strict();
const submissions = minuteBudget(4, 120);

export async function POST(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  if (showcaseEnabled()) return apiError(404);
  const auth = await validateHostedSession();
  if (auth.status !== "active") return apiError(auth.status === "signed-out" ? 401 : 503);
  if (!submissions(auth.identity.user.id)) return apiError(429);

  try {
    if (!confirmation.safeParse(await readJson(request, 256)).success) return apiError(400);
    const receipt = await submitDeletionRequest(auth.identity);
    return Response.json(receipt, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 503); }
}
