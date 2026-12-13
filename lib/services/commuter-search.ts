import type { Language } from "../i18n";
import { journeyPlaces, mappedStations, type LocalPlace } from "./map-gateway";
import { riderFaq } from "./rider-faq";

export type SearchCategory = "stations" | "places" | "energy" | "services";
type Names = readonly [english: string, hindi: string, awadhi?: string];
type SearchItem = { id: string; category: SearchCategory; names: Names; href: string; terms: readonly string[]; label?: string;
  station?: typeof mappedStations[number]["station"]; place?: LocalPlace };
export type TravelShortcuts = { recent: string[]; saved: string[] };

const stations: SearchItem[] = mappedStations.map(({ station }) => ({
  id: `station-${station.id}`, category: "stations", names: [station.name, station.nameHi, station.nameAw], station,
  href: `/map?station=${station.id}`, terms: [station.id, station.id.replaceAll("-", ""), "metro", "station", "मेट्रो", "स्टेशन"],
}));

const places: SearchItem[] = journeyPlaces.map((place) => ({
  id: `place-${place.id}`, category: place.category === "ev" ? "energy" : "places", names: place.name, place,
  href: place.destinationType ? `/map?place=${place.id}` : `/dashboard/map-hub?view=transit&place=${place.id}`,
  terms: [place.id, ...place.area.filter((name) => name !== "Lucknow" && name !== "लखनऊ"), ...(place.aliases ?? []), place.category, ...(place.category === "ev" ? ["CCS2", "type 2", "चार्जिंग", "EV"] : [])],
}));

const services: SearchItem[] = [
  { id: "wheelchair", category: "services", names: ["Sahayata station assistance", "सहायता और व्हीलचेयर", "सहायता अउर व्हीलचेयर"],
    href: "/dashboard/accessibility", terms: ["wheelchair", "escort", "accessible", "step free", "lift", "braille", "ramp", "लिफ्ट", "एस्कॉर्ट"] },
  { id: "facilities", category: "stations", names: ["Station facilities directory", "स्टेशन सुविधाएँ", "स्टेशन क सुविधा"],
    href: "/station-map", terms: ["toilets", "lift", "escalator", "platform", "parking", "लिफ्ट", "टिकट", "पार्किंग", "station facilities"] },
  { id: "swap", category: "energy", names: ["EV charging and battery swapping", "ईवी चार्जिंग और बैटरी स्वैप", "ईवी चार्जिंग अउर बैटरी बदलै"],
    href: "/dashboard/wallet?tab=ev#ev-finder", terms: ["battery swap", "swapping", "charging", "connector", "CCS2", "Type 2", "बैटरी", "चार्ज"] },
  { id: "help", category: "services", names: ["Help and feedback", "मदद और सुझाव", "मदद अउर सुझाव"],
    href: "/help", terms: ["support", "grievance", "complaint", "contact", "helpline", "मदद", "शिकायत", "संपर्क"] },
  { id: "feeder", category: "services", names: ["Ride Connect and EV feeders", "ईवी फीडर और सवारी", "ईवी फीडर अउर सवारी"],
    href: "/dashboard/ride-connect", terms: ["autorickshaw", "cycle", "bus", "bike", "metro mitra", "बस", "रिक्शा", "साइकिल"] },
];

function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}

const faq: SearchItem[] = riderFaq.map((entry) => ({
  id: `faq-${entry.id}`, category: "services", label: entry.question, names: [entry.terms[0], entry.terms[3]],
  href: `/help#faq-${entry.id}`, terms: entry.terms,
}));
const catalogue = [...stations, ...places, ...services, ...faq];
const index = catalogue.map((item) => {
  const alternatives = [...item.names, ...item.terms].filter((text): text is string => Boolean(text)).map(normalize);
  return { item, alternatives, words: [...new Set(alternatives.flatMap((text) => text.split(" ")))] };
});

const byId = new Map(catalogue.map((item) => [item.id, item]));
export const popularSearches = ["station-hazratganj", "place-rumi-darwaza", "wheelchair", "swap"].map((id) => byId.get(id)!);

export function shortcutItems(ids: string[]) {
  return ids.flatMap((id) => byId.get(id) ?? []);
}

export function searchName(item: SearchItem, language: Language) {
  return language === "en" ? item.names[0] : language === "awa" ? item.names[2] ?? item.names[1] : item.names[1];
}

function near(first: string, second: string) {
  // A single insertion, deletion, substitution or adjacent transposition.
  if (Math.abs(first.length - second.length) > 1) return false;
  if (first.length > second.length) [first, second] = [second, first];
  let index = 0;
  while (index < first.length && first[index] === second[index]) index++;
  if (first.length !== second.length) return first.slice(index) === second.slice(index + 1);
  return first.slice(index + 1) === second.slice(index + 1)
    || (first[index] === second[index + 1] && first[index + 1] === second[index] && first.slice(index + 2) === second.slice(index + 2));
}

export function searchLucknow(raw: string, mapOnly = false) {
  const normalized = normalize(raw.slice(0, 80));
  const query = mapOnly ? normalized.replace(/(?:^| )(?:lucknow|लखनऊ)(?= |$)/gu, "").replace(/ +/g, " ").trim() : normalized;
  if (!query) return [];
  const tokens = query.split(" ");
  return index.flatMap(({ item, alternatives, words }) => {
    if (mapOnly && !item.station && !item.place) return [];
    const exact = alternatives.some((value) => value === query);
    const prefix = alternatives.some((value) => value.startsWith(query));
    const match = (part: string) => words.some((word) => word.startsWith(part));
    const literal = tokens.every(match);
    const fuzzy = tokens.every((part) => match(part) || (part.length >= 4 && words.some((word) => near(part, word))));
    return exact || prefix || literal || fuzzy ? [{ item, rank: exact ? 0 : prefix ? 1 : literal ? 2 : 3 }] : [];
  }).sort((first, second) => first.rank - second.rank).slice(0, 15).map(({ item }) => item);
}
