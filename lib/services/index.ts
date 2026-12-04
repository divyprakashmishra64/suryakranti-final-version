import { getManualAllowance, metroRules } from "../rules";
import {
  catalogue, DEMO_OTP, DEMO_STAFF_EMAIL, DEMO_STAFF_PASSWORD, SAMPLE_PHONE, SAMPLE_RIDER_ID, stations,
  type SampleState,
} from "./sample";
import { asIso, editSample, readSample, recordId, ServiceError } from "./store";
import {
  assertSampleReference, assertStation, endTrip, expireOpenTrips, findOpenTrip, logManualTrip,
  manualLogTimes, notify, startTrip, verifyTicket,
} from "./trip-operations";
import type {
  AuditRecord, AuditService, AuthService, ConfigService, FlagsService, QueueSyncResult, RewardsService,
  Role, Session, SessionScope, SessionStatus, TicketsService, TripsService,
} from "./types";

export {
  DEMO_OTP, DEMO_STAFF_EMAIL, DEMO_STAFF_PASSWORD, SAMPLE_PHONE, SAMPLE_RIDER_ID, SAMPLE_TICKET_CODES,
} from "./sample";
export { ServiceError } from "./store";
export type * from "./types";
export type { RuleCode } from "../rules";

const minute = 60_000;

function checkSamplePhone(phone: string): void {
  const normalized = phone.replace(/[\s()-]/g, "");
  if (normalized !== "0000000000" && normalized !== "+910000000000") {
    throw new ServiceError("invalid_phone");
  }
}

function startSession(state: SampleState, role: Role, now: number): Session {
  const scope = role === "rider" ? "rider" : "staff";
  const startedAt = asIso(now);
  const expiresAt = asIso(now + 8 * 60 * minute);
  const session: Session = role === "rider"
    ? { id: SAMPLE_RIDER_ID, name: "Aarohi", phone: SAMPLE_PHONE, role, startedAt, expiresAt }
    : { id: role === "reviewer" ? "S-2041" : "S-2042", name: "Demo staff", role, startedAt, expiresAt };
  state.sessions[scope] = session;
  state.latestScope = scope;
  return session;
}

function statusOf(session: Session | null, now: number): SessionStatus {
  if (!session) return "signed-out";
  return Date.parse(session.expiresAt) <= now ? "expired" : "active";
}

function toScopedSession(state: SampleState, scope?: SessionScope) {
  return state.sessions[scope ?? state.latestScope];
}

async function openShowcase(role: Role) {
  const response = await fetch("/api/showcase-session", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new ServiceError("not_found");
}

async function endServerSession() {
  const response = await fetch("/api/session", { method: "DELETE", signal: AbortSignal.timeout(6000) });
  if (!response.ok && response.status !== 502) throw new Error("Sign-out could not be confirmed. Reconnect and try again.");
}

function eraseRiderData(state: SampleState, riderId: string) {
  state.tickets = state.tickets.filter((item) => item.riderId !== riderId);
  state.trips = state.trips.filter((item) => item.riderId !== riderId);
  state.flags = state.flags.filter((item) => item.riderId !== riderId);
  state.redemptions = state.redemptions.filter((item) => item.riderId !== riderId);
  state.notifications = state.notifications.filter((item) => item.riderId !== riderId);
  state.queue = state.queue.filter((item) => item.riderId !== riderId);
  if (state.dashboardCheers) delete state.dashboardCheers[riderId];
  if (state.dashboardLeaderboardOptIn) delete state.dashboardLeaderboardOptIn[riderId];
  if (state.sahayataPresets) delete state.sahayataPresets[riderId];
  if (state.sahayataRequests) delete state.sahayataRequests[riderId];
  if (state.commuterProfiles) delete state.commuterProfiles[riderId];
  if (state.travelShortcuts) delete state.travelShortcuts[riderId];
  if (state.savedJourneys) delete state.savedJourneys[riderId];
  if (state.sustainabilityGoals) delete state.sustainabilityGoals[riderId];
  if (state.carbonWallets) delete state.carbonWallets[riderId];
  if (state.dmrvRides) state.dmrvRides = state.dmrvRides.filter((ride) => ride.riderId !== riderId);
  if (state.sahayataDispatches) state.sahayataDispatches = state.sahayataDispatches.filter((entry) => entry.riderId !== riderId);
}

const sampleRider = (id: string) => /^R-\d+$/.test(id);

type CheckedSession = { mode: "showcase" } | { mode: "hosted"; session: Session | null } | { mode: "unavailable" };
let sessionCheck: Promise<CheckedSession> | undefined;

function checkServerSession() {
  if (!sessionCheck) {
    sessionCheck = fetch("/api/session", { cache: "no-store", signal: AbortSignal.timeout(6500) })
      .then(async (response): Promise<CheckedSession> => {
        if (response.status === 401) return { mode: "hosted", session: null };
        if (!response.ok) return { mode: "unavailable" };
        return await response.json();
      }).catch((): CheckedSession => ({ mode: "unavailable" })).finally(() => { sessionCheck = undefined; });
  }
  return sessionCheck;
}

export async function rememberHostedSession(session: Session) {
  const scope = session.role === "rider" ? "rider" : "staff";
  const current = await readSample((state) => ({
    latest: state.latestScope, sameScope: state.sessions[scope], otherScope: state.sessions[scope === "rider" ? "staff" : "rider"],
  }));
  if (current.latest === scope && current.sameScope && !current.otherScope
    && current.sameScope.id === session.id && current.sameScope.role === session.role && current.sameScope.source === "hosted"
    && current.sameScope.startedAt === session.startedAt && current.sameScope.expiresAt === session.expiresAt
    && current.sameScope.name === session.name && current.sameScope.needsProfile === session.needsProfile
    && current.sameScope.homeStation === session.homeStation) return;

  await editSample((state) => {
    const previousRider = state.sessions.rider;
    if (previousRider?.source === "hosted" && previousRider.id !== session.id) eraseRiderData(state, previousRider.id);
    state.sessions.rider = scope === "rider" ? session : null;
    state.sessions.staff = scope === "staff" ? session : null;
    state.latestScope = scope;
  });
}

async function clearInvalidSessions(mode: "hosted" | "showcase") {
  const shouldClear = (session: Session | null, now: number) => session &&
    (mode === "showcase" ? session.source === "hosted"
      : session.source !== "hosted" || statusOf(session, now) === "active");
  if (!await readSample((state, now) => shouldClear(state.sessions.rider, now) || shouldClear(state.sessions.staff, now))) return;
  await editSample((state, now) => {
    const rider = state.sessions.rider;
    if (rider && shouldClear(rider, now)) {
      if (rider.source === "hosted") eraseRiderData(state, rider.id);
      state.sessions.rider = null;
    }
    if (shouldClear(state.sessions.staff, now)) state.sessions.staff = null;
  });
}

async function resolveLocalSession(scope?: SessionScope) {
  const saved = await readSample((state, now) => {
    const session = toScopedSession(state, scope);
    return statusOf(session, now) === "active" ? session : null;
  });
  if (!navigator.onLine) return saved;
  const checked = await checkServerSession();
  if (checked.mode === "unavailable") return navigator.onLine ? null : saved;
  if (checked.mode === "hosted" && checked.session) {
    const session = checked.session;
    await rememberHostedSession(session);
    return !scope || scope === (session.role === "rider" ? "rider" : "staff") ? session : null;
  }
  await clearInvalidSessions(checked.mode);
  return checked.mode === "showcase" && saved?.source !== "hosted" ? saved : null;
}

export const auth: AuthService = {
  requestOtp: (phone) => editSample((state, now) => {
    checkSamplePhone(phone);
    if (state.otp && Date.parse(state.otp.resendAt) > now) throw new ServiceError("resend_cooldown");
    state.otp = { expiresAt: asIso(now + 5 * minute), resendAt: asIso(now + 30_000) };
    return state.otp;
  }),
  verifyOtp: async (phone, code) => {
    const failure = await editSample((state, now) => {
      checkSamplePhone(phone);
      if (!state.otp) return "otp_required" as const;
      if (Date.parse(state.otp.expiresAt) <= now || (state.otp.attempts ?? 0) >= 5) return "otp_expired" as const;
      if (code.trim() !== DEMO_OTP) {
        state.otp.attempts = (state.otp.attempts ?? 0) + 1;
        return "invalid_otp" as const;
      }
      state.otp = null;
      return null;
    });
    if (failure) throw new ServiceError(failure);
    return auth.demoLogin("rider");
  },
  staffSignIn: async (email, password, role) => {
    if (email.trim().toLowerCase() !== DEMO_STAFF_EMAIL || password !== DEMO_STAFF_PASSWORD) {
      throw new ServiceError("invalid_staff_credentials");
    }
    return auth.demoLogin(role);
  },
  demoLogin: async (role) => {
    await openShowcase(role);
    return editSample((state, now) => {
      if (state.sessions.rider?.source === "hosted") {
        eraseRiderData(state, state.sessions.rider.id);
        state.sessions.rider = null;
      }
      if (state.sessions.staff?.source === "hosted") state.sessions.staff = null;
      return startSession(state, role, now);
    });
  },
  getSession: resolveLocalSession,
  getSessionStatus: (scope) => readSample((state, now) => statusOf(toScopedSession(state, scope), now)),
  logout: async (scope) => {
    const { target, recorded } = await readSample((state) => {
      const target = scope ?? state.latestScope;
      return { target, recorded: state.sessions[target] };
    });
    if (recorded?.source === "hosted" || target === "staff") await endServerSession();
    await editSample((state) => {
      const current = state.sessions[target];
      if (current?.id !== recorded?.id || current?.startedAt !== recorded?.startedAt) return;
      if (target === "rider" && current?.source === "hosted") eraseRiderData(state, current.id);
      state.sessions[target] = null;
      if (target === "rider") state.otp = null;
    });
    window.dispatchEvent(new Event("suryakranti:session-ended"));
  },
  deleteAccount: (riderId) => editSample((state, now) => {
    const session = state.sessions.rider;
    if (session?.id !== riderId || session.source === "hosted" || statusOf(session, now) !== "active") throw new ServiceError("not_found");
    state.sessions.rider = null;
    state.otp = null;
    eraseRiderData(state, riderId);
  }),
};

// TODO(Supabase): replace reference-format checks with official ticket validation and per-rider uniqueness.
export const tickets: TicketsService = {
  verify: (input) => editSample((state, now) => verifyTicket(state, now, input)),
  list: (riderId) => readSample((state) => state.tickets.filter((ticket) => riderId ? ticket.riderId === riderId : sampleRider(ticket.riderId))),
};

// TODO(Supabase): move trip writes and point issuance into transactions with server time and idempotency keys.
export const trips: TripsService = {
  start: (input) => editSample((state, now) => startTrip(state, now, input)),
  end: (input) => editSample((state, now) => endTrip(state, now, input)),
  logManual: (input) => editSample((state, now) => logManualTrip(state, now, input)),
  list: (riderId) => editSample((state, now) => {
    expireOpenTrips(state, now, riderId);
    return state.trips.filter((trip) => riderId ? trip.riderId === riderId : sampleRider(trip.riderId))
      .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
  }),
  get: (id, riderId) => editSample((state, now) => {
    expireOpenTrips(state, now, riderId);
    return state.trips.find((trip) => trip.id === id && (riderId ? trip.riderId === riderId : sampleRider(trip.riderId))) ?? null;
  }),
  getOpen: (riderId) => editSample((state, now) => {
    expireOpenTrips(state, now, riderId);
    return findOpenTrip(state, riderId) ?? null;
  }),
  getManualAllowance: (riderId) => readSample((state, now) => getManualAllowance(manualLogTimes(state, riderId), now)),
  askForReview: (tripId, riderId) => editSample((state, now) => {
    const trip = state.trips.find((item) => item.id === tripId && item.riderId === riderId);
    if (!trip) throw new ServiceError("not_found");
    if (trip.status !== "held") throw new ServiceError("trip_not_held");
    trip.reviewRequestedAt ??= asIso(now);
    return trip;
  }),
  queueAction: (input) => editSample((state, now) => {
    const reference = assertSampleReference(input.reference);
    assertStation(input.stationId);
    const previous = state.queue.find((entry) => entry.type === input.type && entry.riderId === input.riderId &&
      entry.stationId === input.stationId && entry.reference === reference);
    if (previous) return previous;
    const queued = { ...input, reference, id: recordId("Q"), createdAt: asIso(now) };
    state.queue.push(queued);
    return queued;
  }),
  getQueue: (riderId) => readSample((state) => state.queue.filter((item) => item.riderId === riderId)),
  syncQueue: (riderId) => editSample((state, now) => {
    const pending = state.queue.filter((item) => item.riderId === riderId);
    const result: QueueSyncResult = { synced: 0, failed: 0, remaining: pending.length, errors: [] };
    if (typeof navigator !== "undefined" && navigator.onLine === false) return result;
    for (const action of pending) {
      const scannedAt = Date.parse(action.createdAt);
      try {
        if (action.type === "start") {
          const ticket = verifyTicket(state, scannedAt, action);
          startTrip(state, scannedAt, { riderId, stationId: action.stationId, ticketId: ticket.id });
        } else {
          endTrip(state, scannedAt, action);
        }
        result.synced += 1;
      } catch (error) {
        if (!(error instanceof ServiceError)) throw error;
        result.errors.push(error.code);
        result.failed += 1;
      }
    }
    state.queue = state.queue.filter((item) => item.riderId !== riderId);
    expireOpenTrips(state, now, riderId);
    result.remaining = 0;
    return result;
  }),
};

function balanceOf(state: SampleState, riderId: string): number {
  const issued = state.trips.filter((trip) => trip.riderId === riderId).reduce((sum, trip) => sum + trip.points, 0);
  const demoDmrv = (state.dmrvRides ?? []).filter((ride) => ride.riderId === riderId && ride.source === "showcase")
    .reduce((sum, ride) => sum + (ride.receipt?.greenPoints ?? 0), 0);
  const used = state.redemptions.filter((item) => item.riderId === riderId).reduce((sum, item) => sum + item.cost, 0);
  return issued + demoDmrv - used;
}

// TODO(Supabase): fetch the approved rewards catalogue and commit fulfilment and ledger changes together.
export const rewards: RewardsService = {
  getBalance: (riderId) => readSample((state) => balanceOf(state, riderId)),
  list: () => readSample(() => structuredClone([...catalogue])),
  redeem: (riderId, rewardId) => editSample((state, now) => {
    const reward = catalogue.find((item) => item.id === rewardId);
    if (!reward) throw new ServiceError("not_found");
    const currentBalance = balanceOf(state, riderId);
    if (reward.cost > currentBalance) throw new ServiceError("insufficient_points");
    const receipt = {
      reference: recordId("RC"), rewardId, cost: reward.cost, balance: currentBalance - reward.cost,
      redeemedAt: asIso(now),
    };
    state.redemptions.push({ riderId, ...receipt });
    return receipt;
  }),
  listRedemptions: (riderId) => readSample((state) => state.redemptions.filter((item) => item.riderId === riderId)
    .map(({ reference, rewardId, cost, balance, redeemedAt }) => ({ reference, rewardId, cost, balance, redeemedAt }))
    .sort((a, b) => b.redeemedAt.localeCompare(a.redeemedAt))),
  listNotifications: (riderId) => readSample((state) => state.notifications.filter((item) => item.riderId === riderId)
    .map(({ id, type, tripId, points, createdAt, read, decision }) => ({ id, type, tripId, points, createdAt, read, decision }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
  markNotificationRead: (riderId, id) => editSample((state) => {
    const notice = state.notifications.find((item) => item.id === id && item.riderId === riderId);
    if (!notice) throw new ServiceError("not_found");
    notice.read = true;
  }),
};

function appendAudit(state: SampleState, now: number, input: AuditRecord) {
  const entry = {
    id: recordId("AU"), at: asIso(now), actorId: input.actorId, action: input.action, targetId: input.targetId,
    before: input.before ?? null, after: input.after ?? null, reason: input.reason ?? null,
  };
  state.audit.push(entry);
  return entry;
}

// TODO(Supabase): use an authenticated staff-only transaction to save decisions, trip status, and audit rows.
export const flags: FlagsService = {
  list: () => readSample((state) => state.flags.filter((flag) => sampleRider(flag.riderId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
  get: (id) => readSample((state) => state.flags.find((flag) => flag.id === id && sampleRider(flag.riderId)) ?? null),
  setStatus: (id, status, reason, actorId) => editSample((state, now) => {
    const staff = state.sessions.staff;
    if (staff?.id !== actorId || staff.source === "hosted" || statusOf(staff, now) !== "active") throw new ServiceError("invalid_staff_credentials");
    const decisionReason = reason.trim();
    if ([...decisionReason].length < 10) throw new ServiceError("decision_reason");
    const flag = state.flags.find((item) => item.id === id && sampleRider(item.riderId));
    if (!flag) throw new ServiceError("not_found");
    if (flag.status !== "open") throw new ServiceError("flag_already_decided");
    const trip = state.trips.find((item) => item.id === flag.tripId);
    const before = flag.status;
    const decidedAt = asIso(now);
    flag.status = status;
    flag.reason = decisionReason;
    flag.decidedAt = decidedAt;
    if (trip?.status === "held") {
      if (status === "dismissed") {
        trip.status = "verified";
        trip.points = metroRules.verifiedPoints;
        trip.reason = null;
      } else {
        trip.status = "not-awarded";
      }
      notify(state, trip.riderId, {
        type: "review-decided", tripId: trip.id, points: trip.points, createdAt: decidedAt, decision: status,
      });
    }
    appendAudit(state, now, { actorId, action: `flag.${status}`, targetId: id, before, after: status, reason: decisionReason });
    return flag;
  }),
};

// TODO(Supabase): move staff audit reads and export events to an append-only server-side audit log.
export const audit: AuditService = {
  list: () => readSample((state) => state.audit.sort((a, b) => b.at.localeCompare(a.at))),
  record: (input) => editSample((state, now) => appendAudit(state, now, input)),
};

// TODO(Supabase): read approved versioned settings from Supabase; editing remains unavailable in this build.
export const config: ConfigService = {
  stations,
  listStations: () => readSample(() => structuredClone([...stations])),
  get: () => readSample(() => ({ ...metroRules })),
};
