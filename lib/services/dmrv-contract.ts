import { z } from "zod";

export const tripSubmission = z.object({
  distanceKm: z.number().min(0.1).max(50),
  durationMin: z.number().int().min(3).max(180),
  mode: z.enum(["metro", "metro+ev-feeder"]),
  ticketCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{3,79}$/),
}).strict();
export type TripSubmission = z.infer<typeof tripSubmission>;
export const dmrvReceipt = z.object({
  auditId: z.string().regex(/^MRV-[A-Z0-9-]{3,60}$/),
  status: z.enum(["verified", "held"]),
  netKg: z.number().min(0).max(50),
  greenPoints: z.number().int().min(0).max(100_000),
}).refine((receipt) => receipt.status === "verified" || (receipt.greenPoints === 0 && receipt.netKg === 0));
export type DmrvReceipt = z.infer<typeof dmrvReceipt>;
export type DmrvRecord = {
  riderId: string;
  capturedAt: string;
  input: TripSubmission;
  source: "showcase" | "hosted";
  receipt: DmrvReceipt | null;
  retry?: { attempts: number; nextAt: number };
};

const evidenceReference = z.object({
  riderId: z.uuid(),
  ticketCode: z.string().regex(/^[A-Z0-9][A-Z0-9_-]{3,79}$/),
});

export const journeyEvidence = z.discriminatedUnion("status", [
  evidenceReference.extend({ status: z.literal("held") }).strict(),
  evidenceReference.extend({
    status: z.literal("verified"),
    originStationId: z.string().regex(/^[a-z][a-z-]{2,30}$/),
    destinationStationId: z.string().regex(/^[a-z][a-z-]{2,30}$/),
    durationMin: z.number().int().min(3).max(180),
    feederKm: z.number().min(0).max(15),
  }).strict(),
]);
