import { sarvamAiGateway, sarvamConfigured } from "@/lib/services/sarvam-ai-gateway";
import { isAssistantLanguage, localSuryaReply, type SuryaExchange } from "@/lib/services/surya-intents";
import { hostedIdentity } from "@/lib/services/hosted-supabase";
import { readBytes, RequestBodyError, sameOrigin } from "@/lib/services/server-request";
import { sharedMinuteBudget } from "@/lib/services/shared-rate-limit";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const json = (body: object, status = 200) => Response.json(body, {
  status, headers: { ...headers, ...(status === 429 ? { "Retry-After": "60" } : {}) },
});
const cloudBudget = sharedMinuteBudget("voice-cloud", 8, 30);

export async function GET() {
  return json({ configured: sarvamConfigured() && Boolean(await hostedIdentity()) });
}

function chatInput(body: string, isJson: boolean): { prompt: string; history: SuryaExchange[] } {
  if (!isJson) return { prompt: body, history: [] };
  const input: unknown = JSON.parse(body);
  if (!input || typeof input !== "object" || !("prompt" in input) || typeof input.prompt !== "string"
    || !("history" in input) || !Array.isArray(input.history) || input.history.length > 3) {
    throw new Error("Invalid conversation");
  }
  const history = input.history.map((turn: unknown) => {
    if (!turn || typeof turn !== "object" || !("question" in turn) || !("reply" in turn)
      || typeof turn.question !== "string" || typeof turn.reply !== "string"
      || turn.question.length > 500 || turn.reply.length > 800) throw new Error("Invalid exchange");
    return { question: turn.question, reply: turn.reply };
  });
  return { prompt: input.prompt.trim(), history };
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ mode: "local" }, 403);
  if (!sarvamConfigured()) return json({ mode: "local" }, 503);
  const identity = await hostedIdentity();
  if (!identity) return json({ mode: "local" }, 401);

  const url = new URL(request.url);
  const action = url.searchParams.get("action");
  if (action !== "chat" && action !== "stt" && action !== "tts") return json({ mode: "local" }, 400);
  const blocked = await cloudBudget(identity.user.id);
  if (blocked) return json({ mode: "local" }, blocked);
  const requestedLanguage = url.searchParams.get("lang");
  const language = isAssistantLanguage(requestedLanguage) ? requestedLanguage : "en";
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]);
  try {
    if (action === "stt") {
      if (!request.headers.get("content-type")?.startsWith("audio/")) return json({ mode: "local" }, 400);
      const audio = await readBytes(request, 1_200_000);
      if (!audio.length) return json({ mode: "local" }, 400);
      return json({ text: await sarvamAiGateway.transcribe(audio, language, signal) });
    }
    const body = new TextDecoder().decode(await readBytes(request, action === "chat" ? 18_000 : 3_400)).trim();
    const isJson = request.headers.get("content-type")?.startsWith("application/json") === true;
    let input;
    try { input = chatInput(body, action === "chat" && isJson); }
    catch { return json({ mode: "local" }, 400); }
    const { prompt: text, history } = input;
    if (!text || text.length > (action === "chat" ? 500 : 800)) return json({ mode: "local" }, 400);
    if (action === "tts") return json(await sarvamAiGateway.speak(text, language, signal));
    const local = localSuryaReply(text, language, history.at(-1)?.question);
    return json({ text: (await sarvamAiGateway.reply(text, language, local.text, signal, history)) || local.text });
  } catch (error) {
    return json({ mode: "local" }, error instanceof RequestBodyError ? error.status : 502);
  }
}
