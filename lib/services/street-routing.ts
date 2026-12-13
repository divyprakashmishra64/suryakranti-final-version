import type { MapPoint } from "./map-gateway";
import { readJson } from "./server-request";

export type StreetMode = "drive" | "walk" | "cycle";
export type StreetRoute = {
  points: MapPoint[];
  meters: number;
  seconds: number;
  mode?: StreetMode;
  community?: boolean;
  steps: {
    text: string; meters: number; seconds: number;
    maneuver?: string; modifier?: string; exit?: number; road?: string;
  }[];
};
const communityRoutes = {
  drive: "https://router.project-osrm.org/route/v1/driving",
  walk: "https://routing.openstreetmap.de/routed-foot/route/v1/foot",
  cycle: "https://routing.openstreetmap.de/routed-bike/route/v1/bike",
};
const configuredRoutes = {
  drive: () => process.env.SURYAKRANTI_OSRM_DRIVING_URL,
  walk: () => process.env.SURYAKRANTI_OSRM_WALKING_URL,
  cycle: () => process.env.SURYAKRANTI_OSRM_CYCLING_URL,
};
let lastCommunityRequest = -Infinity;
const nameFor = (type: string, modifier?: string) => {
  if (type === "depart") return "Start";
  if (type === "arrive") return "Arrive";
  if (type === "roundabout" || type === "rotary") return "Enter the roundabout";
  if (type.startsWith("exit")) return "Exit";
  if (type === "turn" || type === "end of road") return modifier === "uturn" ? "Make a U-turn" : `Turn ${modifier ?? ""}`.trim();
  return `Continue${modifier && modifier !== "straight" ? ` ${modifier}` : ""}`;
};

type ProviderRoute = {
  distance: number; duration: number; geometry: { coordinates: [number, number][] };
  legs: { steps: { name: string; distance: number; duration: number; maneuver: { type: string; modifier?: string; exit?: number } }[] }[];
};

export async function requestProviderRoute(pair: string, signal: AbortSignal, mode: StreetMode): Promise<StreetRoute | undefined> {
  const configured = configuredRoutes[mode]();
  const endpoint = new URL(configured || communityRoutes[mode]);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error("Invalid routing endpoint");
  }
  endpoint.pathname = `${endpoint.pathname.replace(/\/$/, "")}/${pair}`;
  endpoint.search = "overview=full&geometries=geojson&steps=true&alternatives=false&generate_hints=false";
  if (!configured) {
    const now = performance.now();
    if (now - lastCommunityRequest < 1000) return undefined;
    lastCommunityRequest = now;
  }
  const response = await fetch(endpoint, { signal, cache: "no-store", redirect: "error",
    headers: { Accept: "application/json", "User-Agent": "Suryakranti/0.1 (Lucknow journey planning)" } });
  if (!response.ok) throw new Error("Directions unavailable");
  const payload = await readJson(response, 1_500_000) as { code: string; routes?: ProviderRoute[] };
  const route = payload.routes?.[0];
  if (payload.code !== "Ok" || !route || route.geometry.coordinates.length < 2) throw new Error("Route unavailable");
  return {
    points: route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
    meters: route.distance,
    seconds: route.duration,
    mode,
    community: !configured,
    steps: route.legs.flatMap(({ steps }) => steps.map(({ name, distance, duration, maneuver }) => ({
      text: `${nameFor(maneuver.type, maneuver.modifier)}${maneuver.exit ? ` and take exit ${maneuver.exit}` : ""}${name ? ` on ${name}` : ""}`,
      meters: distance, seconds: duration, maneuver: maneuver.type, modifier: maneuver.modifier, exit: maneuver.exit, road: name,
    }))),
  };
}
