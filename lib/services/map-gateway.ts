import { stations as stationDirectory } from "./sample";

export type MapPoint = { lat: number; lng: number };
export type PlaceCategory = "monuments" | "parks" | "shops";
export type TravelMode = "walk" | "cycle" | "metro";
export type LocalPlace = {
  id: string;
  category: PlaceCategory;
  name: [string, string];
  area: [string, string];
  point: MapPoint;
  featured?: boolean;
  image?: string;
};

// Rounded preview pins. Replace this catalogue and the route previews with
// official station entrances, place data, and an authenticated routing feed.
const stationPins = [
  ["alambagh", 26.8140, 80.9024],
  ["charbagh", 26.8315, 80.9225],
  ["hussainganj", 26.8383, 80.9325],
  ["sachivalaya", 26.8424, 80.9373],
  ["hazratganj", 26.8491, 80.9428],
  ["kd-singh-stadium", 26.8540, 80.9369],
  ["badshahnagar", 26.8682, 80.9604],
  ["indira-nagar", 26.8778, 80.9967],
] as const;

export const mappedStations = stationPins.flatMap(([id, lat, lng]) => {
  const station = stationDirectory.find((candidate) => candidate.id === id);
  return station ? [{ station, point: { lat, lng } }] : [];
});

export const lucknowPlaces: readonly LocalPlace[] = [
  { id: "rumi-darwaza", category: "monuments", name: ["Rumi Darwaza", "रूमी दरवाज़ा"],
    area: ["Hussainabad", "हुसैनाबाद"], point: { lat: 26.8713, lng: 80.9122 },
    featured: true, image: "/heritage/rumi-darwaza.webp" },
  { id: "bara-imambara", category: "monuments", name: ["Bara Imambara", "बड़ा इमामबाड़ा"],
    area: ["Hussainabad", "हुसैनाबाद"], point: { lat: 26.8684, lng: 80.9127 } },
  { id: "janeshwar-park", category: "parks", name: ["Janeshwar Mishra Park", "जनेश्वर मिश्र पार्क"],
    area: ["Gomti Nagar", "गोमती नगर"], point: { lat: 26.8391, lng: 80.9941 }, featured: true },
  { id: "ambedkar-park", category: "parks", name: ["Ambedkar Memorial Park", "आंबेडकर स्मारक पार्क"],
    area: ["Gomti Nagar", "गोमती नगर"], point: { lat: 26.8511, lng: 80.9749 } },
  { id: "ram-asrey", category: "shops", name: ["Ram Asrey Sweets", "राम आसरे स्वीट्स"],
    area: ["Hazratganj", "हज़रतगंज"], point: { lat: 26.8537, lng: 80.9452 }, featured: true },
  { id: "seva-chikan", category: "shops", name: ["Seva Chikan", "सेवा चिकन"],
    area: ["Hazratganj", "हज़रतगंज"], point: { lat: 26.8466, lng: 80.9475 } },
];

export const demoPoint: MapPoint = { lat: 26.8499, lng: 80.9477 };
export const mapBounds = { south: 26.801, north: 26.891, west: 80.891, east: 81.012 };

export function isInMapBounds({ lat, lng }: MapPoint) {
  const { south, north, west, east } = mapBounds;
  return lat >= south && lat <= north && lng >= west && lng <= east;
}

function distanceMeters(from: MapPoint, to: MapPoint) {
  const radians = Math.PI / 180;
  const latChange = (to.lat - from.lat) * radians;
  const lngChange = (to.lng - from.lng) * radians;
  const a = Math.sin(latChange / 2) ** 2 +
    Math.cos(from.lat * radians) * Math.cos(to.lat * radians) * Math.sin(lngChange / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function nearestStation(point: MapPoint) {
  return mappedStations.reduce<(typeof mappedStations)[number] & { meters: number }>((nearest, candidate) => {
    const meters = distanceMeters(point, candidate.point);
    return meters < nearest.meters ? { ...candidate, meters } : nearest;
  }, { ...mappedStations[0], meters: Number.POSITIVE_INFINITY });
}

export function previewStation(point: MapPoint, stationId?: string) {
  const selected = mappedStations.find(({ station }) => station.id === stationId);
  return selected ? { ...selected, meters: distanceMeters(point, selected.point) } : nearestStation(point);
}

export type RouteLeg = { mode: TravelMode; points: MapPoint[] };

export function previewPlace(origin: MapPoint, place: LocalPlace): { meters: number; mode: TravelMode; legs: RouteLeg[] } {
  const direct = distanceMeters(origin, place.point);
  const board = nearestStation(origin);
  const exit = nearestStation(place.point);
  const start = mappedStations.findIndex(({ station }) => station.id === board.station.id);
  const end = mappedStations.findIndex(({ station }) => station.id === exit.station.id);

  if (direct > 2000 && start !== end && board.meters + exit.meters < direct * 0.65) {
    const line = mappedStations.slice(Math.min(start, end), Math.max(start, end) + 1).map(({ point }) => point);
    if (start > end) line.reverse();
    const railMeters = line.slice(1).reduce((sum, point, index) => sum + distanceMeters(line[index], point), 0);
    const legs: RouteLeg[] = [
      { mode: "walk", points: [origin, board.point] },
      { mode: "metro", points: line },
      { mode: "walk", points: [exit.point, place.point] },
    ];
    return { meters: board.meters + railMeters + exit.meters, mode: "metro", legs };
  }

  const mode = direct <= 1500 ? "walk" : "cycle";
  const legs: RouteLeg[] = [{ mode, points: [origin, place.point] }];
  return { meters: direct, mode, legs };
}
