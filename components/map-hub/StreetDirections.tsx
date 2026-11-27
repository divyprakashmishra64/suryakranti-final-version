"use client";

import { useI18n } from "@/lib/i18n";
import Link from "next/link";
import { distanceLabel } from "./map-copy";
import type { useStreetRoute } from "./use-street-route";

export function StreetDirections({ route, cached, loading, blocked }: ReturnType<typeof useStreetRoute>) {
  const { t, language } = useI18n();
  if (blocked) return <p className="map-hub-route-note">Allow GPS sharing for street directions in <Link href="/settings">Settings</Link>. The dashed line shows direct distance.</p>;
  if (!route) return <p role="status" className="map-hub-route-note">
    {loading ? "Finding a road route…" : "Street directions unavailable. The dashed line shows direct distance."}
  </p>;
  return <details className="street-directions" open>
    <summary>Driving directions · {distanceLabel(route.meters, language, t)} · ~{Math.max(1, Math.round(route.seconds / 60))} min{cached ? " · saved route" : ""}</summary>
    <ol>{route.steps.map(({ text, meters, seconds }, index) => <li key={index}>{text}
      {meters > 0 && <small> · {distanceLabel(meters, language, t)} · {seconds < 60 ? "<1" : Math.round(seconds / 60)} min</small>}
    </li>)}</ol>
    <small><a href="https://project-osrm.org/" target="_blank" rel="noreferrer">OSRM</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></small>
  </details>;
}
