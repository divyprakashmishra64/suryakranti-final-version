"use client";

import { ArrowDownRight, ArrowUpRight, Bike, CarFront, Zap } from "lucide-react";
import { Card } from "@/components/Card";
import { useI18n } from "@/lib/i18n";
import { ridePartners } from "@/lib/services/ride-connect-gateway";
import type { GreenMode } from "@/lib/services/ride-estimator";

const partnerIcons = { uber: CarFront, rapido: Bike, bharat: CarFront };
const feeders = [
  { id: "mitra", Icon: Zap, mode: "metro" },
  { id: "rental", Icon: Bike, mode: "bike" },
] as const;

export function RideOptions({ station, setMode }: {
  station: string;
  setMode: (mode: GreenMode) => void;
}) {
  const { t } = useI18n();
  return <div className="ride-options">
    <section aria-labelledby="ride-pickup-heading">
      <header className="ride-option-heading">
        <h2 id="ride-pickup-heading">{t("rideConnect.pickup")}</h2>
        <p>{t("rideConnect.pickupInfo")}</p>
      </header>
      <div className="ride-partners">
        {ridePartners.map(({ id, name, href }) => {
          const Icon = partnerIcons[id];
          return <Card as="article" variant="glass" className="ride-option-card" key={id}>
            <span className="ride-icon" data-provider={id}><Icon size={22} aria-hidden="true" /></span>
            <h3>{name}</h3>
            <a className="ride-external-link" href={href} target="_blank" rel="noopener noreferrer">
              {t("rideConnect.openPartner", { provider: name })} <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </Card>;
        })}
      </div>
    </section>
    <section aria-labelledby="ride-feeders-heading">
      <header className="ride-option-heading">
        <h2 id="ride-feeders-heading">{t("rideConnect.feeders")}</h2>
        <p>{t("rideConnect.feederSample", { station })}</p>
      </header>
      <div className="ride-feeders">
        {feeders.map(({ id, Icon, mode }) => <Card as="article" variant="glass" className="ride-option-card" key={id}>
          <span className="ride-icon"><Icon size={22} aria-hidden="true" /></span>
          <h3>{t(`rideConnect.${id}`)}</h3>
          <p>{t(`rideConnect.${id}Copy`)}</p>
          <a className="ride-external-link" href="#ride-estimator" onClick={() => setMode(mode)}>
            {t("rideConnect.estimateOption")} <ArrowDownRight size={16} aria-hidden="true" />
          </a>
        </Card>)}
      </div>
    </section>
  </div>;
}
