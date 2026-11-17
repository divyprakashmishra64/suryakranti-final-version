"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { demoPoint, isInMapBounds } from "@/lib/services/map-gateway";

type LocationStatus = "demo" | "locating" | "device" | "lastKnown" | "denied" | "unavailable" | "outside";

export function useMapLocation() {
  const [point, setPoint] = useState(demoPoint);
  const [status, setStatus] = useState<LocationStatus>("demo");
  const [tracking, setTracking] = useState(false);
  const watch = useRef<number | null>(null);
  const hasDeviceFix = useRef(false);

  const clearWatch = useCallback(() => {
    if (watch.current === null) return;
    navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
  }, []);

  useEffect(() => clearWatch, [clearWatch]);

  function stop() {
    clearWatch();
    hasDeviceFix.current = false;
    setTracking(false);
    setPoint(demoPoint);
    setStatus("demo");
  }

  function start() {
    if (watch.current !== null) return;
    if (!navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    setTracking(true);
    setStatus("locating");
    // This is the device-only geolocation adapter. Integrate a native location
    // provider here if the app gains one. Coordinates are kept in memory.
    const id = navigator.geolocation.watchPosition(({ coords }) => {
      if (watch.current !== id) return;
      const next = { lat: coords.latitude, lng: coords.longitude };
      const covered = isInMapBounds(next);
      hasDeviceFix.current = covered;
      setPoint(covered ? next : demoPoint);
      setStatus(covered ? "device" : "outside");
    }, (error) => {
      if (watch.current !== id) return;
      if (error.code === error.PERMISSION_DENIED) {
        clearWatch();
        hasDeviceFix.current = false;
        setTracking(false);
        setPoint(demoPoint);
        setStatus("denied");
      } else {
        // A device can lose its fix temporarily and report another position later.
        setStatus(hasDeviceFix.current ? "lastKnown" : "unavailable");
      }
    }, { timeout: 12000, maximumAge: 10000 });
    watch.current = id;
  }

  return { point, status, tracking, start, stop };
}
