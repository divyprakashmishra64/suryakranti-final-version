"use client";

import { ArrowRight, Plane, TrainFront } from "lucide-react";
import { useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { localeFor, useI18n } from "@/lib/i18n";
import { airDestinations, airJourney, airportTransport, corridorApproval, corridorPlan, plannedEastWestStops, type corridorObservation } from "@/lib/services/air-corridor";
import { gridFactors } from "@/lib/services/carbon-methodology";
import { mappedStations, officialCorridor } from "@/lib/services/map-gateway";
import { stationName } from "./map-copy";
import type { z } from "zod";

export function EastWestCorridor() {
  const { language } = useI18n();
  const english = language === "en";
  return <section className="panel stack">
    <h2>{english ? "Lucknow Metro corridors" : "लखनऊ मेट्रो के कॉरिडोर"}</h2>
    <p><TrainFront size={18} aria-hidden="true" /> <strong>{english ? "Red Line · In service" : "रेड लाइन · चालू"}</strong> · CCS Airport ↔ Munshipulia · 21 {english ? "stations" : "स्टेशन"} · 22.87 km</p>
    <p><strong>{english ? "East–West · Approved for future service" : "पूर्व–पश्चिम · भविष्य की सेवा के लिए स्वीकृत"}</strong> · Charbagh ↔ Vasant Kunj · 12 {english ? "stations" : "स्टेशन"} · 11.165 km</p>
    <details>
      <summary>{english ? "Planned East–West stations" : "प्रस्तावित पूर्व–पश्चिम स्टेशन"}</summary>
      <ol className="native-list planned-stops">{plannedEastWestStops.map(([en, hi]) => <li key={en}>{english ? en : hi}</li>)}</ol>
      <p>{english ? "See Figure 4.5 of the detailed project report for the planned alignment." : "प्रस्तावित मार्ग के लिए विस्तृत परियोजना रिपोर्ट का चित्र 4.5 देखें।"}</p>
    </details>
    <div className="button-row"><BigButton href={corridorPlan} variant="quiet">{english ? "Official East–West plan" : "आधिकारिक पूर्व–पश्चिम योजना"}</BigButton><BigButton href={officialCorridor} variant="quiet">UPMRC</BigButton><BigButton href={corridorApproval} variant="quiet">PIB · Phase 1B</BigButton></div>
  </section>;
}

export function AirCorridor() {
  const { language } = useI18n();
  const english = language === "en";
  const awadhi = language === "awa";
  const say = (en: string, hi: string, aw?: string) => english ? en : awadhi && aw ? aw : hi;
  const [destination, setDestination] = useState<(typeof airDestinations)[number]>("charbagh");
  const [headingToAirport, setHeadingToAirport] = useState(false);
  const [feeder, setFeeder] = useState<"none" | "bus" | "auto">("none");
  const [feederKm, setFeederKm] = useState(2);
  const [observation, setObservation] = useState<z.infer<typeof corridorObservation> | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch("/api/air-corridor", { signal: controller.signal, cache: "no-store" });
        if (!controller.signal.aborted) setObservation(response.ok ? await response.json() : null);
      } catch { if (!controller.signal.aborted) setObservation(null); }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);
  const label = (id: string) => stationName(mappedStations.find(({ station }) => station.id === id)!.station, language);
  const format = new Intl.NumberFormat(localeFor(language), { maximumFractionDigits: 2 });
  const journey = airJourney({ destination, feeder, feederKm: feeder === "none" ? 0 : feederKm });
  const unknown = say("No current report", "ताज़ा जानकारी उपलब्ध नहीं", "ताजा खबर नाहीं मिली");
  return <div className="stack air-corridor">
    <section className="panel stack civic-jali">
      <h2><Plane size={22} aria-hidden="true" /> {say("CCS Airport · Air to Metro", "सीसीएस हवाई अड्डा · विमान से मेट्रो", "सीसीएस हवाई अड्डा · हवाई जहाज से मेट्रो")}</h2>
      <p>{say("From Terminal 3 arrivals, follow the Metro signs to CCS Airport station. Ask airport staff for the step-free route if you have luggage or need a wheelchair. Check your airline before travelling to the former Terminals 1 or 2.", "टर्मिनल 3 के आगमन क्षेत्र से मेट्रो के संकेतों का पालन करें। सामान या व्हीलचेयर के लिए बिना सीढ़ी वाले रास्ते के बारे में एयरपोर्ट स्टाफ़ से पूछें। पुराने टर्मिनल 1 या 2 जाने से पहले अपनी एयरलाइन से पुष्टि करें।", "टर्मिनल 3 से मेट्रो क निशान देखत चला। सामान या व्हीलचेयर खातिर बिना सीढ़ी क राह स्टाफ से पूछा। पुरान टर्मिनल जाए से पहिले एयरलाइन से पक्का करा।")}</p>
      <p>{say("Escalator and luggage-coach availability", "एस्केलेटर और सामान वाले कोच की उपलब्धता")} · {unknown}</p>
      <div className="button-row">
        <BigButton href={airportTransport} variant="secondary">{say("Airport transfer guidance", "हवाई अड्डे से यात्रा की जानकारी")}</BigButton>
        <BigButton href="/dashboard/map-hub?view=transit&station=ccs-airport" variant="quiet">{say("Open airport station map", "एयरपोर्ट मेट्रो का नक्शा खोलें")}</BigButton>
        <BigButton href="/dashboard/accessibility?station=ccs-airport" variant="quiet">Sahayata</BigButton>
      </div>
    </section>
    <section className="panel stack">
      <h2>{say("Red Line departures toward Munshipulia", "मुंशीपुलिया की ओर रेड लाइन की ट्रेनें")}</h2>
      <dl className="air-facts">
        <div><dt>{say("First train (IST)", "पहली ट्रेन (IST)")}</dt><dd>{observation?.firstDeparture ?? unknown}</dd></div>
        <div><dt>{say("Last train (IST)", "आखिरी ट्रेन (IST)")}</dt><dd>{observation?.lastDeparture ?? unknown}</dd></div>
        <div><dt>{say("Airport station lift", "एयरपोर्ट स्टेशन की लिफ्ट")}</dt><dd>{observation?.lift === "available" ? say("Available", "उपलब्ध") : observation?.lift === "out-of-service" ? say("Out of service", "बंद") : unknown}</dd></div>
      </dl>
      <ul className="native-list">{airDestinations.map((id) => <li key={id}>{label(id)} · ~{airJourney({ destination: id, feeder: "none", feederKm: 0 }).metroMinutes} {say("min by Metro (estimate)", "मिनट मेट्रो से (अनुमान)")}</li>)}</ul>
    </section>
    <section className="panel stack">
      <h2>{say("Airport → Metro → Electric feeder", "हवाई अड्डा → मेट्रो → इलेक्ट्रिक फ़ीडर")}</h2>
      <div className="air-fields">
        <label className="field">{say("Direction", "दिशा", "दिसा")}<select value={headingToAirport ? "airport" : "city"} onChange={(event) => setHeadingToAirport(event.target.value === "airport")}>
          <option value="city">{say("From the airport", "हवाई अड्डे से", "हवाई अड्डा से")}</option>
          <option value="airport">{say("To the airport", "हवाई अड्डे की ओर", "हवाई अड्डा क ओर")}</option>
        </select></label>
        <label className="field">{headingToAirport ? say("Metro origin", "मेट्रो का शुरुआती स्टेशन", "मेट्रो चढ़ै क स्टेशन") : say("Metro destination", "मेट्रो गंतव्य", "मेट्रो उतरै क स्टेशन")}<select value={destination} onChange={(event) => setDestination(event.target.value as typeof destination)}>
          {airDestinations.map((id) => <option key={id} value={id}>{label(id)}</option>)}
        </select></label>
        <label className="field">{headingToAirport ? say("Ride to the station", "स्टेशन तक की सवारी", "स्टेशन तक क सवारी") : say("Onward ride", "आगे की सवारी", "आगे क सवारी")}<select value={feeder} onChange={(event) => setFeeder(event.target.value as typeof feeder)}>
          <option value="none">{say("None", "कोई नहीं")}</option><option value="bus">{say("E-bus", "ई-बस")}</option><option value="auto">{say("EV auto", "ई-ऑटो")}</option>
        </select></label>
        {feeder !== "none" && <label className="field">{say("Feeder distance (km)", "फ़ीडर दूरी (किमी)")}
          <input type="number" min="0.1" max="15" step="0.1" value={feederKm} onChange={(event) => {
            if (Number.isFinite(event.target.valueAsNumber)) setFeederKm(Math.min(15, Math.max(0.1, event.target.valueAsNumber)));
          }} />
        </label>}
      </div>
      <p>{format.format(journey.metroKm)} km · ~{journey.metroMinutes} {say("minutes by Metro", "मिनट मेट्रो से")}</p>
      <BigButton href={headingToAirport ? `/map?from=${destination}&station=ccs-airport` : `/map?from=ccs-airport&station=${destination}`} variant="secondary" icon={<ArrowRight size={18} aria-hidden="true" />}>{say("Open journey map", "यात्रा का नक्शा खोलें")}</BigButton>
    </section>
    <section className="panel stack">
      <h2>{say("Shuddh Hawa · Air and carbon", "शुद्ध हवा · वायु और कार्बन")}</h2>
      <dl className="air-facts">
        <div><dt>PM₂.₅</dt><dd>{observation?.pm25 === undefined ? unknown : `${format.format(observation.pm25)} µg/m³`}</dd></div>
        <div><dt>{say("India AQI", "भारत का AQI")}</dt><dd>{observation?.cpcbAqi === undefined ? unknown : format.format(observation.cpcbAqi)}</dd></div>
        <div><dt>{say("Estimated net CO₂ avoided", "CO₂ की अनुमानित शुद्ध बचत")}</dt><dd>{format.format(journey.climate.netKg)} kg</dd></div>
        <div><dt>{say("Road tailpipe NOₓ / PM avoided", "सड़क वाहन के अनुमानित NOₓ / कणों की बचत")}</dt><dd>{format.format(journey.noxGrams)} g / {format.format(journey.pmGrams)} g</dd></div>
      </dl>
      {observation && <p>{say("Provider observation", "प्रदाता की जानकारी")} · {new Date(observation.observedAt).toLocaleString(localeFor(language), { timeZone: "Asia/Kolkata" })} IST</p>}
      <p>{say("Ambient air readings describe local conditions. The road comparison estimates tailpipe emissions using 1.5 occupants, 0.30 g NOₓ/km and 0.015 g PM/km. Personal exposure, aviation, road dust and tyre wear are outside this calculation.", "वायु रीडिंग स्थानीय हवा की स्थिति बताती हैं। सड़क वाहन की गणना 1.5 यात्रियों, 0.30 g NOₓ/km और 0.015 g PM/km पर आधारित है। इसमें व्यक्तिगत संपर्क, विमान, सड़क की धूल या टायर घिसाव शामिल नहीं है।")}</p>
      <p><strong>UNFCCC ACM0016 · India BEE CCTS</strong> · {gridFactors.projectDefault} kg CO₂/kWh · {say("grid scenario, no credits issued", "ग्रिड परिदृश्य, क्रेडिट जारी नहीं होते")}</p>
    </section>
    <EastWestCorridor />
  </div>;
}
