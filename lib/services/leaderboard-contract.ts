import { z } from "zod";

const nickname = z.string().trim().min(2).max(48).refine((value) => !/[@\p{Cc}]|[0-9]{7}/u.test(value));

export const leaderboardUpdate = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("join"), nickname }).strict(),
  z.object({ operation: z.literal("leave") }).strict(),
  z.object({ operation: z.literal("connect"), target: z.uuid() }).strict(),
  z.object({ operation: z.literal("disconnect"), target: z.uuid() }).strict(),
  z.object({ operation: z.literal("cheer"), target: z.uuid(), enabled: z.boolean() }).strict(),
]);

export type LeaderboardUpdate = z.infer<typeof leaderboardUpdate>;

const score = z.object({ id: z.uuid(), credits: z.number().int().nonnegative() });
export const hostedLeaderboard = z.object({
  inviteCode: z.uuid().nullable(),
  members: z.array(z.discriminatedUnion("relationship", [
    score.extend({ relationship: z.literal("self") }),
    score.extend({ relationship: z.literal("friend"), name: z.string().min(2).max(100), cheered: z.boolean() }),
  ])).max(101),
  savedKg: z.number().nonnegative(),
  streakDays: z.number().int().nonnegative(),
  weekly: z.array(z.number().nonnegative()).length(7),
  timestamp: z.number().int().nonnegative(),
});
