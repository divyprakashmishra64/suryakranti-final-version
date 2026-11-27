import {
  checkManualAllowance, checkOpenTrip, checkStations, checkTicketReference, checkTripDuration,
  isTripExpired, metroRules, normalizeTicketReference,
} from "../rules";
import { stations, type SampleState } from "./sample";
import { asIso, enforceRule, recordId, ServiceError } from "./store";
import type { EndTrip, LogManualTrip, Notification, StartTrip, Ticket, Trip, VerifyTicket } from "./types";

export function assertStation(stationId: string): void {
  enforceRule(stations.some(({ id }) => id === stationId) ? null : "invalid_station");
}

export function assertSampleReference(reference: string): string {
  const normalized = normalizeTicketReference(reference);
  enforceRule(/^SK-(DEMO|REVIEW)-[0-9]{3}$/.test(normalized) ? null : "invalid_ticket_reference");
  return normalized;
}

export function verifyTicket(state: SampleState, now: number, input: VerifyTicket): Ticket {
  const { riderId, originId, destinationId } = input;
  const reference = assertSampleReference(input.reference);
  if (state.dmrvRides?.some((ride) => ride.riderId === riderId && ride.input.ticketCode === reference)) {
    throw new ServiceError("ticket_reference_used");
  }
  if (originId) assertStation(originId);
  if (destinationId) assertStation(destinationId);
  if (originId && destinationId) enforceRule(checkStations(originId, destinationId));

  const usedTicketIds = new Set(state.trips.filter((trip) => trip.riderId === riderId).map((trip) => trip.ticketId));
  const riderTickets = state.tickets.filter((ticket) => ticket.riderId === riderId);
  const usedReferences = riderTickets.filter((ticket) => usedTicketIds.has(ticket.id)).map((ticket) => ticket.reference);
  enforceRule(checkTicketReference(reference, usedReferences));

  const previous = riderTickets.find((ticket) => ticket.reference === reference);
  if (previous) return previous;
  const ticket = { id: recordId("TK"), riderId, reference, verifiedAt: asIso(now) };
  state.tickets.push(ticket);
  return ticket;
}

export function findOpenTrip(state: SampleState, riderId: string): Trip | undefined {
  return state.trips.find((trip) => trip.riderId === riderId && trip.status === "open");
}

export function expireOpenTrips(state: SampleState, now: number, riderId?: string): void {
  const pendingRiders = new Set(state.queue.map((entry) => entry.riderId));
  for (const trip of state.trips) {
    if (trip.status !== "open" || pendingRiders.has(trip.riderId)) continue;
    if (riderId !== undefined && trip.riderId !== riderId) continue;
    if (isTripExpired(Date.parse(trip.startedAt), now)) {
      trip.status = "not-awarded";
      trip.reason = "trip_expired";
    }
  }
}

export function startTrip(state: SampleState, now: number, input: StartTrip): Trip {
  const { riderId, stationId, ticketId } = input;
  assertStation(stationId);
  const openTrip = findOpenTrip(state, riderId);
  if (openTrip && isTripExpired(Date.parse(openTrip.startedAt), now)) {
    openTrip.status = "not-awarded";
    openTrip.reason = "trip_expired";
  } else {
    enforceRule(checkOpenTrip(openTrip !== undefined));
  }
  const ticket = state.tickets.find((candidate) => candidate.id === ticketId && candidate.riderId === riderId);
  if (!ticket) throw new ServiceError("invalid_ticket_reference");
  const used = state.trips.some((trip) => trip.riderId === riderId && trip.ticketId === ticketId);
  enforceRule(checkTicketReference(ticket.reference, used ? [ticket.reference] : []));

  const startedAt = asIso(now);
  const trip: Trip = {
    id: recordId("TR"), riderId, source: "ticket", status: "open", entryStationId: stationId,
    exitStationId: null, startedAt, endedAt: null, loggedAt: startedAt, ticketId, points: 0,
    reason: null, reviewRequestedAt: null,
  };
  state.trips.push(trip);
  return trip;
}

export function notify(state: SampleState, riderId: string, input: Omit<Notification, "id" | "read">) {
  state.notifications.push({ id: recordId("NT"), riderId, read: false, ...input });
}

export function endTrip(state: SampleState, now: number, input: EndTrip): Trip {
  const { riderId, stationId } = input;
  assertStation(stationId);
  const reference = assertSampleReference(input.reference);
  const ticket = state.tickets.find((item) => item.reference === reference && item.riderId === riderId);
  const trip = findOpenTrip(state, riderId);

  if (!trip) {
    const expired = state.trips.find((item) => item.riderId === riderId && ticket?.id === item.ticketId && item.reason === "trip_expired");
    if (expired) return expired;
    throw new ServiceError("no_open_trip");
  }
  if (ticket?.id !== trip.ticketId) throw new ServiceError("exit_reference_mismatch");
  enforceRule(checkStations(trip.entryStationId, stationId));

  const durationRule = checkTripDuration(Date.parse(trip.startedAt), now);
  const needsReview = reference.startsWith("SK-REVIEW-");
  const endedAt = asIso(now);
  trip.exitStationId = stationId;
  trip.endedAt = endedAt;
  if (durationRule !== null) {
    trip.status = "not-awarded";
    trip.reason = durationRule;
  } else if (needsReview) {
    trip.status = "held";
    trip.reason = "sample_review";
    state.flags.push({
      id: recordId("FL"), tripId: trip.id, riderId, stationId, createdAt: endedAt,
      rule: "sample_review", status: "open", reason: null, decidedAt: null,
    });
  } else {
    trip.status = "verified";
    trip.points = metroRules.verifiedPoints;
    notify(state, riderId, { type: "points-awarded", tripId: trip.id, points: trip.points, createdAt: endedAt });
  }
  return trip;
}

export function manualLogTimes(state: SampleState, riderId: string): number[] {
  return state.trips.filter((trip) => trip.riderId === riderId && trip.source === "manual")
    .map((trip) => Date.parse(trip.loggedAt));
}

export function logManualTrip(state: SampleState, now: number, input: LogManualTrip): Trip {
  const { riderId, entryStationId, exitStationId } = input;
  assertStation(entryStationId);
  assertStation(exitStationId);
  enforceRule(checkStations(entryStationId, exitStationId));

  const startTime = Date.parse(input.startedAt);
  const endTime = Date.parse(input.endedAt);
  enforceRule(checkTripDuration(startTime, endTime));
  enforceRule(endTime > now ? "future_trip" : null);
  enforceRule(checkManualAllowance(manualLogTimes(state, riderId), now));

  const loggedAt = asIso(now);
  const trip: Trip = {
    id: recordId("TR"), riderId, source: "manual", status: "self-reported", entryStationId,
    exitStationId, startedAt: asIso(startTime), endedAt: asIso(endTime), loggedAt, ticketId: null,
    points: metroRules.manualPoints, reason: null, reviewRequestedAt: null,
  };
  state.trips.push(trip);
  notify(state, riderId, { type: "points-awarded", tripId: trip.id, points: trip.points, createdAt: loggedAt });
  return trip;
}
