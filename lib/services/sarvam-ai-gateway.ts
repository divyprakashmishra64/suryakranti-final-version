import type { AssistantLanguage } from "./surya-intents";

export function sarvamConfigured() {
  return Boolean(process.env.SARVAM_API_KEY?.trim());
}

const codeFor = (language: AssistantLanguage) => language === "hi" ? "hi-IN" : "en-IN";

// Server-side Sarvam provider for the Vercel AI SDK, kept behind the route.
// The no-key browser path does not load these dependencies or send prompts here.
export const sarvamAiGateway = {
  async reply(prompt: string, language: AssistantLanguage, localReply: string, signal: AbortSignal) {
    const [{ generateText }, { sarvam }] = await Promise.all([import("ai"), import("sarvam-ai-sdk")]);
    const { text } = await generateText({
      model: sarvam("sarvam-105b"),
      system: `You are Surya Sahayak, a transit app guide. Respond briefly in ${language === "hi" ? "Hindi with natural Hinglish" : "English"}.
Use only the application guidance below. Do not claim live arrivals, real bookings or payment confirmation.
Guidance: ${localReply}`,
      prompt,
      maxOutputTokens: 256,
      maxRetries: 0,
      abortSignal: signal,
    });
    return text.trim().slice(0, 800);
  },
  async transcribe(audio: Uint8Array, language: AssistantLanguage, signal: AbortSignal) {
    const [{ experimental_transcribe }, { sarvam }] = await Promise.all([import("ai"), import("sarvam-ai-sdk")]);
    const { text } = await experimental_transcribe({
      model: sarvam.transcription("saaras:v4", codeFor(language)),
      audio,
      maxRetries: 0,
      abortSignal: signal,
    });
    return text.trim().slice(0, 500);
  },
  async speak(text: string, language: AssistantLanguage, signal: AbortSignal) {
    const [{ experimental_generateSpeech }, { sarvam }] = await Promise.all([import("ai"), import("sarvam-ai-sdk")]);
    const { audio } = await experimental_generateSpeech({
      model: sarvam.speech("bulbul:v4-flash", codeFor(language)),
      text,
      maxRetries: 0,
      abortSignal: signal,
    });
    return { base64: audio.base64, mediaType: audio.mediaType };
  },
};
