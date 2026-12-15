import { createHash } from "node:crypto";
import { z } from "zod";
import { signInEmail } from "@/lib/services/hosted-sign-in";
import { showcaseEnabled, supabaseConfig } from "@/lib/services/hosted-supabase";
import { apiError, minuteBudget, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";
import { sharedMinuteBudget } from "@/lib/services/shared-rate-limit";

const requestCode = z.object({ email: signInEmail }).strict();
const resetPassword = z.object({ email: signInEmail, code: z.string().regex(/^\d{6,10}$/), password: z.string().min(12).max(72)
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72) }).strict();
const recoveryGrant = z.object({ access_token: z.string().min(1).max(3500) });
const sendBudget = sharedMinuteBudget("recovery-send", 2, 30);
const verifyBudget = sharedMinuteBudget("recovery-verify", 5, 60);
const bodyBudget = minuteBudget(100, 100);

function configForRecovery() {
  return process.env.SURYAKRANTI_EMAIL_RECOVERY === "1" && !showcaseEnabled() ? supabaseConfig() : null;
}

function accountKey(address: string) {
  return createHash("sha256").update(address).digest("hex");
}

function authRequest(config: NonNullable<ReturnType<typeof supabaseConfig>>, endpoint: string, method: string,
  body?: object, token?: string) {
  return fetch(`${config.origin}/auth/v1/${endpoint}`, {
    method,
    headers: { apikey: config.key, ...(body && { "Content-Type": "application/json" }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
  });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const config = configForRecovery();
  if (!config) return apiError(503);
  if (!bodyBudget("recovery")) return apiError(429);
  try {
    const input = requestCode.safeParse(await readJson(request, 1024));
    if (!input.success) return apiError(400);
    const blocked = await sendBudget(accountKey(input.data.email));
    if (blocked) return apiError(blocked);
    const response = await authRequest(config, "recover", "POST", input.data);
    // Provider errors must not reveal whether the address is registered.
    return apiError(response.status >= 500 ? 502 : 204);
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 502); }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  const config = configForRecovery();
  if (!config) return apiError(503);
  if (!bodyBudget("recovery")) return apiError(429);
  try {
    const input = resetPassword.safeParse(await readJson(request, 1024));
    if (!input.success) return apiError(400);
    const { email, code, password } = input.data;
    const blocked = await verifyBudget(accountKey(email));
    if (blocked) return apiError(blocked);
    const verified = await authRequest(config, "verify", "POST", { email, token: code, type: "recovery" });
    if (!verified.ok) return apiError(verified.status >= 500 ? 502 : verified.status === 429 ? 429 : 401);
    const { access_token } = recoveryGrant.parse(await verified.json());
    try {
      const updated = await authRequest(config, "user", "PUT", { password }, access_token);
      return apiError(updated.ok ? 204 : updated.status >= 500 ? 502 : 422);
    } finally {
      // Never issue this grant to the browser. GoTrue invalidates the recovery session on logout.
      await authRequest(config, "logout?scope=local", "POST", undefined, access_token).catch(() => {});
    }
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 502); }
}
