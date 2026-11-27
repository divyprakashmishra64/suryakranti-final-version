"use client";

import { Bike, CarFront, Zap } from "lucide-react";
import { useState } from "react";
import { EnergyFinder } from "./EnergyFinder";
import { Card } from "@/components/Card";
import { localeFor, useI18n } from "@/lib/i18n";

const vehicles = [
  { id: "tiago", name: "Tata Tiago.ev", variant: "Long Range · MIDC", km: 285, kwh: 11, efficiency: 16, Icon: CarFront, url: "https://ev.tata.cars/tiago/ev.html" },
  { id: "nexon", name: "Tata Nexon.ev", variant: "45 kWh · MIDC", km: 489, kwh: 14, efficiency: 14, Icon: CarFront, url: "https://ev.tata.cars/nexon/ev/specifications.html" },
  { id: "rizta", name: "Ather Rizta", variant: "Long Range · IDC", km: 161, kwh: 2.5, efficiency: 42, Icon: Bike, url: "https://www.atherenergy.com/rizta/specifications" },
  { id: "treo", name: "Mahindra Treo Auto", variant: "ARAI", km: 139, kwh: 7, efficiency: 25, Icon: Zap, url: "https://mahindralastmilemobility.com/treo" },
] as const;

export function EvDiscovery() {
  const { t, language } = useI18n();
  const [model, setModel] = useState<(typeof vehicles)[number]>(vehicles[0]);
  const number = new Intl.NumberFormat(localeFor(language), { maximumFractionDigits: 0 });
  const price = new Intl.NumberFormat(localeFor(language), { style: "currency", currency: "INR" });
  const { Icon } = model;
  const savings = 9_000 * (2.31 / model.efficiency - model.kwh * .007);
  return <div className="civic-bento wallet-ev-bento">
    <Card as="section" variant="glass" className="wallet-showcase" aria-labelledby="wallet-ev-heading">
      <h2 id="wallet-ev-heading">{t("wallet.evCompare")}</h2>
      <fieldset className="wallet-vehicle-picker" aria-labelledby="wallet-ev-heading">
        {vehicles.map((vehicle) => <label key={vehicle.id}>
          <input className="sr-only" type="radio" name="wallet-vehicle" value={vehicle.id}
            checked={model.id === vehicle.id} onChange={() => setModel(vehicle)} />
          <span>{vehicle.name}</span>
        </label>)}
      </fieldset>
      <div className="wallet-model" aria-live="polite">
        <div className="wallet-model-title"><span className="wallet-icon"><Icon size={27} aria-hidden="true" /></span>
          <div><h3>{model.name}</h3><p>{model.variant}</p></div>
        </div>
        <dl className="wallet-model-values">
          <div><dt>{t("wallet.range")}</dt><dd>{t("mapHub.km", { value: number.format(model.km) })}</dd></div>
          <div><dt>{t("wallet.running")}</dt><dd>{price.format(model.kwh * .08)}</dd>
            <small>{t("wallet.petrol")} · {price.format(100 / model.efficiency)}/km</small>
          </div>
          <div><dt>{t("wallet.saving")}</dt><dd>{number.format(savings)} {t("dashboard.kg")}</dd></div>
        </dl>
      </div>
      <p className="wallet-note">{t("wallet.evAssumptions")} {model.kwh} kWh/100 km · {model.efficiency} km/L</p>
      <a className="wallet-text-link" href={model.url} target="_blank" rel="noopener noreferrer">{t("wallet.specs")}</a>
    </Card>
    <EnergyFinder />
  </div>;
}
