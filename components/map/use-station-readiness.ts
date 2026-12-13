"use client";

import { useEffect, useState } from "react";
import { unavailableReadiness, type NetworkReadiness } from "@/lib/services/network-readiness";
import { sahayataService } from "@/lib/services/sahayataService";

export function useStationReadiness() {
  const [snapshot, setSnapshot] = useState<NetworkReadiness>(unavailableReadiness);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      if (document.hidden) return;
      void sahayataService.readiness(controller.signal).then((data) => {
        if (!controller.signal.aborted) setSnapshot(data);
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
      controller.abort();
    };
  }, []);
  return snapshot;
}
