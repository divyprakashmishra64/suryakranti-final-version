import data from "../../public/data/lucknow-destinations.json";
import { distanceMeters, type LocalPlace } from "./map-gateway";

type DirectoryKind = "area" | "street" | "address" | "landmark" | "railway";
type Row = [id: string, name: string, lat: number, lng: number, kind: DirectoryKind, address: string, hindi: string, aliases: string];
const rows = data.rows as Row[];

function toPlace([osm, name, lat, lng, kind, address, hindi]: Row): LocalPlace {
  const element = osm.startsWith("n") ? "node" : osm.startsWith("w") ? "way" : "relation";
  return {
    id: `osm-${osm}`, name: [name, hindi || name], point: { lat, lng }, category: "hubs",
    area: ["Lucknow", "लखनऊ"], destinationType: kind, address,
    source: `https://www.openstreetmap.org/${element}/${osm.slice(1)}`,
  };
}

export function directoryPlace(osm: string) {
  const row = /^[nwr]\d{1,15}$/.test(osm) ? rows.find(([id]) => osm === id) : undefined;
  return row && toPlace(row);
}

function normal(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966))
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .replace(/\brd\b/g, "road").replace(/\bsec\b/g, "sector").replace(/\bgomati\b/g, "gomti").trim();
}

const cityWords = new Set(["lucknow", "लखनऊ", "uttar", "pradesh", "उत्तर", "प्रदेश", "india", "भारत", "near"]);
const compact = (text: string) => text.replaceAll(" ", "");
const containsDigit = (text: string) => /\d/.test(text);

const index = rows.map((row) => {
  const names = [row[1], row[6], ...row[7].split(";")].map(normal).filter(Boolean);
  const address = normal(row[5]);
  return { row, names, address, words: new Set([...names, address].join(" ").split(" ")) };
});
const areas = index.filter(({ row }) => row[4] === "area");

export type DirectoryFilter = "all" | "area" | "address" | "landmark";

export function searchDirectory(raw: string, filter: DirectoryFilter = "all", limit = 10) {
  const tokens = normal(raw.slice(0, 140)).split(" ").filter((part) => part && !cityWords.has(part));
  if (!tokens.length || tokens.join("").length < 2) return [];
  const query = tokens.join(" ");
  const folded = compact(query);
  const numberedArea = [...query.matchAll(/(?:^| )((?:sector|phase|block|ward|सेक्टर|ब्लॉक) [a-z]*\d+[a-z]*)(?= |$)/gu)]
    .map((match) => match[1]);
  // A trailing or leading mapped locality can narrow the search even when an
  // individual feature has no suburb tag. This is a proximity bias, not an address claim.
  const scopes = areas.flatMap(({ row, names }) => names.flatMap((name) => {
    const rest = query.endsWith(` ${name}`) ? query.slice(0, -name.length - 1)
      : query.startsWith(`${name} `) ? query.slice(name.length + 1) : "";
    return rest ? [{ point: { lat: row[2], lng: row[3] }, rest }] : [];
  }));
  const hits = index.flatMap(({ row, names, address, words }) => {
    const kind = row[4];
    if (filter === "area" && kind !== "area") return [];
    if (filter === "address" && !(kind === "address" || kind === "street" || address)) return [];
    if (filter === "landmark" && kind !== "landmark" && kind !== "railway") return [];
    // A different house, sector or PIN number must never be substituted.
    if (tokens.some((part) => containsDigit(part) && !words.has(part))) return [];
    if (numberedArea.some((part) => ![...names, address].some((value) => ` ${value} `.includes(` ${part} `)))) return [];
    const exact = names.some((name) => compact(name) === folded);
    const exactAddress = address === query;
    const nameStart = names.some((name) => name.startsWith(query));
    const scopedName = scopes.some(({ point, rest }) =>
      names.some((name) => compact(name) === compact(rest))
      && distanceMeters(point, { lat: row[2], lng: row[3] }) <= 3_500);
    const all = tokens.every((part) => words.has(part));
    const prefix = tokens.every((part) => words.has(part) ||
      (!containsDigit(part) && part.length > 2 && [...words].some((word) => word.startsWith(part))));
    if (exact || exactAddress || nameStart || scopedName || all || prefix) {
      return [{ row, rank: exact || exactAddress ? 0 : nameStart || scopedName ? 1 : all ? 2 : 3 }];
    }
    const scoped = scopes.some(({ point, rest }) =>
      rest.split(" ").every((part) => words.has(part))
      && distanceMeters(point, { lat: row[2], lng: row[3] }) <= 3_500);
    return scoped ? [{ row, rank: 4 }] : [];
  }).sort((a, b) => a.rank - b.rank);
  const distinct = new Set();
  const results: LocalPlace[] = [];
  for (const { row } of hits) {
    const key = `${normal(row[1])}:${row[4]}:${normal(row[5])}`;
    if (distinct.has(key)) continue;
    distinct.add(key);
    results.push(toPlace(row));
    if (results.length >= limit) break;
  }
  return results;
}
