"use client";

import { useEffect, useState } from "react";
import { rideFeedGateway, type RideFeed } from "@/lib/services/ride-connect-gateway";

export function useRideFeed() {
  const [feed, setFeed] = useState<RideFeed>();
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const result = await rideFeedGateway.read();
        if (active) {
          setFeed(result);
          setNow(Date.now());
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        pending = false;
      }
    }
    void refresh();
    const polling = window.setInterval(refresh, 15_000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      active = false;
      window.clearInterval(polling);
      window.clearInterval(clock);
    };
  }, []);

  return { feed, now, failed };
}
