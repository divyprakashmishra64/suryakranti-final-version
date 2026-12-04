"use client";

import { ClipboardCheck, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { Card } from "@/components/Card";
import { stationName } from "@/components/map-hub/map-copy";
import { StatusMessage } from "@/components/Screen";
import { formatDate, useI18n } from "@/lib/i18n";
import { assistanceTypes, sahayataGateway, sahayataStations, type Assistance, type SahayataPass, type SahayataPreset, type SahayataRequest, type TravelerProfile } from "@/lib/services/sahayata-gateway";
import { DispatchHistory } from "./DispatchHistory";
import { DigitalPass } from "./DigitalPass";

function upcomingArrival() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(Date.now() + 30 * 60_000).replace(" ", "T");
}

export function Booking({ riderId, stationId, setStation, profile, setProfile, wheelchairPreset, hosted }: {
  riderId: string;
  stationId: string;
  setStation: (station: string) => void;
  profile: TravelerProfile;
  setProfile: (profile: TravelerProfile) => void;
  wheelchairPreset: boolean;
  hosted: boolean;
}) {
  const { language, t } = useI18n();
  const [arrival, setArrival] = useState("");
  const [aids, setAids] = useState<Assistance[]>(wheelchairPreset ? ["wheelchair"] : []);
  const [dispatchRevision, setDispatchRevision] = useState(0);
  const [preset, setPreset] = useState<SahayataPreset>();
  const [pass, setPass] = useState<SahayataPass>();
  const [history, setHistory] = useState<SahayataRequest[]>([]);
  const [cancelling, setCancelling] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"time" | "aid" | "service">();
  const [repeated, setRepeated] = useState(false);
  const arrivalField = useRef<HTMLInputElement>(null);
  const firstAid = useRef<HTMLInputElement>(null);
  const passHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (hosted) return;
    let active = true;
    void sahayataGateway.lastPreset(riderId).then((saved) => {
      if (active) setPreset(saved);
    }, () => {});
    void sahayataGateway.history(riderId).then((items) => { if (active) setHistory(items); });
    return () => { active = false; };
  }, [riderId, hosted]);

  useEffect(() => {
    if (pass) passHeading.current?.focus();
  }, [pass]);

  function repeat() {
    if (!preset) return;
    setArrival(upcomingArrival());
    setStation(preset.stationId);
    setProfile(preset.profile);
    setAids(preset.aids);
    setError(undefined);
    setRepeated(true);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const timestamp = Date.parse(`${arrival}+05:30`);
    if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
      setError("time");
      arrivalField.current?.focus();
      return;
    }
    if (!aids.length) {
      setError("aid");
      firstAid.current?.focus();
      return;
    }
    setBusy(true);
    setError(undefined);
    setRepeated(false);
    const choices = { stationId, profile, aids };
    try {
      if (hosted) {
        const response = await fetch("/api/sahayata", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...choices, arrival: new Date(timestamp).toISOString() }),
          signal: AbortSignal.timeout(8000),
        });
        if (response.status !== 409 && !response.ok) throw new Error("Station dispatch is unavailable");
        setDispatchRevision((value) => value + 1);
        setPreset(choices);
        return;
      }
      setPass(await sahayataGateway.book(riderId, choices, new Date(timestamp).toISOString()));
      setPreset(choices);
      setHistory(await sahayataGateway.history(riderId));
    } catch {
      setError("service");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <Card as="section" variant="glass" className="sahayata-booking" aria-labelledby="sahayata-booking-heading">
      <div className="sahayata-section-head">
        <div>
          <h2 id="sahayata-booking-heading"><span aria-hidden="true">2</span>{t("sahayata.booking")}</h2>
          <p>{hosted ? t("sahayata.dispatchHint") : t("sahayata.demoBooking")}</p>
        </div>
        <BigButton variant="secondary" className="sahayata-repeat" disabled={!preset || busy}
          title={preset ? undefined : t("sahayata.noPreset")} icon={<RotateCcw size={17} aria-hidden="true" />} onClick={repeat}>
          {t("sahayata.repeat")}
        </BigButton>
      </div>
      {repeated && <StatusMessage>{t("sahayata.repeated")}</StatusMessage>}
      <form className="sahayata-form" onSubmit={submit} aria-busy={busy}>
        <div className="sahayata-form-fields">
          <div className="field">
            <label htmlFor="sahayata-station">{t("sahayata.station")}</label>
            <select id="sahayata-station" value={stationId} disabled={busy} onChange={(event) => setStation(event.currentTarget.value)}>
              {sahayataStations.map((station) => <option key={station.id} value={station.id}>{stationName(station, language)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="sahayata-arrival">{t("sahayata.arrival")}</label>
            <input ref={arrivalField} id="sahayata-arrival" type="datetime-local" required disabled={busy} value={arrival}
              aria-invalid={error === "time" || undefined} aria-describedby={error === "time" ? "sahayata-time-error" : undefined}
              onChange={(event) => { setArrival(event.currentTarget.value); if (error === "time") setError(undefined); }} />
            {error === "time" && <p className="sahayata-error" id="sahayata-time-error" role="alert">{t("sahayata.arrivalError")}</p>}
          </div>
        </div>
        <fieldset className="sahayata-aids" disabled={busy} aria-describedby={error === "aid" ? "sahayata-aids-error" : undefined}>
          <legend>{t("sahayata.aids")}</legend>
          <div>
            {assistanceTypes.map((aid, index) => <label key={aid}>
              <input type="checkbox" ref={index === 0 ? firstAid : undefined} checked={aids.includes(aid)} onChange={(event) => {
                const checked = event.currentTarget.checked;
                setAids((current) => checked ? [...current, aid] : current.filter((item) => item !== aid));
                if (error === "aid") setError(undefined);
              }} />
              <span>{t(`sahayata.${aid}`)}</span>
            </label>)}
          </div>
          {error === "aid" && <p className="sahayata-error" id="sahayata-aids-error" role="alert">{t("sahayata.aidError")}</p>}
        </fieldset>
        {error === "service" && <StatusMessage tone="error">{t(hosted ? "sahayata.dispatchFail" : "app.error")}</StatusMessage>}
        <BigButton className="sahayata-book-submit" type="submit" disabled={busy} icon={<ClipboardCheck size={20} aria-hidden="true" />}>
          {t(busy ? "trip.working" : hosted ? "sahayata.requestStation" : "sahayata.createPass")}
        </BigButton>
      </form>
    </Card>
    {hosted && <DispatchHistory revision={dispatchRevision} />}
    {pass && <DigitalPass pass={pass} headingRef={passHeading} key={pass.id} />}
    {history.length > 0 && <details className="panel stack-tight sahayata-history">
      <summary>{t("sahayata.history")}</summary>
      <ul className="native-list">{history.map((item) => {
        const station = sahayataStations.find(({ id }) => id === item.stationId);
        return <li key={item.id}>
          <strong>{station ? stationName(station, language) : item.stationId}</strong>
          <p>{formatDate(item.arrival, language, true)} IST · <code>{item.id}</code></p>
          <p>{t(item.cancelled ? "sahayata.cancelled" : "sahayata.practiceOnly")}</p>
          {!item.cancelled && <BigButton variant="quiet" disabled={Boolean(cancelling)} onClick={async () => {
            setCancelling(item.id);
            setError(undefined);
            try {
              setHistory(await sahayataGateway.cancel(riderId, item.id));
              if (pass?.id === item.id) setPass(undefined);
            } catch { setError("service"); }
            finally { setCancelling(undefined); }
          }}>{t(cancelling === item.id ? "trip.working" : "sahayata.cancelPreview")}</BigButton>}
        </li>;
      })}</ul>
    </details>}
  </>;
}
