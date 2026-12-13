import { z } from "zod";
import { distanceMeters } from "@/lib/services/map-gateway";
import { apiError, readJson, RequestBodyError, sameOrigin } from "@/lib/services/server-request";
import { requestProviderRoute } from "@/lib/services/street-routing";

const inputSchema = z.object({
  pair: z.string().regex(/^\d{2}\.\d{3,5},\d{2}\.\d{3,5};\d{2}\.\d{3,5},\d{2}\.\d{3,5}$/),
  mode: z.enum(["drive", "walk", "cycle"]),
});

export async function POST(request: Request) {
  if (!sameOrigin(request)) return apiError(403);
  try {
    const input = inputSchema.safeParse(await readJson(request, 256));
    if (!input.success) return apiError(400);
    const { pair, mode } = input.data;
    const points = pair.split(";").map((value) => {
      const [lng, lat] = value.split(",").map(Number);
      return { lat, lng };
    });
    if (points.some(({ lat, lng }) => lat < 26.1 || lat > 27.6 || lng < 80 || lng > 82) ||
        distanceMeters(points[0], points[1]) > 150_000) return apiError(400);
    const route = await requestProviderRoute(pair, AbortSignal.any([request.signal, AbortSignal.timeout(8000)]), mode);
    return route ? Response.json(route, { headers: { "Cache-Control": "no-store" } }) : apiError(429);
  } catch (error) {
    return apiError(error instanceof RequestBodyError ? error.status : 502);
  }
}
