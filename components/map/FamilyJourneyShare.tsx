"use client";

import { useState, type FormEvent } from "react";
import { BigButton } from "@/components/BigButton";
import { StatusMessage } from "@/components/Screen";
import { useI18n } from "@/lib/i18n";
import type { MapPoint } from "@/lib/services/map-gateway";

export function FamilyJourneyShare({ journey, path, location }: { journey: string; path: string; location?: MapPoint }) {
  const { t } = useI18n();
  const [phone, setPhone] = useState("");
  const [includeLocation, setIncludeLocation] = useState(false);
  const [draft, setDraft] = useState<{ phone: string; text: string; location: boolean }>();
  const [invalid, setInvalid] = useState(false);
  const [copied, setCopied] = useState(false);
  const validDraft = draft && (!draft.location || Boolean(location));

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const recipient = phone.trim().replace(/[\s()-]/g, "");
    const normalized = /^\d{10}$/.test(recipient) ? `+91${recipient}` : recipient;
    if (!/^\+[1-9]\d{7,14}$/.test(normalized)) { setInvalid(true); return; }
    const url = new URL(path, window.location.origin).href;
    const hasLocation = Boolean(location && includeLocation);
    const approximate = location && hasLocation ? `\n${t("family.approximate", {
      point: `${location.lat.toFixed(3)}, ${location.lng.toFixed(3)}`,
    })}` : "";
    setDraft({ phone: normalized, text: `${t("family.message", { journey })}\n${url}${approximate}`, location: hasLocation });
  }

  function clear() { setDraft(undefined); setCopied(false); setInvalid(false); }

  return <details>
    <summary>{t("family.heading")}</summary>
    <form className="stack-tight" onSubmit={prepare}>
      <p className="muted">{t("family.hint")}</p>
      <label className="field">{t("family.phone")}
        <input type="tel" value={phone} onChange={(event) => { clear(); setPhone(event.currentTarget.value); }}
          maxLength={24} autoComplete="off" required aria-invalid={invalid || undefined} />
      </label>
      {invalid && <StatusMessage tone="error">{t("family.invalid")}</StatusMessage>}
      {location && <label className="check-row"><input type="checkbox" checked={includeLocation}
        onChange={(event) => { clear(); setIncludeLocation(event.currentTarget.checked); }} />{t("family.location")}</label>}
      <BigButton type="submit" variant="secondary">{t("family.prepare")}</BigButton>
    </form>
    {validDraft && <div className="stack-tight">
      <label className="field">{t("family.preview")}<textarea readOnly rows={4} value={draft.text} /></label>
      <a className="button button-secondary" href={`sms:${draft.phone}?body=${encodeURIComponent(draft.text)}`}>{t("family.open")}</a>
      <BigButton type="button" variant="quiet" onClick={clear}>{t("app.cancel")}</BigButton>
      <BigButton type="button" variant="quiet" onClick={() => void navigator.clipboard?.writeText(draft.text)
        .then(() => setCopied(true), () => setCopied(false))}>{t("family.copy")}</BigButton>
      {copied && <StatusMessage>{t("family.copied")}</StatusMessage>}
    </div>}
  </details>;
}
