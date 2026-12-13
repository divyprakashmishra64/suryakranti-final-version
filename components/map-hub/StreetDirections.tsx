"use client";

import { useI18n } from "@/lib/i18n";
import type { StreetRoute } from "@/lib/services/street-routing";
import Link from "next/link";
import { distanceLabel } from "./map-copy";
import type { useStreetRoute } from "./use-street-route";

const maneuverKeys: Record<string, string> = {
  depart: "depart", arrive: "arrive", turn: "turn", "end of road": "turn", "roundabout turn": "turn",
  roundabout: "roundabout", rotary: "roundabout", "exit roundabout": "exit", "exit rotary": "exit",
  "on ramp": "slipRoad", "off ramp": "slipRoad", fork: "keep", merge: "merge",
};
const directionKeys: Record<string, string> = {
  left: "left", right: "right", "slight left": "slightLeft", "slight right": "slightRight",
  "sharp left": "sharpLeft", "sharp right": "sharpRight", straight: "straight",
};

function stepLabel(step: StreetRoute["steps"][number], t: ReturnType<typeof useI18n>["t"]) {
  const maneuver = maneuverKeys[step.maneuver ?? ""] ?? "continue";
  const direction = directionKeys[step.modifier ?? ""];
  const directional = ["turn", "continue", "keep", "slipRoad"].includes(maneuver);
  let action = t(`street.step.${directional && step.modifier === "uturn" ? "uturn" : maneuver}`);
  if (directional && direction) action = t("street.withDirection", { action, direction: t(`street.side.${direction}`) });
  if (step.exit) {
    const exit = t("street.step.numberedExit", { number: step.exit });
    action = maneuver === "exit" ? exit : t("street.withExit", { action, exit });
  }
  return step.road ? t("street.onRoad", { action, road: step.road }) : action;
}

export function StreetDirections({ route, cached, loading, blocked }: ReturnType<typeof useStreetRoute>) {
  const { t, language } = useI18n();
  if (blocked) return <p className="map-hub-route-note">{t("street.gpsBeforeSettings")} <Link href="/settings">{t("settings.title")}</Link>{t("street.gpsAfterSettings")}</p>;
  if (!route) return <p role="status" className="map-hub-route-note">
    {t(loading ? "street.finding" : "street.unavailable")}
  </p>;
  const modeLabel = route.mode === "walk" ? "street.walking" : route.mode === "cycle" ? "street.cycling" : "street.driving";
  const community = route.community && (route.mode === "walk" || route.mode === "cycle");
  return <details className="street-directions" open>
    <summary>{t(modeLabel)} · {distanceLabel(route.meters, language, t)} · ~{t("journey.minutes", { value: Math.max(1, Math.round(route.seconds / 60)) })}
      {cached && <> · {t("street.saved")}</>}</summary>
    <ol>{route.steps.map((step, index) => <li key={index}>
      {step.maneuver ? stepLabel(step, t) : <span lang="en">{step.text}</span>}
      {step.meters > 0 && <small> · {distanceLabel(step.meters, language, t)} · {t("journey.minutes", {
        value: step.seconds < 60 ? "<1" : Math.round(step.seconds / 60),
      })}</small>}
    </li>)}</ol>
    <small>
      <a href={community ? "https://routing.openstreetmap.de/" : "https://project-osrm.org/"} target="_blank" rel="noreferrer">{community ? "OSRM via FOSSGIS" : "OSRM"}</a>
      {" · "}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
      {community && <> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">{t("street.linkMapIssue")}</a></>}
    </small>
  </details>;
}
