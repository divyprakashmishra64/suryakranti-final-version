import { distanceMeters, mappedStations, redLineSegments, type MapPoint } from "./map-gateway";

const alignment = redLineSegments.reduce<MapPoint[]>((points, part) => {
  const last = points.at(-1);
  const reverse = last && distanceMeters(last, part[0]) > distanceMeters(last, part[part.length - 1]);
  return points.concat(reverse ? [...part].reverse() : part);
}, []);

function project(point: MapPoint) {
  const longitudeScale = Math.cos(point.lat * Math.PI / 180);
  let closest = { index: 0, fraction: 0, point: alignment[0], distance: Infinity };
  for (let index = 0; index < alignment.length - 1; index++) {
    const from = alignment[index];
    const to = alignment[index + 1];
    const x = (to.lng - from.lng) * longitudeScale;
    const y = to.lat - from.lat;
    if (x === 0 && y === 0) continue;
    const fraction = Math.max(0, Math.min(1, ((point.lng - from.lng) * longitudeScale * x + (point.lat - from.lat) * y) / (x * x + y * y)));
    const projected = { lat: from.lat + y * fraction, lng: from.lng + (to.lng - from.lng) * fraction };
    const distance = distanceMeters(projected, point);
    if (distance < closest.distance) closest = { index, fraction, point: projected, distance };
  }
  return closest;
}

const stops = new Map(mappedStations.map(({ station, point }) => [station.id, project(point)]));

export function metroLeg(fromId: string, toId: string) {
  const from = stops.get(fromId);
  const to = stops.get(toId);
  if (!from || !to || fromId === toId) return { points: [], km: 0 };
  const reverse = from.index + from.fraction > to.index + to.fraction;
  const [start, end] = reverse ? [to, from] : [from, to];
  const path = [start.point, ...alignment.slice(start.index + 1, end.index + 1), end.point];
  const km = path.slice(1).reduce((total, point, index) => total + distanceMeters(path[index], point), 0) / 1000;
  return { points: reverse ? path.reverse() : path, km };
}
