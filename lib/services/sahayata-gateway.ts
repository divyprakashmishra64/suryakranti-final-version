import { mappedStations } from "./map-gateway";
import { editSample, readSample, recordId } from "./store";
import { stationAssistanceContact } from "./civic-contacts";

export const sahayataPath = "/dashboard/accessibility";
export const handicarePhone = stationAssistanceContact.phone;
export const travelerProfiles = ["mobility", "vision", "hearing"] as const;
export type TravelerProfile = (typeof travelerProfiles)[number];
export const assistanceTypes = ["wheelchair", "escort", "wideGate", "brailleCard"] as const;
export type Assistance = (typeof assistanceTypes)[number];

const stationIds = ["hazratganj", "charbagh", "alambagh", "munshi-pulia", "ccs-airport"];
export const sahayataStations = stationIds.flatMap((id) => mappedStations.filter(({ station }) => station.id === id).map(({ station }) => station));

export type SahayataPreset = { stationId: string; profile: TravelerProfile; aids: Assistance[] };
export type SahayataPass = SahayataPreset & {
  id: string;
  arrival: string;
};
export type SahayataRequest = { id: string; stationId: string; arrival: string; cancelled?: boolean };

export function nextSahayataStation(stationId: string) {
  const index = mappedStations.findIndex(({ station }) => station.id === stationId);
  return (mappedStations[index + 1] ?? mappedStations[index - 1] ?? mappedStations[0]).station;
}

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
      (state.sahayataPresets ??= {})[riderId] = { ...preset, aids: [...preset.aids] };
      const id = recordId("SAH");
      const history = state.sahayataRequests ??= {};
      history[riderId] = [{ id, stationId: preset.stationId, arrival }, ...(history[riderId] ?? [])].slice(0, 15);
      if (!session.source && (preset.aids.includes("wheelchair") || preset.aids.includes("escort"))) {
        (state.sahayataDispatches ??= []).push({ id, riderId, stationId: preset.stationId, arrival });
      }
      return { ...preset, id, arrival, aids: [...preset.aids] };
    });
  },
  async previewStaffMessage(): Promise<void> {
    // Connect approved text chat to the station control room here.
  },
  async previewLongerStop(): Promise<void> {
    // Operator alerts require an authorized train-side dispatch integration.
  },
};
