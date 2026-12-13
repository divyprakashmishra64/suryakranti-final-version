"use client";

import { ArrowUpRight, BusFront, TrainFront, UsersRound } from "lucide-react";
import { useId } from "react";
import { Card } from "@/components/Card";
import { stationName } from "@/components/map-hub/map-copy";
import { localeFor, useI18n } from "@/lib/i18n";
import { arrivalStations, officialBusTimetable, type RideFeed } from "@/lib/services/ride-connect-gateway";

function Countdown({ at, now }: { at: number; now: number }) {
  const { t, language } = useI18n();
  const left = Math.max(0, Math.ceil((at - now) / 1000));
  const minutes = new Intl.NumberFormat(localeFor(language), { useGrouping: false }).format(Math.floor(left / 60));
  const seconds = new Intl.NumberFormat(localeFor(language), { minimumIntegerDigits: 2 }).format(left % 60);
  return <time dateTime={`PT${left}S`} role="timer">{left ? `${minutes}:${seconds}` : t("rideConnect.due")}</time>;
}

export function TransitFeeds({ feed, now, failed, stationId, setStation, onTrack }: {
  feed?: RideFeed;
  now: number;
  failed: boolean;
  stationId: string;
  setStation: (id: string) => void;
  onTrack: (id: string) => void;
}) {
  const { t, language } = useI18n();
  const stationSelect = useId();
  const arrivals = feed?.arrivals.filter((arrival) => arrival.stationId === stationId)
    .sort((one, two) => one.arrivesAt - two.arrivesAt);
  const loading = failed ? t("rideConnect.unavailable") : t("app.loading");

  return <div className="ride-feed-section">
    {feed && <div className="ride-feed-source">
      <span>{t(`rideConnect.${feed.source}`)}</span>
      {feed.source === "demo" && <p>{t("rideConnect.previewData")}</p>}
      {feed.observedAt && <time dateTime={feed.observedAt}>
        {t("rideConnect.reportedAt", { time: new Date(feed.observedAt).toLocaleTimeString(localeFor(language), {
          hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
        }) })}
      </time>}
    </div>}
    <div className="ride-feed-grid">
      <Card as="section" variant="glass" className="ride-feed-card" aria-labelledby="ride-metro-heading">
        <div className="ride-feed-head">
          <span className="ride-icon"><TrainFront size={22} aria-hidden="true" /></span>
          <h2 id="ride-metro-heading">{t("rideConnect.metroStatus")}</h2>
        </div>
        <div className="field ride-station-filter">
          <label htmlFor={stationSelect}>{t("rideConnect.station")}</label>
          <select id={stationSelect} value={stationId} onChange={(event) => setStation(event.currentTarget.value)}>
            {arrivalStations.map((station) => <option key={station.id} value={station.id}>{stationName(station, language)}</option>)}
          </select>
        </div>
        {feed ? (arrivals?.length ? <ul className="ride-arrivals" role="list">
          {arrivals.map((arrival) => <li key={arrival.id}>
            <span>{t(`rideConnect.${arrival.direction}`)}</span><Countdown at={arrival.arrivesAt} now={now} />
          </li>)}
        </ul> : <p className="muted">{t("rideConnect.noArrivals")}</p>) : <p role="status">{loading}</p>}
      </Card>
      <Card as="section" variant="glass" className="ride-feed-card" aria-labelledby="ride-bus-heading">
        <div className="ride-feed-head">
          <span className="ride-icon"><BusFront size={22} aria-hidden="true" /></span>
          <h2 id="ride-bus-heading">{t("rideConnect.busStatus")}</h2>
        </div>
        {feed ? (feed.buses.length ? <ul className="ride-bus-list" role="list">
          {feed.buses.map((bus) => {
            const from = arrivalStations.find(({ id }) => id === bus.from);
            const to = arrivalStations.find(({ id }) => id === bus.to);
            return <li key={bus.id}>
              <div className="ride-bus-title">
                <span>{bus.id}</span>
                <h3>{from ? stationName(from, language) : bus.from} → {to ? stationName(to, language) : bus.to}</h3>
              </div>
              <p>{t("rideConnect.schedule", { first: bus.first, last: bus.last, minutes: bus.headway })}</p>
              <div className="ride-bus-row">
                <span className="ride-crowd" data-crowd={bus.crowd}><UsersRound size={15} aria-hidden="true" /> {t(`rideConnect.${bus.crowd}`)}</span>
                <span className="ride-bus-eta">{t("rideConnect.eta")} <Countdown at={bus.arrivesAt} now={now} /></span>
              </div>
              {(bus.position || bus.path.length > 0) && <button type="button" className="ride-text-button" onClick={() => onTrack(bus.id)}>
                {t(feed.source === "live" && !bus.position ? "rideConnect.showRoute" : "rideConnect.track")} <ArrowUpRight size={15} aria-hidden="true" />
              </button>}
            </li>;
          })}
        </ul> : <p className="muted">{t("rideConnect.noBuses")}</p>) : <p role="status">{loading}</p>}
        <a className="ride-external-link" href={officialBusTimetable} target="_blank" rel="noopener noreferrer">
          {t("rideConnect.timetable")} <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </Card>
    </div>
  </div>;
}
