"use client";

import { Bike, CarFront, MapPin, Plug, Zap } from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/Card";
import { localeFor, useI18n } from "@/lib/i18n";

const vehicles = [
  { id: "tiago", name: "Tata Tiago.ev", variant: "Long Range · MIDC", km: 285, kwh: 11, efficiency: 16, Icon: CarFront, url: "https://ev.tata.cars/tiago/ev.html" },
  { id: "nexon", name: "Tata Nexon.ev", variant: "45 kWh · MIDC", km: 489, kwh: 14, efficiency: 14, Icon: CarFront, url: "https://ev.tata.cars/nexon/ev/specifications.html" },
  { id: "rizta", name: "Ather Rizta", variant: "Long Range · IDC", km: 161, kwh: 2.5, efficiency: 42, Icon: Bike, url: "https://www.atherenergy.com/rizta/specifications" },
  { id: "treo", name: "Mahindra Treo Auto", variant: "ARAI", km: 139, kwh: 7, efficiency: 25, Icon: Zap, url: "https://mahindralastmilemobility.com/treo" },
] as const;

// Area examples only. An operator feed must supply connector status and locations.
const chargers = [
  { id: "hazratganj", area: ["Hazratganj", "हज़रतगंज"], plugs: "CCS2 · Type 2", status: "available" },
  { id: "gomti-nagar", area: ["Gomti Nagar", "गोमती नगर"], plugs: "CCS2 · Type 2", status: "busy" },
  { id: "alambagh", area: ["Alambagh", "आलमबाग"], plugs: "CCS2", status: "unavailable" },
] as const;

export function EvDiscovery() {
  const { t, language } = useI18n();
  const [model, setModel] = useState<(typeof vehicles)[number]>(vehicles[0]);
  const number = new Intl.NumberFormat(localeFor(language), { maximumFractionDigits: 0 });
  const price = new Intl.NumberFormat(localeFor(language), { style: "currency", currency: "INR" });
  const { Icon } = model;
  const savings = 9_000 * (2.31 / model.efficiency - model.kwh * .007);

  return <div className="wallet-stack">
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
    <Card as="section" variant="glass" className="wallet-ledger" aria-labelledby="wallet-charging-heading">
      <header className="wallet-section-head">
        <div><h2 id="wallet-charging-heading">{t("wallet.charging")}</h2><p>{t("wallet.chargingHint")}</p></div>
      </header>
      <div className="wallet-triple">
        {chargers.map((charger) => <article className="wallet-charger" key={charger.id}>
          <h3><MapPin size={19} aria-hidden="true" />{charger.area[language === "en" ? 0 : 1]}</h3>
          <p><Plug size={17} aria-hidden="true" />{charger.plugs}</p>
          <span className="wallet-status" data-status={charger.status}>{t(`wallet.${charger.status}`)}</span>
        </article>)}
      </div>
    </Card>
  </div>;
}
