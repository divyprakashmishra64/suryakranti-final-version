"use client";

import { ArrowRight, MessageSquareText, Square, TrainFront, Volume2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { Card } from "@/components/Card";
import { useStationReadiness } from "@/components/map/use-station-readiness";
import { stationName } from "@/components/map-hub/map-copy";
import { useSpokenText } from "@/components/ReadAloud";
import { StatusMessage } from "@/components/Screen";
import { formatDate, useI18n } from "@/lib/i18n";
import { liftLabels } from "@/lib/services/network-readiness";
import { nextSahayataStation, sahayataGateway, stationPreview, type TravelerProfile } from "@/lib/services/sahayata-gateway";
import type { Station } from "@/lib/services/types";
import { FacilityStatus } from "./DigitalPass";
import { PreviewDialog } from "./PreviewDialog";

function MobilityGuidance({ stationId }: { stationId: string }) {
  const { t, language } = useI18n();
  const snapshot = useStationReadiness();
  const reported = snapshot.source === "operator" ? snapshot.stations.find(({ station_id }) => station_id === stationId) : undefined;
  const { lift, stairLift } = stationPreview(stationId);
  return <>
    <p className="muted">{t(reported?.observed_at ? "directory.reported" : "sahayata.practiceFacilities", {
      date: reported?.observed_at ? formatDate(reported.observed_at, language, true) : "",
    })}</p>
    <dl className="sahayata-facilities">
    {([["lift", lift], ["stairLift", stairLift], ["ramp", "available"], ["berth", "available"]] as const)
      .map(([field, status]) => <div key={field}>
        <dt>{t(`sahayata.${field}`)}</dt><dd>{reported
          ? field === "lift" && reported.observed_at && reported.lift_status !== "unknown" ? liftLabels[reported.lift_status] : t("directory.unknown")
          : <FacilityStatus status={status} />}</dd>
      </div>)}
    </dl>
  </>;
}

function VisionGuidance({ station }: { station: Station }) {
  const { t, language } = useI18n();
  const { gate, platform } = stationPreview(station.id);
  const { speaking, unavailable, toggle } = useSpokenText(t("sahayata.spoken", {
    station: stationName(station, language), gate, platform,
  }));

  return <div className="sahayata-guidance-items">
    <article><h3>{t("sahayata.tactile")}</h3><p>{t("sahayata.tactileInfo")}</p></article>
    <article><h3>{t("sahayata.brailleLift")}</h3><p>{t("sahayata.brailleInfo")}</p></article>
    <BigButton className="sahayata-read-route" onClick={toggle}
      icon={speaking ? <Square size={23} aria-hidden="true" /> : <Volume2 size={23} aria-hidden="true" />}>
      {t(speaking ? "voice.stop" : "sahayata.speak")}
    </BigButton>
    {unavailable && <p role="status">{t("voice.unavailable")}</p>}
  </div>;
}

function StaffChat() {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<"sent" | "error">();
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !message.trim()) return;
    setBusy(true);
    setResult(undefined);
    try {
      await sahayataGateway.previewStaffMessage();
      setMessage("");
      setResult("sent");
    } catch {
      setResult("error");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <BigButton variant="secondary" icon={<MessageSquareText size={20} aria-hidden="true" />} onClick={() => dialog.current?.showModal()}>
      {t("sahayata.chat")}
    </BigButton>
    <PreviewDialog dialogRef={dialog} title={t("sahayata.chat")} id="sahayata-chat-heading">
      <p>{t("sahayata.chatHint")}</p>
      <form className="stack-tight" onSubmit={submit}>
        <div className="field">
          <label htmlFor="sahayata-chat-message">{t("sahayata.message")}</label>
          <textarea id="sahayata-chat-message" maxLength={280} required value={message} onChange={(event) => setMessage(event.currentTarget.value)} />
        </div>
        <BigButton type="submit" disabled={busy || !message.trim()}>{t("sahayata.send")}</BigButton>
      </form>
      {result && <StatusMessage tone={result === "sent" ? "success" : "error"}>{t(result === "sent" ? "sahayata.sent" : "app.error")}</StatusMessage>}
    </PreviewDialog>
  </>;
}

function HearingGuidance({ station }: { station: Station }) {
  const { t, language } = useI18n();
  const [door, setDoor] = useState(false);
  const nextStation = nextSahayataStation(station.id);

  return <div className="sahayata-guidance-items">
    <article>
      <h3>{t("sahayata.drm")}</h3>
      <p className="sahayata-drm"><TrainFront size={20} aria-hidden="true" />{stationName(station, language)}
        <ArrowRight size={19} aria-hidden="true" />
        <strong><small>{t("sahayata.next")}</small>{stationName(nextStation, language)}</strong>
      </p>
    </article>
    <article className="sahayata-door">
      <h3>{t("sahayata.door")}</h3>
      <p role="status" className="sahayata-door-status" data-active={door}>{t(door ? "sahayata.doorOn" : "sahayata.doorOff")}</p>
      <BigButton variant="secondary" onClick={() => setDoor(!door)}>{t(door ? "sahayata.doorClear" : "sahayata.doorStart")}</BigButton>
    </article>
    <StaffChat />
  </div>;
}

export function Guidance({ profile, station }: { profile: TravelerProfile; station: Station }) {
  const { t, language } = useI18n();
  return <Card as="section" variant="glass" className="sahayata-guidance" aria-labelledby="sahayata-guidance-heading">
    <div className="sahayata-section-head">
      <div>
        <h2 id="sahayata-guidance-heading"><span aria-hidden="true">3</span>{t("sahayata.guidance")}</h2>
        <p>{t("sahayata.guidanceHint", { station: stationName(station, language) })}</p>
      </div>
    </div>
    {profile === "mobility" && <MobilityGuidance stationId={station.id} />}
    {profile === "vision" && <VisionGuidance station={station} />}
    {profile === "hearing" && <HearingGuidance station={station} />}
  </Card>;
}
