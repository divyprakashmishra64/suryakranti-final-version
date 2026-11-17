export const metroRules = {
  minDurationMinutes: 3,
  maxDurationHours: 3,
  manualTripLimit: 2,
  manualWindowHours: 24,
  manualCooldownMinutes: 30,
  verifiedPoints: 20,
  manualPoints: 10,
} as const;

export const ruleMessages = {
  invalid_phone: "Enter the sample phone number shown on this screen.",
  otp_required: "Request a new sign-in code first.",
  invalid_otp: "Enter the six-digit sample code.",
  otp_expired: "This code has expired. Request another code.",
  resend_cooldown: "Wait 30 seconds between code requests.",
  invalid_staff_credentials: "Enter the sample staff email and password.",
  invalid_ticket_reference: "Enter a valid sample ticket code.",
  ticket_reference_used: "You have already used this ticket code for a trip.",
  open_trip_exists: "Finish your trip in progress before starting another.",
  no_open_trip: "There is no trip in progress to finish.",
  exit_reference_mismatch: "Enter the ticket code you used at entry.",
  invalid_station: "Choose a station from the sample list.",
  same_station: "The entry and exit stations must be different.",
  trip_too_short: "A trip must last at least 3 minutes.",
  trip_expired: "A trip must finish within 3 hours of entry.",
  invalid_timestamp: "Enter a valid start time and end time.",
  future_trip: "Enter a trip that has already finished.",
  manual_limit: "You can log up to 2 self-reported trips in any 24 hours.",
  manual_cooldown: "Wait at least 30 minutes between self-reported entries.",
  sample_review: "The sample ticket requires a staff review before points can be awarded.",
  trip_not_held: "You can only request a review while points are held.",
  insufficient_points: "You do not have enough points for this reward.",
  decision_reason: "Enter a reason with at least 10 characters.",
  flag_already_decided: "A decision has already been recorded for this flag.",
  not_found: "This sample record could not be found.",
} as const;

export type RuleCode = keyof typeof ruleMessages;

const minute = 60_000;
const hour = 60 * minute;

export function checkTicketReference(reference: string, usedReferences: Iterable<string>): RuleCode | null {
  const normalized = normalizeTicketReference(reference);
  return Array.from(usedReferences).some((used) => normalizeTicketReference(used) === normalized)
    ? "ticket_reference_used"
    : null;
}

export function normalizeTicketReference(reference: string): string {
  return reference.trim().toUpperCase();
}

export function checkOpenTrip(hasOpenTrip: boolean): RuleCode | null {
  return hasOpenTrip ? "open_trip_exists" : null;
}

export function checkStations(entryStationId: string, exitStationId: string): RuleCode | null {
  return entryStationId === exitStationId ? "same_station" : null;
}

export function isTripExpired(startedAt: number, now: number): boolean {
  return now - startedAt > metroRules.maxDurationHours * hour;
}

export function checkTripDuration(startedAt: number, endedAt: number): RuleCode | null {
  if (!Number.isFinite(startedAt) || !Number.isFinite(endedAt) || endedAt < startedAt) {
    return "invalid_timestamp";
  }
  if (endedAt - startedAt < metroRules.minDurationMinutes * minute) return "trip_too_short";
  return isTripExpired(startedAt, endedAt) ? "trip_expired" : null;
}

export type ManualAllowance = {
  remaining: number;
  limit: number;
  nextAllowedAt: string | null;
};

export function getManualAllowance(loggedAt: readonly number[], now: number): ManualAllowance {
  const windowMs = metroRules.manualWindowHours * hour;
  const cooldownMs = metroRules.manualCooldownMinutes * minute;
  const recent = loggedAt
    .filter((timestamp) => timestamp <= now && timestamp > now - windowMs)
    .sort((left, right) => left - right);
  const remaining = Math.max(0, metroRules.manualTripLimit - recent.length);
  const nextWindow = remaining === 0 ? recent[recent.length - metroRules.manualTripLimit] + windowMs : now;
  const lastLog = recent.at(-1);
  const nextCooldown = lastLog === undefined ? now : lastLog + cooldownMs;
  const nextAllowedAt = Math.max(nextWindow, nextCooldown);
  return {
    remaining,
    limit: metroRules.manualTripLimit,
    nextAllowedAt: nextAllowedAt > now ? new Date(nextAllowedAt).toISOString() : null,
  };
}

export function checkManualAllowance(loggedAt: readonly number[], now: number): RuleCode | null {
  const allowance = getManualAllowance(loggedAt, now);
  if (allowance.remaining === 0) return "manual_limit";
  return allowance.nextAllowedAt === null ? null : "manual_cooldown";
}
