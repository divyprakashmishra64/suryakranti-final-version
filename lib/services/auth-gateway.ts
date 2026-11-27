import { editSample } from "./store";
import type { Session } from "./types";

export type AuthIdentifier =
  | { method: "phone"; phone: string }
  | { method: "email"; email: string };

type Unavailable = "unavailable";

export type AuthRole = "rider" | "reviewer";

interface AuthGateway {
  signIn(identifier: AuthIdentifier, password: string, role: AuthRole): Promise<"signed-in" | "invalid" | "wrong-role" | Unavailable>;
  signInWithApple(): Promise<"signed-in" | "redirecting" | Unavailable>;
  requestPasswordReset(identifier: AuthIdentifier): Promise<"requested" | Unavailable>;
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
    await editSample((state) => {
      const scope = role === "rider" ? "rider" : "staff";
      state.sessions[scope] = session;
      state.latestScope = scope;
    });
    return "signed-in";
  },
  signInWithApple: unavailable,
  requestPasswordReset: unavailable,
};
