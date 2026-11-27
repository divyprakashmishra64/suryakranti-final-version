import type { MapPoint } from "./map-gateway";

export const mapplsToken = process.env.NEXT_PUBLIC_MAPPLS_ACCESS_TOKEN?.trim();

// These are provider-issued pins when supplied by the deployment. A coordinate
// or a six-character example cannot be used to infer a Mappls eLoc.
function configuredPins(): ReadonlyMap<string, string> {
  try {
    const value: unknown = JSON.parse(process.env.NEXT_PUBLIC_MAPPLS_ELOCS ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return new Map();
    return new Map(Object.entries(value).flatMap(([id, pin]) =>
      typeof pin === "string" && /^[A-Z0-9]{6}$/i.test(pin) ? [[id, pin.toUpperCase()]] : []));
  } catch { return new Map(); }
}

const pins = configuredPins();
export const mapplsEloc = (id: string) => pins.get(id);
const coordinate = ({ lat, lng }: MapPoint) => `${lat.toFixed(6)},${lng.toFixed(6)}`;

export function mapplsPlace(id: string, point: MapPoint) {
  const pin = mapplsEloc(id);
  return pin ? `https://mappls.com/${pin}` : `https://mappls.com/@${coordinate(point)}`;
}

export function mapplsDirections(id: string, point: MapPoint, name: string, origin?: MapPoint, walking = true) {
  const url = new URL(origin ? "https://mappls.com/direction" : "https://mappls.com/navigation");
  if (origin) {
    url.searchParams.set("places", `${coordinate(origin)};${mapplsEloc(id) ?? coordinate(point)}`);
  } else {
    url.searchParams.set("places", `${coordinate(point)},${name.replace(/[,;]/g, " ")}`);
    url.searchParams.set("isNav", "true");
    url.searchParams.set("mode", walking ? "walking" : "driving");
  }
  return url.href;
}

export function googleDirections(point: MapPoint, origin?: MapPoint, nearby = true) {
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("destination", coordinate(point));
  if (origin) url.searchParams.set("origin", coordinate(origin));
  if (nearby) url.searchParams.set("travelmode", "walking");
  return url.href;
}

type MapplsMap = {
  addListener(type: string, handler: () => void): void;
  setCenter(point: MapPoint): void;
  setZoom(zoom: number): void;
  remove(): void;
};
type MapplsMarker = { addListener(type: "click", handler: () => void): void };
type MapplsLineFeature = {
  type: "Feature";
  geometry: { type: "LineString"; coordinates: [number, number][] };
  properties: { stroke: string; "stroke-width": number; "stroke-opacity": number };
};
type MapplsSdk = {
  Map: new (id: string, options: { center: MapPoint; zoom: number }) => MapplsMap;
  Marker: new (options: { map: MapplsMap; position: MapPoint; html: string }) => MapplsMarker;
  addGeoJson: new (options: {
    map: MapplsMap; data: { type: "FeatureCollection"; features: MapplsLineFeature[] }; fitbounds: boolean; cType: number;
  }) => object;
  remove: new (options: { map: MapplsMap; layer: object }) => object;
};

let sdkRequest: Promise<MapplsSdk> | undefined;

export function loadMappls() {
  if (!mapplsToken) return Promise.reject(new Error("Mappls browser token is missing"));
  sdkRequest ??= new Promise<MapplsSdk>((resolve, reject) => {
    const script = document.createElement("script");
    const url = new URL("https://sdk.mappls.com/map/sdk/web");
    url.searchParams.set("v", "3.0");
    url.searchParams.set("access_token", mapplsToken);
    script.src = url.href;
    script.async = true;
    const timeout = window.setTimeout(fail, 10_000);

    function fail() {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error("Mappls SDK unavailable"));
    }
    script.addEventListener("error", fail, { once: true });
    script.addEventListener("load", () => {
      const sdk = (window as Window & { mappls?: MapplsSdk }).mappls;
      if (!sdk?.Map) { fail(); return; }
      window.clearTimeout(timeout);
      resolve(sdk);
    }, { once: true });
    document.head.append(script);
  }).catch((error) => {
    sdkRequest = undefined;
    throw error;
  });
  return sdkRequest;
}

export type { MapplsMap, MapplsSdk };
