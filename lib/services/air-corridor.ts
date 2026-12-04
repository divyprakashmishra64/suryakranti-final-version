import { z } from "zod";
import { gridFactors, journeyCarbonScenario } from "./carbon-methodology";
import { metroLeg } from "./journey";
import { mappedStations } from "./map-gateway";

export const airportStation = "ccs-airport";
export const airDestinations = ["charbagh", "hazratganj", "indira-nagar", "munshi-pulia"] as const;
export const airportTransport = "https://ccsia-lucknow.adaniairports.com/en/to-and-from-airport";
export const corridorApproval = "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2155466&lang=2&reg=48";

export const corridorPlan = "https://portal.upmetrorail.com/documents/365/Lucknow_E-W_DPR_Sep-2022.pdf";
export const plannedEastWestStops = [
  ["Charbagh", "चारबाग"], ["Gautam Buddha Marg", "गौतम बुद्ध मार्ग"], ["Aminabad", "अमीनाबाद"],
  ["Pandeyganj", "पांडेयगंज"], ["Lucknow City Railway Station", "लखनऊ सिटी रेलवे स्टेशन"],
  ["Medical Chauraha", "मेडिकल चौराहा"], ["Chowk", "चौक"], ["Thakurganj", "ठाकुरगंज"],
  ["Balaganj", "बालागंज"], ["Sarfarazganj", "सरफ़राज़गंज"], ["Musa Bagh", "मूसा बाग"],
  ["Vasant Kunj", "वसंत कुंज"],
] as const;

export const airJourneyInput = z.object({
  destination: z.enum(airDestinations),
  feeder: z.enum(["none", "bus", "auto"]),
  feederKm: z.number().min(0).max(15),
}).strict().refine(({ feeder, feederKm }) => (feeder === "none") === (feederKm === 0));

export const corridorObservation = z.object({
  observedAt: z.iso.datetime({ offset: true }),
  firstDeparture: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
  lastDeparture: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
  lift: z.enum(["available", "out-of-service"]).optional(),
  pm25: z.number().min(0).max(2000).optional(),
  cpcbAqi: z.number().int().min(0).max(500).optional(),
}).strict();

export function airJourney(input: z.infer<typeof airJourneyInput>) {
  const metroKm = metroLeg(airportStation, input.destination).km;
  const order = mappedStations.find(({ station }) => station.id === input.destination)!.station.order;
  // Planning only. The line is modelled at 40 km/h plus a minute per station interval.
  const metroMinutes = Math.ceil(metroKm * 1.5 + order - 1);
  const climate = journeyCarbonScenario(metroKm, input.feederKm, gridFactors.projectDefault);
  const roadPassengerKm = (metroKm + input.feederKm) / 1.5;
  // Explicit scenario inputs in g per vehicle-km. Neither factor is a local sensor measurement.
  return { metroKm, metroMinutes, climate, noxGrams: roadPassengerKm * 0.3, pmGrams: roadPassengerKm * 0.015 };
}
