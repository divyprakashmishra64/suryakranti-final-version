import { stations } from "./sample";
import { editSample, readSample, recordId } from "./store";
import { stationAssistanceContact } from "./civic-contacts";

export const sahayataPath = "/dashboard/accessibility";
export const handicarePhone = stationAssistanceContact.phone;
export const travelerProfiles = ["mobility", "vision", "hearing"] as const;
export type TravelerProfile = (typeof travelerProfiles)[number];
export const assistanceTypes = ["wheelchair", "escort", "wideGate", "brailleCard"] as const;
export type Assistance = (typeof assistanceTypes)[number];

const stationIds = ["hazratganj", "charbagh", "alambagh", "munshi-pulia", "ccs-airport"];
export const sahayataStations = stationIds.flatMap((id) => stations.filter((station) => station.id === id));

export type SahayataPreset = { stationId: string; profile: TravelerProfile; aids: Assistance[] };
export type SahayataPass = SahayataPreset & {
  id: string;
  arrival: string;
  attendant: string;
  gate: string;
  lift: "available" | "unavailable";
};
export type SahayataRequest = { id: string; stationId: string; arrival: string; cancelled?: boolean };

const stationPreviews: Record<string, { gate: string; lift: SahayataPass["lift"]; stairLift: SahayataPass["lift"]; platform: number }> = {
  hazratganj: { gate: "A", lift: "available", stairLift: "unavailable", platform: 1 },
  charbagh: { gate: "B", lift: "available", stairLift: "available", platform: 1 },
  alambagh: { gate: "A", lift: "unavailable", stairLift: "available", platform: 1 },
  "munshi-pulia": { gate: "B", lift: "available", stairLift: "available", platform: 2 },
  "ccs-airport": { gate: "A", lift: "available", stairLift: "unavailable", platform: 1 },
};

export function stationPreview(stationId: string) {
  return stationPreviews[stationId] ?? stationPreviews.hazratganj;
}

export function nextSahayataStation(stationId: string) {
  // This stop is omitted by the older trip demo catalogue.
  if (stationId === "alambagh") {
    return { name: "Alambagh Bus Stand", nameHi: "आलमबाग बस स्टैंड", nameAw: "आलमबाग बस अड्डा" };
  }
  const index = stations.findIndex((station) => station.id === stationId);
  return stations[index + 1] ?? stations[index - 1] ?? stations[0];
}

// Replace this local adapter with authenticated UPMRC dispatch and facilities
// APIs. Live bookings should return the assigned staff and meeting details.
export const sahayataGateway = {
  lastPreset(riderId: string): Promise<SahayataPreset | undefined> {
    return readSample((state) => state.sahayataPresets?.[riderId]);
  },
  history(riderId: string): Promise<SahayataRequest[]> {
    return readSample((state, now) => state.sessions.rider?.id === riderId && Date.parse(state.sessions.rider.expiresAt) > now
      ? state.sahayataRequests?.[riderId] ?? [] : []);
  },
  cancel(riderId: string, id: string): Promise<SahayataRequest[]> {
    return editSample((state, now) => {
      if (state.sessions.rider?.id !== riderId || Date.parse(state.sessions.rider.expiresAt) <= now) throw new Error("Session expired");
      const list = state.sahayataRequests?.[riderId] ?? [];
      const request = list.find((entry) => entry.id === id);
      if (!request) throw new Error("Request not found");
      request.cancelled = true;
      if (state.sahayataDispatches) state.sahayataDispatches = state.sahayataDispatches.filter((entry) => entry.id !== id || entry.riderId !== riderId);
      return list;
    });
  },
  book(riderId: string, preset: SahayataPreset, arrival: string): Promise<SahayataPass> {
    return editSample((state, now) => {
      const session = state.sessions.rider;
      if (session?.id !== riderId || Date.parse(session.expiresAt) <= now) throw new Error("Session expired");
      if (!stationIds.includes(preset.stationId) || !travelerProfiles.includes(preset.profile)
        || !preset.aids.length || !preset.aids.every((aid) => assistanceTypes.includes(aid))
        || !Number.isFinite(Date.parse(arrival)) || Date.parse(arrival) <= now) {
        throw new Error("Invalid assistance request");
      }
      const { gate, lift } = stationPreview(preset.stationId);
      (state.sahayataPresets ??= {})[riderId] = { ...preset, aids: [...preset.aids] };
      const id = recordId("SAH");
      const history = state.sahayataRequests ??= {};
      history[riderId] = [{ id, stationId: preset.stationId, arrival }, ...(history[riderId] ?? [])].slice(0, 15);
      if (!session.source && (preset.aids.includes("wheelchair") || preset.aids.includes("escort"))) {
        (state.sahayataDispatches ??= []).push({ id, riderId, stationId: preset.stationId, arrival });
      }
      return { ...preset, id, arrival, attendant: "Aarav Srivastava", gate, lift };
    });
  },
  async previewStaffMessage(): Promise<void> {
    // Connect approved text chat to the station control room here.
  },
  async previewLongerStop(): Promise<void> {
    // Operator alerts require an authorized train-side dispatch integration.
  },
};
