"use client";

import { ChevronDown, Sprout } from "lucide-react";
import { Card } from "@/components/Card";
import { localeFor, useI18n } from "@/lib/i18n";
import type { PlantingDrive } from "@/lib/services/dashboard-gateway";

export function PlantingDrives({ drives }: { drives: PlantingDrive[] }) {
  const { t, language } = useI18n();
  const number = new Intl.NumberFormat(localeFor(language));

  return <Card as="section" variant="glass" className="dashboard-planting" aria-labelledby="planting-heading">
    <span className="dashboard-planting-icon"><Sprout size={28} aria-hidden="true" /></span>
    <h2 id="planting-heading">{t("dashboard.planting")}</h2>
    <p>{t("dashboard.plantingCopy")}</p>
    <details className="dashboard-drives">
      <summary>{t("dashboard.viewDrives")} <ChevronDown className="dashboard-chevron" size={18} aria-hidden="true" /></summary>
      {drives.length ? <ul className="dashboard-drive-list" role="list">
        {drives.map((drive) => <li key={drive.id}>
          <h3>{drive.name[language] ?? drive.name.en}</h3>
          <p>{drive.organizer[language] ?? drive.organizer.en}</p>
          <p>{t("dashboard.funded", { credits: number.format(drive.fundedCredits) })}</p>
        </li>)}
      </ul> : <p className="dashboard-drive-empty">{t("dashboard.noDrives")}</p>}
    </details>
  </Card>;
}
