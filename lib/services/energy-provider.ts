import { energyFeed, type EnergyStation } from "./energy-gateway";

export async function getEnergyStations(): Promise<EnergyStation[]> {
  const endpoint = process.env.SURYAKRANTI_ENERGY_FEED_URL;
  if (!endpoint) return [];

  try {
    const url = new URL(endpoint);
    if (url.protocol !== "https:" || url.username || url.password) return [];
    const token = process.env.SURYAKRANTI_ENERGY_FEED_TOKEN;
    const response = await fetch(url, {
      headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      redirect: "error",
      signal: AbortSignal.timeout(3500),
      next: { revalidate: 45 },
    });
    if (!response.ok) return [];
    const parsed = energyFeed.safeParse(await response.json());
    return parsed.success ? [...new Map(parsed.data.stations.map((station) => [station.id, station])).values()] : [];
  } catch {
    return [];
  }
}
