import type { MapPoint } from "./map-gateway";

export type StreetRoute = { points: MapPoint[]; meters: number; seconds: number; steps: { text: string; meters: number; seconds: number }[] };
export const publicRouteEndpoint = "https://router.project-osrm.org/route/v1/driving";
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

export async function requestStreetRoute(pair: string, signal: AbortSignal): Promise<StreetRoute> {
  const response = await fetch(`${publicRouteEndpoint}/${pair}?overview=full&geometries=geojson&steps=true&alternatives=false`, { signal });
  if (!response.ok) throw new Error("Directions unavailable");
  const payload: { code: string; routes?: ProviderRoute[] } = await response.json();
  const route = payload.routes?.[0];
  if (payload.code !== "Ok" || !route || route.geometry.coordinates.length < 2) throw new Error("Route unavailable");
  return {
    points: route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
    meters: route.distance,
    seconds: route.duration,
    steps: route.legs.flatMap(({ steps }) => steps.map(({ name, distance, duration, maneuver }) => ({
      text: `${nameFor(maneuver.type, maneuver.modifier)}${maneuver.exit ? ` and take exit ${maneuver.exit}` : ""}${name ? ` on ${name}` : ""}`,
      meters: distance, seconds: duration,
    }))),
  };
}
