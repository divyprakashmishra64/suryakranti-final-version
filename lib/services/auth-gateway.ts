export type AuthIdentifier =
  | { method: "phone"; phone: string }
  | { method: "email"; email: string };

type Unavailable = "unavailable";

interface AuthGateway {
  signIn(identifier: AuthIdentifier, password: string): Promise<"signed-in" | Unavailable>;
  signInWithApple(): Promise<"signed-in" | "redirecting" | Unavailable>;
  requestPasswordReset(identifier: AuthIdentifier): Promise<"requested" | Unavailable>;
}

async function unavailable(): Promise<Unavailable> {
  return "unavailable";
}

// Replace these adapters with calls to the auth backend. Session creation,
// credential verification, and database access belong on the server.
export const authGateway: AuthGateway = {
  signIn: unavailable,
  signInWithApple: unavailable,
  requestPasswordReset: unavailable,
};
