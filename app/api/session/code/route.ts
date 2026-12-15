import { createHash } from "node:crypto";
import { z } from "zod";
import { authProviderPost, contactFor, signInIdentifier, startHostedSession } from "@/lib/services/hosted-sign-in";
import { commuterCodeMethods, supabaseConfig } from "@/lib/services/hosted-supabase";
import { apiError, minuteBudget, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";
import { sharedMinuteBudget } from "@/lib/services/shared-rate-limit";

const sendInput = z.object({ identifier: signInIdentifier }).strict();
const verifyInput = sendInput.extend({ code: z.string().regex(/^\d{6,10}$/) });
const sendBudget = sharedMinuteBudget("otp-send", 2, 30);
const verifyBudget = sharedMinuteBudget("otp-verify", 5, 100);
const requestBudget = minuteBudget(150, 150);

async function submit(request: Request, verify: boolean) {
  if (!sameOrigin(request)) return apiError(403);
  const config = supabaseConfig();
  const methods = commuterCodeMethods();
  if (!config || (!methods.phone && !methods.email)) return apiError(503);
  if (!requestBudget("code")) return apiError(429);
  try {
    const body = await readJson(request, 1024);
    const parsed = (verify ? verifyInput : sendInput).safeParse(body);
    if (!parsed.success) return apiError(400);
    const { identifier } = parsed.data;
    if (!methods[identifier.method]) return apiError(503);
    const contact = contactFor(identifier);
    const key = createHash("sha256").update(JSON.stringify(contact)).digest("hex");
    const blocked = await (verify ? verifyBudget : sendBudget)(key);
    if (blocked) return apiError(blocked);

    if ("code" in parsed.data) {
      const response = await authProviderPost(config, "verify", {
        ...contact, token: parsed.data.code, type: identifier.method === "phone" ? "sms" : "email",
      });
      return await startHostedSession(config, response, "rider");
    }

    const allowSignup = process.env.SURYAKRANTI_COMMUTER_SIGNUP === "1";
    const response = await authProviderPost(config, "otp", { ...contact, create_user: allowSignup });
    if (response.ok) return apiError(204);
    if (response.status === 429) return apiError(429);
    const failure = z.object({ error_code: z.string() }).safeParse(await readJson(response, 4096).catch(() => null));
    // Keep account lookup private when registration is closed. Other failures must never look like a sent code.
    if (!allowSignup && failure.success && ["user_not_found", "signup_disabled", "otp_disabled"].includes(failure.data.error_code)) return apiError(204);
    return apiError(502);
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 502); }
}

export async function POST(request: Request) { return submit(request, false); }
export async function PATCH(request: Request) { return submit(request, true); }
