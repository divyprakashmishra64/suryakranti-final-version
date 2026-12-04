import { rememberHostedSession } from "./index";
import type { Session } from "./types";

export type AuthIdentifier =
  | { method: "phone"; phone: string }
  | { method: "email"; email: string };

type Unavailable = "unavailable";

export type AuthRole = "rider" | "reviewer";

export async function commuterCode(identifier: AuthIdentifier, code?: string) {
  const response = await fetch("/api/session/code", {
    method: code === undefined ? "POST" : "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, ...(code !== undefined && { code }) }), signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 204 && code === undefined) return "sent";
  if (response.status === 401) return "invalid";
  if (response.status === 403) return "wrong-role";
  if (response.status === 429) return "limited";
  if (!response.ok) throw new Error("Code sign-in is unavailable");
  const session = await response.json() as Session;
  await rememberHostedSession(session);
  return session.needsProfile ? "profile" : "signed-in";
}

interface AuthGateway {
  signIn(identifier: AuthIdentifier, password: string, role: AuthRole): Promise<"signed-in" | "invalid" | "wrong-role" | Unavailable>;
  signInWithApple(): Promise<"signed-in" | "redirecting" | Unavailable>;
  requestPasswordReset(identifier: AuthIdentifier): Promise<"requested" | Unavailable>;
  resetPassword(email: string, code: string, password: string): Promise<"changed" | "invalid" | "retry" | "limited" | Unavailable>;
}

async function unavailable(): Promise<Unavailable> {
  return "unavailable";
}

export const authGateway: AuthGateway = {
  async signIn(identifier, password, role) {
    const response = await fetch("/api/session", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, password, role }),
    });
    if (response.status === 503) return "unavailable";
    if (response.status === 401) return "invalid";
    if (response.status === 403) return "wrong-role";
    if (!response.ok) throw new Error("Sign in unavailable");
    const session = await response.json() as Session;
    await rememberHostedSession(session);
    return "signed-in";
  },
  signInWithApple: unavailable,
  async requestPasswordReset(identifier) {
    if (identifier.method !== "email") return "unavailable";
    const response = await fetch("/api/session/recovery", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: identifier.email }),
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 503) return "unavailable";
    if (!response.ok) throw new Error("Recovery request failed");
    return "requested";
  },
  async resetPassword(email, code, password) {
    const response = await fetch("/api/session/recovery", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, code, password }),
      signal: AbortSignal.timeout(20000),
    });
    if (response.ok) return "changed";
    if (response.status === 401) return "invalid";
    if (response.status === 422) return "retry";
    if (response.status === 429) return "limited";
    if (response.status === 503) return "unavailable";
    throw new Error("Password reset failed");
  },
};
