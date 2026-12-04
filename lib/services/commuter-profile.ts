import { z } from "zod";
import { mappedStations } from "./map-gateway";

export const commuterName = z.string().trim().min(2).max(64).refine((name) => !/[@\p{Cc}]|[0-9]{7}/u.test(name));
export const profileStation = z.string().max(64).refine((id) => mappedStations.some(({ station }) => station.id === id));

export const commuterProfileInput = z.object({
  name: commuterName,
  homeStation: profileStation.optional(),
  password: z.string().min(12).max(72).refine((value) => new TextEncoder().encode(value).length <= 72).optional(),
}).strict();
