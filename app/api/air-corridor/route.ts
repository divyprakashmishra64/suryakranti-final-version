import { airJourney, airJourneyInput, corridorObservation } from "@/lib/services/air-corridor";
import { apiError, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";

const privateResponse = { headers: { "Cache-Control": "no-store" } };

export async function GET() {
  const endpoint = process.env.SURYAKRANTI_CORRIDOR_FEED_URL;
  if (endpoint) {
    try {
      const url = new URL(endpoint);
      if (url.protocol === "https:" && !url.username && !url.password) {
        const response = await fetch(url, { next: { revalidate: 60 }, redirect: "error", signal: AbortSignal.timeout(2500) });
        if (response.ok) {
          const data = corridorObservation.parse(await readJson(response, 2048));
          const age = Date.now() - Date.parse(data.observedAt);
          if (age >= -60_000 && age < 900_000) return Response.json(data, privateResponse);
        }
      }
    } catch { /* The airport journey and static station guidance remain available. */ }
  }
  return Response.json(null, privateResponse);
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  try {
    const input = airJourneyInput.safeParse(await readJson(request, 1024));
    if (!input.success) return apiError(400);
    return Response.json(airJourney(input.data), privateResponse);
  } catch (error) { return apiError(error instanceof RequestBodyError ? error.status : 500); }
}
