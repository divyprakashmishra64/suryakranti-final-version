"use client";

import { useEffect, useState } from "react";
import { demoPoint, distanceMeters, type MapPoint } from "@/lib/services/map-gateway";
import type { StreetMode, StreetRoute } from "@/lib/services/street-routing";
import lucknowRoutes from "@/lib/services/lucknow-street-routes.json";
import { useI18n } from "@/lib/i18n";

const cache = new Map<string, StreetRoute>();
const storageKey = "suryakanti.street-routes";
const bundledRoutes: Record<string, StreetRoute> = lucknowRoutes;

export function useStreetRoute(from: MapPoint, to: MapPoint, device: boolean, enabled = true, mode: StreetMode = "drive") {
  const { routingConsent } = useI18n();
  const blocked = device && !routingConsent;
  const destination = `${to.lng.toFixed(5)},${to.lat.toFixed(5)}`;
  const pair = !enabled || blocked || distanceMeters(from, to) > 150_000 ? "" :
    `${from.lng.toFixed(3)},${from.lat.toFixed(3)};${destination}`;
  const key = pair ? `${mode}:${pair}` : "";
  const fallback = mode === "drive" && !device && from.lat === demoPoint.lat && from.lng === demoPoint.lng
    ? bundledRoutes[destination] : undefined;
  const [result, setResult] = useState<{ key: string; route?: StreetRoute; cached?: boolean }>();

  useEffect(() => {
    if (!pair) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      let stored = cache.get(key);
      if (!device) {
        try {
          const routes = JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Record<string, StreetRoute>;
          stored ??= routes[key] ?? (mode === "drive" ? routes[pair] : undefined);
        } catch {}
      }
      if (stored) { setResult({ key, route: stored, cached: !navigator.onLine }); return; }
      try {
        if (!navigator.onLine) throw new Error("Offline");
        const response = await fetch("/api/street-route", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pair, mode }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
        });
        if (!response.ok) throw new Error("Directions unavailable");
        const route: StreetRoute = await response.json();
        if (controller.signal.aborted) return;
        if (cache.size >= 24) cache.delete(cache.keys().next().value!);
        cache.set(key, route);
        if (!device) {
          try {
            const entries = Object.entries(JSON.parse(localStorage.getItem(storageKey) ?? "{}")).slice(-7);
            localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries([...entries, [key, route]])));
          } catch {}
        }
        setResult({ key, route });
      } catch {
        if (!controller.signal.aborted) setResult({ key, route: fallback, cached: !!fallback });
      }
    }, 1100);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [key, pair, device, fallback, mode]);

  return { route: result?.key === key ? result.route : undefined,
    cached: result?.key === key && result.cached, loading: !!key && result?.key !== key, blocked };
}
