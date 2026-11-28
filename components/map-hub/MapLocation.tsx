"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { demoPoint, type MapPoint } from "@/lib/services/map-gateway";

type LocationStatus = "demo" | "locating" | "device" | "lastKnown" | "denied" | "unavailable";
type Location = {
  point: MapPoint;
  accuracy: number | null;
  status: LocationStatus;
  tracking: boolean;
  start: () => void;
  stop: () => void;
};

const MapLocationContext = createContext<Location | null>(null);

export function MapLocationProvider({ active, children }: { active: boolean; children: ReactNode }) {
  const [point, setPoint] = useState(demoPoint);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [status, setStatus] = useState<LocationStatus>("demo");
  const [tracking, setTracking] = useState(false);
  const watch = useRef<number | null>(null);
  const hasFix = useRef(false);

  const clear = useCallback(() => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
  }, []);

  const stop = useCallback(() => {
    clear();
    hasFix.current = false;
    setTracking(false);
    setPoint(demoPoint);
    setAccuracy(null);
    setStatus("demo");
  }, [clear]);

  useEffect(() => clear, [clear]);
  useEffect(() => {
    const suspend = () => { if (document.hidden && watch.current !== null) stop(); };
    document.addEventListener("visibilitychange", suspend);
    window.addEventListener("suryakranti:session-ended", stop);
    return () => {
      document.removeEventListener("visibilitychange", suspend);
      window.removeEventListener("suryakranti:session-ended", stop);
    };
  }, [stop]);

  const start = useCallback(() => {
    if (!active || watch.current !== null) return;
    if (!navigator.geolocation) { setStatus("unavailable"); return; }
    setTracking(true);
    setStatus("locating");

    const id = navigator.geolocation.watchPosition(({ coords }) => {
      if (watch.current !== id) return;
      hasFix.current = true;
      setPoint({ lat: coords.latitude, lng: coords.longitude });
      setAccuracy(Number.isFinite(coords.accuracy) ? coords.accuracy : null);
      setStatus("device");
    }, (error) => {
      if (watch.current !== id) return;
      if (error.code === error.PERMISSION_DENIED) {
        stop();
        setStatus("denied");
      } else {
        setStatus(hasFix.current ? "lastKnown" : "unavailable");
      }
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 });
    watch.current = id;
  }, [active, stop]);

  return <MapLocationContext.Provider value={{ point, accuracy, status, tracking, start, stop }}>{children}</MapLocationContext.Provider>;
}

export function useMapLocation() {
  const location = useContext(MapLocationContext);
  if (!location) throw new Error("MapLocationProvider is required");
  return location;
}
