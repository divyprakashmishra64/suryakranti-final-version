import { z } from "zod";
import { assistanceTypes, sahayataStations, travelerProfiles } from "./sahayata-gateway";

export const dispatchRequest = z.object({
  stationId: z.string().refine((id) => sahayataStations.some((station) => station.id === id)),
  profile: z.enum(travelerProfiles),
  aids: z.array(z.enum(assistanceTypes)).min(1).max(4).refine((aids) => new Set(aids).size === aids.length),
  arrival: z.iso.datetime({ offset: true }),
}).strict();

export const dispatchUpdate = z.object({
  passId: z.uuid(),
  status: z.enum(["assigned", "completed", "cancelled"]),
}).strict();

export const dispatchRow = z.object({
  pass_id: z.uuid(),
  station_id: z.string(),
  arrival_at: z.iso.datetime({ offset: true }),
  traveler_profile: z.enum(travelerProfiles),
  aids: z.array(z.enum(assistanceTypes)).min(1).max(4),
  status: z.enum(["requested", "assigned", "completed", "cancelled"]),
});
export type Dispatch = z.infer<typeof dispatchRow>;
