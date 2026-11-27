import { cookies } from "next/headers";
import { z } from "zod";
import { sessionCookie, sessionCookieOptions, showcaseEnabled, showcaseStaffCookie } from "@/lib/services/hosted-supabase";
import { apiError, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";

const requestRole = z.object({ role: z.enum(["rider", "reviewer", "admin"]) }).strict();

// The cookie opens synthetic workspaces only. Hosted APIs always require Supabase.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  if (!showcaseEnabled()) return apiError(404);
  try {
    const body = requestRole.safeParse(await readJson(request, 128));
    if (!body.success) return apiError(400);
    const jar = await cookies();
    jar.set(sessionCookie, "", { ...sessionCookieOptions, maxAge: 0 });
    if (body.data.role !== "rider") {
      jar.set(showcaseStaffCookie, "active", { ...sessionCookieOptions, maxAge: 8 * 60 * 60 });
    }
    return apiError(204);
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 500); }
}
