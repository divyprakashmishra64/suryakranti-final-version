"use client";

import { Phone, TrainFront } from "lucide-react";
import { useRef, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { StatusMessage } from "@/components/Screen";
import { useI18n } from "@/lib/i18n";
import { handicarePhone, sahayataGateway } from "@/lib/services/sahayata-gateway";
import { PreviewDialog } from "./PreviewDialog";

export function SahayataHelpBar() {
  const { t, sahayataAccessible } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<"pending" | "done" | "error">();

  async function simulate() {
    if (status === "pending") return;
    setStatus("pending");
    try {
      await sahayataGateway.previewLongerStop();
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }

  return <aside className="sahayata-help" data-accessible={sahayataAccessible} aria-label={t("sahayata.helpBar")}>
    <div className="sahayata-help-actions">
      <a className="button sahayata-call" href={`tel:+91${handicarePhone}`}>
        <Phone size={18} aria-hidden="true" />
        <span>{t("sahayata.call")} <small>{handicarePhone}</small></span>
      </a>
      <BigButton variant="secondary" className="sahayata-operator" icon={<TrainFront size={18} aria-hidden="true" />}
        onClick={() => { setStatus(undefined); dialog.current?.showModal(); }}>
        <span>{t("sahayata.operator")} <small>{t("sahayata.longer")}</small></span>
      </BigButton>
    </div>
    <PreviewDialog dialogRef={dialog} title={t("sahayata.longer")} id="sahayata-operator-heading">
      <p>{t("sahayata.operatorHint")}</p>
      <BigButton disabled={status === "pending" || status === "done"} onClick={simulate}>{t("sahayata.simulate")}</BigButton>
      {status === "done" && <StatusMessage tone="success">{t("sahayata.simulated")}</StatusMessage>}
      {status === "error" && <StatusMessage tone="error">{t("app.error")}</StatusMessage>}
    </PreviewDialog>
  </aside>;
}
