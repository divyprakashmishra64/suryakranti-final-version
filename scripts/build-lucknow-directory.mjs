import { readFile, writeFile, mkdir } from "node:fs/promises";

const bbox = "(26.745,80.80,26.965,81.125)";
const selectors = [
  '[place~"^(suburb|neighbourhood|quarter|locality)$"][name]', '[landuse=residential][name]',
  '[highway~"^(primary|secondary|tertiary|residential|unclassified|pedestrian|living_street)$"][name]',
  '[amenity~"^(hospital|clinic|school|college|university|bus_station|marketplace|place_of_worship|library|courthouse|police|townhall|post_office|theatre|cinema|community_centre)$"][name]',
  '[tourism~"^(attraction|museum|hotel|guest_house|zoo|viewpoint|gallery)$"][name]', '[historic][name]',
  '[leisure~"^(park|garden|stadium|sports_centre|nature_reserve)$"][name]',
  '[shop~"^(mall|department_store|supermarket)$"][name]', '[railway~"^(station|halt)$"][name]',
  '[office=government][name]', '["addr:housenumber"]["addr:street"]', '["addr:housenumber"]["addr:place"]', '["addr:full"]',
  '[office][name]', '[building~"^(apartments|residential|house|school|hospital|retail|commercial|office|college|university)$"][name]',
  '[power~"^(substation|plant)$"][name]', '[shop][name]',
  '[amenity~"^(restaurant|cafe|fast_food|bank|pharmacy|community_centre|social_facility)$"][name]',
];
const url = new URL("https://overpass-api.de/api/interpreter");
url.searchParams.set("data", `[out:json][timeout:55];(${selectors.map((tags) => `nwr${tags}${bbox};`).join("")});out center;`);

async function fetchExtract() {
  const response = await fetch(url, {
    headers: { "User-Agent": "Suryakranti-Lucknow-Civic-Transit/1.0 (Lucknow search directory export)" },
    signal: AbortSignal.timeout(65_000),
  });
  if (!response.ok) throw new Error(`OpenStreetMap extract HTTP ${response.status}`);
  return response.json();
}

const short = (text, limit = 120) => typeof text === "string" ? text.replace(/\b[^\s,]+@[^\s,]+\.[a-z]{2,}\b/gi, "")
  .replace(/(?<!\d)(?:\+?91[ -]?)?[6-9]\d{9}(?!\d)/g, "").trim().replace(/\s+/g, " ").slice(0, limit) : "";
const parts = (items) => [...new Map(items.filter(Boolean).map((value) => [value.toLowerCase(), value])).values()];
const norm = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const sourceFile = process.argv[2];
const extract = sourceFile ? JSON.parse(await readFile(sourceFile, "utf8")) : await fetchExtract();
if (extract.remark || !Array.isArray(extract.elements) || extract.elements.length < 500) throw new Error("The Lucknow extract is incomplete");

const unique = new Map();
for (const { type, id, tags = {}, center, lat, lon } of extract.elements) {
  const point = center ?? { lat, lon };
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) continue;
  if (/barabanki/i.test(tags["addr:district"] ?? tags["addr:city"] ?? "") || /^225\d{3}$/.test(tags["addr:postcode"] ?? "")) continue;
  const postcode = /^226\d{3}$/.test(tags["addr:postcode"] ?? "") ? tags["addr:postcode"] : "";
  const number = short(tags["addr:housenumber"], 24);
  const street = short(tags["addr:street"] ?? tags["addr:place"], 80);
  const district = short(tags["addr:suburb"] ?? tags["addr:neighbourhood"], 55);
  const full = short(tags["addr:full"], 165);
  const address = parts([full || [number, street].filter(Boolean).join(" "), district, postcode].filter((part) =>
    !full || part === full || !full.toLowerCase().includes(part.toLowerCase()))).join(", ");
  const label = short(tags.name ?? tags["name:en"] ?? tags["name:hi"]);
  if (!label && (!address || !/\d/.test(number || full))) continue;
  const name = label || address;
  const typeId = { node: "n", way: "w", relation: "r" }[type];
  if (!typeId) continue;
  const kind = tags.place || tags.landuse === "residential" ? "area" : tags.highway ? "street"
    : tags.railway ? "railway" : !label ? "address" : "landmark";
  const hindi = short(tags["name:hi"]);
  const aliases = parts([short(tags["name:en"]), ...short(tags.alt_name ?? tags["name:alt"]).split(";").map((part) => part.trim())])
    .filter((part) => norm(part) !== norm(name) && norm(part) !== norm(hindi)).join("; ");
  const key = `${kind}:${norm(name)}:${norm(address)}:${point.lat.toFixed(3)}:${point.lon.toFixed(3)}`;
  if (!unique.has(key)) unique.set(key, [`${typeId}${id}`, name, +point.lat.toFixed(5), +point.lon.toFixed(5), kind, address, hindi, aliases]);
}
const rows = [...unique.values()].sort((a, b) => a[1].localeCompare(b[1], "en") || a[0].localeCompare(b[0], "en"));
const dir = new URL("../public/data/", import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL("lucknow-destinations.json", dir), JSON.stringify({
  attribution: "© OpenStreetMap contributors",
  license: "ODbL 1.0",
  source: "https://www.openstreetmap.org/copyright",
  updatedAt: extract.osm3s?.timestamp_osm_base,
  rows,
}) + "\n");
console.log(`${rows.length} locations · ${rows.filter((row) => row[5]).length} with address details`);
