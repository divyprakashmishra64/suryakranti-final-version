import { cookies } from "next/headers";
import { z } from "zod";
import type { Session } from "./types";

export const sessionCookie = "suryakranti-session";
export const supabaseUser = z.object({
  id: z.uuid(),
  app_metadata: z.object({ suryakranti_role: z.string().optional() }).optional(),
  user_metadata: z.object({ full_name: z.string().max(100).optional() }).optional(),
});

export function supabaseConfig() {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !key) return null;
  try {
    const url = new URL(base);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return { origin: url.origin, key };
  } catch { return null; }
}

export function localIdentity(user: z.infer<typeof supabaseUser>, expiresAt: number): Session {
  const role = user.app_metadata?.suryakranti_role;
  return {
    id: user.id, name: user.user_metadata?.full_name?.trim() || (role === "executor" ? "Station executor" : "Commuter"),
    role: role === "executor" ? "reviewer" : "rider", startedAt: new Date().toISOString(),
    expiresAt: new Date(expiresAt).toISOString(), source: "hosted",
  };
}

export async function hostedIdentity() {
  const config = supabaseConfig();
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!config || !token) return null;
  try {
    const response = await fetch(config.origin + "/auth/v1/user", {
      headers: { apikey: config.key, Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(3500), cache: "no-store", redirect: "error",
    });
    if (!response.ok) return null;
    const user = supabaseUser.parse(await response.json());
    return { config, token, user, executor: user.app_metadata?.suryakranti_role === "executor" };
  } catch { return null; }
}

export function sameOrigin(request: Request) {
  // Next's request URL can normalize loopback to localhost. The Host header
  // preserves the authority the browser used to access the app.
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  return request.headers.get("origin") === `${url.protocol}//${host}`;
}
