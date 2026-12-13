import { stations as stationDirectory } from "./sample";
import { redLineStops, redLineWays } from "./lucknow-red-line";

export type MapPoint = { lat: number; lng: number };
export type PlaceCategory = "monuments" | "parks" | "shops" | "hubs" | "ev";
export type TravelMode = "walk" | "cycle" | "metro";
export type LocalPlace = {
  id: string;
  category: PlaceCategory;
  name: [string, string];
  area: [string, string];
  point: MapPoint;
  featured?: boolean;
  image?: string;
  source?: string;
  connectors?: string;
  destinationType?: "area" | "railway" | "street" | "address" | "landmark";
  address?: string;
  aliases?: readonly string[];
};

const curatedStops = [
  ["residency", "monuments", "The Residency", "रेज़िडेंसी", "Kaiserbagh", "कैसरबाग", 26.8626, 80.9269],
  ["chota-imambara", "monuments", "Chota Imambara", "छोटा इमामबाड़ा", "Husainabad", "हुसैनाबाद", 26.8764, 80.9047],
  ["clock-tower", "monuments", "Husainabad Clock Tower", "हुसैनाबाद घंटाघर", "Husainabad", "हुसैनाबाद", 26.8734, 80.9087],
  ["lohia-park", "parks", "Lohia Park", "लोहिया पार्क", "Gomti Nagar", "गोमती नगर", 26.8555, 80.9780],
  ["gomti-riverfront", "parks", "Gomti Riverfront", "गोमती रिवरफ्रंट", "Gomti Nagar", "गोमती नगर", 26.8547, 80.9676],
  ["hazratganj-market", "shops", "Hazratganj Market", "हज़रतगंज बाज़ार", "Hazratganj", "हज़रतगंज", 26.8528, 80.9450],
  ["chowk-walk", "shops", "Chowk Heritage Walk", "चौक हेरिटेज वॉक", "Chowk", "चौक", 26.8688, 80.9066],
  ["aminabad", "shops", "Aminabad Market", "अमीनाबाद बाज़ार", "Aminabad", "अमीनाबाद", 26.8458, 80.9228],
  ["charbagh-hub", "hubs", "Charbagh interchange", "चारबाग इंटरचेंज", "Charbagh", "चारबाग", 26.832420, 80.923112],
  ["alambagh-hub", "hubs", "Alambagh Bus Stand interchange", "आलमबाग बस स्टैंड", "Alambagh", "आलमबाग", 26.818485, 80.907278],
] as const;

export const lucknowTourism = "https://www.upstdc.co.in/Web/lucknow_tourism";
export const visitingNotes: Record<string, string> = {
  "rumi-darwaza": "Outdoor landmark · daylight recommended",
  "bara-imambara": "9 am–5 pm · Monday closed (Incredible India listing)",
  "chota-imambara": "Daytime ticketed entry · religious observances may affect access",
  "clock-tower": "Outdoor landmark · gallery hours vary",
  residency: "Daytime site entry · confirm with the visitor desk",
  "chowk-walk": "Daylight walk · market hours vary by shop",
  "gomti-riverfront": "Daylight recommended · check local gate access",
};

const lineDirectory = [
  "ccs-airport", "amausi", "transport-nagar", "krishna-nagar",
  ["singar-nagar", "Singar Nagar", "सिंगार नगर"],
  "alambagh",
  ["alambagh-bus-stand", "Alambagh Bus Stand", "आलमबाग बस स्टैंड"],
  ["mawaiya", "Mawaiya", "मवैया"],
  ["durgapuri", "Durgapuri", "दुर्गापुरी"],
  "charbagh", "hussainganj", "sachivalaya", "hazratganj", "kd-singh-stadium",
  ["vishwavidyalaya", "Vishwavidyalaya", "विश्वविद्यालय"],
  ["it-college", "IT College", "आईटी कॉलेज"],
  "badshahnagar",
  ["lekhraj-market", "Lekhraj Market", "लेखराज मार्केट"],
  ["bhootnath-market", "Bhootnath Market", "भूतनाथ मार्केट"],
  "indira-nagar", "munshi-pulia",
] as const;

export const mappedStations = redLineStops.map(([lat, lng], index) => {
  const record = lineDirectory[index];
  const station = typeof record === "string"
    ? stationDirectory.find(({ id }) => id === record)!
    : { id: record[0], name: record[1], nameHi: record[2], nameAw: record[2], line: "red" as const, order: index + 1 };
  return { station: { ...station, order: index + 1 }, point: { lat, lng } };
});
export const redLineSegments: MapPoint[][] = redLineWays.map((way) => way.map(([lat, lng]) => ({ lat, lng })));
export const redLineColor = "#B33228";
export const officialCorridor = "https://portal.upmetrorail.com/documents/374/UPMRC_Annual_Report_2024-25_English.pdf";

export const lucknowPlaces: readonly LocalPlace[] = [
  ...curatedStops.map(([id, category, name, hindi, area, areaHindi, lat, lng]): LocalPlace => ({
    id, category, name: [name, hindi], area: [area, areaHindi], point: { lat, lng }, featured: true,
  })),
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
  { id: "fun-republic-charging", category: "ev", name: ["Fun Republic Mall charger", "फन रिपब्लिक मॉल चार्जर"],
    area: ["Gomti Nagar", "गोमती नगर"], point: { lat: 26.85801, lng: 80.975879 }, connectors: "CCS2",
    source: "https://www.statiq.in/Fun-Republic-Mall-Charging-Station-ev-charging-station-id-1882" },
  { id: "hilton-charging", category: "ev", name: ["Hilton Garden Inn charger", "हिल्टन गार्डन इन चार्जर"],
    area: ["Vibhuti Khand", "विभूति खंड"], point: { lat: 26.864018, lng: 81.008428 }, connectors: "CCS2 · Type 2",
    source: "https://www.statiq.in/hilton-garden-inn-lucknow-charging-station-ev-charging-station-id-3584" },
  { id: "shalimar-charging", category: "ev", name: ["Shalimar Gateway Mall charger", "शालीमार गेटवे मॉल चार्जर"],
    area: ["Alambagh", "आलमबाग"], point: { lat: 26.819163, lng: 80.907078 }, connectors: "CCS2 · Type 2",
    source: "https://www.statiq.in/tata-power-shalimar-gateway-mall-ev-charging-station-id-3735" },
];

export const lucknowChargers = lucknowPlaces.filter((place) => place.category === "ev");

export const demoPoint: MapPoint = { lat: 26.8499, lng: 80.9477 };

export const journeyPlaces: readonly LocalPlace[] = [
  {
    id: "aishbagh", category: "hubs", destinationType: "area", name: ["Aishbagh", "ऐशबाग़"],
    area: ["Lucknow", "लखनऊ"], point: { lat: 26.83889, lng: 80.90597 },
    aliases: ["Aisbagh", "Aish Bagh", "Aishbagh neighbourhood", "ऐशबाग", "ऐश बाग"],
    source: "https://lmc.up.nic.in/pdf/Aishbagh.pdf",
  },
  {
    id: "aishbagh-railway", category: "hubs", destinationType: "railway",
    name: ["Aishbagh Railway Station", "ऐशबाग़ रेलवे स्टेशन"], area: ["Lucknow", "लखनऊ"],
    point: { lat: 26.83736, lng: 80.90980 },
    aliases: ["Aisbagh railway station", "Aish Bagh railway station", "Aishbagh Junction", "ASH", "ऐशबाग रेलवे स्टेशन"],
    source: "https://www.openstreetmap.org/node/7605969608",
  },
  ...lucknowPlaces,
];

export function distanceMeters(from: MapPoint, to: MapPoint) {
  const radians = Math.PI / 180;
  const latChange = (to.lat - from.lat) * radians;
  const lngChange = (to.lng - from.lng) * radians;
  const a = Math.sin(latChange / 2) ** 2 +
    Math.cos(from.lat * radians) * Math.cos(to.lat * radians) * Math.sin(lngChange / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function journeyPin(value?: string): LocalPlace | undefined {
  if (!value || value.length > 60 || !/^\s*-?\d{1,3}(?:\.\d+)?\s*,\s*-?\d{1,3}(?:\.\d+)?\s*$/.test(value)) return;
  const [lat, lng] = value.split(",").map((part) => Number(Number(part).toFixed(5)));
  const point = { lat, lng };
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || distanceMeters(demoPoint, point) > 25_000) return;
  return { id: "custom-pin", category: "hubs", name: ["Map pin", "नक्शे का पिन"], area: ["Lucknow", "लखनऊ"], point };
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
