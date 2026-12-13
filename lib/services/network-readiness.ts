import { z } from "zod";

export const stationReadiness = z.object({
  station_id: z.string(),
  feeder_count: z.number().int().nonnegative().nullable(),
  swap_bays: z.number().int().nonnegative().nullable(),
  lift_status: z.enum(["ready", "limited", "unavailable", "unknown"]),
  observed_at: z.iso.datetime({ offset: true }).nullable(),
});
export type StationReadiness = z.infer<typeof stationReadiness>;
export const readinessResponse = z.object({
  source: z.enum(["operator", "showcase", "unavailable"]),
  stations: z.array(stationReadiness).max(100),
});
export type NetworkReadiness = z.infer<typeof readinessResponse>;
export const unavailableReadiness: NetworkReadiness = { source: "unavailable", stations: [] };

export const showcaseReadiness: NetworkReadiness = {
  source: "showcase",
  stations: [
    ["ccs-airport", 3, 1, "ready"],
    ["krishna-nagar", 4, 0, "ready"],
    ["alambagh", 6, 3, "limited"],
    ["charbagh", 8, 2, "ready"],
    ["hazratganj", 5, 2, "ready"],
    ["lekhraj-market", 3, 1, "unknown"],
    ["munshi-pulia", 4, 2, "ready"],
  ].map(([station_id, feeder_count, swap_bays, lift_status]) => stationReadiness.parse({
    station_id, feeder_count, swap_bays, lift_status, observed_at: null,
  })),
};

export const liftLabels = { ready: "Available", limited: "Limited access", unavailable: "Unavailable", unknown: "Check at station" } as const;
