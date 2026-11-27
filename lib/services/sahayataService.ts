import { readinessResponse, showcaseReadiness, type NetworkReadiness } from "./network-readiness";
import { readSample } from "./store";

export const sahayataService = {
  async readiness(signal?: AbortSignal): Promise<NetworkReadiness> {
    try {
      const response = await fetch("/api/station-readiness", { signal });
      if (response.ok) return readinessResponse.parse(await response.json());
    } catch { /* Offline and unavailable feeds use the labelled showcase snapshot. */ }
    return showcaseReadiness;
  },
  demoDispatches() {
    return readSample((state) => (state.sahayataDispatches ?? []).filter(({ riderId }) => /^R-\d+$/.test(riderId)));
  },
};
