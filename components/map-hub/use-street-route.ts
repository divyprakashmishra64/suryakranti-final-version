"use client";

import { useEffect, useState } from "react";
import { demoPoint, distanceMeters, type MapPoint } from "@/lib/services/map-gateway";
import { requestStreetRoute, type StreetRoute } from "@/lib/services/street-routing";
import lucknowRoutes from "@/lib/services/lucknow-street-routes.json";
import { useI18n } from "@/lib/i18n";

const cache = new Map<string, StreetRoute>();
const storageKey = "suryakanti.street-routes";
const bundledRoutes: Record<string, StreetRoute> = lucknowRoutes;

export function useStreetRoute(from: MapPoint, to: MapPoint, device: boolean, enabled = true) {
  const { routingConsent } = useI18n();
  const blocked = device && !routingConsent;
  const destination = `${to.lng.toFixed(5)},${to.lat.toFixed(5)}`;
  const pair = !enabled || blocked || distanceMeters(from, to) > 150_000 ? "" :
    `${from.lng.toFixed(3)},${from.lat.toFixed(3)};${destination}`;
  const fallback = !device && from.lat === demoPoint.lat && from.lng === demoPoint.lng ? bundledRoutes[destination] : undefined;
  const [result, setResult] = useState<{ pair: string; route?: StreetRoute; cached?: boolean }>();

  useEffect(() => {
    if (!pair) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      let stored = cache.get(pair);
      if (!device) {
        try { stored ??= (JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Record<string, StreetRoute>)[pair]; } catch {}
      }
      if (stored) { setResult({ pair, route: stored, cached: !navigator.onLine }); return; }
      try {
        if (!navigator.onLine) throw new Error("Offline");
        const route = await requestStreetRoute(pair, AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]));
        if (controller.signal.aborted) return;
        if (cache.size >= 24) cache.delete(cache.keys().next().value!);
        cache.set(pair, route);
        if (!device) {
          try {
            const entries = Object.entries(JSON.parse(localStorage.getItem(storageKey) ?? "{}")).slice(-7);
            localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries([...entries, [pair, route]])));
          } catch {}
        }
        setResult({ pair, route });
      } catch {
        if (!controller.signal.aborted) setResult({ pair, route: fallback, cached: !!fallback });
      }
    }, 1100);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [pair, device, fallback]);

  return { route: result?.pair === pair ? result.route : undefined,
    cached: result?.pair === pair && result.cached, loading: !!pair && result?.pair !== pair, blocked };
}
