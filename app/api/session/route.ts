import { cookies } from "next/headers";
import { z } from "zod";
import { localIdentity, sameOrigin, sessionCookie, supabaseConfig, supabaseUser } from "@/lib/services/hosted-supabase";

const credentials = z.object({
  role: z.enum(["rider", "reviewer"]),
  identifier: z.discriminatedUnion("method", [
    z.object({ method: z.literal("phone"), phone: z.string().regex(/^\+91\d{10}$/) }),
    z.object({ method: z.literal("email"), email: z.email().max(254) }),
  ]),
  password: z.string().min(1).max(256),
});
const grant = z.object({ access_token: z.string().min(1).max(3500), expires_in: z.number().int().positive().max(86_400), user: supabaseUser });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const config = supabaseConfig();
  if (!config) return new Response(null, { status: 503 });
  const parsed = credentials.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { identifier, password, role } = parsed.data;

  try {
    const response = await fetch(config.origin + "/auth/v1/token?grant_type=password", {
      method: "POST", headers: { apikey: config.key, "Content-Type": "application/json" },
      body: JSON.stringify(identifier.method === "email" ? { email: identifier.email, password } : { phone: identifier.phone, password }),
      signal: AbortSignal.timeout(6000), cache: "no-store", redirect: "error",
    });
    if (!response.ok) return new Response(null, { status: response.status >= 500 ? 502 : response.status === 429 ? 429 : 401 });
    const result = grant.parse(await response.json());
    const session = localIdentity(result.user, Date.now() + result.expires_in * 1000);
    if (session.role !== role) return new Response(null, { status: 403 });
    (await cookies()).set(sessionCookie, result.access_token, {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: result.expires_in,
    });
    return Response.json(session, { headers: { "Cache-Control": "no-store" } });
  } catch { return new Response(null, { status: 502 }); }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  (await cookies()).delete(sessionCookie);
  return new Response(null, { status: 204 });
}
