"use client";

import { Leaf } from "lucide-react";
import { useId, type CSSProperties } from "react";
import { Card } from "@/components/Card";
import { localeFor, useI18n } from "@/lib/i18n";
import { sampleWeeklySavings } from "@/lib/services/dashboard-gateway";
import type { DmrvRecord } from "@/lib/services/dmrv-contract";

const weekDay = 86_400_000;

export function WeeklySavings({ ledger, verified }: {
  ledger?: { receipts: DmrvRecord[]; timestamp: number }; verified?: { values: number[]; timestamp: number };
}) {
  const heading = useId();
  const { language, t } = useI18n();
  const locale = localeFor(language);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const timestamp = verified?.timestamp ?? ledger?.timestamp;
  const timeZone = timestamp === undefined ? "UTC" : "Asia/Kolkata";
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone });
  const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone });
  const dates = Array.from({ length: 7 }, (_, index) => new Date(timestamp === undefined
    ? Date.UTC(2024, 0, 1 + index) : timestamp - (6 - index) * weekDay));
  const savings = verified?.values ?? (ledger ? dates.map((day) => ledger.receipts
    .filter((record) => record.receipt?.status === "verified" && dateKey.format(new Date(record.capturedAt)) === dateKey.format(day))
    .reduce((total, { receipt }) => total + (receipt?.netKg ?? 0), 0)) : sampleWeeklySavings);
  const max = Math.max(.01, ...savings);
  const total = savings.reduce((sum, value) => sum + value, 0);

  return <Card as="section" variant="glass" className="weekly-savings" aria-labelledby={heading}>
    <header>
      <div><h2 id={heading}>{t("dashboard.weeklySavings")}</h2><p>{t(timestamp === undefined ? "dashboard.weeklySource" : "dashboard.weeklyVerified")}</p></div>
      <div className="weekly-total"><Leaf size={18} aria-hidden="true" /> {number.format(total)} {t("dashboard.kg")}</div>
    </header>
    <ol className="weekly-bars" role="list">
      {savings.map((value, index) => <li key={index}>
        <span className="weekly-bar-value">{number.format(value)}<span className="sr-only"> {t("dashboard.kg")}</span></span>
        <span className="weekly-bar-track" aria-hidden="true">
          <i data-peak={value === max} style={{ "--bar-fill": `${value / max * 100}%` } as CSSProperties} />
        </span>
        <span>{weekday.format(dates[index])}</span>
      </li>)}
    </ol>
  </Card>;
}
