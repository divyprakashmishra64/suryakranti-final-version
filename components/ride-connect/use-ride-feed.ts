"use client";

import { useEffect, useState } from "react";
import type { RideFeed } from "@/lib/services/ride-connect-gateway";

export function useRideFeed() {
  const [feed, setFeed] = useState<RideFeed>();
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const response = await fetch("/api/ride-feed", { cache: "no-store",
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(6000)]) });
        if (!response.ok) throw new Error("Transit feed unavailable");
        const result: RideFeed = await response.json();
        if (!controller.signal.aborted) {
          setFeed(result);
          setNow(Date.now());
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setFeed(undefined);
          setFailed(true);
        }
      } finally {
        pending = false;
      }
    }
    void refresh();
    const polling = window.setInterval(refresh, 15_000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      controller.abort();
      window.clearInterval(polling);
      window.clearInterval(clock);
    };
  }, []);

  return { feed, now, failed };
}
