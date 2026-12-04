import { z } from "zod";

export const energyAreas = ["Gomti Nagar", "Charbagh", "Alambagh", "Hazratganj", "Indira Nagar", "Munshipulia", "Amausi / CCS Airport", "Rajajipuram"] as const;

const station = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(55),
  kind: z.enum(["charger", "swap"]),
  name: z.string().trim().min(1).max(100),
  nameHi: z.string().trim().min(1).max(100).optional(),
  area: z.enum(energyAreas),
  operator: z.string().trim().min(1).max(80),
  connector: z.string().trim().min(1).max(80),
  point: z.object({ lat: z.number().min(26.65).max(27), lng: z.number().min(80.7).max(81.2) }),
  source: z.url({ protocol: /^https$/ }),
  available: z.number().int().min(0).max(10_000).optional(),
  observedAt: z.iso.datetime({ offset: true }).optional(),
});

export const energyFeed = z.object({ stations: z.array(station).max(100) });
export type EnergyStation = z.infer<typeof station>;

export function currentAvailability(station: EnergyStation, now: number) {
  const observed = Date.parse(station.observedAt ?? "");
  if (observed > now + 30_000 || observed < now - 5 * 60_000 || !Number.isFinite(observed)) return undefined;
  return station.available;
}
