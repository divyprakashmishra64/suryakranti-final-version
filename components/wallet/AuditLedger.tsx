"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { BigButton } from "@/components/BigButton";
import { localeFor, useI18n } from "@/lib/i18n";
import type { CarbonAudit } from "@/lib/services/carbon-audit-store";
import { dmrvService } from "@/lib/services/dmrvService";
import type { DmrvReceipt } from "@/lib/services/dmrv-contract";

type Ledger = { audits: (DmrvReceipt & { createdAt: string })[]; totalKg: number };
const batchKg = 1_000;

function saveReceipt(audit: Ledger["audits"][number], hosted: boolean) {
  const status = audit.status === "held" ? "Held for review" : hosted ? "Ticket evidence verified" : "Device record";
  const text = [
    "Suryakranti · Trip audit receipt", audit.auditId, new Date(audit.createdAt).toISOString(), status,
    `${audit.netKg.toFixed(3)} kg CO₂ estimated · ${audit.greenPoints} Green Points`,
    "Trip estimate. No tradable carbon credit has been issued.",
  ];
  // Receipt fields originate from a validated API or locally generated references.
  const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const body = "<!doctype html><html lang=en><meta charset=utf-8><title>Trip audit receipt</title>"
    + "<style>body{font:16px system-ui;max-width:42rem;margin:3rem auto;padding:1rem}h1{font:2rem Georgia}p{line-height:1.5}</style>"
    + `<h1>${escape(text[0])}</h1>${text.slice(1).map((line) => `<p>${escape(line)}</p>`).join("")}</html>`;
  const href = URL.createObjectURL(new Blob([body], { type: "text/html;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = href;
  link.download = `${audit.auditId}.html`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function AuditLedger({ riderId, hosted, compact = false }: { riderId: string; hosted: boolean; compact?: boolean }) {
  const { language } = useI18n();
  const [printable, setPrintable] = useState<Ledger["audits"][number]>();
  useEffect(() => {
    if (!printable) return;
    const clear = () => setPrintable(undefined);
    window.addEventListener("afterprint", clear);
    const frame = window.requestAnimationFrame(() => window.print());
    return () => {
      window.removeEventListener("afterprint", clear);
      window.cancelAnimationFrame(frame);
    };
  }, [printable]);
  const [ledger, setLedger] = useState<Ledger>();
  const [failed, setFailed] = useState(false);
  const [offset, setOffset] = useState(0);
  const [fullPage, setFullPage] = useState(false);
  useEffect(() => {
    let current: AbortController | undefined;
    async function refresh() {
      current?.abort();
      const controller = new AbortController();
      current = controller;
      try {
        let next: Ledger;
        if (hosted) {
          const response = await fetch(`/api/dmrv?offset=${offset}`, { cache: "no-store", signal: controller.signal });
          if (!response.ok) throw new Error("Audit ledger unavailable");
          const data: { audits: CarbonAudit[]; totalKg: number } = await response.json();
          next = data;
        } else {
          const entries = await dmrvService.list(riderId);
          const audits = entries.flatMap(({ receipt, capturedAt }) => receipt ? [{ ...receipt, createdAt: capturedAt }] : []);
          next = { audits, totalKg: audits.reduce((total, audit) => total + (audit.status === "verified" ? audit.netKg : 0), 0) };
        }
        if (!controller.signal.aborted) {
          setFailed(false);
          setFullPage(hosted && next.audits.length === 100);
          setLedger(next);
        }
      } catch { if (!controller.signal.aborted) setFailed(true); }
    }
    void refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("suryakranti:dmrv-sync", refresh);
    return () => {
      current?.abort();
      window.removeEventListener("online", refresh);
      window.removeEventListener("suryakranti:dmrv-sync", refresh);
    };
  }, [hosted, riderId, offset]);
  const number = new Intl.NumberFormat(localeFor(language), { maximumFractionDigits: 2 });
  const english = language === "en";
  const title = hosted ? (english ? "Verified dMRV Carbon Credit Ledger" : "सत्यापित dMRV कार्बन लेखा")
    : english ? "Trip carbon estimates" : "यात्रा की कार्बन बचत का अनुमान";
  return <section className="panel stack audit-ledger">
    <h2>{title}</h2>
    {printable && createPortal(<article className="audit-print-content" aria-hidden="true">
      <h1>Suryakranti · Trip audit receipt</h1>
      <p>{printable.auditId} · {new Date(printable.createdAt).toISOString()}</p>
      <p>{printable.status === "held" ? "Held for review" : hosted ? "Ticket evidence verified" : "Device record"}</p>
      <p>{number.format(printable.netKg)} kg CO₂ estimated · {number.format(printable.greenPoints)} Green Points</p>
      <p>Trip estimate. No tradable carbon credit has been issued.</p>
    </article>, document.body)}
    {failed ? <p role="status">{english ? "The ledger is unavailable. Reconnect to refresh your records." : "लेखा उपलब्ध नहीं है। फिर से जुड़कर देखें।"}</p>
      : !ledger ? <p role="status">{english ? "Loading trip records…" : "यात्रा का लेखा लोड हो रहा है…"}</p> : <>
        <div className="stack-tight">
          <label><strong>{number.format(ledger.totalKg)} / {number.format(batchKg)} kg CO₂</strong> · {english ? "Batch progress" : "बैच की प्रगति"}
            <progress className="audit-progress" value={Math.min(batchKg, ledger.totalKg)} max={batchKg} />
          </label>
          <p>{english ? "The 1,000 kg milestone tracks trip estimates. Credit issuance requires independent approval." : "1,000 किग्रा का लक्ष्य यात्रा अनुमानों पर आधारित है। क्रेडिट के लिए स्वतंत्र मंज़ूरी चाहिए।"}</p>
        </div>
        {!ledger.audits.length && <p>{english ? "Receipts appear after you log an eligible Metro trip." : "योग्य मेट्रो यात्रा दर्ज करने पर रसीद दिखाई देगी।"}</p>}
        <ul className="native-list">{ledger.audits.slice(0, compact ? 2 : 100).map((audit) => <li key={audit.auditId}>
          <div><code>{audit.auditId}</code> · {audit.status === "held" ? (english ? "Held for review" : "समीक्षा में")
            : hosted ? (english ? "Ticket evidence verified" : "टिकट की पुष्टि हुई") : (english ? "Device record" : "डिवाइस पर दर्ज")}</div>
          <p>{number.format(audit.netKg)} kg CO₂ · {number.format(audit.greenPoints)} GP</p>
          <div className="button-row">
            <BigButton variant="secondary" onClick={() => saveReceipt(audit, hosted)}>{english ? "Download receipt" : "रसीद डाउनलोड करें"}</BigButton>
            <BigButton variant="quiet" onClick={() => setPrintable(audit)}>{english ? "Print receipt" : "रसीद छापें"}</BigButton>
          </div>
        </li>)}</ul>
        {!compact && hosted && (offset > 0 || fullPage) && <div className="button-row">
          <BigButton variant="quiet" disabled={offset === 0} onClick={() => setOffset(offset - 100)}>{english ? "Newer receipts" : "नई रसीदें"}</BigButton>
          <BigButton variant="secondary" disabled={!fullPage} onClick={() => setOffset(offset + 100)}>{english ? "Older receipts" : "पुरानी रसीदें"}</BigButton>
        </div>}
      </>}
  </section>;
}
