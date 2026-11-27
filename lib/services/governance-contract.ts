import { z } from "zod";

export const governanceSnapshot = z.object({
  totalKg: z.number().nonnegative(),
  accepted: z.number().int().nonnegative(),
  held: z.array(z.object({ id: z.string().max(80), context: z.string().max(160) })).max(50),
  dispatches: z.array(z.object({ id: z.string().max(80), stationId: z.string().max(80), arrival: z.iso.datetime({ offset: true }) })).max(50),
});
export type GovernanceSnapshot = z.infer<typeof governanceSnapshot>;
