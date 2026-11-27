import { sarvamAiGateway, sarvamConfigured } from "@/lib/services/sarvam-ai-gateway";
import { isAssistantLanguage, localSuryaReply, type SuryaExchange } from "@/lib/services/surya-intents";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const json = (body: object, status = 200) => Response.json(body, { status, headers });
let minute = 0;
let requests = 0;

function reserveRequest() {
  const now = Math.floor(Date.now() / 60_000);
  if (now !== minute) {
    minute = now;
    requests = 0;
  }
  if (requests >= 30) return false;
  requests++;
  return true;
}

async function readBytes(request: Request, limit: number) {
  if (Number(request.headers.get("content-length")) > limit || !request.body) throw new Error("Invalid body");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error("Body too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export function GET() {
  return json({ configured: sarvamConfigured() });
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
  const url = new URL(request.url);
  // Next can normalize the URL to its listener address. Host is the browser-facing authority.
  const host = request.headers.get("host") ?? url.host;
  const forwardedScheme = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const scheme = forwardedScheme === "https" || forwardedScheme === "http" ? `${forwardedScheme}:` : url.protocol;
  if (request.headers.get("origin") !== `${scheme}//${host}`) return json({ mode: "local" }, 403);
  if (!sarvamConfigured()) return json({ mode: "local" }, 503);

  const action = url.searchParams.get("action");
  const requestedLanguage = url.searchParams.get("lang");
  const language = isAssistantLanguage(requestedLanguage) ? requestedLanguage : "en";
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]);
  try {
    if (action === "stt") {
      if (!request.headers.get("content-type")?.startsWith("audio/")) return json({ mode: "local" }, 400);
      const audio = await readBytes(request, 1_200_000);
      if (!audio.length) return json({ mode: "local" }, 400);
      if (!reserveRequest()) return json({ mode: "local" }, 429);
      return json({ text: await sarvamAiGateway.transcribe(audio, language, signal) });
    }
    if (action !== "chat" && action !== "tts") return json({ mode: "local" }, 400);
    const body = new TextDecoder().decode(await readBytes(request, action === "chat" ? 18_000 : 3_400)).trim();
    const isJson = request.headers.get("content-type")?.startsWith("application/json") === true;
    let input;
    try { input = chatInput(body, action === "chat" && isJson); }
    catch { return json({ mode: "local" }, 400); }
    const { prompt: text, history } = input;
    if (!text || text.length > (action === "chat" ? 500 : 800)) return json({ mode: "local" }, 400);
    if (!reserveRequest()) return json({ mode: "local" }, 429);
    if (action === "tts") return json(await sarvamAiGateway.speak(text, language, signal));
    const local = localSuryaReply(text, language, history.at(-1)?.question);
    return json({ text: (await sarvamAiGateway.reply(text, language, local.text, signal, history)) || local.text });
  } catch {
    return json({ mode: "local" }, 502);
  }
}
