"use client";

import { Leaf } from "lucide-react";
import { useId, type CSSProperties } from "react";
import { Card } from "@/components/Card";
import { localeFor, useI18n } from "@/lib/i18n";
import { sampleWeeklySavings } from "@/lib/services/dashboard-gateway";
import type { DmrvRecord } from "@/lib/services/dmrv-contract";

const weekDay = 86_400_000;

export function WeeklySavings({ ledger }: { ledger?: { receipts: DmrvRecord[]; timestamp: number } }) {
  const heading = useId();
  const { language, t } = useI18n();
  const locale = localeFor(language);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const timeZone = ledger ? "Asia/Kolkata" : "UTC";
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone });
  const dateKey = new Intl.DateTimeFormat("en-CA", { timeZone });
  const dates = Array.from({ length: 7 }, (_, index) => ledger ? new Date(ledger.timestamp - (6 - index) * weekDay)
    : new Date(Date.UTC(2024, 0, 1 + index)));
  const savings = ledger ? dates.map((day) => ledger.receipts
    .filter((record) => record.receipt?.status === "verified" && dateKey.format(new Date(record.capturedAt)) === dateKey.format(day))
    .reduce((total, { receipt }) => total + (receipt?.netKg ?? 0), 0)) : sampleWeeklySavings;
  const max = Math.max(.01, ...savings);
  const total = savings.reduce((sum, value) => sum + value, 0);

  return <Card as="section" variant="glass" className="weekly-savings" aria-labelledby={heading}>
    <header>
      <div><h2 id={heading}>{t("dashboard.weeklySavings")}</h2><p>{ledger ? "Verified receipts over the last seven days" : t("dashboard.weeklySource")}</p></div>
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
