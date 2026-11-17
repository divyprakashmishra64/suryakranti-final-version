"use client";

import { CircleCheck, Info, Share2, TicketCheck } from "lucide-react";
import { useId, useState, type Ref } from "react";
import { BigButton } from "@/components/BigButton";
import { Card } from "@/components/Card";
import { stationName } from "@/components/map-hub/map-copy";
import { formatDate, useI18n } from "@/lib/i18n";
import { sahayataStations, type SahayataPass } from "@/lib/services/sahayata-gateway";

export function FacilityStatus({ status }: { status: SahayataPass["lift"] }) {
  const { t } = useI18n();
  const Icon = status === "available" ? CircleCheck : Info;
  return <span className="sahayata-facility-status" data-status={status}><Icon size={17} aria-hidden="true" />
    {t(`sahayata.${status}`)}
  </span>;
}

export function DigitalPass({ pass, headingRef }: { pass: SahayataPass; headingRef: Ref<HTMLHeadingElement> }) {
  const { t, language } = useI18n();
  const [share, setShare] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [busy, setBusy] = useState(false);
  const summaryId = useId();
  const station = sahayataStations.find(({ id }) => id === pass.stationId);
  const name = station ? stationName(station, language) : pass.stationId;
  const time = formatDate(pass.arrival, language, true);
  const summary = [
    `${t("sahayata.pass")} · ${t("sahayata.demo")}`, pass.id, `${name} · ${time} (IST)`,
    `${t("sahayata.attendant")} – ${pass.attendant}`, `${t("sahayata.gate")} – ${pass.gate}`,
    `${t("sahayata.lift")} – ${t(`sahayata.${pass.lift}`)}`,
  ].join("\n");

  async function shareSummary() {
    if (busy) return;
    if (!navigator.share) {
      setFallback(true);
      return;
    }
    setBusy(true);
    try {
      await navigator.share({ title: t("sahayata.pass"), text: summary });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setFallback(true);
    } finally {
      setBusy(false);
    }
  }

  return <Card as="section" variant="glass" className="sahayata-pass" aria-labelledby="sahayata-pass-heading">
    <header className="sahayata-section-head">
      <div>
        <span className="sahayata-demo"><TicketCheck size={17} aria-hidden="true" />{t("sahayata.demo")}</span>
        <h2 ref={headingRef} tabIndex={-1} id="sahayata-pass-heading">{t("sahayata.pass")}</h2>
        <p>{name} · {time} (IST)</p>
      </div>
      <span className="sahayata-pass-id">{pass.id}</span>
    </header>
    <dl className="sahayata-pass-details">
      <div><dt>{t("sahayata.attendant")}</dt><dd>{pass.attendant}</dd></div>
      <div><dt>{t("sahayata.gate")}</dt><dd>{pass.gate}</dd></div>
      <div><dt>{t("sahayata.lift")}</dt><dd><FacilityStatus status={pass.lift} /></dd></div>
    </dl>
    <label className="sahayata-toggle">
      <input type="checkbox" role="switch" checked={share} onChange={(event) => {
        setShare(event.currentTarget.checked);
        setFallback(false);
      }} />
      <span>{t("sahayata.share")}</span>
    </label>
    {share && <div className="sahayata-share-details">
      <p>{t("sahayata.shareHint")}</p>
      <BigButton variant="secondary" disabled={busy} onClick={shareSummary} icon={<Share2 size={18} aria-hidden="true" />}>
        {t("sahayata.shareAction")}
      </BigButton>
      {fallback && <div className="field">
        <label htmlFor={summaryId}>{t("sahayata.copy")}</label>
        <textarea id={summaryId} readOnly value={summary} onFocus={(event) => event.currentTarget.select()} />
      </div>}
    </div>}
  </Card>;
}
