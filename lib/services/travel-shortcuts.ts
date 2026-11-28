import type { TravelShortcuts } from "./commuter-search";
import { editSample, readSample } from "./store";

export const emptyShortcuts: TravelShortcuts = { recent: [], saved: [] };

export function loadTravelShortcuts(id: string) {
  return readSample((state, now) => state.sessions.rider?.id === id && Date.parse(state.sessions.rider.expiresAt) > now
    ? state.travelShortcuts?.[id] ?? emptyShortcuts : emptyShortcuts);
}

export function changeTravelShortcuts(id: string, change: (previous: TravelShortcuts) => TravelShortcuts) {
  return editSample((state, now) => {
    const owner = state.sessions.rider;
    if (owner?.id !== id || Date.parse(owner.expiresAt) <= now) return emptyShortcuts;
    const records = state.travelShortcuts ??= {};
    return records[id] = change(records[id] ?? emptyShortcuts);
  });
}

export function toggleSaved(item: string, saved: string[]) {
  return saved.includes(item) ? saved.filter((entry) => entry !== item) : [item, ...saved].slice(0, 12);
}
