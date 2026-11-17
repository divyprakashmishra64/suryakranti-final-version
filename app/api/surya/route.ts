import { sarvamAiGateway, sarvamConfigured } from "@/lib/services/sarvam-ai-gateway";
import { localSuryaReply, type AssistantLanguage } from "@/lib/services/surya-intents";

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

export async function POST(request: Request) {
  if (!sarvamConfigured()) return json({ mode: "local" }, 503);
  const url = new URL(request.url);
  if (request.headers.get("origin") !== url.origin) return json({ mode: "local" }, 403);

  const action = url.searchParams.get("action");
  const language: AssistantLanguage = url.searchParams.get("lang") === "hi" ? "hi" : "en";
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
    const text = new TextDecoder().decode(await readBytes(request, 3_400)).trim();
    if (!text || text.length > 800) return json({ mode: "local" }, 400);
    if (!reserveRequest()) return json({ mode: "local" }, 429);
    if (action === "tts") return json(await sarvamAiGateway.speak(text, language, signal));
    const local = localSuryaReply(text, language);
    return json({ text: (await sarvamAiGateway.reply(text, language, local.text, signal)) || local.text });
  } catch {
    return json({ mode: "local" }, 502);
  }
}
