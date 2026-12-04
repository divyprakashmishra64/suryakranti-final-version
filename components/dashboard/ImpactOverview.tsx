"use client";

import { ChevronDown, Cloud, Flame, MapPin, TrainFront, Trees } from "lucide-react";
import { Card } from "@/components/Card";
import { SahayataLink } from "@/components/sahayata/SahayataLink";
import { localeFor, useI18n } from "@/lib/i18n";
import type { DashboardData } from "@/lib/services/dashboard-gateway";

export function RiderProfile({ name, streakDays, isSample }: {
  name: string;
  streakDays: number;
  isSample: boolean;
}) {
  const { t, language } = useI18n();
  const [initial = ""] = Array.from(name.trim());
  return <header className="dashboard-hero civic-jali">
    <div className="dashboard-hero-copy">
      <div className="dashboard-profile">
        <span className="dashboard-avatar dashboard-avatar-profile" aria-hidden="true">{initial.toLocaleUpperCase()}</span>
        <div>
          <p className="dashboard-profile-name">{name}</p>
          <p className="dashboard-location"><MapPin size={15} aria-hidden="true" /> {t("auth.location")}</p>
        </div>
      </div>
      <h1>{t("dashboard.title")}</h1>
      {isSample && <p className="dashboard-sample">{t("dashboard.sample")}</p>}
    </div>
    <div className="dashboard-hero-actions">
      <SahayataLink />
      <details className="dashboard-streak">
        <summary>
          <Flame size={20} aria-hidden="true" />
          {t("dashboard.streak", { days: streakDays.toLocaleString(localeFor(language)) })}
          <ChevronDown className="dashboard-chevron" size={16} aria-hidden="true" />
        </summary>
        <p>{t("dashboard.streakDetails")}</p>
      </details>
    </div>
  </header>;
}

export function ImpactOverview({ impact }: { impact: DashboardData["impact"] }) {
  const { t, language } = useI18n();
  const number = new Intl.NumberFormat(localeFor(language));
  const metrics = [
    { label: "dashboard.carbon", value: number.format(impact.savedKg), unit: t("dashboard.kg"), Icon: Cloud },
    { label: "dashboard.activeTrips", value: number.format(impact.activeTrips), Icon: TrainFront },
    ...(impact.treeEquivalent === undefined ? [] : [
      { label: "dashboard.trees", value: number.format(impact.treeEquivalent), detail: t("dashboard.estimate"), Icon: Trees },
    ]),
  ];

  return <section className="dashboard-impact" aria-labelledby="dashboard-impact-heading">
    <h2 id="dashboard-impact-heading">{t("dashboard.impact")}</h2>
    <div className="dashboard-metrics">
      {metrics.map(({ label, value, unit, detail, Icon }) => <Card as="article" variant="glass" className="dashboard-metric" key={label}>
        <div className="dashboard-metric-icon"><Icon size={22} aria-hidden="true" /></div>
        <h3>{t(label)}</h3>
        <p className="dashboard-metric-value">{value}{unit && <> <span>{unit}</span></>}</p>
        {detail && <p className="dashboard-metric-detail">{detail}</p>}
      </Card>)}
    </div>
  </section>;
}
