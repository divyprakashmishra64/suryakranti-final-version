import { showcaseEnabled, supabaseConfig } from "@/lib/services/hosted-supabase";
import { sharedRateLimitHealthy } from "@/lib/services/shared-rate-limit";

export const dynamic = "force-dynamic";

function health(status: "ok" | "unavailable", code = 200) {
  return Response.json({ status }, { status: code, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("check") !== "readiness" || showcaseEnabled()) return health("ok");

  const config = supabaseConfig();
  if (config) {
    try {
      const [response, limiterReady] = await Promise.all([
        fetch(new URL("/auth/v1/health", config.origin), {
          headers: { apikey: config.key },
          next: { revalidate: 15 }, redirect: "error", signal: AbortSignal.timeout(2500),
        }),
        sharedRateLimitHealthy(),
      ]);
      if (response.ok && limiterReady) return health("ok");
    } catch { /* Monitoring receives a 503 when hosted authentication is unreachable. */ }
  }
  return health("unavailable", 503);
}
