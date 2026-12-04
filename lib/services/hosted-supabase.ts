import { cookies } from "next/headers";
import { z } from "zod";
import { readJson } from "./server-request";
import { commuterName, profileStation } from "./commuter-profile";
import type { Session } from "./types";

export const sessionCookie = "suryakranti-session";
export const showcaseStaffCookie = "suryakranti-showcase-staff";
export const sessionCookieOptions = {
  httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
} as const;

export function showcaseEnabled() {
  const mode = process.env.SURYAKRANTI_MODE;
  if (mode) return mode === "showcase";
  return !process.env.SUPABASE_URL && !process.env.SUPABASE_PUBLISHABLE_KEY
    && !process.env.NEXT_PUBLIC_SUPABASE_URL && !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    && !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}

export function commuterCodeMethods() {
  return {
    phone: !showcaseEnabled() && process.env.SURYAKRANTI_PHONE_OTP === "1",
    email: !showcaseEnabled() && process.env.SURYAKRANTI_EMAIL_OTP === "1",
  };
}

export async function hasShowcaseStaffSession() {
  return showcaseEnabled() && (await cookies()).get(showcaseStaffCookie)?.value === "active";
}

export const supabaseUser = z.object({
  id: z.uuid(),
  app_metadata: z.object({ suryakranti_role: z.string().optional() }).optional(),
  user_metadata: z.object({
    full_name: z.string().max(100).optional().catch(undefined),
    suryakranti_home_station: profileStation.optional().catch(undefined),
  }).optional().catch(undefined),
});

export function supabaseConfig() {
  // Server-only settings are resolved at startup. Retain the old public names for existing deployments.
  const base = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!base || !key) return null;
  try {
    const url = new URL(base);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return { origin: url.origin, key };
  } catch { return null; }
}

type Config = NonNullable<ReturnType<typeof supabaseConfig>>;
const accountRole = z.enum(["rider", "executor"]).nullable();

export function localIdentity(user: z.infer<typeof supabaseUser>, expiresAt: number, startedAt = Date.now()): Session {
  const role = user.app_metadata?.suryakranti_role;
  const name = user.user_metadata?.full_name?.trim();
  return {
    id: user.id, name: name || (role === "executor" ? "Station executor" : "Commuter"),
    role: role === "executor" ? "reviewer" : "rider", startedAt: new Date(startedAt).toISOString(),
    expiresAt: new Date(expiresAt).toISOString(), source: "hosted",
    ...(role !== "executor" && !commuterName.safeParse(name).success && { needsProfile: true }),
    ...(role !== "executor" && user.user_metadata?.suryakranti_home_station && { homeStation: user.user_metadata.suryakranti_home_station }),
  };
}

const jwtDates = z.object({
  iat: z.number().int().min(0).max(4_102_444_800), exp: z.number().int().min(0).max(4_102_444_800),
});

const otpMethods = z.object({ amr: z.array(z.object({ method: z.string(), timestamp: z.number().int() })) });

// Call only after the provider has validated the bearer token for the current rider.
export function recentCommuterOtp(token: string) {
  try {
    const [, payload] = token.split(".");
    const { amr } = otpMethods.parse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    const now = Math.floor(Date.now() / 1000);
    return amr.some(({ method, timestamp }) => method === "otp" && now - timestamp >= 0 && now - timestamp <= 600);
  } catch { return false; }
}

// Supabase authenticates this token before its timestamps are used for the browser session.
export function hostedSessionDates(token: string) {
  try {
    const [, payload] = token.split(".");
    const dates = jwtDates.parse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    const expiresAt = dates.exp * 1000;
    return expiresAt > Date.now() && dates.exp > dates.iat ? { expiresAt, startedAt: dates.iat * 1000 } : null;
  } catch { return null; }
}

function requestConfig(config: Config, token: string) {
  return {
    headers: { apikey: config.key, Authorization: "Bearer " + token },
    signal: AbortSignal.timeout(3500), cache: "no-store" as const, redirect: "error" as const,
  };
}

export async function currentAccountRole(config: Config, token: string) {
  const response = await fetch(config.origin + "/rest/v1/rpc/suryakranti_session_role", requestConfig(config, token));
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("Account database is unavailable");
  return accountRole.parse(await readJson(response, 128));
}

export async function validateHostedSession() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return { status: "signed-out" } as const;
  const config = supabaseConfig();
  if (!config) return { status: "unavailable" } as const;
  try {
    const [response, role] = await Promise.all([
      fetch(config.origin + "/auth/v1/user", requestConfig(config, token)),
      currentAccountRole(config, token),
    ]);
    if (!role || response.status === 401 || response.status === 403) return { status: "signed-out" } as const;
    if (!response.ok) return { status: "unavailable" } as const;
    const user = supabaseUser.parse(await readJson(response, 24_000));
    const executor = user.app_metadata?.suryakranti_role === "executor";
    if ((role === "executor") !== executor) return { status: "signed-out" } as const;
    return { status: "active", identity: { config, token, user, executor } } as const;
  } catch { return { status: "unavailable" } as const; }
}

export async function hostedIdentity() {
  if (showcaseEnabled()) return null;
  const result = await validateHostedSession();
  return result.status === "active" ? result.identity : null;
}
