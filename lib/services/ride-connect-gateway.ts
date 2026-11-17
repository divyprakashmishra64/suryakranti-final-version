import { mappedStations, type MapPoint } from "./map-gateway";

export type CrowdLevel = "low" | "moderate" | "high";
export type Arrival = {
  id: string;
  stationId: string;
  direction: "airport" | "munshipulia";
  arrivesAt: number;
};
export type CityBus = {
  id: string;
  from: string;
  to: string;
  first: string;
  last: string;
  headway: number;
  departedAt: number;
  arrivesAt: number;
  crowd: CrowdLevel;
  path: MapPoint[];
  position?: MapPoint;
};
export type RideFeed = { source: "demo" | "live"; arrivals: Arrival[]; buses: CityBus[] };

export const arrivalStations = mappedStations.map(({ station }) => station);
export const officialBusTimetable = "https://citybus.upgov.net/time-table";

const circuits = [
  {
    id: "EV-01", from: "hazratganj", to: "charbagh", first: "06:30", last: "21:30", headway: 15, offset: 3,
    path: [{ lat: 26.8491, lng: 80.9428 }, { lat: 26.8431, lng: 80.9502 }, { lat: 26.8334, lng: 80.9383 }, { lat: 26.8315, lng: 80.9225 }],
  },
  {
    id: "EV-02", from: "charbagh", to: "alambagh", first: "07:00", last: "21:00", headway: 20, offset: 8,
    path: [{ lat: 26.8315, lng: 80.9225 }, { lat: 26.8235, lng: 80.9192 }, { lat: 26.8175, lng: 80.9097 }, { lat: 26.8140, lng: 80.9024 }],
  },
];

const minute = 60_000;
const crowds: CrowdLevel[] = ["low", "moderate", "high"];

function nextArrival(now: number, interval: number, offset: number) {
  const period = interval * minute;
  return (Math.floor((now - offset * minute) / period) + 1) * period + offset * minute;
}

// Normalize municipal PIDS arrivals and city bus AVL/occupancy snapshots in a
// server adapter before replacing this mock. Keep operator credentials server-side.
export const rideFeedGateway: { read: () => Promise<RideFeed> } = {
  async read() {
    const now = Date.now();
    return {
      source: "demo",
      arrivals: arrivalStations.flatMap(({ id: stationId }, index) => [
        { id: `${stationId}-north`, stationId, direction: "munshipulia", arrivesAt: nextArrival(now, 6, index * 2) },
        { id: `${stationId}-south`, stationId, direction: "airport", arrivesAt: nextArrival(now, 7, 1 + index * 2) },
      ]),
      buses: circuits.map(({ offset, ...bus }, index) => {
        const arrivesAt = nextArrival(now, bus.headway, offset);
        const departedAt = arrivesAt - bus.headway * minute;
        const crowd = crowds[(Math.floor(departedAt / (bus.headway * minute)) + index) % crowds.length];
        return { ...bus, arrivesAt, departedAt, crowd };
      }),
    };
  },
};

export function busPosition(bus: CityBus, now: number): MapPoint | undefined {
  if (bus.position || bus.path.length < 2) return bus.position ?? bus.path[0];
  const progress = Math.min(1, Math.max(0, (now - bus.departedAt) / (bus.arrivesAt - bus.departedAt)));
  const cursor = progress * (bus.path.length - 1);
  const segment = Math.min(bus.path.length - 2, Math.floor(cursor));
  const [from, to] = [bus.path[segment], bus.path[segment + 1]];
  const fraction = cursor - segment;
  return { lat: from.lat + (to.lat - from.lat) * fraction, lng: from.lng + (to.lng - from.lng) * fraction };
}

export const ridePartners = [
  // Use the public handoff until there is an Uber client ID for preset rides.
  { id: "uber", name: "Uber", href: "https://m.uber.com/looking" },
  { id: "rapido", name: "Rapido", href: "https://rapido.bike/" },
  { id: "bharat", name: "Bharat Taxi", href: "https://www.bharattaxiapp.com/" },
] as const;
