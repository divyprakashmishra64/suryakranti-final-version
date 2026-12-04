import { gridFactors, journeyCarbonScenario } from "./carbon-methodology";
import { dmrvReceipt, tripSubmission, type DmrvRecord, type TripSubmission } from "./dmrv-contract";
import { editSample, readSample, recordId } from "./store";
import type { Session } from "./types";

export function journeyCarbon(metroKm: number, feederKm: number) {
  const result = journeyCarbonScenario(metroKm, feederKm, gridFactors.projectDefault);
  return { ...result, greenPoints: Math.floor(Math.max(0, result.netKg) * 20) };
}

const maxAttempts = 5;
const activeSubmissions = new Map<string, Promise<DmrvRecord>>();

async function sendOnce(record: DmrvRecord, manual: boolean): Promise<DmrvRecord> {
  const candidate = await editSample((state, now) => {
    const owner = state.sessions.rider;
    if (owner?.id !== record.riderId || owner.source !== "hosted" || Date.parse(owner.expiresAt) <= now) return null;
    const stored = state.dmrvRides?.find((ride) => ride.riderId === record.riderId
      && ride.source === "hosted" && ride.input.ticketCode === record.input.ticketCode);
    if (!stored || stored.receipt) return stored ?? null;
    const retry = stored.retry;
    if (!manual && retry && (retry.attempts >= maxAttempts || retry.nextAt > now)) return null;
    const attempts = manual ? 1 : (retry?.attempts ?? 0) + 1;
    stored.retry = { attempts, nextAt: now + Math.min(300_000, 15_000 * 2 ** (attempts - 1)) };
    return stored;
  });
  if (!candidate || candidate.receipt) return candidate ?? record;
  record = candidate;
  let receipt;
  try {
    const response = await fetch("/api/dmrv", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Rider-Id": record.riderId },
      body: JSON.stringify(record.input), signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 422) {
      await editSample((state) => {
        state.dmrvRides = state.dmrvRides?.filter((ride) => ride.receipt || ride.riderId !== record.riderId
          || ride.input.ticketCode !== record.input.ticketCode);
      });
      throw new Error("The verifier could not accept this ticket. Check its reference before trying again.");
    }
    if (!response.ok) return record;
    receipt = dmrvReceipt.parse(await response.json());
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("The verifier")) throw error;
    return record;
  }
  return editSample((state) => {
    const stored = state.dmrvRides?.find((ride) => ride.riderId === record.riderId
      && ride.input.ticketCode === record.input.ticketCode);
    const owner = state.sessions.rider;
    if (!stored || owner?.id !== record.riderId || owner.source !== "hosted") return record;
    stored.receipt ??= receipt;
    delete stored.retry;
    return stored;
  });
}

function send(record: DmrvRecord, manual = false) {
  if (record.source !== "hosted" || record.receipt || !navigator.onLine) return Promise.resolve(record);
  const key = `${record.riderId}:${record.input.ticketCode}`;
  const active = activeSubmissions.get(key);
  if (active) return active;
  const operation = () => sendOnce(record, manual);
  const result = Promise.resolve(navigator.locks ? navigator.locks.request(`suryakranti:trip:${key}`, operation) : operation())
    .finally(() => activeSubmissions.delete(key));
  activeSubmissions.set(key, result);
  return result;
}

export const dmrvService = {
  list(riderId: string) {
    return readSample((state, now) => {
      const owner = state.sessions.rider;
      if (owner?.id !== riderId || Date.parse(owner.expiresAt) <= now) return [];
      return (state.dmrvRides ?? []).filter((record) => record.riderId === riderId).reverse();
    });
  },
  async log(session: Session, submission: TripSubmission) {
    const input = tripSubmission.parse(submission);
    const record = await editSample((state, now): DmrvRecord => {
      const rider = state.sessions.rider;
      if (rider?.id !== session.id || Date.parse(rider.expiresAt) <= now) throw new Error("Your session expired. Sign in again.");
      const rows = state.dmrvRides ??= [];
      const previous = rows.find((ride) => ride.riderId === rider.id && ride.input.ticketCode === input.ticketCode);
      if (previous) return previous;
      const source = rider.source === "hosted" ? "hosted" : "showcase";
      if (source === "hosted" && rows.filter((ride) => ride.riderId === rider.id && !ride.receipt).length >= 20) {
        throw new Error("Your device has 20 pending trips. Sync those trips before adding another one.");
      }
      if (source === "showcase" && !/^SK-(?:DEMO|REVIEW)-\d{3}$/.test(input.ticketCode)) {
        throw new Error("Use a showcase ticket code, such as SK-DEMO-001.");
      }
      if (state.tickets.some((ticket) => ticket.riderId === rider.id && ticket.reference === input.ticketCode)) {
        throw new Error("This ticket is already in your trip history.");
      }
      const held = input.ticketCode.startsWith("SK-REVIEW-") || (input.mode === "metro" && input.distanceKm / input.durationMin * 60 > 65);
      const feederKm = input.mode === "metro+ev-feeder" ? Math.min(1.5, input.distanceKm / 3) : 0;
      const estimate = journeyCarbon(input.distanceKm - feederKm, feederKm);
      const receipt = source === "hosted" ? null : {
        auditId: recordId("MRV"), status: held ? "held" as const : "verified" as const,
        netKg: held ? 0 : Math.max(0, estimate.netKg), greenPoints: held ? 0 : estimate.greenPoints,
      };
      const saved: DmrvRecord = { riderId: rider.id, capturedAt: new Date(now).toISOString(), input, source, receipt };
      rows.push(saved);
      return saved;
    });
    return send(record);
  },
  retry(record: DmrvRecord) {
    return send(record, true);
  },
  async sync(riderId: string, manual = false) {
    const records = await this.list(riderId);
    for (const record of records.filter(({ receipt }) => !receipt)) {
      await send(record, manual).catch(() => {});
    }
    return (await this.list(riderId)).filter(({ receipt }) => !receipt).length;
  },
  auditDemo() {
    return readSample((state) => {
      const records = (state.dmrvRides ?? []).filter((record) => record.source === "showcase");
      const verified = records.filter(({ receipt }) => receipt?.status === "verified");
      return {
        totalKg: verified.reduce((sum, { receipt }) => sum + (receipt?.netKg ?? 0), 0),
        accepted: verified.length,
        held: [
          ...state.flags.filter((flag) => flag.status === "open" && flag.riderId.startsWith("R-"))
            .map(({ id, stationId }) => ({ id, context: stationId.replaceAll("-", " ") })),
          ...records.flatMap(({ receipt }) => receipt?.status === "held" ? [{ id: receipt.auditId, context: "Ticket trip" }] : []),
        ],
      };
    });
  },
};
