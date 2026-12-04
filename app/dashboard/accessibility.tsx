"use client";

import { Accessibility, EarOff, EyeOff } from "lucide-react";
import { useState } from "react";
import { useRiderSession } from "@/components/AppShell";
import { Booking } from "@/components/sahayata/Booking";
import { Guidance } from "@/components/sahayata/Guidance";
import { useI18n } from "@/lib/i18n";
import { sahayataStations, travelerProfiles, type TravelerProfile } from "@/lib/services/sahayata-gateway";
import "@/components/dashboard/dashboard-tabs.css";
import "./accessibility.css";

const profileIcons = { mobility: Accessibility, vision: EyeOff, hearing: EarOff };

export default function AccessibilityScreen({ charbaghWheelchair, initialStation }: { charbaghWheelchair: boolean; initialStation?: string }) {
  const { t, sahayataAccessible, setPreferences } = useI18n();
  const { id, source } = useRiderSession();
  const [profile, setProfile] = useState<TravelerProfile>("mobility");
  const [stationId, setStation] = useState(initialStation ?? "hazratganj");
  const station = sahayataStations.find((item) => item.id === stationId) ?? sahayataStations[0];

  return <main className="sahayata" id="main-content" tabIndex={-1} data-accessible={sahayataAccessible}>
    <div className="sahayata-content">
      <header className="sahayata-hero civic-jali">
        <div>
          <h1>{t("sahayata.name")}</h1>
          <p>{t("sahayata.intro")}</p>
        </div>
        <label className="sahayata-toggle sahayata-view">
          <input type="checkbox" role="switch" checked={sahayataAccessible} aria-describedby="sahayata-view-hint"
            aria-label={t("sahayata.accessible")} onChange={(event) => setPreferences({ sahayataAccessible: event.currentTarget.checked })} />
          <span>{t("sahayata.accessible")}<small id="sahayata-view-hint">{t("sahayata.viewHint")}</small></span>
        </label>
      </header>
      <section className="sahayata-profiles" aria-labelledby="sahayata-profile-heading">
        <h2 id="sahayata-profile-heading"><span aria-hidden="true">1</span>{t("sahayata.profile")}</h2>
        <fieldset aria-labelledby="sahayata-profile-heading">
          {travelerProfiles.map((option) => {
            const Icon = profileIcons[option];
            return <label key={option}>
              <input className="sr-only" type="radio" name="sahayata-profile" value={option}
                checked={profile === option} onChange={() => setProfile(option)} />
              <span><Icon size={24} aria-hidden="true" />{t(`sahayata.${option}`)}</span>
            </label>;
          })}
        </fieldset>
      </section>
      <div className="civic-bento sahayata-bento">
        <Booking riderId={id} profile={profile} setProfile={setProfile} stationId={station.id} setStation={setStation}
          wheelchairPreset={charbaghWheelchair} hosted={source === "hosted"} />
        <Guidance profile={profile} station={station} />
      </div>
    </div>
  </main>;
}
